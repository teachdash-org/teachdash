package com.teachdash.items.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import javax.sql.DataSource;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.beans.factory.annotation.Autowired;

import io.restassured.response.Response;

import com.teachdash.answers.support.AnswersApiTest;
import com.teachdash.answers.support.HeldLock;
import com.teachdash.items.support.GapFillPayloads;
import com.teachdash.support.TestClient;

/** items R16: clearing the flag racing other writes, each started from the teacher's row held by the test. */
class ItemAnswersSuggestedRaceTest extends AnswersApiTest {

	private static final long REQUEST_LIMIT_SECONDS = 30;

	private static final String LOCK_TEACHER = "select id from users where id = ? for update";

	@Autowired
	private DataSource dataSource;

	/** A flagged gap fill of its own course and its paths. */
	private record Target(
			UUID item,
			String itemPath) {

		String clear() {
			return itemPath + "/answers-suggested";
		}
	}

	private Target target(UUID teacher, int number) {
		UUID course = createCourse(teacher, "Course " + number, "en", "en");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		UUID part = createPart(teacher, lesson, "Hello", 1);
		UUID item = createGapFillItem(teacher, part, "Cats", 1, 1, gap("cat"));
		setAnswersSuggested(item, true);
		return new Target(item, "/api/teacher/courses/" + course + "/lessons/" + lesson + "/parts/" + part + "/items/"
				+ item);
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

	/** The responses of two requests sent in order behind the held teacher row, and those not seen waiting there. */
	private record Raced(
			Response first,
			Response second,
			List<String> notWaiting) {
	}

	private Raced race(UUID teacher, String firstName, Callable<Response> first, String secondName,
			Callable<Response> second) throws Exception {
		List<String> notWaiting = new ArrayList<>();
		try (HeldLock lock = new HeldLock(dataSource, LOCK_TEACHER, teacher)) {
			ExecutorService pool = Executors.newFixedThreadPool(2);
			try {
				Set<Integer> waiting = new HashSet<>();
				Future<Response> firstRequest = pool.submit(first);
				awaitWaiting(lock, waiting, firstName, firstRequest, notWaiting);
				Future<Response> secondRequest = pool.submit(second);
				awaitWaiting(lock, waiting, secondName, secondRequest, notWaiting);
				lock.release();
				return new Raced(firstRequest.get(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS),
						secondRequest.get(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS), notWaiting);
			}
			finally {
				lock.release();
				pool.shutdownNow();
				pool.awaitTermination(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS);
			}
		}
	}

	private static String described(Response response) {
		return response.statusCode() + " " + response.asString();
	}

	private static void assertStatus(Response response, int status) {
		assertEquals(status, response.statusCode(), described(response));
	}

	private static void assertCleared(Response response) {
		assertStatus(response, 200);
		assertEquals(false, answersSuggestedIn(response.jsonPath().getMap("")), described(response));
	}

	private static void assertWaited(List<Executable> checks, Raced raced) {
		checks.add(() -> assertTrue(raced.notWaiting().isEmpty(), raced.notWaiting().toString()));
	}

	@Test
	@DisplayName("[items/R16-S10] Clearing racing an edit of the item")
	void clearingRacingAnEdit() throws Exception {
		// given flagged items of teacher A, one for each run, and the test holding teacher A's user row
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		TestClient client = loggedInAs("a@example.com");
		TestClient other = client.snapshot();
		Target clearedFirst = target(teacher, 1);
		Target editedFirst = target(teacher, 2);
		Map<String, Object> edit = Map.of("version", 1, "payload", gapFillPayload(gap("kitten")));

		// when the DELETE and an edit are sent in both orders behind the held row
		Raced clearFirst = race(teacher,
				"the clear", () -> other.delete(clearedFirst.clear()),
				"the edit", () -> client.patch(clearedFirst.itemPath(), edit));
		Raced editFirst = race(teacher,
				"the edit", () -> client.patch(editedFirst.itemPath(), edit),
				"the clear", () -> other.delete(editedFirst.clear()));

		// then both calls are 200 and the stored item has the new payload, version 2 and the flag false
		List<Executable> checks = new ArrayList<>();
		for (Raced raced : List.of(clearFirst, editFirst)) {
			checks.add(() -> assertStatus(raced.first(), 200));
			checks.add(() -> assertStatus(raced.second(), 200));
			assertWaited(checks, raced);
		}
		for (Target target : List.of(clearedFirst, editedFirst)) {
			checks.add(() -> assertEquals(json(GapFillPayloads.json(gapFillPayload(gap("kitten")))),
					json(readItem(target.item()).payload())));
			checks.add(() -> assertEquals(2, readItem(target.item()).version()));
			checks.add(() -> assertFalse(storedAnswersSuggested(target.item())));
		}
		assertAll(checks);
	}

	@Test
	@DisplayName("[items/R16-S11] Two clears at once")
	void twoClearsAtOnce() throws Exception {
		// given a flagged item of teacher A and the test holding teacher A's user row
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		TestClient client = loggedInAs("a@example.com");
		TestClient other = client.snapshot();
		Target target = target(teacher, 1);

		// when two DELETE calls wait at the row and it is released
		Raced raced = race(teacher,
				"the first clear", () -> client.delete(target.clear()),
				"the second clear", () -> other.delete(target.clear()));

		// then both are 200 false and the stored flag is false
		List<Executable> checks = new ArrayList<>();
		checks.add(() -> assertCleared(raced.first()));
		checks.add(() -> assertCleared(raced.second()));
		checks.add(() -> assertFalse(storedAnswersSuggested(target.item())));
		assertWaited(checks, raced);
		assertAll(checks);
	}

	@Test
	@DisplayName("[items/R16-S12] Clearing racing a delete of the item")
	void clearingRacingADelete() throws Exception {
		// given flagged items of teacher A, one for each run, and the test holding teacher A's user row
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		TestClient client = loggedInAs("a@example.com");
		TestClient other = client.snapshot();
		Target deletedFirst = target(teacher, 1);
		Target clearedFirst = target(teacher, 2);

		// when the DELETE of the flag and the delete of the item are sent in both orders
		Raced deleteFirst = race(teacher,
				"the delete", () -> client.delete(deletedFirst.itemPath()),
				"the clear", () -> other.delete(deletedFirst.clear()));
		Raced clearFirst = race(teacher,
				"the clear", () -> other.delete(clearedFirst.clear()),
				"the delete", () -> client.delete(clearedFirst.itemPath()));

		// then delete first gives 204 and 404, clear first 200 and 204, never a 500
		List<Executable> checks = new ArrayList<>();
		checks.add(() -> assertStatus(deleteFirst.first(), 204));
		checks.add(() -> {
			assertStatus(deleteFirst.second(), 404);
			assertEquals("NOT_FOUND", deleteFirst.second().jsonPath().getString("code"));
		});
		checks.add(() -> assertCleared(clearFirst.first()));
		checks.add(() -> assertStatus(clearFirst.second(), 204));
		assertWaited(checks, deleteFirst);
		assertWaited(checks, clearFirst);
		assertAll(checks);
	}

	@Test
	@DisplayName("[items/R16-S13] A teacher deactivated while the call waits is refused")
	void aTeacherDeactivatedWhileTheCallWaitsIsRefused() throws Exception {
		// given a flagged item of teacher A, and the test holding teacher A's user row
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		Target target = target(teacher, 1);
		TestClient client = loggedInAs("a@example.com");
		List<String> notWaiting = new ArrayList<>();
		Response response;

		try (HeldLock lock = new HeldLock(dataSource, LOCK_TEACHER, teacher)) {
			ExecutorService pool = Executors.newSingleThreadExecutor();
			try {
				// when teacher A sends the DELETE, the test sees it waiting, deactivates teacher A and commits
				Future<Response> request = pool.submit(() -> client.delete(target.clear()));
				awaitWaiting(lock, new HashSet<>(), "the clear", request, notWaiting);
				lock.execute("update users set active = false where id = ?", teacher);
				lock.commit();
				response = request.get(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS);
			}
			finally {
				lock.release();
				pool.shutdownNow();
				pool.awaitTermination(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS);
			}
		}

		// then the response is 401 UNAUTHENTICATED and the flag is still true
		assertAll(
				() -> assertStatus(response, 401),
				() -> assertEquals("UNAUTHENTICATED", response.jsonPath().getString("code"), described(response)),
				() -> assertTrue(storedAnswersSuggested(target.item()), "stored flag"),
				() -> assertTrue(notWaiting.isEmpty(), notWaiting.toString()));
	}
}
