package com.teachdash.answers.api;

import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

import com.teachdash.answers.support.AnswerReviewApiTest;
import com.teachdash.media.support.AnswerFiles.Row;
import com.teachdash.media.support.RecordingFixtures;
import com.teachdash.support.EchoCheck;
import com.teachdash.support.TestClient;

/** answers R1: the stored answer. */
class StoredAnswerTest extends AnswerReviewApiTest {

	@Test
	@DisplayName("[answers/R1-S1] A first submit stores the answer, the result and a snapshot of the item")
	void aFirstSubmitStoresTheAnswerTheResultAndASnapshotOfTheItem() {
		// given a logged-in student "Anna Smith" assigned to the course "English B1" (instruction "en", target "en") of teacher A, with the lesson "Greetings" open for her, holding the gap-fill item "Cats" at version 1 with the gaps ("cat", "kitty") and ("sat"), and the injected clock fixed
		Open open = openGapFill("Anna Smith", "anna@example.com", gap("cat", "kitty"), gap("sat"));
		TestClient anna = loggedInAs("anna@example.com");
		Instant fixed = Instant.now(clock);

		// when Anna submits the answer ["kitty", "sat"] to the item
		Response response = submit(anna, open.course(), open.lesson(), open.item(), "kitty", "sat");

		// then the response is 200
		response.then().statusCode(200);
		// and answers has exactly one row, for Anna and the item, with the course id, the item type "gap-fill", the result correct, the answer ["kitty", "sat"], the item version 1
		List<AnswerRow> rows = readAnswers();
		assertEquals(1, rows.size());
		AnswerRow row = rows.get(0);
		assertEquals(open.student(), row.studentId());
		assertEquals(open.item(), row.itemId());
		assertEquals(open.course(), row.courseId());
		assertEquals("gap-fill", row.itemType());
		assertEquals("correct", row.result());
		assertEquals(json("[\"kitty\", \"sat\"]"), answerOf(row));
		assertEquals(1, row.itemVersion());
		// and an item snapshot with the type, the title "Cats" and a payload equal to the item payload including its accepted answers
		JsonNode snapshot = json(row.snapshot());
		assertEquals("gap-fill", snapshot.path("type").asString());
		assertEquals("Cats", snapshot.path("title").asString());
		assertEquals(storedPayload(open.item()), snapshot.path("payload"));
		// and a submit time equal to the submittedAt of the response and to the fixed clock at millisecond precision
		assertEquals(timeOf(response), row.submittedAt());
		assertEquals(fixed, row.submittedAt());
	}

	@Test
	@DisplayName("[answers/R1-S2] A second submit overwrites the row and recomputes the result")
	void aSecondSubmitOverwritesTheRowAndRecomputesTheResult() {
		// given a logged-in student with a gap-fill item of an open lesson that has one gap with the accepted answer "cat", the stored answer ["dog"] with the result wrong, and the injected clock fixed
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		createAnswer(open.student(), open.item(), "wrong", "[\"dog\"]");
		TestClient student = loggedInAs("anna@example.com");

		// when the student submits ["cow"], the clock is advanced by one minute, and the student submits ["cat"]
		Response first = submit(student, open.course(), open.lesson(), open.item(), "cow");
		testClock().advance(Duration.ofMinutes(1));
		Response second = submit(student, open.course(), open.lesson(), open.item(), "cat");

		// then both responses are 200 with the results wrong and correct
		first.then().statusCode(200).body("result", equalTo("wrong"));
		second.then().statusCode(200).body("result", equalTo("correct"));
		// and answers still has exactly one row for the student and the item, holding the answer ["cat"], the result correct
		List<AnswerRow> rows = readAnswers();
		assertEquals(1, rows.size());
		assertEquals(json("[\"cat\"]"), answerOf(rows.get(0)));
		assertEquals("correct", rows.get(0).result());
		// and a submit time equal to the second submittedAt at millisecond precision, which is one minute later than the first
		assertEquals(timeOf(second), rows.get(0).submittedAt());
		assertEquals(timeOf(first).plus(Duration.ofMinutes(1)), timeOf(second));
		// and no row keeps ["dog"] or ["cow"]
		for (String row : wholeAnswerRows()) {
			EchoCheck.assertAbsent(row, "dog", "cow");
		}
	}

	@Test
	@DisplayName("[answers/R1-S3] Editing the item keeps the stored answer, the result and the snapshot")
	void editingTheItemKeepsTheStoredAnswerTheResultAndTheSnapshot() {
		// given a logged-in student with the stored answer ["cat"], the result correct, the item version 1 and a snapshot, for a gap-fill item whose gap accepts "cat"
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		createAnswer(open.student(), open.item(), "correct", "[\"cat\"]");
		AnswerRow before = readAnswer(open.student(), open.item());
		assertNotNull(before);
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A edits the item to version 2 so that the gap accepts only "dog"
		Response edit = editGapFill(teacher, open, 1, gap("dog"));

		// then the edit is accepted and the item has version 2
		edit.then().statusCode(200);
		assertEquals(2, readItem(open.item()).version());
		// and the row is unchanged: the answer ["cat"], the result correct, the item version 1 and the old snapshot
		AnswerRow after = readAnswer(open.student(), open.item());
		assertEquals(before, after);
		assertEquals(json("[\"cat\"]"), answerOf(after));
		assertEquals("correct", after.result());
		assertEquals(1, after.itemVersion());
	}

	@Test
	@DisplayName("[answers/R1-S4] A resubmit after an edit is checked and validated against the current item")
	void aResubmitAfterAnEditIsCheckedAndValidatedAgainstTheCurrentItem() {
		// given a logged-in student with the stored answer ["cat"], the result correct and the item version 1 for a gap-fill item with one gap accepting "cat", and teacher A then edits the item to version 2 with one gap accepting only "dog"
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		createAnswer(open.student(), open.item(), "correct", "[\"cat\"]");
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");
		editGapFill(teacher, open, 1, gap("dog")).then().statusCode(200);
		JsonNode payload2Json = storedPayload(open.item());

		// when the student submits ["cat"], then teacher A edits the item to version 3 with two gaps ("dog") and ("fox"), and the student submits ["dog"] and then ["dog", "fox"]
		Response first = submit(student, open.course(), open.lesson(), open.item(), "cat");
		AnswerRow afterFirst = readAnswer(open.student(), open.item());
		editGapFill(teacher, open, 2, gap("dog"), gap("fox")).then().statusCode(200);
		JsonNode payload3Json = storedPayload(open.item());
		Response second = submit(student, open.course(), open.lesson(), open.item(), "dog");
		AnswerRow afterSecond = readAnswer(open.student(), open.item());
		Response third = submit(student, open.course(), open.lesson(), open.item(), "dog", "fox");
		AnswerRow afterThird = readAnswer(open.student(), open.item());

		// then the first response is 200 with the result wrong and the row has the item version 2 and the version 2 payload as the snapshot
		first.then().statusCode(200).body("result", equalTo("wrong"));
		assertEquals(2, afterFirst.itemVersion());
		assertEquals(payload2Json, json(afterFirst.snapshot()).path("payload"));
		// and the second is 400 with errors exactly [{field: "answer", code: "TOO_SHORT"}] and the row is unchanged
		assertErrors(second, List.of(error("answer", "TOO_SHORT")));
		assertEquals(afterFirst, afterSecond);
		// and the third is 200 with the result correct and the row has the answer ["dog", "fox"], the item version 3 and the version 3 payload as the snapshot
		third.then().statusCode(200).body("result", equalTo("correct"));
		assertEquals(json("[\"dog\", \"fox\"]"), answerOf(afterThird));
		assertEquals(3, afterThird.itemVersion());
		assertEquals(payload3Json, json(afterThird.snapshot()).path("payload"));
	}

	@Test
	@DisplayName("[answers/R1-S8] Closing and reopening a lesson keeps the old answer and a resubmit works")
	void closingAndReopeningALessonKeepsTheOldAnswerAndAResubmitWorks() {
		// given a logged-in student with a lesson open for them holding a gap-fill item, with the stored answer ["cow"] and the result wrong, and the teacher's lesson-access endpoints
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		createAnswer(open.student(), open.item(), "wrong", "[\"cow\"]");
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");

		// when the teacher closes the lesson, the student submits ["dog"], the teacher opens the lesson again, and the student submits ["dog"]
		close(teacher, open.course(), open.student(), open.lesson()).then().statusCode(204);
		Response closed = submit(student, open.course(), open.lesson(), open.item(), "dog");
		AnswerRow afterClosed = readAnswer(open.student(), open.item());
		open(teacher, open.course(), open.student(), open.lesson()).then().statusCode(204);
		Response reopened = submit(student, open.course(), open.lesson(), open.item(), "dog");
		AnswerRow afterReopened = readAnswer(open.student(), open.item());

		// then the first submit is 404 NOT_FOUND and after it the row still has the answer ["cow"] and the result wrong
		assertNotFoundResponse(closed);
		assertEquals(json("[\"cow\"]"), answerOf(afterClosed));
		assertEquals("wrong", afterClosed.result());
		// and the second submit is 200 and the row has the answer ["dog"]
		reopened.then().statusCode(200);
		assertEquals(json("[\"dog\"]"), answerOf(afterReopened));
	}

	@Test
	@DisplayName("[answers/R1-S9] Two students answering the same item get separate rows")
	void twoStudentsAnsweringTheSameItemGetSeparateRows() {
		// given the students "Anna" and "Борис" assigned to the same course, with a lesson open for both holding a gap-fill item whose gap accepts "cat"
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID boris = anotherOpenStudent(open, "Борис", "boris@example.com");
		TestClient anna = loggedInAs("anna@example.com");
		TestClient borisClient = loggedInAs("boris@example.com");

		// when Anna submits ["cat"] and "Борис" submits ["dog"]
		Response annaResponse = submit(anna, open.course(), open.lesson(), open.item(), "cat");
		Response borisResponse = submit(borisClient, open.course(), open.lesson(), open.item(), "dog");

		// then both responses are 200
		annaResponse.then().statusCode(200);
		borisResponse.then().statusCode(200);
		// and answers has exactly two rows for the item, Anna's with the answer ["cat"] and the result correct, Борис's with ["dog"] and wrong
		assertEquals(2, countAnswers());
		AnswerRow annaRow = readAnswer(open.student(), open.item());
		AnswerRow borisRow = readAnswer(boris, open.item());
		assertNotNull(annaRow);
		assertNotNull(borisRow);
		assertEquals(json("[\"cat\"]"), answerOf(annaRow));
		assertEquals("correct", annaRow.result());
		assertEquals(json("[\"dog\"]"), answerOf(borisRow));
		assertEquals("wrong", borisRow.result());
	}

	@Test
	@DisplayName("[answers/R1-S11] A resubmit over a reviewed answer overwrites the row and keeps the review as previous in it")
	void aResubmitOverAReviewedAnswerOverwritesTheRowAndKeepsTheReviewAsPreviousInIt() {
		// given a logged-in student with a lesson open for them holding a voice-recording item answered with a file at T1, with the verdict correct set, and the injected clock fixed
		Answered a = answeredVoice();
		Instant t1 = now();
		setVerdict(a.studentId(), a.item(), "correct", t1);

		// when the clock is advanced by one minute and the student submits a new file
		testClock().advance(Duration.ofMinutes(1));
		Row file = files().create(a.studentId(), a.open().teacher(), RecordingFixtures.webm(300));
		Response response = submitRaw(a.student(), a.open().course(), a.open().lesson(), a.item(),
				mediaBody(file.id()));

		// then answers still has exactly one row for the student and the item, with the new file, the result unchecked, submitted_at one minute after T1 and no verdict
		response.then().statusCode(200);
		assertEquals(1, countAnswers());
		AnswerRow row = readAnswer(a.studentId(), a.item());
		assertEquals(json(mediaBody(file.id())), answerOf(row));
		assertEquals("unchecked", row.result());
		assertEquals(t1.plus(Duration.ofMinutes(1)), row.submittedAt());
		assertNull(verdictOf(a.studentId(), a.item()).checkedAt());
		// and previous_result is correct with previous_submitted_at equal to T1
		String previousResult = jdbc
				.sql("select previous_result from answers where student_id = :student and item_id = :item")
				.param("student", a.studentId())
				.param("item", a.item())
				.query((rs, i) -> rs.getString(1))
				.single();
		assertEquals("correct", previousResult);
		Instant previousSubmittedAt = jdbc
				.sql("select previous_submitted_at from answers where student_id = :student and item_id = :item")
				.param("student", a.studentId())
				.param("item", a.item())
				.query((rs, i) -> rs.getTimestamp(1) == null ? null
						: rs.getTimestamp(1).toInstant().truncatedTo(ChronoUnit.MILLIS))
				.single();
		assertEquals(t1, previousSubmittedAt);
	}
}
