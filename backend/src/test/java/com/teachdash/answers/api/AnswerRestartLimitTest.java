package com.teachdash.answers.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

import com.teachdash.homework.support.StudentHomeworkApiTest;
import com.teachdash.support.TestClient;

/** answers R23: what a student restart does with a limited stored answer. */
class AnswerRestartLimitTest extends StudentHomeworkApiTest {

	private static Executable status(Response response, int status) {
		return () -> assertEquals(status, response.statusCode(), response.asString());
	}

	private static Executable refused(Response response, int status, String code) {
		return () -> {
			assertEquals(status, response.statusCode(), response.asString());
			JsonNode body = tree(response);
			assertEquals(code, body.get("code").asString(), response.asString());
			assertFalse(body.has("errors"), response.asString());
		};
	}

	@Test
	@DisplayName("[answers/R23-S2] A limited item with no stored answer is restarted with 204")
	void aLimitedItemWithNoStoredAnswerIsRestartedWith204() {
		// given a student with an open lesson holding a limited item with no answer, and a second student with an answer to it
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		setMaxAttempts(open.item(), 3);
		UUID boris = anotherOpenStudent(open, "Борис", "boris@example.com");
		used(boris, open.item(), 2);
		TestClient student = loggedInAs("anna@example.com");
		List<String> rows = wholeAnswerRows();

		// when the first student sends the item DELETE twice
		Response first = student.delete(answerPath(open.course(), open.lesson(), open.item()));
		Response second = student.delete(answerPath(open.course(), open.lesson(), open.item()));

		// then both are 204, the first student has no row and the second student's row is unchanged
		assertAll(
				status(first, 204),
				status(second, 204),
				() -> assertNull(readAnswer(open.student(), open.item())),
				() -> assertEquals(rows, wholeAnswerRows()));
	}

	@Test
	@DisplayName("[answers/R23-S3] After the teacher removes the limit the restart works and the count starts again")
	void afterTheTeacherRemovesTheLimitTheRestartWorks() {
		// given a wrong answer with 2 attempts to an item with a limit of 3
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		setMaxAttempts(open.item(), 3);
		used(open.student(), open.item(), 2);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient student = loggedInAs("anna@example.com");

		// when teacher A removes the limit, the student sends the item DELETE and submits
		Response removed = teacher.delete(attemptsPath(open, open.item()));
		Response restarted = student.delete(answerPath(open.course(), open.lesson(), open.item()));
		Response submitted = submit(student, open.course(), open.lesson(), open.item(), "cow");

		// then the delete is 204 and the submit is 200 as the first attempt
		assertAll(
				status(removed, 200),
				status(restarted, 204),
				status(submitted, 200),
				() -> assertEquals(1, storedAttempts(open.student(), open.item())));
	}

	@Test
	@DisplayName("[answers/R23-S4] The other refusals come first, and a redo item is refused too")
	void theOtherRefusalsComeFirstAndARedoItemIsRefused() {
		// given used-up and unused answers to limited items: on review, then teacher-only, in a lesson then closed, redo in returned
		Open open = openGapFill("Анна", "anna@example.com", gap("кот"));
		UUID reviewed = createGapFillItem(open.teacher(), open.part(), "Reviewed", 2, 1, gap("cat"));
		UUID hidden = createGapFillItem(open.teacher(), open.part(), "Hidden", 3, 1, gap("cat"));
		UUID redo = createGapFillItem(open.teacher(), open.part(), "Ещё раз", 4, 1, gap("дом"));
		Placed closed = openLesson(open, "Shut", 2);
		for (UUID item : List.of(reviewed, hidden, redo, closed.item())) {
			setMaxAttempts(item, 3);
			used(open.student(), item, 1);
		}
		homeworkOf(open.teacher(), open.course(), open.student(), "on review", reviewed);
		hideItem(hidden);
		closeLesson(open.course(), open.student(), closed.lesson());
		UUID returned = homeworkOf(open.teacher(), open.course(), open.student(), "returned", redo);
		setItemState(returned, redo, "redo");
		TestClient student = loggedInAs("anna@example.com");
		List<String> rows = wholeAnswerRows();

		// when the student sends the item DELETE for each
		Response locked = student.delete(answerPath(open.course(), open.lesson(), reviewed));
		Response teacherOnly = student.delete(answerPath(open.course(), open.lesson(), hidden));
		Response shut = student.delete(answerPath(open.course(), closed.lesson(), closed.item()));
		Response again = student.delete(answerPath(open.course(), open.lesson(), redo));

		// then each refusal is the one that comes first, and every row is unchanged
		assertAll(
				refused(locked, 409, "HOMEWORK_LOCKED"),
				refused(teacherOnly, 404, "NOT_FOUND"),
				refused(shut, 404, "NOT_FOUND"),
				refused(again, 409, "RESTART_NOT_ALLOWED"),
				() -> assertEquals(rows, wholeAnswerRows()));
	}

	@Test
	@DisplayName("[answers/R23-S6] The teacher reset removes limited answers and the count starts at 1")
	void theTeacherResetRemovesLimitedAnswers() {
		// given used-up wrong answers to two items with a limit of 1 in two lessons
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		Placed second = openLesson(open, "Второй урок", 2);
		for (UUID item : List.of(open.item(), second.item())) {
			setMaxAttempts(item, 1);
			used(open.student(), item, 1);
		}
		TestClient teacher = loggedInAs("a@example.com");
		TestClient student = loggedInAs("anna@example.com");

		// when teacher A resets the first item and the lesson of the second, and the student submits to each
		List<Response> resets = List.of(
				teacher.delete(resetItemPath(open, open.lesson(), open.item())),
				teacher.delete(resetLessonPath(open, second.lesson())));
		List<Response> submits = List.of(
				submit(student, open.course(), open.lesson(), open.item(), "cow"),
				submit(student, open.course(), second.lesson(), second.item(), "cow"));

		// then both resets are 204 and both submits are 200 as the first attempt
		List<Executable> checks = new ArrayList<>();
		resets.forEach(response -> checks.add(status(response, 204)));
		submits.forEach(response -> checks.add(status(response, 200)));
		checks.add(() -> assertEquals(1, storedAttempts(open.student(), open.item())));
		checks.add(() -> assertEquals(1, storedAttempts(open.student(), second.item())));
		assertAll(checks);
	}
}
