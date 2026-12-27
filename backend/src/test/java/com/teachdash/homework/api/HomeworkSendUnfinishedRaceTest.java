package com.teachdash.homework.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;

import javax.sql.DataSource;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.beans.factory.annotation.Autowired;

import io.restassured.response.Response;

import com.teachdash.answers.support.HeldRace;
import com.teachdash.answers.support.HeldRace.Held;
import com.teachdash.answers.support.UnfinishedAnswers;
import com.teachdash.answers.support.UnfinishedAnswers.Row;
import com.teachdash.homework.support.StudentHomeworkApiTest;
import com.teachdash.support.TestClient;

/** homework R10: the send racing a save, a submit, a restart and an item edit. */
class HomeworkSendUnfinishedRaceTest extends StudentHomeworkApiTest {

	private static final String LOCK_TEACHER = "select 1 from users where id = ? for update";

	@Autowired
	private DataSource dataSource;

	/** An item with a stored wrong answer ["dog"] of one attempt, a row ["cow"] and its own new homework. */
	private record Case(
			Placed placed,
			UUID homework) {
	}

	private UnfinishedAnswers unfinished() {
		return new UnfinishedAnswers(jdbc, clock);
	}

	private Case sendCase(Open open, int number) {
		Placed placed = number == 1
				? new Placed(open.lesson(), open.part(), open.item())
				: openLesson(open, "Lesson " + number, number);
		usedUnit(open.student(), placed.item(), 1);
		unfinished().insert(open.student(), placed.item(), "[\"cow\"]");
		return new Case(placed, homeworkOf(open.teacher(), open.course(), open.student(), "new", placed.item()));
	}

	private Held behind(Open open, String run, Callable<Response> first, Callable<Response> second) throws Exception {
		return HeldRace.behind(dataSource, jdbc, run, LOCK_TEACHER, open.teacher(), first, second);
	}

	private static Executable status(Response response, int status) {
		return () -> assertEquals(status, response.statusCode(), response.asString());
	}

	private static Executable locked(Response response) {
		return () -> assertLocked(response);
	}

	private Executable noRow(Open open, Case run) {
		return () -> assertNull(unfinished().row(open.student(), run.placed().item()));
	}

	/** The answer holds the value, counted as the second attempt. */
	private Executable secondAttempt(Open open, Case run, String value, String result) {
		return () -> {
			AnswerRow answer = readAnswer(open.student(), run.placed().item());
			assertNotNull(answer, "no answer");
			assertEquals(json("[\"" + value + "\"]"), answerOf(answer));
			assertEquals(result, answer.result());
			assertEquals(2, storedAttempts(open.student(), run.placed().item()));
		};
	}

	private Executable noAnswer(Open open, Case run) {
		return () -> assertNull(readAnswer(open.student(), run.placed().item()));
	}

	private Executable onReview(Case run) {
		return () -> assertEquals("on review", readHomework(run.homework()).status());
	}

	@Test
	@DisplayName("[homework/R10-S12] A send racing a save, a submit or a restart ends in one order")
	void aSendRacingASaveASubmitOrARestartEndsInOneOrder() throws Exception {
		// given new homeworks each with one item with an unfinished row, the test holding the teacher row
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		Case saveFirst = sendCase(open, 1);
		Case saveLast = sendCase(open, 2);
		Case submitFirst = sendCase(open, 3);
		Case submitLast = sendCase(open, 4);
		Case restartFirst = sendCase(open, 5);
		Case restartLast = sendCase(open, 6);
		Case lessonFirst = sendCase(open, 7);
		Case lessonLast = sendCase(open, 8);
		TestClient anna = loggedInAs("anna@example.com");
		TestClient other = anna.snapshot();

		// when the send and a save, a submit, an item restart and a lesson restart are sent in each order and released
		Held saveSend = behind(open, "save, send", () -> save(anna, open, saveFirst), () -> send(other, saveFirst));
		Held sendSave = behind(open, "send, save", () -> send(anna, saveLast), () -> save(other, open, saveLast));
		Held submitSend = behind(open, "submit, send", () -> submit(anna, open, submitFirst),
				() -> send(other, submitFirst));
		Held sendSubmit = behind(open, "send, submit", () -> send(anna, submitLast),
				() -> submit(other, open, submitLast));
		Held restartSend = behind(open, "restart, send", () -> restart(anna, open, restartFirst),
				() -> send(other, restartFirst));
		Held sendRestart = behind(open, "send, restart", () -> send(anna, restartLast),
				() -> restart(other, open, restartLast));
		Held lessonSend = behind(open, "lesson restart, send", () -> restartLesson(anna, open, lessonFirst),
				() -> send(other, lessonFirst));
		Held sendLesson = behind(open, "send, lesson restart", () -> send(anna, lessonLast),
				() -> restartLesson(other, open, lessonLast));

		// then with the other first it is applied and the send submits what is then unfinished
		Executable otherFirst = () -> assertAll("the other request first",
				status(saveSend.first(), 204),
				status(saveSend.second(), 204),
				secondAttempt(open, saveFirst, "cat", "correct"),
				noRow(open, saveFirst),
				onReview(saveFirst),
				status(submitSend.first(), 200),
				status(submitSend.second(), 204),
				secondAttempt(open, submitFirst, "cat", "correct"),
				noRow(open, submitFirst),
				onReview(submitFirst),
				status(restartSend.first(), 204),
				status(restartSend.second(), 204),
				noAnswer(open, restartFirst),
				noRow(open, restartFirst),
				onReview(restartFirst),
				status(lessonSend.first(), 204),
				status(lessonSend.second(), 204),
				noAnswer(open, lessonFirst),
				noRow(open, lessonFirst),
				onReview(lessonFirst));
		// and with the send first a save, a submit and an item restart are 409, the lesson restart is 204 and keeps the
		// answer the send stored, and no attempt is counted twice
		Executable theSendFirst = () -> assertAll("the send first",
				status(sendSave.first(), 204),
				locked(sendSave.second()),
				secondAttempt(open, saveLast, "cow", "wrong"),
				noRow(open, saveLast),
				onReview(saveLast),
				status(sendSubmit.first(), 204),
				locked(sendSubmit.second()),
				secondAttempt(open, submitLast, "cow", "wrong"),
				noRow(open, submitLast),
				onReview(submitLast),
				status(sendRestart.first(), 204),
				locked(sendRestart.second()),
				secondAttempt(open, restartLast, "cow", "wrong"),
				noRow(open, restartLast),
				onReview(restartLast),
				status(sendLesson.first(), 204),
				status(sendLesson.second(), 204),
				secondAttempt(open, lessonLast, "cow", "wrong"),
				noRow(open, lessonLast),
				onReview(lessonLast));
		// and no response is a 500, each pair having waited
		assertAll(otherFirst, theSendFirst, saveSend::assertQueued, sendSave::assertQueued, submitSend::assertQueued,
				sendSubmit::assertQueued,
				restartSend::assertQueued, sendRestart::assertQueued, lessonSend::assertQueued,
				sendLesson::assertQueued);
	}

	@Test
	@DisplayName("[homework/R10-S13] A send racing an item edit ends in one order")
	void aSendRacingAnItemEditEndsInOneOrder() throws Exception {
		// given new homeworks with an item with an unfinished row, one for each order, the test holding the teacher row
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		Placed sendFirst = new Placed(open.lesson(), open.part(), open.item());
		Placed editFirst = openLesson(open, "Второй урок", 2);
		unfinished().insert(open.student(), sendFirst.item(), "[\"cat\"]");
		unfinished().insert(open.student(), editFirst.item(), "[\"cat\"]");
		Row skipped = unfinished().row(open.student(), editFirst.item());
		UUID first = homeworkOf(open.teacher(), open.course(), open.student(), "new", sendFirst.item());
		UUID second = homeworkOf(open.teacher(), open.course(), open.student(), "new", editFirst.item());
		TestClient anna = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");

		// when the send and a payload edit of the item are sent in each order and released
		Held sendEdit = behind(open, "send, edit", () -> sendHomework(anna, first),
				() -> edit(teacher, open, sendFirst));
		Held editSend = behind(open, "edit, send", () -> edit(teacher, open, editFirst),
				() -> sendHomework(anna, second));

		// then with the send first the value is checked against the old payload, with the edit first it is skipped and
		// kept, and both requests succeed
		assertAll(
				status(sendEdit.first(), 204),
				status(sendEdit.second(), 200),
				() -> {
					AnswerRow answer = readAnswer(open.student(), sendFirst.item());
					assertNotNull(answer, "no answer");
					assertEquals(json("[\"cat\"]"), answerOf(answer));
					assertEquals("correct", answer.result());
					assertEquals(1, answer.itemVersion());
					assertEquals(1, storedAttempts(open.student(), sendFirst.item()));
				},
				() -> assertNull(unfinished().row(open.student(), sendFirst.item())),
				() -> assertEquals("on review", readHomework(first).status()),
				status(editSend.first(), 200),
				status(editSend.second(), 204),
				() -> assertNull(readAnswer(open.student(), editFirst.item())),
				() -> assertEquals(skipped, unfinished().row(open.student(), editFirst.item())),
				() -> assertEquals("on review", readHomework(second).status()),
				sendEdit::assertQueued,
				editSend::assertQueued);
	}

	private static Response send(TestClient client, Case run) {
		return sendHomework(client, run.homework());
	}

	private static Response save(TestClient client, Open open, Case run) {
		return client.put(UnfinishedAnswers.itemPath(open.course(), run.placed().lesson(), run.placed().item()),
				"{\"answer\": [\"cat\"]}");
	}

	private static Response submit(TestClient client, Open open, Case run) {
		return submit(client, open.course(), run.placed().lesson(), run.placed().item(), "cat");
	}

	private static Response restart(TestClient client, Open open, Case run) {
		return client.delete(answerPath(open.course(), run.placed().lesson(), run.placed().item()));
	}

	private static Response restartLesson(TestClient client, Open open, Case run) {
		return client.delete(studentAnswersPath(open.course(), run.placed().lesson()));
	}

	private static Response edit(TestClient teacher, Open open, Placed placed) {
		return teacher.patch(itemUrl(open.course(), placed.lesson(), placed.part(), placed.item()),
				Map.of("version", 1, "payload", gapFillPayload(gap("dog"))));
	}
}
