package com.teachdash.answers.api;

import static com.teachdash.support.EchoCheck.assertLogAbsent;
import static com.teachdash.answers.support.AnswerJson.jsonArray;
import static com.teachdash.answers.support.AnswerJson.quote;
import static com.teachdash.answers.support.AnswerJson.jsonStrings;
import static com.teachdash.items.support.NumericPayloads.question;
import static com.teachdash.items.support.NumericPayloads.validQuestion;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.answers.support.ChoiceAnswersApiTest;
import com.teachdash.items.domain.numeric.NumericItemType;
import com.teachdash.items.support.NumericPayloads;
import com.teachdash.media.support.LogCapture;
import com.teachdash.support.EchoCheck;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** item-numeric R3: a student answers a numeric item with one number per question. */
class NumericAnswerTest extends ChoiceAnswersApiTest {

	private static final String PM = Character.toString(0x00B1);

	/** The Unicode minus, a fullwidth five and an Arabic-Indic three. */
	private static final String MINUS = Character.toString(0x2212);

	private static final String FULLWIDTH_FIVE = Character.toString(0xFF15);

	private static final String ARABIC_THREE = Character.toString(0x0663);

	/** A no-break space, "1" and an em space. */
	private static final String PADDED_ONE = Character.toString(0x00A0) + "1" + Character.toString(0x2003);

	private static String payload(Object... questions) {
		return NumericPayloads.json(NumericPayloads.payload(questions));
	}

	/** Two questions, answers "1" and "2", tolerance 0. */
	private static String twoQuestions() {
		return payload(question("One", "1", "0"), question("Two", "2", "0"));
	}

	/** One question, answer "5", tolerance 0. */
	private static String oneQuestion() {
		return payload(question("Five", "5", "0"));
	}

	@Test
	@DisplayName("[item-numeric/R3-S1] A number within the tolerance is correct, with a comma or a dot, and the student reads its marks and accepted answers")
	void aNumberWithinTheToleranceIsCorrect() {
		// given a logged-in student "Anna Smith" assigned to the course "English B1" (en, en) with a lesson open holding the numeric item "Maths"
		Open open = openItem("numeric", "Maths", payload(
				question("Pi?", "3.14", "0.01"), question("Two plus two?", "4", "0"),
				question("Freezing point?", "-0.5", "0.00")));
		TestClient anna = loggedInAs("anna@example.com");

		// when Anna submits {"answer": ["3,15", "004", "-0,5"]} and then reads the answers of the lesson
		Response submitted = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body(jsonStrings("3,15", "004", "-0,5")));
		Response read = studentReads(anna, open.course(), open.lesson());

		// then the numeric type is checked automatically
		assertTrue(new NumericItemType().autoChecked());
		// and the submit is 200 with exactly itemId, result, submittedAt, complete and units, the result "correct" and no number outside the units
		assertSubmitted(submitted, open.item(), "correct", completeUnits(3));
		EchoCheck.assertAbsent(bodyOutsideUnits(submitted, "acceptedAnswers"), "3.14", "3,15");
		// and the read has one entry with the exact properties, marks and accepted answers
		JsonNode entries = okEntries(read, 1);
		assertStudentChoiceEntry(entries.get(0), open.item(), "correct", "[\"3,15\", \"004\", \"-0,5\"]", false,
				"[[\"3.14 " + PM + " 0.01\"], [\"4\"], [\"-0.5\"]]", "[\"correct\", \"correct\", \"correct\"]",
				completeUnits(3));
	}

	@Test
	@DisplayName("[item-numeric/R3-S2] A number outside the tolerance, an unanswered question and a rounding trap make the item wrong, in Russian, and a resubmit is checked again")
	void aNumberOutsideTheToleranceMakesTheItemWrong() {
		// given a logged-in student "Анна Иванова" assigned to the course "Математика 9 класс" (ru, no target) with a lesson open holding the numeric item "Числа"
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		Open open = openItemFor(teacher, "Математика 9 класс", "ru", null, "Анна Иванова", "anna@example.com",
				"numeric", "Числа", payload(
						question("Сумма?", "0.3", "0"), question("Радиус?", "2.5", "0.1"),
						question("Ноль?", "0", "0")));
		TestClient anna = loggedInAs("anna@example.com");

		// when she submits the rounding trap and reads, then ["0,3", "2.4", "-0.0"] and reads again
		Response first = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body(jsonArray(quote("0.30000000000000004"), quote("2,61"), "null")));
		Response firstRead = studentReads(anna, open.course(), open.lesson());
		testClock().advance(Duration.ofMinutes(1));
		Response second = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body(jsonStrings("0,3", "2.4", "-0.0")));
		Response secondRead = studentReads(anna, open.course(), open.lesson());

		// then the two submits are 200 with the results wrong and correct
		assertResults(List.of(first, second), open.item(), List.of(partialUnits(3), completeUnits(3)), "wrong",
				"correct");
		// and the first read has the result wrong with its answer, marks and accepted answers
		JsonNode firstEntries = okEntries(firstRead, 1);
		assertStudentChoiceEntry(firstEntries.get(0), open.item(), "wrong",
				"[\"0.30000000000000004\", \"2,61\", null]", false,
				"[[\"0.3\"], [\"2.5 " + PM + " 0.1\"], [\"0\"]]", "[\"wrong\", \"wrong\", \"wrong\"]", partialUnits(3));
		// and the second read has the result correct, its marks and a later submittedAt
		JsonNode secondEntries = okEntries(secondRead, 1);
		assertStudentChoiceEntry(secondEntries.get(0), open.item(), "correct", "[\"0,3\", \"2.4\", \"-0.0\"]", false,
				"[[\"0.3\"], [\"2.5 " + PM + " 0.1\"], [\"0\"]]", "[\"correct\", \"correct\", \"correct\"]",
				completeUnits(3));
		assertTrue(submittedAt(secondEntries.get(0)).isAfter(submittedAt(firstEntries.get(0))));
	}

	@Test
	@DisplayName("[item-numeric/R3-S3] A string that is not a plain decimal number is refused at the element without echo")
	void aStringThatIsNotAPlainNumberIsRefused() {
		// given a logged-in student with an open lesson holding a numeric item with one question (answer "5", tolerance "0")
		Open open = openItem("numeric", "Five", oneQuestion());
		TestClient student = loggedInAs("anna@example.com");
		List<String> refused = List.of("+5", ".5", "5.", "1e3", "1 000", "1,000.5", "1.2.3", "5-", "--5", "- 5", "abc",
				MINUS + "5", FULLWIDTH_FIVE, ARABIC_THREE, "Infinity", "NaN");

		try (LogCapture capture = new LogCapture()) {
			// when the student submits the sixteen strings and then "005", " 5 " and "5,0"
			List<Response> responses = new java.util.ArrayList<>();
			for (String value : refused) {
				responses.add(submitRaw(student, open.course(), open.lesson(), open.item(), body(jsonStrings(value))));
			}
			for (String value : List.of("005", " 5 ", "5,0")) {
				responses.add(submitFirstAnswer(student, open, value));
			}

			// then the first sixteen are 400 VALIDATION_FAILED with one INVALID_FORMAT at answer[0] and no echo
			for (int i = 0; i < refused.size(); i++) {
				assertErrors(responses.get(i), errors("answer[0]", "INVALID_FORMAT"), "Infinity", "1,000.5", "1.2.3",
						"1 000", "abc", "NaN", "1e3");
			}
			// and no captured log output contains a sent value
			for (String value : List.of("Infinity", "1,000.5", "1.2.3", "1 000", "abc", "NaN", "1e3")) {
				assertLogAbsent(capture.text(), value);
			}
			// and the last three are 200 with the result correct, and answers has only the row of the last submit
			assertResults(responses.subList(16, 19), open.item(),
					List.of(completeUnits(1), completeUnits(1), completeUnits(1)), "correct", "correct", "correct");
			assertEquals(1, countAnswers());
			assertEquals(json("[\"5,0\"]"), answerOf(readAnswer(open.student(), open.item())));
		}
	}

	@Test
	@DisplayName("[item-numeric/R3-S4] The element is checked for type, then length as sent, then stripped, and the answer is stored as sent")
	void theElementIsCheckedForTypeThenLengthThenStripped() {
		// given a logged-in student with an open lesson holding a numeric item with two questions (answers "1" and "2", tolerance "0")
		Open open = openItem("numeric", "Two", twoQuestions());
		TestClient student = loggedInAs("anna@example.com");

		// when the student submits the wrong-type, over-long, whitespace-only and padded answers and then reads the answers
		List<Response> responses = submitAnswers(student, open,
				"[5, \"2\"]", "[true, {}]",
				jsonArray(quote("9"), quote("x" + " ".repeat(32))), jsonArray(quote("9"), quote(" ".repeat(33))),
				jsonArray(quote("9"), quote(" ".repeat(32))), jsonStrings("", "\t\n"), jsonStrings(PADDED_ONE, " 2\n"));
		Response read = studentReads(student, open.course(), open.lesson());

		// then the first four are 400 with the errors at the elements, the length counted before stripping
		assertRejected(responses, List.of(
				errors("answer[0]", "INVALID_TYPE"),
				errors("answer[0]", "INVALID_TYPE", "answer[1]", "INVALID_TYPE"),
				errors("answer[1]", "TOO_LONG"),
				errors("answer[1]", "TOO_LONG")));
		// and the next two (32 spaces, empty and whitespace-only) are 200 with the result wrong and the last is correct
		assertSubmitted(responses.get(4), open.item(), "wrong", partialUnits(2));
		assertSubmitted(responses.get(5), open.item(), "wrong", partialUnits(2));
		assertSubmitted(responses.get(6), open.item(), "correct", completeUnits(2));
		// and the read has the answer exactly as sent, not trimmed
		JsonNode entries = okEntries(read, 1);
		assertEquals(json(jsonStrings(PADDED_ONE, " 2\n")), entries.get(0).get("answer"));
	}

	@Test
	@DisplayName("[item-numeric/R3-S5] A wrong length, a non-list and a missing answer are refused, and null elements are accepted")
	void aWrongLengthANonListAndAMissingAnswerAreRefused() {
		// given a logged-in student with an open lesson holding a numeric item with two questions
		Open open = openItem("numeric", "Two", twoQuestions());
		TestClient student = loggedInAs("anna@example.com");

		// when the student submits the ten refused bodies and then {"answer": [null, null]}
		List<Response> responses = submitAll(student, open, open.item(),
				body("[\"1\"]"), body("[\"1\", \"2\", \"3\"]"), body("[]"), body("\"1\""), body("5"), body("null"),
				"{}", "", "null", body("[\"x\", \"2\", \"y\"]"), body("[null, null]"));

		// then the first ten are 400 VALIDATION_FAILED with the errors exactly as listed
		assertRejected(responses, List.of(
				errors("answer", "TOO_SHORT"),
				errors("answer", "TOO_LONG"),
				errors("answer", "TOO_SHORT"),
				errors("answer", "INVALID_TYPE"),
				errors("answer", "INVALID_TYPE"),
				errors("answer", "REQUIRED"),
				errors("answer", "REQUIRED"),
				errors("answer", "REQUIRED"),
				errors("answer", "REQUIRED"),
				errors("answer", "TOO_LONG", "answer[0]", "INVALID_FORMAT")));
		// and the last response is 200 with nothing stored, and answers has no row
		assertNothingStored(responses.get(10));
		assertEquals(0, countAnswers());
	}

	@Test
	@DisplayName("[item-numeric/R3-S6] The teacher reads the marks and the accepted answers of the item as answered, after an edit")
	void theTeacherReadsTheMarksAndTheAcceptedAnswersAsAnswered() {
		// given teacher A with the course "English B1" (en, en), Anna assigned to it and the numeric item "Maths" answered with ["3.14", "10.5"]
		String answered = payload(question("Pi?", "3.14", "0.01"), question("Ten?", "10", "0.50"));
		Open open = openItem("numeric", "Maths", answered);
		createAnswer(open.student(), open.item(), "correct", "[\"3.14\", \"10.5\"]");
		// and teacher A edits the item to version 2 with the title "Numbers", the first answer "3.5" and a third question
		TestClient teacher = loggedInAs("a@example.com");
		succeeds(teacher.patch(itemUrl(open.course(), open.lesson(), open.part(), open.item()),
				editBody(1, "Numbers", NumericPayloads.payload(
						question("Pi?", "3.5", "0.01"), question("Ten?", "10", "0.50"), validQuestion()))));
		TestClient anna = loggedInAs("anna@example.com");

		// when teacher A reads Anna's answers of the lesson and Anna reads her own
		Response teacherRead = teacherReads(teacher, open.course(), open.student(), open.lesson());
		Response studentRead = studentReads(anna, open.course(), open.lesson());

		// then the teacher's entry has the exact properties and the item as answered
		JsonNode teacherEntries = okEntries(teacherRead, 1);
		assertTeacherChoiceEntry(teacherEntries.get(0), open.item(), "correct", "[\"3.14\", \"10.5\"]", true,
				"[[\"3.14 " + PM + " 0.01\"], [\"10 " + PM + " 0.50\"]]", "[\"correct\", \"correct\"]", "numeric",
				"Maths", json(answered), completeUnits(2));
		// and Anna's entry has the same marks and accepted answers from the snapshot
		JsonNode studentEntries = okEntries(studentRead, 1);
		assertStudentChoiceEntry(studentEntries.get(0), open.item(), "correct", "[\"3.14\", \"10.5\"]", true,
				"[[\"3.14 " + PM + " 0.01\"], [\"10 " + PM + " 0.50\"]]", "[\"correct\", \"correct\"]",
				completeUnits(2));
	}

	@Test
	@DisplayName("[item-numeric/R3-S7] A student answers only a numeric item of a lesson open for them, and only their own teacher's")
	void aStudentAnswersOnlyAnItemOfAnOpenLessonOfTheirOwnTeacher() {
		// given teacher A with Anna and the lessons "Greetings" (open) and "Food" (closed), and teacher B with "Борис" and an open lesson, each with a numeric item
		Access access = accessFixture("numeric", oneQuestion());
		TestClient anna = loggedInAs("anna@example.com");
		TestClient boris = loggedInAs("boris@example.com");
		TestClient teacher = loggedInAs("a@example.com");

		// when Anna submits ["5"] to the item of "Food", to B's item with B's ids and to the item of "Greetings", "Борис" submits to A's item and teacher A submits to the item of "Greetings"
		String answer = body("[\"5\"]");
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

	@Test
	@DisplayName("[item-numeric/R3-S8] A comma is a decimal separator in an English course too, so 1,000 is 1.000")
	void aCommaIsADecimalSeparatorInAnEnglishCourseToo() {
		// given a logged-in student "Anna Smith" assigned to the course "English B1" (en, en) with a lesson open holding a numeric item with one question (answer "1", tolerance "0")
		Open open = openItem("numeric", "One", payload(question("One", "1", "0")));
		TestClient anna = loggedInAs("anna@example.com");

		// when Anna submits ["1000"] and reads the answers, and then submits ["1,000"] and reads the answers
		Response first = submitRaw(anna, open.course(), open.lesson(), open.item(), body("[\"1000\"]"));
		Response firstRead = studentReads(anna, open.course(), open.lesson());
		testClock().advance(Duration.ofMinutes(1));
		Response second = submitRaw(anna, open.course(), open.lesson(), open.item(), body("[\"1,000\"]"));
		Response secondRead = studentReads(anna, open.course(), open.lesson());

		// then the submits are 200 with the results wrong and correct
		assertResults(List.of(first, second), open.item(), List.of(completeUnits(1), completeUnits(1)), "wrong",
				"correct");
		// and the first read has the marks ["wrong"] and the accepted answers [["1"]]
		JsonNode firstEntries = okEntries(firstRead, 1);
		assertStudentChoiceEntry(firstEntries.get(0), open.item(), "wrong", "[\"1000\"]", false, "[[\"1\"]]",
				"[\"wrong\"]", completeUnits(1));
		// and the second read has the marks ["correct"], the answer ["1,000"] and a later submittedAt
		JsonNode secondEntries = okEntries(secondRead, 1);
		assertStudentChoiceEntry(secondEntries.get(0), open.item(), "correct", "[\"1,000\"]", false, "[[\"1\"]]",
				"[\"correct\"]", completeUnits(1));
		assertTrue(submittedAt(secondEntries.get(0)).isAfter(submittedAt(firstEntries.get(0))));
	}
}
