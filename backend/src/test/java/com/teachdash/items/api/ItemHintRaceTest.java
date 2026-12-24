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

import com.teachdash.answers.support.HeldLock;
import com.teachdash.homework.support.HomeworkApiTest;
import com.teachdash.support.TestClient;

/** items R13: the races of the hint, each started from the teacher's row held by the test. */
class ItemHintRaceTest extends HomeworkApiTest {

	private static final String LOCK_TEACHER = "select id from users where id = ? for update";

	private static final long REQUEST_LIMIT_SECONDS = 30;

	private static final String NEW_HINT = "{\"text\": \"New hint\"}";

	@Autowired
	private DataSource dataSource;

	/** The responses of two requests sent in order behind the held row, and those not seen waiting there. */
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

	private void awaitWaiting(HeldLock lock, Set<Integer> waiting, String name, Future<Response> request,
			List<String> notWaiting) {
		try {
			lock.awaitNewWaiter(jdbc, waiting, name, request);
		}
		catch (AssertionError e) {
			notWaiting.add(e.getMessage());
		}
	}

	private static String described(Response response) {
		return response.statusCode() + " " + response.asString();
	}

	private static void assertStatus(Response response, int status) {
		assertEquals(status, response.statusCode(), described(response));
	}

	private static void assertError(Response response, int status, String code) {
		assertStatus(response, status);
		assertEquals(code, response.jsonPath().getString("code"), described(response));
	}

	/** A fresh course, lesson, part and item of the teacher, and the paths of the requests. */
	private record Target(
			UUID item,
			String itemPath,
			String delete) {

		String hint() {
			return itemPath + "/hint";
		}
	}

	private Target target(UUID teacher, String kind, int number) {
		UUID course = createCourse(teacher, "Course " + number, "en", "en");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		UUID part = createPart(teacher, lesson, "Hello", 1);
		UUID item = createItem(teacher, part, "test-note", "{\"text\": \"One\"}", 1);
		String coursePath = "/api/teacher/courses/" + course;
		String lessonPath = coursePath + "/lessons/" + lesson;
		String partPath = lessonPath + "/parts/" + part;
		String itemPath = partPath + "/items/" + item;
		String delete = switch (kind) {
			case "item" -> itemPath;
			case "part" -> partPath;
			case "lesson" -> lessonPath;
			default -> coursePath;
		};
		return new Target(item, itemPath, delete);
	}

	@Test
	@DisplayName("[items/R13-S12] A teacher deactivated while the call waits is refused")
	void aTeacherDeactivatedWhileTheCallWaitsIsRefused() throws Exception {
		// given an item of teacher A without a hint, and the test holding teacher A's user row
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		Target target = target(teacher, "item", 1);
		TestClient client = loggedInAs("a@example.com");
		List<String> notWaiting = new ArrayList<>();
		Response response;

		try (HeldLock lock = new HeldLock(dataSource, LOCK_TEACHER, teacher)) {
			ExecutorService pool = Executors.newSingleThreadExecutor();
			try {
				// when teacher A sends the hint PUT, waits on that row, and is deactivated before the commit
				Future<Response> request = pool.submit(() -> client.put(target.hint(), NEW_HINT));
				awaitWaiting(lock, new HashSet<>(), "the PUT", request, notWaiting);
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

		// then the response is 401 UNAUTHENTICATED and the item has no hint
		assertError(response, 401, "UNAUTHENTICATED");
		assertNull(storedHint(target.item()));
		assertTrue(notWaiting.isEmpty(), notWaiting.toString());
	}

	private static void checkHeld(List<Executable> checks, Raced raced) {
		checks.add(() -> assertTrue(raced.first().statusCode() < 500 && raced.second().statusCode() < 500,
				described(raced.first()) + " / " + described(raced.second())));
		checks.add(() -> assertTrue(raced.notWaiting().isEmpty(), raced.notWaiting().toString()));
	}

	@Test
	@DisplayName("[items/R13-S13] Setting a hint racing a delete or an edit of the item")
	void settingAHintRacingADeleteOrAnEdit() throws Exception {
		// given items of teacher A, one for each run, each in its own course
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		TestClient client = loggedInAs("a@example.com");
		TestClient other = client.snapshot();
		List<Executable> checks = new ArrayList<>();
		int number = 0;

		// when the delete and the hint PUT are sent in both orders behind the held teacher row
		for (String kind : List.of("item", "part", "lesson", "course")) {
			Target deletedFirst = target(teacher, kind, ++number);
			Raced deleteFirst = race(teacher,
					"the delete of the " + kind, () -> client.delete(deletedFirst.delete()),
					"the PUT", () -> other.put(deletedFirst.hint(), NEW_HINT));
			Target setFirst = target(teacher, kind, ++number);
			Raced putFirst = race(teacher,
					"the PUT", () -> other.put(setFirst.hint(), NEW_HINT),
					"the delete of the " + kind, () -> client.delete(setFirst.delete()));

			// then with the delete first it succeeds and the PUT is 404 NOT_FOUND
			checks.add(() -> assertStatus(deleteFirst.first(), 204));
			checks.add(() -> assertError(deleteFirst.second(), 404, "NOT_FOUND"));
			// and with the PUT first it is 200 and the delete succeeds
			checks.add(() -> assertStatus(putFirst.first(), 200));
			checks.add(() -> assertEquals("New hint", putFirst.first().jsonPath().getString("hint"),
					described(putFirst.first())));
			checks.add(() -> assertStatus(putFirst.second(), 204));
			checks.add(() -> assertEquals(0L, jdbc.sql("select count(*) from items where id in (:a, :b)")
					.param("a", deletedFirst.item())
					.param("b", setFirst.item())
					.query(Long.class)
					.single()));
			checkHeld(checks, deleteFirst);
			checkHeld(checks, putFirst);
		}

		// and the hint PUT and an edit of the item in both orders
		Map<String, Object> edit = Map.of("version", 1, "payload", Map.of("text", "Two"));
		Target editedFirst = target(teacher, "item", ++number);
		Raced editFirst = race(teacher,
				"the edit", () -> client.patch(editedFirst.itemPath(), edit),
				"the PUT", () -> other.put(editedFirst.hint(), NEW_HINT));
		Target hintedFirst = target(teacher, "item", ++number);
		Raced hintFirst = race(teacher,
				"the PUT", () -> other.put(hintedFirst.hint(), NEW_HINT),
				"the edit", () -> client.patch(hintedFirst.itemPath(), edit));

		// then both calls are 200 and the stored item has the new payload, the new hint and version 2
		for (Raced raced : List.of(editFirst, hintFirst)) {
			checks.add(() -> assertStatus(raced.first(), 200));
			checks.add(() -> assertStatus(raced.second(), 200));
			checkHeld(checks, raced);
		}
		for (Target target : List.of(editedFirst, hintedFirst)) {
			checks.add(() -> assertEquals("New hint", storedHint(target.item())));
			checks.add(() -> assertEquals(2, readItem(target.item()).version()));
			checks.add(() -> assertEquals("Two", jdbc.sql("select payload->>'text' from items where id = :id")
					.param("id", target.item())
					.query(String.class)
					.single()));
		}
		assertAll(checks);
	}
}
