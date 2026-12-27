package com.teachdash.answers.api;

import static com.teachdash.answers.support.AnswerJson.quote;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.answers.support.ChoiceAnswersApiTest;
import com.teachdash.items.domain.freetext.FreeTextItemType;
import com.teachdash.items.support.FreeTextPayloads;
import com.teachdash.media.support.LogCapture;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** item-free-text R3: a student answers a free-text item with one string and the answer stays unchecked. */
class FreeTextAnswerTest extends ChoiceAnswersApiTest {

	private static final String EMOJI = FreeTextPayloads.EMOJI;

	private static String payload(String prompt, Integer min, Integer max) {
		return FreeTextPayloads.json(FreeTextPayloads.payload(prompt, min, max));
	}

	private static String noLimits() {
		return payload("Write.", null, null);
	}

	private static String textBody(String answer) {
		return body(quote(answer));
	}

	@Test
	@DisplayName("[item-free-text/R3-S1] A valid answer is stored as sent and unchecked, and the student reads it with no marks")
	void aValidAnswerIsStoredAsSentAndUnchecked() {
		// given a logged-in student "Anna Smith" assigned to the course "English B1" (en, en) with a lesson open holding the free-text item "My day" (minLength 10, maxLength 200)
		Open open = openItem("free-text", "My day", payload("Describe your day.", 10, 200));
		TestClient anna = loggedInAs("anna@example.com");
		String sent = "  I get up at 7.\nThen I eat.  ";

		// when Anna submits the answer and then reads the answers of the lesson
		Response submitted = submitRaw(anna, open.course(), open.lesson(), open.item(), textBody(sent));
		Response read = studentReads(anna, open.course(), open.lesson());

		// then the free-text type is not checked automatically
		assertFalse(new FreeTextItemType().autoChecked());
		// and the submit is 200 with exactly itemId, result, submittedAt, complete and units, the result "unchecked" and no answer text in the body
		assertSubmitted(submitted, open.item(), "unchecked", NOT_CHECKED);
		submitted.then().body(not(containsString("get up")));
		// and the read has one entry with the answer exactly as sent and acceptedAnswers and marks null
		JsonNode entries = okEntries(read, 1);
		assertStudentChoiceEntry(entries.get(0), open.item(), "unchecked", quote(sent), false, "null", "null",
				NOT_CHECKED);
	}

	@Test
	@DisplayName("[item-free-text/R3-S2] A resubmit in Russian overwrites the row and stays unchecked")
	void aResubmitInRussianOverwritesTheRow() {
		// given a logged-in student "Анна Иванова" assigned to the course "Литература 9 класс" (ru, no target) with a lesson open holding the free-text item "Сочинение" with no limits
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		Open open = openItemFor(teacher, "Литература 9 класс", "ru", null, "Анна Иванова", "anna@example.com",
				"free-text", "Сочинение", payload("Опишите лес.", null, null));
		TestClient anna = loggedInAs("anna@example.com");

		// when she submits the first text and reads, the clock advances a minute, and she submits the second and reads again
		Response first = submitRaw(anna, open.course(), open.lesson(), open.item(), textBody("Ёлка и ёж в лесу."));
		Response firstRead = studentReads(anna, open.course(), open.lesson());
		testClock().advance(Duration.ofMinutes(1));
		Response second = submitRaw(anna, open.course(), open.lesson(), open.item(), textBody("Тихий лес."));
		Response secondRead = studentReads(anna, open.course(), open.lesson());

		// then both submits are 200 with the result unchecked
		assertResults(List.of(first, second), open.item(), List.of(NOT_CHECKED, NOT_CHECKED), "unchecked", "unchecked");
		// and the first read has the first answer
		JsonNode firstEntries = okEntries(firstRead, 1);
		assertStudentChoiceEntry(firstEntries.get(0), open.item(), "unchecked", quote("Ёлка и ёж в лесу."), false,
				"null", "null", NOT_CHECKED);
		// and the second read has the second answer, a later submittedAt, and answers has one row
		JsonNode secondEntries = okEntries(secondRead, 1);
		assertStudentChoiceEntry(secondEntries.get(0), open.item(), "unchecked", quote("Тихий лес."), false, "null",
				"null", NOT_CHECKED);
		assertTrue(submittedAt(secondEntries.get(0)).isAfter(submittedAt(firstEntries.get(0))));
		assertEquals(1, countAnswers());
	}

	@Test
	@DisplayName("[item-free-text/R3-S3] A missing, blank, non-string or forbidden answer is refused at `answer` without echo")
	void aMissingBlankNonStringOrForbiddenAnswerIsRefused() {
		// given a logged-in student with an open lesson holding a free-text item with no limits, and the log output being captured
		Open open = openItem("free-text", "Free", noLimits());
		TestClient student = loggedInAs("anna@example.com");

		try (LogCapture capture = new LogCapture()) {
			// when the student submits the thirteen refused bodies
			List<Response> responses = submitAll(student, open, open.item(),
					"{}", body("null"), body("\"\""), body("\"   \\n\\t\""), body("\"\\u00a0\\u2007\\u202f\""), "",
					"null", body("5"), body("true"), body("[\"text\"]"), body("{}"),
					body("\"secret\\u0000text\""), body("\"secret\\ud800text\""));

			// then the first seven are REQUIRED, the next four INVALID_TYPE and the last two INVALID_FORMAT, all at answer, without echo
			assertRejected(responses, List.of(
					errors("answer", "REQUIRED"), errors("answer", "REQUIRED"), errors("answer", "REQUIRED"),
					errors("answer", "REQUIRED"), errors("answer", "REQUIRED"), errors("answer", "REQUIRED"),
					errors("answer", "REQUIRED"),
					errors("answer", "INVALID_TYPE"), errors("answer", "INVALID_TYPE"),
					errors("answer", "INVALID_TYPE"), errors("answer", "INVALID_TYPE"),
					errors("answer", "INVALID_FORMAT"), errors("answer", "INVALID_FORMAT")), "secret");
			// and no captured log output contains "secret", and answers has no row
			assertFalse(capture.text().contains("secret"), "The log holds a sent value");
			assertEquals(0, countAnswers());
		}
	}

	@Test
	@DisplayName("[item-free-text/R3-S4] The length limits count UTF-16 units of the string as sent, and one error is given in a fixed order")
	void theLengthLimitsCountUtf16UnitsAndOneErrorIsGiven() {
		// given a logged-in student with an open lesson holding a free-text item "Short" with minLength 5 and maxLength 10
		Open open = openItem("free-text", "Short", payload("Write.", 5, 10));
		TestClient student = loggedInAs("anna@example.com");

		// when the student submits the nine answers
		List<Response> responses = submitAll(student, open, open.item(),
				textBody("abcd"), textBody("abcde"), textBody("abcdefghij"), textBody("abcdefghijk"),
				textBody("ab   "), textBody(EMOJI.repeat(5)), textBody(EMOJI.repeat(6)), textBody("a\u0000"),
				textBody("abcdefghijk\u0000"));

		// then the refused ones carry the one error at answer in the order TOO_LONG, TOO_SHORT, INVALID_FORMAT, with no echo
		assertErrors(responses.get(0), errors("answer", "TOO_SHORT"), "abcd");
		assertErrors(responses.get(3), errors("answer", "TOO_LONG"), "abcdefghijk");
		assertErrors(responses.get(6), errors("answer", "TOO_LONG"), EMOJI);
		assertErrors(responses.get(7), errors("answer", "TOO_SHORT"), "a\u0000", "a\\u0000");
		assertErrors(responses.get(8), errors("answer", "TOO_LONG"), "abcdefghijk");
		// and the others are 200, and the stored answer is the five-emoji string
		for (int accepted : new int[] { 1, 2, 4, 5 }) {
			assertSubmitted(responses.get(accepted), open.item(), "unchecked", NOT_CHECKED);
		}
		assertEquals(json(quote(EMOJI.repeat(5))), answerOf(readAnswer(open.student(), open.item())));
	}

	@Test
	@DisplayName("[item-free-text/R3-S5] Only one limit set, or none, gives the other limit its default, and 10000 units is the top")
	void onlyOneLimitSetGivesTheOtherItsDefault() {
		// given a logged-in student with an open lesson holding the free-text items "OnlyMax" (maxLength 3), "OnlyMin" (minLength 4) and "NoLimits"
		Open open = openItem("free-text", "OnlyMax", payload("Write.", null, 3));
		UUID onlyMin = createItem(open.teacher(), open.part(), "free-text", "OnlyMin", payload("Write.", 4, null), 2,
				1);
		UUID noLimits = createItem(open.teacher(), open.part(), "free-text", "NoLimits", noLimits(), 3, 1);
		TestClient student = loggedInAs("anna@example.com");

		// when the student submits "a" and "abcd" to OnlyMax, "abc" and "abcd" to OnlyMin, and 10000 x, 10001 x and " " to NoLimits
		Response maxA = submitRaw(student, open.course(), open.lesson(), open.item(), textBody("a"));
		Response maxAbcd = submitRaw(student, open.course(), open.lesson(), open.item(), textBody("abcd"));
		Response minAbc = submitRaw(student, open.course(), open.lesson(), onlyMin, textBody("abc"));
		Response minAbcd = submitRaw(student, open.course(), open.lesson(), onlyMin, textBody("abcd"));
		Response top = submitRaw(student, open.course(), open.lesson(), noLimits, textBody("x".repeat(10000)));
		Response over = submitRaw(student, open.course(), open.lesson(), noLimits, textBody("x".repeat(10001)));
		Response blank = submitRaw(student, open.course(), open.lesson(), noLimits, textBody(" "));

		// then the answers within the defaults are 200 and the others carry the one error at answer
		assertSubmitted(maxA, open.item(), "unchecked", NOT_CHECKED);
		assertErrors(maxAbcd, errors("answer", "TOO_LONG"));
		assertErrors(minAbc, errors("answer", "TOO_SHORT"));
		assertSubmitted(minAbcd, onlyMin, "unchecked", NOT_CHECKED);
		assertSubmitted(top, noLimits, "unchecked", NOT_CHECKED);
		assertErrors(over, errors("answer", "TOO_LONG"));
		assertErrors(blank, errors("answer", "REQUIRED"));
	}

	@Test
	@DisplayName("[item-free-text/R3-S6] The teacher reads the answer with the item as answered, after an edit, with no marks")
	void theTeacherReadsTheAnswerWithTheItemAsAnswered() {
		// given teacher A with the course "English B1" (en, en), Anna assigned to it and the free-text item "My day" answered with "I get up at 7."
		String answered = payload("Describe your day.", null, null);
		Open open = openItem("free-text", "My day", answered);
		createAnswer(open.student(), open.item(), "unchecked", quote("I get up at 7."));
		// and teacher A edits the item to version 2 with the title "My week" and a new prompt
		TestClient teacher = loggedInAs("a@example.com");
		succeeds(teacher.patch(itemUrl(open.course(), open.lesson(), open.part(), open.item()),
				editBody(1, "My week", FreeTextPayloads.payload("Describe your week."))));
		TestClient anna = loggedInAs("anna@example.com");

		// when teacher A reads Anna's answers of the lesson and Anna reads her own
		Response teacherRead = teacherReads(teacher, open.course(), open.student(), open.lesson());
		Response studentRead = studentReads(anna, open.course(), open.lesson());

		// then the free-text type is answerable
		assertTrue(new FreeTextItemType().answerable());
		// and both entries are unchecked with no marks and itemChanged true, and the teacher's item is as answered
		JsonNode teacherEntries = okEntries(teacherRead, 1);
		assertTeacherChoiceEntry(teacherEntries.get(0), open.item(), "unchecked", quote("I get up at 7."), true,
				"null", "null", "free-text", "My day", json(answered), NOT_CHECKED);
		JsonNode studentEntries = okEntries(studentRead, 1);
		assertStudentChoiceEntry(studentEntries.get(0), open.item(), "unchecked", quote("I get up at 7."), true,
				"null", "null", NOT_CHECKED);
	}

	@Test
	@DisplayName("[item-free-text/R3-S7] The answer text never reaches the log")
	void theAnswerTextNeverReachesTheLog() {
		// given a logged-in student with an open lesson holding a free-text item with maxLength 50, and the log output being captured
		Open open = openItem("free-text", "Family", payload("Write.", null, 50));
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");

		try (LogCapture capture = new LogCapture()) {
			// when the student submits the distinctive answer, a too long one and a broken JSON
			Response accepted = submitRaw(student, open.course(), open.lesson(), open.item(),
					textBody("тайныйтекст про мою семью"));
			Response tooLong = submitRaw(student, open.course(), open.lesson(), open.item(),
					textBody("toolongsecret".repeat(10)));
			Response broken = submitRaw(student, open.course(), open.lesson(), open.item(),
					"{\"answer\": \"brokensecret\"");
			// and the student and the teacher read the answers
			Response studentRead = studentReads(student, open.course(), open.lesson());
			Response teacherRead = teacherReads(teacher, open.course(), open.student(), open.lesson());
			// and, after the teacher closes the lesson, the student submits a last answer
			jdbc.sql("delete from lesson_access where student_id = :student and lesson_id = :lesson")
					.param("student", open.student())
					.param("lesson", open.lesson())
					.update();
			Response closed = submitRaw(student, open.course(), open.lesson(), open.item(), textBody("secretanswer3"));

			// then the responses are 200, 400, 400 and 404, and the reads are 200
			accepted.then().statusCode(200);
			tooLong.then().statusCode(400);
			broken.then().statusCode(400);
			closed.then().statusCode(404);
			okEntries(studentRead, 1);
			okEntries(teacherRead, 1);
			// and the captured log output contains none of the texts
			String log = capture.text();
			for (String value : List.of("тайныйтекст", "toolongsecret", "brokensecret", "secretanswer3", "Write.")) {
				assertFalse(log.contains(value), "The log holds " + value);
			}
		}
	}

	@Test
	@DisplayName("[item-free-text/R3-S8] A student answers only a free-text item of a lesson open for them, and only their own teacher's")
	void aStudentAnswersOnlyAnItemOfAnOpenLessonOfTheirOwnTeacher() {
		// given teacher A with Anna and the lessons "Greetings" (open) and "Food" (closed), and teacher B with "Борис" and an open lesson, each with a free-text item
		Access access = accessFixture("free-text", noLimits());
		TestClient anna = loggedInAs("anna@example.com");
		TestClient boris = loggedInAs("boris@example.com");
		TestClient teacher = loggedInAs("a@example.com");

		// when Anna submits "hello" to the item of "Food", to B's item with B's ids and to the item of "Greetings", "Борис" submits to A's item and teacher A submits to the item of "Greetings"
		String answer = textBody("hello");
		Response closedLesson = submitRaw(anna, access.a().course(), access.foodLesson(), access.foodItem(), answer);
		Response otherTeachers = submitRaw(anna, access.b().course(), access.b().lesson(), access.b().item(), answer);
		Response own = submitRaw(anna, access.a().course(), access.a().lesson(), access.a().item(), answer);
		Response otherStudent = submitRaw(boris, access.a().course(), access.a().lesson(), access.a().item(), answer);
		Response byTeacher = submitRaw(teacher, access.a().course(), access.a().lesson(), access.a().item(), answer);

		// then the refusals are as listed and answers has only Anna's row for the item of "Greetings"
		assertAccess(access, closedLesson, otherTeachers, own, otherStudent, byTeacher);

		// and teacher B reading Anna's answers of "Greetings" gets the same 404 as the first
		TestClient teacherB = loggedInAs("b@example.com");
		Response teacherBReads = teacherReads(teacherB, access.a().course(), access.a().student(), access.a().lesson());
		teacherBReads.then().statusCode(404);
		assertEquals(bodyOf(closedLesson), bodyOf(teacherBReads));
	}
}
