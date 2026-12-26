package com.teachdash.answers.api;

import static com.teachdash.items.support.DropdownPayloads.text;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.answers.support.ChoiceAnswersApiTest;
import com.teachdash.items.support.DropdownPayloads;
import com.teachdash.support.EchoCheck;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** item-dropdown R3: a student answers a dropdown item with one option index per gap. */
class DropdownAnswerTest extends ChoiceAnswersApiTest {

	private static Object dd(int correct, String... options) {
		return DropdownPayloads.gap(correct, options);
	}

	private static String payload(Object... segments) {
		return DropdownPayloads.json(DropdownPayloads.payload(segments));
	}

	/** Two gaps of two options each. */
	private static String twoGaps() {
		return payload(dd(0, "a", "b"), dd(0, "c", "d"));
	}

	@Test
	@DisplayName("[item-dropdown/R3-S1] A fully correct answer is correct, and the student reads its marks and accepted answers")
	void aFullyCorrectAnswerIsCorrect() {
		// given a logged-in student "Anna Smith" assigned to the course "English B1" (en, en) with a lesson open holding the dropdown item "Verbs"
		Open open = openItem("dropdown", "Verbs", payload(
				text("She "), dd(1, "go", "goes", "went"), text(" to school "), dd(0, "every day", "yesterday")));
		TestClient anna = loggedInAs("anna@example.com");

		// when Anna submits {"answer": [1, 0]} and then reads the answers of the lesson
		Response submitted = submitRaw(anna, open.course(), open.lesson(), open.item(), body("[1, 0]"));
		Response read = studentReads(anna, open.course(), open.lesson());

		// then the submit is 200 with exactly itemId, result, submittedAt, complete and units, the result "correct" and no accepted answer outside the units
		assertSubmitted(submitted, open.item(), "correct", completeUnits(2));
		EchoCheck.assertAbsent(bodyOutsideUnits(submitted, "acceptedAnswers"), "goes", "every day");
		// and the read has one entry with the exact properties, marks and accepted answers
		JsonNode entries = okEntries(read, 1);
		assertStudentChoiceEntry(entries.get(0), open.item(), "correct", "[1, 0]", false,
				"[[\"goes\"], [\"every day\"]]", "[\"correct\", \"correct\"]", completeUnits(2));
	}

	@Test
	@DisplayName("[item-dropdown/R3-S2] A wrong gap and an unanswered gap make the item wrong, in Russian, and a resubmit is checked again")
	void aWrongGapAndAnUnansweredGapMakeTheItemWrong() {
		// given a logged-in student "Анна Иванова" assigned to the course "Литература 9 класс" (ru, no target) with a lesson open holding the dropdown item "Лес"
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		Open open = openItemFor(teacher, "Литература 9 класс", "ru", null, "Анна Иванова", "anna@example.com",
				"dropdown", "Лес", payload(
						dd(1, "уж", "ёж", "лис"), dd(0, "ёлка", "сосна"), dd(1, "тихо", "шумно")));
		TestClient anna = loggedInAs("anna@example.com");

		// when she submits [0, null, 1] and reads, then [1, 0, 1] and reads again
		Response first = submitRaw(anna, open.course(), open.lesson(), open.item(), body("[0, null, 1]"));
		Response firstRead = studentReads(anna, open.course(), open.lesson());
		testClock().advance(Duration.ofMinutes(1));
		Response second = submitRaw(anna, open.course(), open.lesson(), open.item(), body("[1, 0, 1]"));
		Response secondRead = studentReads(anna, open.course(), open.lesson());

		// then the two submits are 200 with the results wrong and correct
		assertResults(List.of(first, second), open.item(), List.of(partialUnits(3), completeUnits(3)), "wrong",
				"correct");
		// and the first read has the result wrong with its answer, marks and accepted answers
		JsonNode firstEntries = okEntries(firstRead, 1);
		assertStudentChoiceEntry(firstEntries.get(0), open.item(), "wrong", "[0, null, 1]", false,
				"[[\"ёж\"], [\"ёлка\"], [\"шумно\"]]", "[\"wrong\", \"wrong\", \"correct\"]", partialUnits(3));
		// and the second read has the result correct, its marks and a later submittedAt
		JsonNode secondEntries = okEntries(secondRead, 1);
		assertStudentChoiceEntry(secondEntries.get(0), open.item(), "correct", "[1, 0, 1]", false,
				"[[\"ёж\"], [\"ёлка\"], [\"шумно\"]]", "[\"correct\", \"correct\", \"correct\"]", completeUnits(3));
		assertTrue(submittedAt(secondEntries.get(0)).isAfter(submittedAt(firstEntries.get(0))));
	}

	@Test
	@DisplayName("[item-dropdown/R3-S3] An index outside the options and an element of the wrong type are refused at the element")
	void anIndexOutsideTheOptionsAndAnElementOfTheWrongTypeAreRefused() {
		// given a logged-in student with an open lesson holding a dropdown item with two gaps, the first with 3 options and the second with 2
		Open open = openItem("dropdown", "Verbs", payload(dd(0, "a", "b", "c"), dd(0, "d", "e")));
		TestClient student = loggedInAs("anna@example.com");

		// when the student submits the thirteen refused answers and then [2, 1]
		List<Response> responses = submitAnswers(student, open,
				"[3, 0]", "[-1, 0]", "[0, 2]", "[3, 2]", "[\"1\", 0]", "[true, 0]", "[0, {}]", "[1.0, 0]", "[0, 1.5]",
				"[1e0, 0]", "[2147483648, 0]", "[3, \"x\"]", "[1, \"x\", 0]", "[2, 1]");

		// then the first thirteen are 400 VALIDATION_FAILED with the errors at the elements, one error per element
		assertRejected(responses, List.of(
				errors("answer[0]", "INVALID_FORMAT"),
				errors("answer[0]", "INVALID_FORMAT"),
				errors("answer[1]", "INVALID_FORMAT"),
				errors("answer[0]", "INVALID_FORMAT", "answer[1]", "INVALID_FORMAT"),
				errors("answer[0]", "INVALID_TYPE"),
				errors("answer[0]", "INVALID_TYPE"),
				errors("answer[1]", "INVALID_TYPE"),
				errors("answer[0]", "INVALID_TYPE"),
				errors("answer[1]", "INVALID_TYPE"),
				errors("answer[0]", "INVALID_TYPE"),
				errors("answer[0]", "INVALID_TYPE"),
				errors("answer[0]", "INVALID_FORMAT", "answer[1]", "INVALID_TYPE"),
				errors("answer", "TOO_LONG", "answer[1]", "INVALID_TYPE")), "2147483648", "1.5");
		// and the last is 200 and answers has only the row of the last submit
		assertSubmitted(responses.get(13), open.item(), "wrong", completeUnits(2));
		assertEquals(1, countAnswers());
		assertEquals(json("[2, 1]"), answerOf(readAnswer(open.student(), open.item())));
	}

	@Test
	@DisplayName("[item-dropdown/R3-S4] A wrong length, a non-list and a missing answer are refused, and null elements are accepted")
	void aWrongLengthANonListAndAMissingAnswerAreRefused() {
		// given a logged-in student with an open lesson holding a dropdown item with two gaps of two options each
		Open open = openItem("dropdown", "Verbs", twoGaps());
		TestClient student = loggedInAs("anna@example.com");

		// when the student submits the nine refused bodies and then {"answer": [null, null]}
		List<Response> responses = submitAll(student, open, open.item(),
				body("[1]"), body("[1, 0, 0]"), body("[]"), body("\"ab\""), body("5"), body("null"), "{}", "",
				"null", body("[null, null]"));

		// then the first nine are 400 VALIDATION_FAILED with the errors exactly as listed
		assertRejected(responses, List.of(
				errors("answer", "TOO_SHORT"),
				errors("answer", "TOO_LONG"),
				errors("answer", "TOO_SHORT"),
				errors("answer", "INVALID_TYPE"),
				errors("answer", "INVALID_TYPE"),
				errors("answer", "REQUIRED"),
				errors("answer", "REQUIRED"),
				errors("answer", "REQUIRED"),
				errors("answer", "REQUIRED")));
		// and the last response is 200 with the result null and answers has no row
		assertNothingStored(responses.get(9));
		assertEquals(0, countAnswers());
	}

	@Test
	@DisplayName("[item-dropdown/R3-S5] The teacher reads the marks and the accepted answers of the item as answered, after an edit")
	void theTeacherReadsTheMarksAndTheAcceptedAnswersAsAnswered() {
		// given teacher A with the course "English B1" (en, en), Anna assigned to it and the dropdown item "Verbs" answered with [0, 0]
		String answered = payload(dd(1, "go", "goes"), dd(0, "every day", "yesterday"));
		Open open = openItem("dropdown", "Verbs", answered);
		createAnswer(open.student(), open.item(), "wrong", "[0, 0]");
		// and teacher A edits the item to version 2 with the title "Tenses", the first gap with correct 0 and a third gap
		TestClient teacher = loggedInAs("a@example.com");
		succeeds(teacher.patch(itemUrl(open.course(), open.lesson(), open.part(), open.item()),
				editBody(1, "Tenses", DropdownPayloads.payload(
						dd(0, "go", "goes"), dd(0, "every day", "yesterday"), dd(1, "a", "b")))));
		TestClient anna = loggedInAs("anna@example.com");

		// when teacher A reads Anna's answers of the lesson and Anna reads her own
		Response teacherRead = teacherReads(teacher, open.course(), open.student(), open.lesson());
		Response studentRead = studentReads(anna, open.course(), open.lesson());

		// then the teacher's entry has the exact properties and the item as answered
		JsonNode teacherEntries = okEntries(teacherRead, 1);
		assertTeacherChoiceEntry(teacherEntries.get(0), open.item(), "wrong", "[0, 0]", true,
				"[[\"goes\"], [\"every day\"]]", "[\"wrong\", \"correct\"]", "dropdown", "Verbs", json(answered),
				completeUnits(2));
		// and Anna's entry has the same marks and accepted answers from the snapshot
		JsonNode studentEntries = okEntries(studentRead, 1);
		assertStudentChoiceEntry(studentEntries.get(0), open.item(), "wrong", "[0, 0]", true,
				"[[\"goes\"], [\"every day\"]]", "[\"wrong\", \"correct\"]", completeUnits(2));
	}

	@Test
	@DisplayName("[item-dropdown/R3-S6] A student answers only a dropdown item of a lesson open for them, and only their own teacher's")
	void aStudentAnswersOnlyAnItemOfAnOpenLessonOfTheirOwnTeacher() {
		// given teacher A with Anna and the lessons "Greetings" (open) and "Food" (closed), and teacher B with "Борис" and an open lesson, each with a dropdown item
		Access access = accessFixture("dropdown", twoGaps());
		TestClient anna = loggedInAs("anna@example.com");
		TestClient boris = loggedInAs("boris@example.com");
		TestClient teacher = loggedInAs("a@example.com");

		// when Anna submits [1, 0] to the item of "Food", to B's item with B's ids and to the item of "Greetings", "Борис" submits to A's item and teacher A submits to the item of "Greetings"
		String answer = body("[1, 0]");
		Response closedLesson = submitRaw(anna, access.a().course(), access.foodLesson(), access.foodItem(), answer);
		Response otherTeachers = submitRaw(anna, access.b().course(), access.b().lesson(), access.b().item(), answer);
		Response own = submitRaw(anna, access.a().course(), access.a().lesson(), access.a().item(), answer);
		Response otherStudent = submitRaw(boris, access.a().course(), access.a().lesson(), access.a().item(), answer);
		Response byTeacher = submitRaw(teacher, access.a().course(), access.a().lesson(), access.a().item(), answer);

		// then the refusals are as listed and answers has only Anna's row for the item of "Greetings"
		assertAccess(access, closedLesson, otherTeachers, own, otherStudent, byTeacher);
	}
}
