package com.teachdash.items.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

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

import javax.sql.DataSource;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.beans.factory.annotation.Autowired;

import io.restassured.response.Response;

import com.teachdash.answers.support.HeldLock;
import com.teachdash.homework.support.HomeworkApiTest;
import com.teachdash.support.TestClient;

/** items R8: the races of the flag, each started from the teacher's row held by the test. */
class TeacherOnlyItemRaceTest extends HomeworkApiTest {

	private static final String LOCK_TEACHER = "select id from users where id = ? for update";

	private static final long REQUEST_LIMIT_SECONDS = 30;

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

	private static String items(Object course, Object lesson, Object part) {
		return "/api/teacher/courses/" + course + "/lessons/" + lesson + "/parts/" + part + "/items";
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

	private boolean inHomework(UUID item) {
		return jdbc.sql("select count(*) from homework_items where item_id = :item")
				.param("item", item)
				.query(Long.class)
				.single() > 0;
	}

	private long hiddenInOpenHomework() {
		return jdbc.sql("""
				select count(*) from homework_items hi
				join homework h on h.id = hi.homework_id
				join items i on i.id = hi.item_id
				where i.teacher_only and h.status <> 'completed'
				""").query(Long.class).single();
	}

	@Test
	@DisplayName("[items/R8-S11] Hiding racing a homework create or an added item never leaves both")
	void hidingRacingAHomeworkCreateOrAnAddedItemNeverLeavesBoth() throws Exception {
		// given teacher A with a student, an open lesson and gap-fill items, and new homework to add to
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID student = assignedStudent(teacher, course, "Anna Smith", "anna@example.com");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		createAccess(course, student, lesson);
		UUID part = createPart(teacher, lesson, "Hello", 1);
		List<UUID> item = new ArrayList<>();
		for (int i = 1; i <= 6; i++) {
			item.add(createGapFillItem(teacher, part, "Item " + i, i, 1, gap("cat")));
		}
		UUID homeworkA = createHomework(teacher, course, student, item.get(4));
		UUID homeworkB = createHomework(teacher, course, student, item.get(5));
		TestClient client = loggedInAs("a@example.com");
		TestClient other = client.snapshot();

		// when the flag PUT and the homework call are sent in both orders behind the held teacher row
		Raced flagThenCreate = race(teacher,
				"the PUT", () -> client.put(items(course, lesson, part) + "/" + item.get(0) + "/teacher-only"),
				"the create", () -> other.post(homeworkPath(course, student),
						"{\"itemIds\": [\"" + item.get(0) + "\"]}"));
		Raced createThenFlag = race(teacher,
				"the create", () -> other.post(homeworkPath(course, student),
						"{\"itemIds\": [\"" + item.get(1) + "\"]}"),
				"the PUT", () -> client.put(items(course, lesson, part) + "/" + item.get(1) + "/teacher-only"));
		Raced flagThenAdd = race(teacher,
				"the PUT", () -> client.put(items(course, lesson, part) + "/" + item.get(2) + "/teacher-only"),
				"the add", () -> other.put(homeworkItemPath(course, student, homeworkA, item.get(2))));
		Raced addThenFlag = race(teacher,
				"the add", () -> other.put(homeworkItemPath(course, student, homeworkB, item.get(3))),
				"the PUT", () -> client.put(items(course, lesson, part) + "/" + item.get(3) + "/teacher-only"));

		// then with the flag first it is 200 and the homework call 409 ITEM_TEACHER_ONLY and stores no homework item
		List<Executable> checks = new ArrayList<>();
		checks.add(() -> assertStatus(flagThenCreate.first(), 200));
		checks.add(() -> assertError(flagThenCreate.second(), 409, "ITEM_TEACHER_ONLY"));
		checks.add(() -> assertFalse(inHomework(item.get(0))));
		checks.add(() -> assertStatus(flagThenAdd.first(), 200));
		checks.add(() -> assertError(flagThenAdd.second(), 409, "ITEM_TEACHER_ONLY"));
		checks.add(() -> assertFalse(inHomework(item.get(2))));
		// and with the homework call first it succeeds and the flag PUT is 409 ITEM_IN_HOMEWORK
		checks.add(() -> assertStatus(createThenFlag.first(), 201));
		checks.add(() -> assertError(createThenFlag.second(), 409, "ITEM_IN_HOMEWORK"));
		checks.add(() -> assertTrue(inHomework(item.get(1))));
		checks.add(() -> assertFalse(isHidden(item.get(1))));
		checks.add(() -> assertStatus(addThenFlag.first(), 200));
		checks.add(() -> assertError(addThenFlag.second(), 409, "ITEM_IN_HOMEWORK"));
		checks.add(() -> assertTrue(inHomework(item.get(3))));
		checks.add(() -> assertFalse(isHidden(item.get(3))));
		// and never a hidden item in a homework not completed and never a 500
		checks.add(() -> assertEquals(0, hiddenInOpenHomework()));
		for (Raced raced : List.of(flagThenCreate, createThenFlag, flagThenAdd, addThenFlag)) {
			checks.add(() -> assertTrue(raced.first().statusCode() != 500 && raced.second().statusCode() != 500));
			// and every request was seen queued behind the held row, so each order was really held
			checks.add(() -> assertTrue(raced.notWaiting().isEmpty(), raced.notWaiting().toString()));
		}
		assertAll(checks);
	}

	@Test
	@DisplayName("[items/R8-S12] A teacher deactivated while the call waits is refused")
	void aTeacherDeactivatedWhileTheCallWaitsIsRefused() throws Exception {
		// given the test holding teacher A's user row in its own transaction
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		UUID part = createPart(teacher, lesson, "Hello", 1);
		UUID item = createItem(teacher, part, "test-note", "{\"text\": \"One\"}", 1);
		TestClient client = loggedInAs("a@example.com");
		List<String> notWaiting = new ArrayList<>();
		Response response;

		try (HeldLock lock = new HeldLock(dataSource, LOCK_TEACHER, teacher)) {
			ExecutorService pool = Executors.newSingleThreadExecutor();
			try {
				// when teacher A sends the flag PUT, waits on that row, and is deactivated before the commit
				Future<Response> request = pool
						.submit(() -> client.put(items(course, lesson, part) + "/" + item + "/teacher-only"));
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

		// then the response is 401 UNAUTHENTICATED and the item is not hidden
		assertError(response, 401, "UNAUTHENTICATED");
		assertFalse(isHidden(item));
		assertTrue(notWaiting.isEmpty(), notWaiting.toString());
	}

	/** A fresh course, lesson, part and item of the teacher, and the path of the thing to delete. */
	private record Target(
			UUID item,
			String flag,
			String delete) {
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
		return new Target(item, itemPath + "/teacher-only", delete);
	}

	@Test
	@DisplayName("[items/R8-S13] Hiding racing a delete is 200 or 404")
	void hidingRacingADeleteIsFoundOrNotFound() throws Exception {
		// given an item of teacher A, in separate runs for deleting the item, its part, its lesson and its course
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		TestClient client = loggedInAs("a@example.com");
		TestClient other = client.snapshot();
		List<Executable> checks = new ArrayList<>();
		int number = 0;

		// when the delete and then the flag PUT are sent while the test holds the teacher row, and in another run the PUT goes first
		for (String kind : List.of("item", "part", "lesson", "course")) {
			Target deletedFirst = target(teacher, kind, ++number);
			Raced deleteFirst = race(teacher,
					"the delete of the " + kind, () -> client.delete(deletedFirst.delete()),
					"the PUT", () -> other.put(deletedFirst.flag()));
			Target hiddenFirst = target(teacher, kind, ++number);
			Raced putFirst = race(teacher,
					"the PUT", () -> other.put(hiddenFirst.flag()),
					"the delete of the " + kind, () -> client.delete(hiddenFirst.delete()));

			// then with the delete first the PUT is 404 NOT_FOUND
			checks.add(() -> assertStatus(deleteFirst.first(), 204));
			checks.add(() -> assertError(deleteFirst.second(), 404, "NOT_FOUND"));
			// and with the PUT first it is 200 and the delete succeeds
			checks.add(() -> assertStatus(putFirst.first(), 200));
			checks.add(() -> assertEquals(true, putFirst.first().jsonPath().get("teacherOnly"),
					described(putFirst.first())));
			checks.add(() -> assertStatus(putFirst.second(), 204));
			checks.add(() -> assertEquals(0L, jdbc.sql("select count(*) from items where id in (:a, :b)")
					.param("a", deletedFirst.item())
					.param("b", hiddenFirst.item())
					.query(Long.class)
					.single()));
			// and never a 500, and each order was really held
			for (Raced raced : List.of(deleteFirst, putFirst)) {
				checks.add(() -> assertTrue(raced.first().statusCode() != 500 && raced.second().statusCode() != 500));
				checks.add(() -> assertTrue(raced.notWaiting().isEmpty(), raced.notWaiting().toString()));
			}
		}
		assertAll(checks);
	}
}
