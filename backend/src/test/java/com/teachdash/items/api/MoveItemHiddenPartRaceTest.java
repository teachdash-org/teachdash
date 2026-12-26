package com.teachdash.items.api;

import static com.teachdash.items.support.MoveRequests.path;
import static com.teachdash.items.support.MoveRequests.targetBody;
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
import com.teachdash.homework.support.HomeworkApiTest;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** items R10: a move into a hidden part racing a homework call, behind the teacher's row held by the test. */
class MoveItemHiddenPartRaceTest extends HomeworkApiTest {

	private static final String LOCK_TEACHER = "select id from users where id = ? for update";

	@Autowired
	private DataSource dataSource;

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

	private UUID partOf(UUID item) {
		return jdbc.sql("select part_id from items where id = :id").param("id", item).query(UUID.class).single();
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

	@Test
	@DisplayName("[items/R10-S16] A move into a hidden part racing a homework create never leaves both")
	void aMoveIntoAHiddenPartRacingAHomeworkCreateNeverLeavesBoth() throws Exception {
		// given teacher A with a student, an open lesson with a visible and a hidden part and new homework to add to
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID student = assignedStudent(teacher, course, "Anna Smith", "anna@example.com");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		createAccess(course, student, lesson);
		UUID visible = createPart(teacher, lesson, "Hello", 1);
		UUID hidden = createPart(teacher, lesson, "Draft", 2);
		hidePart(hidden);
		List<UUID> item = new ArrayList<>();
		for (int i = 1; i <= 6; i++) {
			item.add(createGapFillItem(teacher, visible, "Item " + i, i, 1, gap("cat")));
		}
		UUID homeworkA = createHomework(teacher, course, student, item.get(4));
		UUID homeworkB = createHomework(teacher, course, student, item.get(5));
		TestClient client = loggedInAs("a@example.com");
		TestClient other = client.snapshot();

		// when the move and the homework call are sent in both orders behind the held teacher row
		Held moveThenCreate = HeldRace.behind(dataSource, jdbc, "create, move first", LOCK_TEACHER, teacher,
				() -> client.post(path(course, lesson, visible, item.get(0)),
						targetBody(course, lesson, hidden)),
				() -> other.post(homeworkPath(course, student), "{\"itemIds\": [\"" + item.get(0) + "\"]}"));
		Held createThenMove = HeldRace.behind(dataSource, jdbc, "create first", LOCK_TEACHER, teacher,
				() -> other.post(homeworkPath(course, student), "{\"itemIds\": [\"" + item.get(1) + "\"]}"),
				() -> client.post(path(course, lesson, visible, item.get(1)),
						targetBody(course, lesson, hidden)));
		Held moveThenAdd = HeldRace.behind(dataSource, jdbc, "add, move first", LOCK_TEACHER, teacher,
				() -> client.post(path(course, lesson, visible, item.get(2)),
						targetBody(course, lesson, hidden)),
				() -> other.put(homeworkItemPath(course, student, homeworkA, item.get(2))));
		Held addThenMove = HeldRace.behind(dataSource, jdbc, "add first", LOCK_TEACHER, teacher,
				() -> other.put(homeworkItemPath(course, student, homeworkB, item.get(3))),
				() -> client.post(path(course, lesson, visible, item.get(3)),
						targetBody(course, lesson, hidden)));

		// then with the move first it is 200 and the homework call 409 ITEM_TEACHER_ONLY
		List<Executable> checks = new ArrayList<>();
		for (Held held : List.of(moveThenCreate, moveThenAdd)) {
			checks.add(() -> assertStatus(held.run() + ", move", held.first(), 200));
			checks.add(() -> assertError(held.run() + ", homework", held.second(), 409, "ITEM_TEACHER_ONLY"));
		}
		for (int i : List.of(0, 2)) {
			checks.add(() -> assertEquals(hidden, partOf(item.get(i)), "move first: not moved"));
			checks.add(() -> assertFalse(inHomework(item.get(i)), "move first: stored a homework item"));
		}
		// and with the homework call first it succeeds and the move is 409 ITEM_IN_HOMEWORK
		checks.add(() -> assertStatus("create first", createThenMove.first(), 201));
		checks.add(() -> assertError("create first, move", createThenMove.second(), 409, "ITEM_IN_HOMEWORK"));
		checks.add(() -> assertStatus("add first", addThenMove.first(), 200));
		checks.add(() -> assertError("add first, move", addThenMove.second(), 409, "ITEM_IN_HOMEWORK"));
		for (int i : List.of(1, 3)) {
			checks.add(() -> assertEquals(visible, partOf(item.get(i)), "homework first: the item moved"));
			checks.add(() -> assertTrue(inHomework(item.get(i)), "homework first: no homework item"));
		}
		// and never an item of a hidden part in a homework not completed
		checks.add(() -> assertEquals(0, hiddenInOpenHomework()));
		for (Held held : List.of(moveThenCreate, createThenMove, moveThenAdd, addThenMove)) {
			checks.add(held::assertQueued);
		}
		assertAll(checks);
	}
}
