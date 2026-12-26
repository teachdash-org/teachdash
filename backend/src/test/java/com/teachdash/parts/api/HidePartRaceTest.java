package com.teachdash.parts.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import javax.sql.DataSource;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.beans.factory.annotation.Autowired;

import com.teachdash.answers.support.HeldRace;
import com.teachdash.answers.support.HeldRace.Held;
import com.teachdash.answers.support.HeldRace.Single;
import com.teachdash.homework.support.HomeworkApiTest;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** parts R6 and R7: the races of hide and show-all, each started from the teacher's row held by the test. */
class HidePartRaceTest extends HomeworkApiTest {

	private static final String LOCK_TEACHER = "select id from users where id = ? for update";

	@Autowired
	private DataSource dataSource;

	private static String coursePath(UUID course) {
		return "/api/teacher/courses/" + course;
	}

	private static String lessonPath(UUID course, UUID lesson) {
		return coursePath(course) + "/lessons/" + lesson;
	}

	private static String partPath(UUID course, UUID lesson, UUID part) {
		return lessonPath(course, lesson) + "/parts/" + part;
	}

	private static String hiddenPath(UUID course, UUID lesson, UUID part) {
		return partPath(course, lesson, part) + "/hidden";
	}

	private static void assertStatus(String run, Response response, int status) {
		assertEquals(status, response.statusCode(), run + ": " + response.asString());
	}

	private static void assertError(String run, Response response, int status, String code) {
		assertStatus(run, response, status);
		assertEquals(code, response.jsonPath().getString("code"), run + ": " + response.asString());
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
				join parts p on p.id = i.part_id
				where p.hidden and h.status <> 'completed'
				""").query(Long.class).single();
	}

	private long countOf(String table, UUID id) {
		return jdbc.sql("select count(*) from " + table + " where id = :id")
				.param("id", id)
				.query(Long.class)
				.single();
	}

	@Test
	@DisplayName("[parts/R6-S8] Hiding racing a homework create or an added item never leaves both")
	void hidingRacingAHomeworkCreateOrAnAddedItemNeverLeavesBoth() throws Exception {
		// given teacher A with a student, an open lesson with a part for each run and new homework to add to
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID student = assignedStudent(teacher, course, "Anna Smith", "anna@example.com");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		createAccess(course, student, lesson);
		List<UUID> part = new ArrayList<>();
		List<UUID> item = new ArrayList<>();
		for (int i = 1; i <= 6; i++) {
			part.add(createPart(teacher, lesson, "Part " + i, i));
			item.add(createGapFillItem(teacher, part.get(i - 1), "Item " + i, 1, 1, gap("cat")));
		}
		UUID homeworkA = createHomework(teacher, course, student, item.get(4));
		UUID homeworkB = createHomework(teacher, course, student, item.get(5));
		TestClient client = loggedInAs("a@example.com");
		TestClient other = client.snapshot();

		// when the hide PUT and the homework call are sent in both orders behind the held teacher row
		Held hideThenCreate = HeldRace.behind(dataSource, jdbc, "create, hide first", LOCK_TEACHER, teacher,
				() -> client.put(hiddenPath(course, lesson, part.get(0))),
				() -> other.post(homeworkPath(course, student), "{\"itemIds\": [\"" + item.get(0) + "\"]}"));
		Held createThenHide = HeldRace.behind(dataSource, jdbc, "create first", LOCK_TEACHER, teacher,
				() -> other.post(homeworkPath(course, student), "{\"itemIds\": [\"" + item.get(1) + "\"]}"),
				() -> client.put(hiddenPath(course, lesson, part.get(1))));
		Held hideThenAdd = HeldRace.behind(dataSource, jdbc, "add, hide first", LOCK_TEACHER, teacher,
				() -> client.put(hiddenPath(course, lesson, part.get(2))),
				() -> other.put(homeworkItemPath(course, student, homeworkA, item.get(2))));
		Held addThenHide = HeldRace.behind(dataSource, jdbc, "add first", LOCK_TEACHER, teacher,
				() -> other.put(homeworkItemPath(course, student, homeworkB, item.get(3))),
				() -> client.put(hiddenPath(course, lesson, part.get(3))));

		// then with the hide first it is 200 and the homework call 409 ITEM_TEACHER_ONLY and stores no homework item
		List<Executable> checks = new ArrayList<>();
		for (Held held : List.of(hideThenCreate, hideThenAdd)) {
			checks.add(() -> assertStatus(held.run(), held.first(), 200));
			checks.add(() -> assertError(held.run(), held.second(), 409, "ITEM_TEACHER_ONLY"));
		}
		checks.add(() -> assertFalse(inHomework(item.get(0)), "create, hide first: stored a homework item"));
		checks.add(() -> assertTrue(isPartHidden(part.get(0)), "create, hide first: not hidden"));
		checks.add(() -> assertFalse(inHomework(item.get(2)), "add, hide first: stored a homework item"));
		checks.add(() -> assertTrue(isPartHidden(part.get(2)), "add, hide first: not hidden"));
		// and with the homework call first it succeeds and the PUT is 409 ITEM_IN_HOMEWORK
		checks.add(() -> assertStatus("create first", createThenHide.first(), 201));
		checks.add(() -> assertError("create first", createThenHide.second(), 409, "ITEM_IN_HOMEWORK"));
		checks.add(() -> assertTrue(inHomework(item.get(1)), "create first: no homework item"));
		checks.add(() -> assertFalse(isPartHidden(part.get(1)), "create first: hidden"));
		checks.add(() -> assertStatus("add first", addThenHide.first(), 200));
		checks.add(() -> assertError("add first", addThenHide.second(), 409, "ITEM_IN_HOMEWORK"));
		checks.add(() -> assertTrue(inHomework(item.get(3)), "add first: no homework item"));
		checks.add(() -> assertFalse(isPartHidden(part.get(3)), "add first: hidden"));
		// and never an item of a hidden part in a homework not completed and never a 500
		checks.add(() -> assertEquals(0, hiddenInOpenHomework()));
		for (Held held : List.of(hideThenCreate, createThenHide, hideThenAdd, addThenHide)) {
			checks.add(held::assertQueued);
		}
		assertAll(checks);
	}

	/** A fresh course, lesson and part of the teacher, and the path of the thing to delete. */
	private record Target(
			UUID part,
			String hidden,
			String delete) {
	}

	private Target target(UUID teacher, String kind, int number) {
		UUID course = createCourse(teacher, "Course " + number, "en", "en");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		UUID part = createPart(teacher, lesson, "Hello", 1);
		createItem(teacher, part, "test-note", "{\"text\": \"One\"}", 1);
		String delete = switch (kind) {
			case "part" -> partPath(course, lesson, part);
			case "lesson" -> lessonPath(course, lesson);
			default -> coursePath(course);
		};
		return new Target(part, hiddenPath(course, lesson, part), delete);
	}

	@Test
	@DisplayName("[parts/R6-S9] Hiding racing a delete is 200 or 404")
	void hidingRacingADeleteIsFoundOrNotFound() throws Exception {
		// given a part of teacher A, in separate runs for deleting the part, its lesson and its course
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		TestClient client = loggedInAs("a@example.com");
		TestClient other = client.snapshot();
		List<Executable> checks = new ArrayList<>();
		int number = 0;

		// when the delete and the hide PUT are sent in both orders behind the held teacher row
		for (String kind : List.of("part", "lesson", "course")) {
			Target deletedFirst = target(teacher, kind, ++number);
			Held deleteFirst = HeldRace.behind(dataSource, jdbc, kind + " delete first", LOCK_TEACHER, teacher,
					() -> client.delete(deletedFirst.delete()), () -> other.put(deletedFirst.hidden()));
			Target hiddenFirst = target(teacher, kind, ++number);
			Held putFirst = HeldRace.behind(dataSource, jdbc, kind + " PUT first", LOCK_TEACHER, teacher,
					() -> other.put(hiddenFirst.hidden()), () -> client.delete(hiddenFirst.delete()));

			// then with the delete first the PUT is 404 NOT_FOUND
			checks.add(() -> assertStatus(deleteFirst.run(), deleteFirst.first(), 204));
			checks.add(() -> assertError(deleteFirst.run(), deleteFirst.second(), 404, "NOT_FOUND"));
			checks.add(() -> assertEquals(0, countOf("parts", deletedFirst.part()), deleteFirst.run()));
			// and with the PUT first it is 200 and the delete succeeds
			checks.add(() -> assertStatus(putFirst.run(), putFirst.first(), 200));
			checks.add(() -> assertEquals(true, putFirst.first().jsonPath().get("hidden"),
					putFirst.run() + ": " + putFirst.first().asString()));
			checks.add(() -> assertStatus(putFirst.run(), putFirst.second(), 204));
			checks.add(() -> assertEquals(0, countOf("parts", hiddenFirst.part()), putFirst.run()));
			// and never a 500, and each order was really held
			checks.add(deleteFirst::assertQueued);
			checks.add(putFirst::assertQueued);
		}
		assertAll(checks);
	}

	@Test
	@DisplayName("[parts/R6-S10] A teacher deactivated while the call waits is refused")
	void aTeacherDeactivatedWhileTheCallWaitsIsRefused() throws Exception {
		// given the test holding teacher A's user row in its own transaction
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		UUID part = createPart(teacher, lesson, "Hello", 1);
		TestClient client = loggedInAs("a@example.com");

		// when teacher A sends the hide PUT, waits on that row, and is deactivated before the commit
		Single single = HeldRace.commitWhileWaiting(dataSource, jdbc, "the hide PUT", LOCK_TEACHER, teacher,
				() -> client.put(hiddenPath(course, lesson, part)),
				lock -> lock.execute("update users set active = false where id = ?", teacher));

		// then the response is 401 UNAUTHENTICATED and the part is not hidden
		assertAll(
				() -> assertError("deactivated", single.response(), 401, "UNAUTHENTICATED"),
				() -> assertFalse(isPartHidden(part)),
				() -> assertTrue(single.notWaiting().isEmpty(), single.notWaiting().toString()));
	}

	@Test
	@DisplayName("[parts/R7-S6] Show-all racing a lesson delete or a deactivation")
	void showAllRacingALessonDeleteOrADeactivation() throws Exception {
		// given lessons of teacher A with a hidden part
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		List<UUID> lesson = new ArrayList<>();
		List<UUID> part = new ArrayList<>();
		for (int i = 1; i <= 3; i++) {
			lesson.add(createLesson(teacher, course, "Lesson " + i, i));
			part.add(createPart(teacher, lesson.get(i - 1), "Hidden", 1));
			hidePart(part.get(i - 1));
		}
		TestClient client = loggedInAs("a@example.com");
		TestClient other = client.snapshot();

		// when the lesson delete and show-all are sent in both orders behind the held teacher row
		Held deleteFirst = HeldRace.behind(dataSource, jdbc, "delete first", LOCK_TEACHER, teacher,
				() -> client.delete(lessonPath(course, lesson.get(0))),
				() -> other.post(lessonPath(course, lesson.get(0)) + "/parts/show-all"));
		Held showFirst = HeldRace.behind(dataSource, jdbc, "show-all first", LOCK_TEACHER, teacher,
				() -> other.post(lessonPath(course, lesson.get(1)) + "/parts/show-all"),
				() -> client.delete(lessonPath(course, lesson.get(1))));
		// and in another run show-all waits and teacher A is deactivated before the commit
		Single deactivated = HeldRace.commitWhileWaiting(dataSource, jdbc, "show-all", LOCK_TEACHER, teacher,
				() -> client.post(lessonPath(course, lesson.get(2)) + "/parts/show-all"),
				lock -> lock.execute("update users set active = false where id = ?", teacher));

		// then delete first is 404, show-all first is 200 and the delete succeeds, after the deactivation 401
		assertAll(
				() -> assertStatus("delete first", deleteFirst.first(), 204),
				() -> assertError("delete first", deleteFirst.second(), 404, "NOT_FOUND"),
				() -> assertEquals(0, countOf("lessons", lesson.get(0)), "delete first"),
				() -> assertStatus("show-all first", showFirst.first(), 200),
				() -> assertEquals(List.of(false), showFirst.first().jsonPath().getList("hidden"),
						"show-all first: " + showFirst.first().asString()),
				() -> assertStatus("show-all first", showFirst.second(), 204),
				() -> assertEquals(0, countOf("lessons", lesson.get(1)), "show-all first"),
				() -> assertError("deactivated", deactivated.response(), 401, "UNAUTHENTICATED"),
				() -> assertTrue(isPartHidden(part.get(2)), "deactivated: the part was shown"),
				() -> assertTrue(deactivated.notWaiting().isEmpty(), deactivated.notWaiting().toString()),
				deleteFirst::assertQueued,
				showFirst::assertQueued);
	}
}
