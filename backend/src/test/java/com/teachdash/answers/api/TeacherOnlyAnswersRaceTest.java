package com.teachdash.answers.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.answers.support.AnswerReviewApiTest;
import com.teachdash.answers.support.HeldLock;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** answers R2 and R15: hiding an item racing the student's submit and restart, each behind a row held by the test. */
class TeacherOnlyAnswersRaceTest extends AnswerReviewApiTest {

	private static final String LOCK_SESSION = "select 1 from live_sessions where id = ? for update";

	private static final String LOCK_ITEM = "select 1 from items where id = ? for update";

	private static final String LOCK_TEACHER = "select 1 from users where id = ? for update";

	private static final long REQUEST_LIMIT_SECONDS = 30;

	/**
	 * The responses of two requests sent in order behind the held row, whether each had answered before the row was
	 * released, and the requests that were not seen waiting.
	 */
	private record Held(
			Response first,
			Response second,
			boolean firstDoneWhileHeld,
			boolean secondDoneWhileHeld,
			List<String> notWaiting) {
	}

	private Held behind(String lockingSelect, UUID id, String firstName, Callable<Response> first,
			String secondName, Callable<Response> second) throws Exception {
		List<String> notWaiting = new ArrayList<>();
		try (HeldLock lock = new HeldLock(dataSource, lockingSelect, id)) {
			ExecutorService pool = Executors.newFixedThreadPool(2);
			try {
				Set<Integer> waiting = new HashSet<>();
				Future<Response> firstRequest = pool.submit(first);
				awaitWaiting(lock, waiting, firstName, firstRequest, notWaiting);
				Future<Response> secondRequest = pool.submit(second);
				awaitWaiting(lock, waiting, secondName, secondRequest, notWaiting);
				boolean firstDone = firstRequest.isDone();
				boolean secondDone = secondRequest.isDone();
				lock.release();
				return new Held(firstRequest.get(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS),
						secondRequest.get(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS), firstDone, secondDone, notWaiting);
			}
			finally {
				lock.release();
				pool.shutdownNow();
				pool.awaitTermination(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS);
			}
		}
	}

	private void awaitWaiting(HeldLock lock, Set<Integer> waiting, String name, Future<Response> request,
			List<String> notWaiting) {
		try {
			lock.awaitNewWaiter(jdbc, waiting, name, request);
		}
		catch (AssertionError e) {
			notWaiting.add(e.getMessage());
		}
	}

	private static String flagPath(Open open, UUID item) {
		return itemUrl(open.course(), open.lesson(), open.part(), item) + "/teacher-only";
	}

	/** An active session of the fixture's lesson, focused on the item. */
	private UUID focusedSession(Open open, UUID item) {
		UUID id = UUID.randomUUID();
		Timestamp now = Timestamp.from(Instant.now(clock));
		jdbc.sql("""
				insert into live_sessions (id, teacher_id, course_id, lesson_id, started_at, follow_part_id,
				                           focus_item_id, state_updated_at)
				values (:id, :teacher, :course, :lesson, :now, :part, :item, :now)
				""")
				.param("id", id)
				.param("teacher", open.teacher())
				.param("course", open.course())
				.param("lesson", open.lesson())
				.param("part", open.part())
				.param("item", item)
				.param("now", now)
				.update();
		return id;
	}

	@Test
	@DisplayName("[answers/R2-S18] Hiding racing a submit never stores an answer of a hidden item")
	void hidingRacingASubmitNeverStoresAnAnswerOfAHiddenItem() throws Exception {
		// given gap-fill items of an open lesson, the first focused in an active session of teacher A
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID hideFirst = open.item();
		UUID submitFirst = createGapFillItem(open.teacher(), open.part(), "Dogs", 2, 1, gap("dog"));
		UUID session = focusedSession(open, hideFirst);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient anna = loggedInAs("anna@example.com");

		// when the PUT waits at the held session row, having changed the item, and then the submit is sent
		Held setFirst = behind(LOCK_SESSION, session,
				"the PUT", () -> teacher.put(flagPath(open, hideFirst)),
				"the submit", () -> submit(anna, open.course(), open.lesson(), hideFirst, "cat"));
		// and, in the second run, the submit waits at the held item row and then the PUT
		Held answerFirst = behind(LOCK_ITEM, submitFirst,
				"the submit", () -> submit(anna, open.course(), open.lesson(), submitFirst, "dog"),
				"the PUT", () -> teacher.put(flagPath(open, submitFirst)));

		// then in the first run the submit does not answer while the PUT is pending, then 200, 404 and no answer
		assertAll(
				() -> assertFalse(setFirst.secondDoneWhileHeld(), "the submit answered while the PUT was pending"),
				() -> assertEquals(200, setFirst.first().statusCode(), described("the PUT", setFirst.first())),
				() -> assertNotFoundResponse(setFirst.second()),
				() -> assertNull(readAnswer(open.student(), hideFirst)),
				() -> assertTrue(isHidden(hideFirst)),
				() -> assertFalse(setFirst.firstDoneWhileHeld(), "the PUT was not pending behind the session row"),
				() -> assertTrue(setFirst.notWaiting().isEmpty(), setFirst.notWaiting().toString()),
				// and in the second both are 200 and the stored answer stays
				() -> assertEquals(200, answerFirst.first().statusCode(),
						described("the submit", answerFirst.first())),
				() -> assertEquals(200, answerFirst.second().statusCode(),
						described("the PUT", answerFirst.second())),
				() -> assertNotNull(readAnswer(open.student(), submitFirst)),
				() -> assertEquals("correct", readAnswer(open.student(), submitFirst).result()),
				() -> assertTrue(isHidden(submitFirst)),
				() -> assertTrue(answerFirst.notWaiting().isEmpty(), answerFirst.notWaiting().toString()));
	}

	@Test
	@DisplayName("[answers/R15-S14] A restart waiting behind a hide keeps the answer")
	void aRestartWaitingBehindAHideKeepsTheAnswer() throws Exception {
		// given answered items of an open lesson, one for the item DELETE and one for the lesson DELETE
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID byItem = open.item();
		UUID byLesson = createGapFillItem(open.teacher(), open.part(), "Dogs", 2, 1, gap("dog"));
		createAnswer(open.student(), byItem, "correct", "[\"cat\"]");
		TestClient teacher = loggedInAs("a@example.com");
		TestClient anna = loggedInAs("anna@example.com");

		// when in each run the PUT waits at the held teacher row, then the delete waits, and the row is released
		Held itemRun = behind(LOCK_TEACHER, open.teacher(),
				"the PUT", () -> teacher.put(flagPath(open, byItem)),
				"the item delete", () -> anna.delete(answerPath(open.course(), open.lesson(), byItem)));
		AnswerRow afterItemRun = readAnswer(open.student(), byItem);
		createAnswer(open.student(), byLesson, "correct", "[\"dog\"]");
		Held lessonRun = behind(LOCK_TEACHER, open.teacher(),
				"the PUT", () -> teacher.put(flagPath(open, byLesson)),
				"the lesson delete", () -> anna.delete(studentAnswersPath(open.course(), open.lesson())));

		// then each PUT is 200, the item delete 404, the lesson delete 204, and the answers are still stored
		assertAll(
				() -> assertEquals(200, itemRun.first().statusCode(), described("the PUT", itemRun.first())),
				() -> assertNotFoundResponse(itemRun.second()),
				() -> assertNotNull(afterItemRun, "the answer of the item run is gone"),
				() -> assertEquals(200, lessonRun.first().statusCode(), described("the PUT", lessonRun.first())),
				() -> assertNoContent(lessonRun.second()),
				() -> assertNotNull(readAnswer(open.student(), byLesson)),
				() -> assertNotNull(readAnswer(open.student(), byItem)),
				() -> assertFalse(itemRun.firstDoneWhileHeld(), "the PUT answered while the teacher row was held"),
				() -> assertTrue(itemRun.notWaiting().isEmpty(), itemRun.notWaiting().toString()),
				() -> assertFalse(lessonRun.firstDoneWhileHeld(), "the PUT answered while the teacher row was held"),
				() -> assertTrue(lessonRun.notWaiting().isEmpty(), lessonRun.notWaiting().toString()));
	}
}
