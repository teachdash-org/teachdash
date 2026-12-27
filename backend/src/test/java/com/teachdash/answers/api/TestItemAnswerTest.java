package com.teachdash.answers.api;

import static com.teachdash.items.support.ChoicePayloads.option;
import static com.teachdash.items.support.ChoicePayloads.optionsOf;
import static com.teachdash.items.support.ChoicePayloads.question;
import static com.teachdash.items.support.ChoicePayloads.questionWith;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.answers.support.ChoiceAnswersApiTest;
import com.teachdash.items.support.ChoicePayloads;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** item-test R4: a student answers a test item with the selected option indexes per question. */
class TestItemAnswerTest extends ChoiceAnswersApiTest {

	private static String payload(Object... questions) {
		return ChoicePayloads.json(ChoicePayloads.payload(questions));
	}

	/** "Pick the fruits." (multiple, apple and pear correct) and "What do you think?" (no correct option). */
	private static String fruitsAndOpinion() {
		return payload(
				questionWith("Pick the fruits.", true, option("apple", true), option("pear", true),
						option("bread", false)),
				question("What do you think?", option("Yes", false), option("No", false)));
	}

	/** Two questions, each with option 0 correct and option 1 wrong. */
	private static String twoQuestions() {
		return payload(
				question("Q1", option("A", true), option("B", false)),
				question("Q2", option("A", true), option("B", false)));
	}

	@Test
	@DisplayName("[item-test/R4-S1] A fully correct answer is correct in any index order, and the student reads its marks and accepted answers")
	void aFullyCorrectAnswerIsCorrectInAnyIndexOrder() {
		// given a logged-in student "Anna Smith" assigned to the course "English B1" (en, en) with a lesson open holding the test item "Quiz"
		Open open = openItem("test", "Quiz", payload(
				questionWith("Pick the fruits.", true, option("apple", true), option("pear", true),
						option("bread", false)),
				question("Capital of France?", option("Paris", true), option("Rome", false), option("Oslo", false)),
				question("What do you think?", option("Yes", false), option("No", false))));
		TestClient anna = loggedInAs("anna@example.com");

		// when Anna submits {"answer": [[1, 0], [0], []]} and then reads the answers of the lesson
		Response submitted = submitRaw(anna, open.course(), open.lesson(), open.item(), body("[[1, 0], [0], []]"));
		Response read = studentReads(anna, open.course(), open.lesson());

		// then the submit is 200 with exactly itemId, result, submittedAt, complete and units and the result "correct"
		assertSubmitted(submitted, open.item(), "correct", completeUnits(3));
		// and the read has one entry with the exact properties, marks and accepted answers
		JsonNode entries = okEntries(read, 1);
		assertStudentChoiceEntry(entries.get(0), open.item(), "correct", "[[1, 0], [0], []]", false,
				"[[\"apple\", \"pear\"], [\"Paris\"], []]", "[\"correct\", \"correct\", \"correct\"]",
				completeUnits(3));
	}

	@Test
	@DisplayName("[item-test/R4-S2] A missing, an extra or a wrong option makes the question wrong, in Russian, and a resubmit is checked again")
	void aMissingAnExtraOrAWrongOptionMakesTheQuestionWrong() {
		// given a logged-in student "Анна Иванова" assigned to the course "Литература 9 класс" (ru, no target) with a lesson open holding the test item "Лес"
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		Open open = openItemFor(teacher, "Литература 9 класс", "ru", null, "Анна Иванова", "anna@example.com", "test",
				"Лес", payload(
						questionWith("Кто живёт в лесу?", true, option("ёж", true), option("лиса", true),
								option("стол", false)),
						question("Что растёт?", option("дом", false), option("ёлка", true))));
		TestClient anna = loggedInAs("anna@example.com");

		// when she submits [[0], [0]], [[0, 1, 2], [0]] and [[0, 1], [0]] and reads, then [[1, 0], [1]] and reads again
		Response first = submitRaw(anna, open.course(), open.lesson(), open.item(), body("[[0], [0]]"));
		Response second = submitRaw(anna, open.course(), open.lesson(), open.item(), body("[[0, 1, 2], [0]]"));
		Response third = submitRaw(anna, open.course(), open.lesson(), open.item(), body("[[0, 1], [0]]"));
		Response firstRead = studentReads(anna, open.course(), open.lesson());
		testClock().advance(Duration.ofMinutes(1));
		Response fourth = submitRaw(anna, open.course(), open.lesson(), open.item(), body("[[1, 0], [1]]"));
		Response secondRead = studentReads(anna, open.course(), open.lesson());

		// then the four submits are 200 with the results wrong, wrong, wrong and correct
		assertResults(List.of(first, second, third, fourth), open.item(),
				List.of(completeUnits(2), completeUnits(2), completeUnits(2), completeUnits(2)), "wrong", "wrong",
				"wrong", "correct");
		// and the first read has the result wrong, its marks and accepted answers
		JsonNode firstEntries = okEntries(firstRead, 1);
		assertStudentChoiceEntry(firstEntries.get(0), open.item(), "wrong", "[[0, 1], [0]]", false,
				"[[\"ёж\", \"лиса\"], [\"ёлка\"]]", "[\"correct\", \"wrong\"]", completeUnits(2));
		// and the second read has the result correct, its marks and a later submittedAt
		JsonNode secondEntries = okEntries(secondRead, 1);
		assertStudentChoiceEntry(secondEntries.get(0), open.item(), "correct", "[[0, 1], [1]]", false,
				"[[\"ёж\", \"лиса\"], [\"ёлка\"]]", "[\"correct\", \"correct\"]", completeUnits(2));
		assertTrue(submittedAt(secondEntries.get(0)).isAfter(submittedAt(firstEntries.get(0))));
	}

	@Test
	@DisplayName("[item-test/R4-S3] An unanswered question is wrong, as a null element and as an empty list")
	void anUnansweredQuestionIsWrong() {
		// given a logged-in student with an open lesson holding a test item with two questions, each with option 0 correct and option 1 wrong
		Open open = openItem("test", "Quiz", twoQuestions());
		TestClient student = loggedInAs("anna@example.com");

		// when the student submits [null, [0]] and reads, then [[], [0]] and reads again, then [[0], [0]]
		Response first = submitRaw(student, open.course(), open.lesson(), open.item(), body("[null, [0]]"));
		Response firstRead = studentReads(student, open.course(), open.lesson());
		Response second = submitRaw(student, open.course(), open.lesson(), open.item(), body("[[], [0]]"));
		Response secondRead = studentReads(student, open.course(), open.lesson());
		Response third = submitRaw(student, open.course(), open.lesson(), open.item(), body("[[0], [0]]"));

		// then all three responses are 200 with the results wrong, wrong and correct
		assertResults(List.of(first, second, third), open.item(),
				List.of(partialUnits(2), partialUnits(2), completeUnits(2)), "wrong", "wrong", "correct");
		// and the first read has the answer [null, [0]] and the marks [wrong, correct]
		JsonNode firstEntries = okEntries(firstRead, 1);
		assertStudentChoiceEntry(firstEntries.get(0), open.item(), "wrong", "[null, [0]]", false,
				"[[\"A\"], [\"A\"]]", "[\"wrong\", \"correct\"]", partialUnits(2));
		// and the second read has the answer [null, [0]] still and the marks [wrong, correct]
		JsonNode secondEntries = okEntries(secondRead, 1);
		assertStudentChoiceEntry(secondEntries.get(0), open.item(), "wrong", "[null, [0]]", false,
				"[[\"A\"], [\"A\"]]", "[\"wrong\", \"correct\"]", partialUnits(2));
	}

	@Test
	@DisplayName("[item-test/R4-S4] A question with no correct option is correct exactly when nothing is selected")
	void aQuestionWithNoCorrectOptionIsCorrectExactlyWhenNothingIsSelected() {
		// given a logged-in student with an open lesson holding a test item with the questions "Pick the fruits." and "What do you think?"
		Open open = openItem("test", "Quiz", fruitsAndOpinion());
		TestClient student = loggedInAs("anna@example.com");

		// when the student submits [[0, 1], [1]], [[0, 1], null] and [[0, 1], []], reading the answers after each
		Response first = submitRaw(student, open.course(), open.lesson(), open.item(), body("[[0, 1], [1]]"));
		Response firstRead = studentReads(student, open.course(), open.lesson());
		Response second = submitRaw(student, open.course(), open.lesson(), open.item(), body("[[0, 1], null]"));
		Response secondRead = studentReads(student, open.course(), open.lesson());
		Response third = submitRaw(student, open.course(), open.lesson(), open.item(), body("[[0, 1], []]"));
		Response thirdRead = studentReads(student, open.course(), open.lesson());

		// then the responses are 200 with the results wrong, wrong and correct
		assertResults(List.of(first, second, third), open.item(),
				List.of(completeUnits(2), completeUnits(2), completeUnits(2)), "wrong", "wrong", "correct");
		// and the three reads have the marks and the accepted answers as listed, the null question keeping [1]
		String accepted = "[[\"apple\", \"pear\"], []]";
		assertStudentChoiceEntry(okEntries(firstRead, 1).get(0), open.item(), "wrong", "[[0, 1], [1]]", false,
				accepted, "[\"correct\", \"wrong\"]", completeUnits(2));
		assertStudentChoiceEntry(okEntries(secondRead, 1).get(0), open.item(), "wrong", "[[0, 1], [1]]", false,
				accepted, "[\"correct\", \"wrong\"]", completeUnits(2));
		assertStudentChoiceEntry(okEntries(thirdRead, 1).get(0), open.item(), "correct", "[[0, 1], []]", false,
				accepted, "[\"correct\", \"correct\"]", completeUnits(2));
	}

	@Test
	@DisplayName("[item-test/R4-S5] An index out of range, a repeat and several indexes without `multiple` are refused at the question")
	void anIndexOutOfRangeARepeatAndSeveralIndexesWithoutMultipleAreRefused() {
		// given a logged-in student with an open lesson holding a test item with the questions "Q1" (multiple true), "Q2" (no multiple) and "Q3" (multiple false)
		Open open = openItem("test", "Quiz", payload(
				questionWith("Q1", true, option("a", true), option("b", false), option("c", false)),
				question("Q2", option("a", true), option("b", false), option("c", false)),
				questionWith("Q3", false, option("a", true), option("b", false))));
		TestClient student = loggedInAs("anna@example.com");

		// when the student submits the eight refused answers and then [[0, 2], [2], [1]]
		List<Response> responses = submitAnswers(student, open,
				"[[3], [0], [0]]", "[[-1], [0], [0]]", "[[0, 0], [0], [0]]", "[[0], [0, 1], [0]]",
				"[[0], [0], [0, 1]]", "[[3], [0, 1], [2]]", "[[0, 0, 9], [0], [0]]", "[[3], [0]]",
				"[[0, 2], [2], [1]]");

		// then the first eight are 400 VALIDATION_FAILED with the errors at the question, none echoing a sent value
		assertRejected(responses, List.of(
				errors("answer[0]", "INVALID_FORMAT"),
				errors("answer[0]", "INVALID_FORMAT"),
				errors("answer[0]", "INVALID_FORMAT"),
				errors("answer[1]", "INVALID_FORMAT"),
				errors("answer[2]", "INVALID_FORMAT"),
				errors("answer[0]", "INVALID_FORMAT", "answer[1]", "INVALID_FORMAT", "answer[2]", "INVALID_FORMAT"),
				errors("answer[0]", "INVALID_FORMAT"),
				errors("answer", "TOO_SHORT", "answer[0]", "INVALID_FORMAT")), "[3]", "[-1]");
		// and the ninth is 200 and answers has only the row of the last submit
		assertSubmitted(responses.get(8), open.item(), "wrong", completeUnits(3));
		assertEquals(1, countAnswers());
		assertEquals(json("[[0, 2], [2], [1]]"), answerOf(readAnswer(open.student(), open.item())));
	}

	@Test
	@DisplayName("[item-test/R4-S6] A wrong length, a non-list and an element of the wrong type are refused, and null elements are accepted")
	void aWrongLengthANonListAndAnElementOfTheWrongTypeAreRefused() {
		// given a logged-in student with an open lesson holding a test item with two questions of two options each
		Open open = openItem("test", "Quiz", twoQuestions());
		TestClient student = loggedInAs("anna@example.com");

		// when the student submits the eight bodies, the ten elements of the wrong type and then [null, null]
		List<Response> lengths = submitAll(student, open, open.item(),
				body("[[0]]"), body("[[0], [0], [0]]"), body("[]"), body("\"ab\""), body("null"), "{}", "", "null");
		List<Response> types = submitAnswers(student, open,
				"[0, [0]]", "[\"a\", [0]]", "[[0], {}]", "[[\"0\"], [0]]", "[[0], [null]]", "[[\"a\", 0], [0]]",
				"[[1.0], [0]]", "[[0], [1.5]]", "[[2147483648], [0]]", "[[0], \"x\", [0]]");
		Response accepted = submitRaw(student, open.course(), open.lesson(), open.item(), body("[null, null]"));

		// then the first eight are 400 VALIDATION_FAILED with the errors exactly as listed
		assertRejected(lengths, List.of(
				errors("answer", "TOO_SHORT"),
				errors("answer", "TOO_LONG"),
				errors("answer", "TOO_SHORT"),
				errors("answer", "INVALID_TYPE"),
				errors("answer", "REQUIRED"),
				errors("answer", "REQUIRED"),
				errors("answer", "REQUIRED"),
				errors("answer", "REQUIRED")));
		// and the next ten are 400 with one INVALID_TYPE at the question, and TOO_LONG with it for the tenth
		assertRejected(types, List.of(
				errors("answer[0]", "INVALID_TYPE"),
				errors("answer[0]", "INVALID_TYPE"),
				errors("answer[1]", "INVALID_TYPE"),
				errors("answer[0]", "INVALID_TYPE"),
				errors("answer[1]", "INVALID_TYPE"),
				errors("answer[0]", "INVALID_TYPE"),
				errors("answer[0]", "INVALID_TYPE"),
				errors("answer[1]", "INVALID_TYPE"),
				errors("answer[0]", "INVALID_TYPE"),
				errors("answer", "TOO_LONG", "answer[1]", "INVALID_TYPE")), "2147483648", "1.5");
		// and the last is 200 with the result null and leaves no row
		assertNothingStored(accepted);
		assertEquals(0, countAnswers());
	}

	@Test
	@DisplayName("[item-test/R4-S7] The teacher reads the marks and the accepted answers of the item as answered, after an edit")
	void theTeacherReadsTheMarksAndTheAcceptedAnswersAsAnswered() {
		// given teacher A with the course "English B1" (en, en), Anna assigned to it and the test item "Quiz" answered with [[0], [0]]
		String answered = payload(
				questionWith("Pick the fruits.", true, option("apple", true), option("pear", true),
						option("bread", false)),
				question("Capital of France?", option("Paris", true), option("Rome", false)));
		Open open = openItem("test", "Quiz", answered);
		createAnswer(open.student(), open.item(), "wrong", "[[0], [0]]");
		// and teacher A edits the item to version 2 with "bread" correct and a third question
		TestClient teacher = loggedInAs("a@example.com");
		succeeds(teacher.patch(itemUrl(open.course(), open.lesson(), open.part(), open.item()),
				editBody(1, "Quiz", ChoicePayloads.payload(
						questionWith("Pick the fruits.", true, option("apple", true), option("pear", true),
								option("bread", true)),
						question("Capital of France?", option("Paris", true), option("Rome", false)),
						question("Q3", optionsOf("x", "y"))))));
		TestClient anna = loggedInAs("anna@example.com");

		// when teacher A reads Anna's answers of the lesson and Anna reads her own
		Response teacherRead = teacherReads(teacher, open.course(), open.student(), open.lesson());
		Response studentRead = studentReads(anna, open.course(), open.lesson());

		// then the teacher's entry has the exact properties and the item as answered
		JsonNode teacherEntries = okEntries(teacherRead, 1);
		assertTeacherChoiceEntry(teacherEntries.get(0), open.item(), "wrong", "[[0], [0]]", true,
				"[[\"apple\", \"pear\"], [\"Paris\"]]", "[\"wrong\", \"correct\"]", "test", "Quiz", json(answered),
				completeUnits(2));
		// and Anna's entry has the same marks and accepted answers from the snapshot
		JsonNode studentEntries = okEntries(studentRead, 1);
		assertStudentChoiceEntry(studentEntries.get(0), open.item(), "wrong", "[[0], [0]]", true,
				"[[\"apple\", \"pear\"], [\"Paris\"]]", "[\"wrong\", \"correct\"]", completeUnits(2));
	}

	@Test
	@DisplayName("[item-test/R4-S8] A student answers only a test item of a lesson open for them, and only their own teacher's")
	void aStudentAnswersOnlyAnItemOfAnOpenLessonOfTheirOwnTeacher() {
		// given teacher A with Anna and the lessons "Greetings" (open) and "Food" (closed), and teacher B with "Борис" and an open lesson, each with a test item
		Access access = accessFixture("test", twoQuestions());
		TestClient anna = loggedInAs("anna@example.com");
		TestClient boris = loggedInAs("boris@example.com");
		TestClient teacher = loggedInAs("a@example.com");

		// when Anna submits a valid answer to the item of "Food", to B's item with B's ids and to the item of "Greetings", "Борис" submits to A's item and teacher A submits to the item of "Greetings"
		String answer = body("[[0], [0]]");
		Response closedLesson = submitRaw(anna, access.a().course(), access.foodLesson(), access.foodItem(), answer);
		Response otherTeachers = submitRaw(anna, access.b().course(), access.b().lesson(), access.b().item(), answer);
		Response own = submitRaw(anna, access.a().course(), access.a().lesson(), access.a().item(), answer);
		Response otherStudent = submitRaw(boris, access.a().course(), access.a().lesson(), access.a().item(), answer);
		Response byTeacher = submitRaw(teacher, access.a().course(), access.a().lesson(), access.a().item(), answer);

		// then the refusals are as listed and answers has only Anna's row for the item of "Greetings"
		assertAccess(access, closedLesson, otherTeachers, own, otherStudent, byTeacher);
	}
}
