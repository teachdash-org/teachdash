package com.teachdash.answers.api;

import static com.teachdash.items.support.TrueFalsePayloads.statement;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.answers.support.ChoiceAnswersApiTest;
import com.teachdash.items.support.TrueFalsePayloads;
import com.teachdash.media.support.LogCapture;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** item-true-false R3: a student answers a true / false item with one value per statement. */
class TrueFalseAnswerTest extends ChoiceAnswersApiTest {

	private static String payload(Boolean allowNotStated, Object... statements) {
		return TrueFalsePayloads.json(TrueFalsePayloads.payloadWith(allowNotStated, statements));
	}

	/** Two statements, "true" and "false". */
	private static String twoStatements() {
		return TrueFalsePayloads.json(TrueFalsePayloads.payload(statement("One", "true"), statement("Two", "false")));
	}

	@Test
	@DisplayName("[item-true-false/R3-S1] A fully correct answer with a not-stated statement is correct, and the student reads its marks and accepted answers")
	void aFullyCorrectAnswerIsCorrect() {
		// given a logged-in student "Anna Smith" assigned to the course "English B1" (en, en) with a lesson open holding the true / false item "Facts" with allowNotStated true
		Open open = openItem("true-false", "Facts", payload(true,
				statement("The sun is a star.", "true"),
				statement("Cats can fly.", "false"),
				statement("The text names the cat's age.", "not-stated")));
		TestClient anna = loggedInAs("anna@example.com");

		// when Anna submits {"answer": ["true", "false", "not-stated"]} and then reads the answers of the lesson
		Response submitted = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body("[\"true\", \"false\", \"not-stated\"]"));
		Response read = studentReads(anna, open.course(), open.lesson());

		// then the submit is 200 with exactly itemId, result, submittedAt, complete and units and the result "correct"
		assertSubmitted(submitted, open.item(), "correct", completeUnits(3));
		// and the read has one entry with the exact properties, marks and accepted answers
		JsonNode entries = okEntries(read, 1);
		assertStudentChoiceEntry(entries.get(0), open.item(), "correct", "[\"true\", \"false\", \"not-stated\"]",
				false, "[[\"true\"], [\"false\"], [\"not-stated\"]]", "[\"correct\", \"correct\", \"correct\"]",
				completeUnits(3));
	}

	@Test
	@DisplayName("[item-true-false/R3-S2] A wrong value, a not-stated guess and an unanswered statement make the item wrong, in Russian")
	void aWrongValueAGuessAndAnUnansweredStatementMakeTheItemWrong() {
		// given a logged-in student "Анна Иванова" assigned to the course "Литература 9 класс" (ru, no target) with a lesson open holding the true / false item "Лес"
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		Open open = openItemFor(teacher, "Литература 9 класс", "ru", null, "Анна Иванова", "anna@example.com",
				"true-false", "Лес", payload(true,
						statement("Ёж живёт в лесу.", "true"),
						statement("Ёлка — это цветок.", "false"),
						statement("В тексте названа дата.", "not-stated")));
		TestClient anna = loggedInAs("anna@example.com");

		// when she submits ["false", null, "true"], then ["true", null, "not-stated"] and reads, then ["true", "false", "not-stated"] and reads again
		Response first = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body("[\"false\", null, \"true\"]"));
		Response second = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body("[\"true\", null, \"not-stated\"]"));
		Response firstRead = studentReads(anna, open.course(), open.lesson());
		Response third = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body("[\"true\", \"false\", \"not-stated\"]"));
		Response secondRead = studentReads(anna, open.course(), open.lesson());

		// then the three submits are 200 with the results wrong, wrong and correct
		assertResults(List.of(first, second, third), open.item(),
				List.of(partialUnits(3), partialUnits(3), completeUnits(3)), "wrong", "wrong", "correct");
		// and the first read has the result wrong, the answer, its marks and accepted answers
		JsonNode firstEntries = okEntries(firstRead, 1);
		assertStudentChoiceEntry(firstEntries.get(0), open.item(), "wrong", "[\"true\", null, \"not-stated\"]", false,
				"[[\"true\"], [\"false\"], [\"not-stated\"]]", "[\"correct\", \"wrong\", \"correct\"]",
				partialUnits(3));
		// and the second read has the result correct and its marks
		JsonNode secondEntries = okEntries(secondRead, 1);
		assertStudentChoiceEntry(secondEntries.get(0), open.item(), "correct", "[\"true\", \"false\", \"not-stated\"]",
				false, "[[\"true\"], [\"false\"], [\"not-stated\"]]", "[\"correct\", \"correct\", \"correct\"]",
				completeUnits(3));
	}

	@Test
	@DisplayName("[item-true-false/R3-S3] A not-stated value without the setting and any other string are refused at the element, without echo or log")
	void aNotStatedValueWithoutTheSettingAndAnyOtherStringAreRefused() {
		// given a logged-in student with an open lesson holding three true / false items "A" (allowNotStated true), "B" (false) and "C" (null) with two statements each
		Open a = openItem("true-false", "A", payload(true, statement("One", "true"), statement("Two", "false")));
		UUID itemB = createItem(a.teacher(), a.part(), "true-false", "B",
				payload(false, statement("One", "true"), statement("Two", "false")), 2, 1);
		UUID itemC = createItem(a.teacher(), a.part(), "true-false", "C",
				payload(null, statement("One", "true"), statement("Two", "false")), 3, 1);
		TestClient student = loggedInAs("anna@example.com");
		// and the log output being captured
		List<Response> responses = new ArrayList<>();
		String log;
		try (LogCapture capture = new LogCapture()) {
			// when the student submits the seven answers
			String notStated = body("[\"not-stated\", \"true\"]");
			responses.add(submitRaw(student, a.course(), a.lesson(), itemB, notStated));
			responses.add(submitRaw(student, a.course(), a.lesson(), itemC, notStated));
			responses.addAll(submitAnswers(student, a,
					"[\"true\", \"secretanswer\"]", "[\"TRUE\", \"\"]", "[5, true]", "[\"x\", \"true\", \"true\"]",
					"[\"not-stated\", \"false\"]"));
			log = capture.text();
		}

		// then the first six are 400 VALIDATION_FAILED with the errors exactly as listed
		assertRejected(responses, List.of(
				errors("answer[0]", "INVALID_FORMAT"),
				errors("answer[0]", "INVALID_FORMAT"),
				errors("answer[1]", "INVALID_FORMAT"),
				errors("answer[0]", "INVALID_FORMAT", "answer[1]", "INVALID_FORMAT"),
				errors("answer[0]", "INVALID_TYPE", "answer[1]", "INVALID_TYPE"),
				errors("answer", "TOO_LONG", "answer[0]", "INVALID_FORMAT")), "secretanswer");
		// and the last is 200
		assertSubmitted(responses.get(6), a.item(), "wrong", completeUnits(2));
		// and no body or captured log output contains "secretanswer"
		for (Response response : responses) {
			response.then().body(not(containsString("secretanswer")));
		}
		assertFalse(log.contains("secretanswer"));
		// and answers has only the row of the last submit
		assertEquals(1, countAnswers());
		assertEquals(json("[\"not-stated\", \"false\"]"), answerOf(readAnswer(a.student(), a.item())));
	}

	@Test
	@DisplayName("[item-true-false/R3-S4] A wrong length, a non-list and a missing answer are refused, and null elements are accepted")
	void aWrongLengthANonListAndAMissingAnswerAreRefused() {
		// given a logged-in student with an open lesson holding a true / false item with two statements
		Open open = openItem("true-false", "Facts", twoStatements());
		TestClient student = loggedInAs("anna@example.com");

		// when the student submits the eight refused bodies and then {"answer": [null, null]}
		List<Response> responses = submitAll(student, open, open.item(),
				body("[\"true\"]"), body("[\"true\", \"false\", \"true\"]"), body("[]"), body("\"true\""),
				body("null"), "{}", "", "null", body("[null, null]"));

		// then the first eight are 400 VALIDATION_FAILED with the errors exactly as listed
		assertRejected(responses, List.of(
				errors("answer", "TOO_SHORT"),
				errors("answer", "TOO_LONG"),
				errors("answer", "TOO_SHORT"),
				errors("answer", "INVALID_TYPE"),
				errors("answer", "REQUIRED"),
				errors("answer", "REQUIRED"),
				errors("answer", "REQUIRED"),
				errors("answer", "REQUIRED")));
		// and the last response is 200 with the result null and answers has no row
		assertNothingStored(responses.get(8));
		assertEquals(0, countAnswers());
	}

	@Test
	@DisplayName("[item-true-false/R3-S5] The teacher reads the marks and the accepted answers of the item as answered, after an edit")
	void theTeacherReadsTheMarksAndTheAcceptedAnswersAsAnswered() {
		// given teacher A with the course "English B1" (en, en), Anna assigned to it and the true / false item "Facts" answered with ["true", "true"]
		String answered = TrueFalsePayloads.json(TrueFalsePayloads.payload(
				statement("The sun is a star.", "true"), statement("Cats can fly.", "false")));
		Open open = openItem("true-false", "Facts", answered);
		createAnswer(open.student(), open.item(), "wrong", "[\"true\", \"true\"]");
		// and teacher A edits the item to version 2 with the answers swapped and a third statement
		TestClient teacher = loggedInAs("a@example.com");
		succeeds(teacher.patch(itemUrl(open.course(), open.lesson(), open.part(), open.item()),
				editBody(1, "Facts", TrueFalsePayloads.payload(
						statement("The sun is a star.", "false"), statement("Cats can fly.", "true"),
						statement("Water is wet.", "true")))));
		TestClient anna = loggedInAs("anna@example.com");

		// when teacher A reads Anna's answers of the lesson and Anna reads her own
		Response teacherRead = teacherReads(teacher, open.course(), open.student(), open.lesson());
		Response studentRead = studentReads(anna, open.course(), open.lesson());

		// then the teacher's entry has the exact properties and the item as answered
		JsonNode teacherEntries = okEntries(teacherRead, 1);
		assertTeacherChoiceEntry(teacherEntries.get(0), open.item(), "wrong", "[\"true\", \"true\"]", true,
				"[[\"true\"], [\"false\"]]", "[\"correct\", \"wrong\"]", "true-false", "Facts", json(answered),
				completeUnits(2));
		// and Anna's entry has the same marks and accepted answers from the snapshot
		JsonNode studentEntries = okEntries(studentRead, 1);
		assertStudentChoiceEntry(studentEntries.get(0), open.item(), "wrong", "[\"true\", \"true\"]", true,
				"[[\"true\"], [\"false\"]]", "[\"correct\", \"wrong\"]", completeUnits(2));
	}

	@Test
	@DisplayName("[item-true-false/R3-S6] A student answers only a true / false item of a lesson open for them, and only their own teacher's")
	void aStudentAnswersOnlyAnItemOfAnOpenLessonOfTheirOwnTeacher() {
		// given teacher A with Anna and the lessons "Greetings" (open) and "Food" (closed), and teacher B with "Борис" and an open lesson, each with a true / false item
		Access access = accessFixture("true-false", twoStatements());
		TestClient anna = loggedInAs("anna@example.com");
		TestClient boris = loggedInAs("boris@example.com");
		TestClient teacher = loggedInAs("a@example.com");

		// when Anna submits a valid answer to the item of "Food", to B's item with B's ids and to the item of "Greetings", "Борис" submits to A's item and teacher A submits to the item of "Greetings"
		String answer = body("[\"true\", \"false\"]");
		Response closedLesson = submitRaw(anna, access.a().course(), access.foodLesson(), access.foodItem(), answer);
		Response otherTeachers = submitRaw(anna, access.b().course(), access.b().lesson(), access.b().item(), answer);
		Response own = submitRaw(anna, access.a().course(), access.a().lesson(), access.a().item(), answer);
		Response otherStudent = submitRaw(boris, access.a().course(), access.a().lesson(), access.a().item(), answer);
		Response byTeacher = submitRaw(teacher, access.a().course(), access.a().lesson(), access.a().item(), answer);

		// then the refusals are as listed and answers has only Anna's row for the item of "Greetings"
		assertAccess(access, closedLesson, otherTeachers, own, otherStudent, byTeacher);
	}
}
