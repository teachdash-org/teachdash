package com.teachdash.answers.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.function.Supplier;

import javax.sql.DataSource;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.beans.factory.annotation.Autowired;

import io.restassured.response.Response;

import com.teachdash.answers.support.AnswersApiTest;
import com.teachdash.answers.support.HeldRace;
import com.teachdash.answers.support.HeldRace.Held;
import com.teachdash.answers.support.UnfinishedAnswers;
import com.teachdash.answers.support.UnfinishedAnswers.Row;
import com.teachdash.items.support.MoveRequests;
import com.teachdash.support.TestClient;

/** answers R25 and R16: a save racing another save, a submit and the teacher's writes. */
class UnfinishedAnswerRaceTest extends AnswersApiTest {

	/** The row of a teacher or of a student. */
	private static final String LOCK_USER = "select 1 from users where id = ? for update";

	@Autowired
	private DataSource dataSource;

	private UnfinishedAnswers unfinished() {
		return new UnfinishedAnswers(jdbc, clock);
	}

	private Held behind(String run, String lockingSelect, UUID id, Callable<Response> first, Callable<Response> second)
			throws Exception {
		return HeldRace.behind(dataSource, jdbc, run, lockingSelect, id, first, second);
	}

	private static Response save(TestClient client, Open open, UUID item, String value) {
		return client.put(UnfinishedAnswers.itemPath(open.course(), open.lesson(), item),
				"{\"answer\": [\"" + value + "\"]}");
	}

	private UUID gapItem(Open open, String title, int position) {
		return createGapFillItem(open.teacher(), open.part(), title, position, 1, gap("cat"));
	}

	private List<Row> rowsOf(UUID item) {
		return unfinished().all().stream().filter(row -> row.itemId().equals(item)).toList();
	}

	private static Executable status(Response response, int status) {
		return () -> assertEquals(status, response.statusCode(), response.asString());
	}

	private static Executable notFound(Response response) {
		return () -> assertNotFoundResponse(response);
	}

	private Executable oneRowHolding(UUID item, String... answers) {
		return () -> {
			List<Row> rows = rowsOf(item);
			assertEquals(1, rows.size(), "rows of " + item + ": " + rows);
			assertTrue(List.of(answers).stream().anyMatch(answer -> json(answer).equals(json(rows.get(0).answer()))),
					rows.toString());
		};
	}

	private Executable noRow(UUID item) {
		return () -> assertEquals(List.of(), rowsOf(item));
	}

	@Test
	@DisplayName("[answers/R25-S23] Two saves at once leave one row")
	void twoSavesAtOnceLeaveOneRow() throws Exception {
		// given an item with no unfinished row and one with a row, the test holding the student's row
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID empty = open.item();
		UUID filled = gapItem(open, "Dogs", 2);
		unfinished().insert(open.student(), filled, "[\"old\"]");
		TestClient anna = loggedInAs("anna@example.com");
		TestClient other = anna.snapshot();

		// when two saves of different values to each item wait and are released
		Held first = behind("no row", LOCK_USER, open.student(),
				() -> save(anna, open, empty, "ca"), () -> save(other, open, empty, "cat"));
		Held second = behind("a row", LOCK_USER, open.student(),
				() -> save(anna, open, filled, "do"), () -> save(other, open, filled, "dog"));

		// then both are 204, one row holds one of the two values, and no response is a 500
		assertAll(
				status(first.first(), 204),
				status(first.second(), 204),
				status(second.first(), 204),
				status(second.second(), 204),
				oneRowHolding(empty, "[\"ca\"]", "[\"cat\"]"),
				oneRowHolding(filled, "[\"do\"]", "[\"dog\"]"),
				first::assertQueued,
				second::assertQueued);
	}

	@Test
	@DisplayName("[answers/R25-S24] A save racing a submit of the same value ends with no row")
	void aSaveRacingASubmitOfTheSameValueEndsWithNoRow() throws Exception {
		// given gap-fill items with no limit, one for each order, the test holding the student's row
		Open open = openGapFill("Анна", "anna@example.com", gap("кот"));
		UUID submitFirst = open.item();
		UUID saveFirst = createGapFillItem(open.teacher(), open.part(), "Дом", 2, 1, gap("кот"));
		TestClient anna = loggedInAs("anna@example.com");
		TestClient other = anna.snapshot();

		// when a submit of ["кот"] and a save of ["кот"] are sent in each order and released
		Held submitted = behind("submit first", LOCK_USER, open.student(),
				() -> submit(anna, open.course(), open.lesson(), submitFirst, "кот"),
				() -> save(other, open, submitFirst, "кот"));
		Held saved = behind("save first", LOCK_USER, open.student(),
				() -> save(anna, open, saveFirst, "кот"),
				() -> submit(other, open.course(), open.lesson(), saveFirst, "кот"));

		// then both succeed in both orders, the answer is stored and counted once, no row remains and nothing is a 500
		assertAll(
				status(submitted.first(), 200),
				status(submitted.second(), 204),
				status(saved.first(), 204),
				status(saved.second(), 200),
				storedOnce(open.student(), submitFirst),
				storedOnce(open.student(), saveFirst),
				noRow(submitFirst),
				noRow(saveFirst),
				submitted::assertQueued,
				saved::assertQueued);
	}

	private Executable storedOnce(UUID student, UUID item) {
		return () -> {
			AnswerRow answer = readAnswer(student, item);
			assertNotNull(answer, "no answer of " + item);
			assertEquals(json("[\"кот\"]"), answerOf(answer));
			assertEquals("correct", answer.result());
			assertEquals(1, storedAttempts(student, item));
			assertEquals(json("{\"0\": {\"n\": 1, \"ok\": true}}"), readUnitState(student, item).unitAttempts());
		};
	}

	@Test
	@DisplayName("[answers/R25-S25] A save racing an item edit, delete or move ends in one order")
	void aSaveRacingAnItemEditDeleteOrMoveEndsInOneOrder() throws Exception {
		// given items of an open lesson, one for each pair and order, and the test holding the teacher row
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID savedThenEdited = open.item();
		UUID editedThenSaved = gapItem(open, "Two", 2);
		UUID savedThenDeleted = gapItem(open, "Three", 3);
		UUID deletedThenSaved = gapItem(open, "Four", 4);
		UUID savedThenMoved = gapItem(open, "Five", 5);
		UUID movedThenSaved = gapItem(open, "Six", 6);
		UUID targetLesson = createLesson(open.teacher(), open.course(), "Nouns", 2);
		UUID targetPart = createPart(open.teacher(), targetLesson, "New", 1);
		TestClient anna = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");
		String oldPayload = readItem(savedThenEdited).payload();

		// when a save and the teacher's payload edit, item delete or move are sent in each order and released
		Held saveEdit = behind("save, edit", LOCK_USER, open.teacher(),
				() -> save(anna, open, savedThenEdited, "cow"), () -> edit(teacher, open, savedThenEdited));
		Held editSave = behind("edit, save", LOCK_USER, open.teacher(),
				() -> edit(teacher, open, editedThenSaved), () -> save(anna, open, editedThenSaved, "cow"));
		Held saveDelete = behind("save, delete", LOCK_USER, open.teacher(),
				() -> save(anna, open, savedThenDeleted, "cow"),
				() -> delete(teacher, open, savedThenDeleted));
		Held deleteSave = behind("delete, save", LOCK_USER, open.teacher(),
				() -> delete(teacher, open, deletedThenSaved),
				() -> save(anna, open, deletedThenSaved, "cow"));
		Held saveMove = behind("save, move", LOCK_USER, open.teacher(),
				() -> save(anna, open, savedThenMoved, "cow"),
				() -> move(teacher, open, savedThenMoved, targetLesson, targetPart));
		Held moveSave = behind("move, save", LOCK_USER, open.teacher(),
				() -> move(teacher, open, movedThenSaved, targetLesson, targetPart),
				() -> save(anna, open, movedThenSaved, "cow"));

		// then with the save first it is 204 and the teacher's request succeeds, the row staying after the edit only,
		// with the teacher first the save is 204 after the edit, with the new payload, else 404, and nothing is a 500
		assertAll(
				status(saveEdit.first(), 204),
				status(saveEdit.second(), 200),
				rowOfPayload(savedThenEdited, 1, () -> oldPayload),
				status(editSave.first(), 200),
				status(editSave.second(), 204),
				rowOfPayload(editedThenSaved, 2, () -> readItem(editedThenSaved).payload()),
				status(saveDelete.first(), 204),
				status(saveDelete.second(), 204),
				noRow(savedThenDeleted),
				status(deleteSave.first(), 204),
				notFound(deleteSave.second()),
				noRow(deletedThenSaved),
				status(saveMove.first(), 204),
				status(saveMove.second(), 200),
				() -> assertEquals(targetPart, readItem(savedThenMoved).partId()),
				noRow(savedThenMoved),
				status(moveSave.first(), 200),
				notFound(moveSave.second()),
				() -> assertEquals(targetPart, readItem(movedThenSaved).partId()),
				noRow(movedThenSaved),
				saveEdit::assertQueued,
				editSave::assertQueued,
				saveDelete::assertQueued,
				deleteSave::assertQueued,
				saveMove::assertQueued,
				moveSave::assertQueued);
	}

	private static Response edit(TestClient teacher, Open open, UUID item) {
		return teacher.patch(itemUrl(open.course(), open.lesson(), open.part(), item),
				Map.of("version", 1, "payload", gapFillPayload(gap("dog"))));
	}

	private static Response delete(TestClient teacher, Open open, UUID item) {
		return teacher.delete(itemUrl(open.course(), open.lesson(), open.part(), item));
	}

	private static Response move(TestClient teacher, Open open, UUID item, UUID lesson, UUID part) {
		return teacher.post(MoveRequests.path(open.course(), open.lesson(), open.part(), item),
				MoveRequests.targetBody(open.course(), lesson, part, 1));
	}

	/** One row with the value "cow", saved at the given item version and payload. */
	private Executable rowOfPayload(UUID item, long version, Supplier<String> payload) {
		return () -> {
			List<Row> rows = rowsOf(item);
			assertEquals(1, rows.size(), "rows of " + item + ": " + rows);
			assertEquals(json("[\"cow\"]"), json(rows.get(0).answer()));
			assertEquals(version, rows.get(0).itemVersion());
			assertEquals(json(payload.get()), json(rows.get(0).itemPayload()));
		};
	}

	@Test
	@DisplayName("[answers/R25-S26] A save racing an unassign never gives a 500")
	void aSaveRacingAnUnassignNeverGivesA500() throws Exception {
		// given students assigned to a course with an open lesson, one for each order, a third with a row
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID boris = anotherOpenStudent(open, "Борис", "boris@example.com");
		UUID vera = anotherOpenStudent(open, "Вера", "vera@example.com");
		unfinished().insert(vera, open.item(), "[\"do\"]");
		Row kept = unfinished().row(vera, open.item());
		TestClient anna = loggedInAs("anna@example.com");
		TestClient borisClient = loggedInAs("boris@example.com");
		TestClient teacher = loggedInAs("a@example.com");
		String unassign = "/api/teacher/courses/" + open.course() + "/students/";

		// when a save and the unassign are sent in each order, the test holding the teacher row, and released
		Held saveFirst = behind("save, unassign", LOCK_USER, open.teacher(),
				() -> save(anna, open, open.item(), "cow"), () -> teacher.delete(unassign + open.student()));
		Held unassignFirst = behind("unassign, save", LOCK_USER, open.teacher(),
				() -> teacher.delete(unassign + boris), () -> save(borisClient, open, open.item(), "cow"));

		// then the unassign is 204, the save is 204 or the uniform 404, and no row of the student remains
		assertAll(
				status(saveFirst.first(), 204),
				status(saveFirst.second(), 204),
				status(unassignFirst.first(), 204),
				notFound(unassignFirst.second()),
				() -> assertNull(unfinished().row(open.student(), open.item())),
				() -> assertNull(unfinished().row(boris, open.item())),
				() -> assertEquals(kept, unfinished().row(vera, open.item())),
				saveFirst::assertQueued,
				unassignFirst::assertQueued);
	}

	@Test
	@DisplayName("[answers/R16-S12] A reset racing a save ends in one order")
	void aResetRacingASaveEndsInOneOrder() throws Exception {
		// given items of a student with an unfinished row, one for each order, the test holding the teacher row
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID resetLast = open.item();
		UUID saveLast = gapItem(open, "Dogs", 2);
		unfinished().insert(open.student(), resetLast, "[\"old\"]");
		unfinished().insert(open.student(), saveLast, "[\"old\"]");
		TestClient anna = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");

		// when the item reset and a save are sent in each order and released
		Held saveThenReset = behind("save, reset", LOCK_USER, open.teacher(),
				() -> save(anna, open, resetLast, "cow"),
				() -> teacher.delete(resetItemPath(open, open.lesson(), resetLast)));
		Held resetThenSave = behind("reset, save", LOCK_USER, open.teacher(),
				() -> teacher.delete(resetItemPath(open, open.lesson(), saveLast)),
				() -> save(anna, open, saveLast, "cow"));

		// then both are 204, with the reset last no row remains and with the save last the row holds the saved value
		assertAll(
				status(saveThenReset.first(), 204),
				status(saveThenReset.second(), 204),
				status(resetThenSave.first(), 204),
				status(resetThenSave.second(), 204),
				noRow(resetLast),
				oneRowHolding(saveLast, "[\"cow\"]"),
				saveThenReset::assertQueued,
				resetThenSave::assertQueued);
	}
}
