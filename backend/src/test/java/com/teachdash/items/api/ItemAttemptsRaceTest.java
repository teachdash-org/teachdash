package com.teachdash.items.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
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

/** items R12: the races of the limit, each started from a row held by the test. */
class ItemAttemptsRaceTest extends AnswersApiTest {

	private static final long REQUEST_LIMIT_SECONDS = 30;

	private static final String NEW_LIMIT = "{\"maxAttempts\": 4}";

	@Autowired
	private DataSource dataSource;

	/** A fresh part of the teacher with a gap-fill item and a limited neighbour. */
	private record Target(
			UUID part,
			UUID item,
			UUID neighbour,
			String itemPath) {

		String attempts() {
			return itemPath + "/attempts";
		}
	}

	private Target target(UUID teacher, int number) {
		UUID course = createCourse(teacher, "Course " + number, "en", "en");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		UUID part = createPart(teacher, lesson, "Hello", 1);
		UUID item = createGapFillItem(teacher, part, "Cats", 1, 1, gap("cat"));
		UUID neighbour = createGapFillItem(teacher, part, "Dogs", 2, 1, gap("dog"));
		setMaxAttempts(neighbour, 7);
		return new Target(part, item, neighbour, "/api/teacher/courses/" + course + "/lessons/" + lesson + "/parts/"
				+ part + "/items/" + item);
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

	/** The responses of two requests sent in order behind the held part row, and those not seen waiting there. */
	private record Raced(
			Response first,
			Response second,
			List<String> notWaiting) {
	}

	private Raced race(UUID part, String firstName, Callable<Response> first, String secondName,
			Callable<Response> second) throws Exception {
		List<String> notWaiting = new ArrayList<>();
		try (HeldLock lock = new HeldLock(dataSource, "select id from parts where id = ? for update", part)) {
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

	@Test
	@DisplayName("[items/R12-S7] A limit set racing the teacher's deactivation is 401")
	void aLimitSetRacingTheTeachersDeactivationIsRefused() throws Exception {
		// given an item of teacher A, and the test holding an uncommitted deactivation of teacher A
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		Target target = target(teacher, 1);
		TestClient client = loggedInAs("a@example.com");
		List<String> notWaiting = new ArrayList<>();
		Response response;

		try (HeldLock lock = new HeldLock(dataSource, "select id from users where id = ? for update", teacher)) {
			lock.execute("update users set active = false where id = ?", teacher);
			ExecutorService pool = Executors.newSingleThreadExecutor();
			try {
				// when teacher A sends the PUT, the test sees it waiting and commits
				Future<Response> request = pool.submit(() -> client.put(target.attempts(), NEW_LIMIT));
				awaitWaiting(lock, new HashSet<>(), "the PUT", request, notWaiting);
				lock.commit();
				response = request.get(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS);
			}
			finally {
				lock.release();
				pool.shutdownNow();
				pool.awaitTermination(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS);
			}
		}

		// then the response is 401 UNAUTHENTICATED and the item has no limit
		assertStatus(response, 401);
		assertEquals("UNAUTHENTICATED", response.jsonPath().getString("code"), described(response));
		assertNull(storedMaxAttempts(target.item()));
		assertTrue(notWaiting.isEmpty(), notWaiting.toString());
	}

	@Test
	@DisplayName("[items/R12-S8] A limit set racing a delete or an edit of the item loses nothing")
	void aLimitSetRacingADeleteOrAnEditLosesNothing() throws Exception {
		// given gap-fill items of teacher A, one for each run, each with a limited neighbour
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		TestClient client = loggedInAs("a@example.com");
		TestClient other = client.snapshot();
		Target deleted = target(teacher, 1);
		Target editedFirst = target(teacher, 2);
		Target limitedFirst = target(teacher, 3);
		Map<String, Object> edit = Map.of("version", 1, "payload", gapFillPayload(gap("kitten")));

		// when the delete and the PUT wait on the held part, then the edit and the PUT in each order
		Raced deleteFirst = race(deleted.part(),
				"the delete", () -> client.delete(deleted.itemPath()),
				"the PUT", () -> other.put(deleted.attempts(), NEW_LIMIT));
		Raced editFirst = race(editedFirst.part(),
				"the edit", () -> client.patch(editedFirst.itemPath(), edit),
				"the PUT", () -> other.put(editedFirst.attempts(), NEW_LIMIT));
		Raced limitFirst = race(limitedFirst.part(),
				"the PUT", () -> other.put(limitedFirst.attempts(), NEW_LIMIT),
				"the edit", () -> client.patch(limitedFirst.itemPath(), edit));

		// then the delete is 204 and the PUT after it 404
		List<Executable> checks = new ArrayList<>();
		checks.add(() -> assertStatus(deleteFirst.first(), 204));
		checks.add(() -> {
			assertStatus(deleteFirst.second(), 404);
			assertEquals("NOT_FOUND", deleteFirst.second().jsonPath().getString("code"));
		});
		checks.add(() -> assertEquals(1L, countItems(deleted.part())));
		// and in the other runs both are 200 and the stored item has the new limit and the new payload
		for (Raced raced : List.of(editFirst, limitFirst)) {
			checks.add(() -> assertStatus(raced.first(), 200));
			checks.add(() -> assertStatus(raced.second(), 200));
		}
		for (Target target : List.of(editedFirst, limitedFirst)) {
			checks.add(() -> assertEquals(4, storedMaxAttempts(target.item())));
			checks.add(() -> assertEquals(json(GapFillPayloads.json(gapFillPayload(gap("kitten")))),
					storedPayload(target.item())));
		}
		for (Target target : List.of(deleted, editedFirst, limitedFirst)) {
			checks.add(() -> assertEquals(7, storedMaxAttempts(target.neighbour())));
			checks.add(() -> assertEquals(1, readItem(target.neighbour()).version()));
		}
		for (Raced raced : List.of(deleteFirst, editFirst, limitFirst)) {
			checks.add(() -> assertTrue(raced.notWaiting().isEmpty(), raced.notWaiting().toString()));
		}
		assertAll(checks);
	}
}
