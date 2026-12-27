package com.teachdash.answers.api;

import static com.teachdash.answers.support.AnswerJson.jsonStrings;
import static com.teachdash.items.support.MatchingPayloads.pair;
import static com.teachdash.items.support.MatchingPayloads.withExtraRights;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.answers.support.ChoiceAnswersApiTest;
import com.teachdash.items.domain.matching.MatchingItemType;
import com.teachdash.items.support.MatchingPayloads;
import com.teachdash.media.support.LogCapture;
import com.teachdash.support.EchoCheck;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** item-matching R3: a student answers a matching item with the right chosen for each left item. */
class MatchingAnswerTest extends ChoiceAnswersApiTest {

	private static final String ANIMALS = MatchingPayloads.json(MatchingPayloads.payload(
			pair("apple", "яблоко"), pair("dog", "собака"), pair("house", "дом")));

	/** The English item of item-matching R4-S9, with the given extra rights and the right of "Anna". */
	private static String hobbies(String annasRight, String... extraRights) {
		return MatchingPayloads.json(withExtraRights(MatchingPayloads.payload(
				pair("Anna", annasRight), pair("Ben", "swimming"), pair("Clara", "drawing")), extraRights));
	}

	private static boolean logHolds(LogCapture capture, String ascii) {
		return Pattern.compile("\\b" + Pattern.quote(ascii) + "\\b").matcher(capture.text()).find();
	}

	@Test
	@DisplayName("[item-matching/R3-S1] A correct matching answer is correct, and the student reads its marks and accepted answers")
	void aCorrectAnswerIsCorrect() {
		// given a logged-in student "Anna Smith" assigned to the course "English B1" (en, en) of teacher A, with a lesson open holding the matching item "Animals" and the injected clock fixed
		Open open = openItem("matching", "Animals", ANIMALS);
		TestClient anna = loggedInAs("anna@example.com");

		// when Anna submits the three rights in order and then reads the answers of the lesson
		Response submitted = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body(jsonStrings("яблоко", "собака", "дом")));
		Response read = studentReads(anna, open.course(), open.lesson());

		// then the matching type is checked automatically
		assertTrue(new MatchingItemType().autoChecked());
		// and the submit is 200 with exactly itemId, result, submittedAt, complete and units, the result "correct" and no right outside the units
		assertSubmitted(submitted, open.item(), "correct", completeUnits(3));
		EchoCheck.assertAbsent(bodyOutsideUnits(submitted, "acceptedAnswers"), "яблоко", "собака", "дом");
		// and the read has one entry with the exact properties, marks and accepted answers
		JsonNode entries = okEntries(read, 1);
		assertStudentChoiceEntry(entries.get(0), open.item(), "correct", "[\"яблоко\", \"собака\", \"дом\"]", false,
				"[[\"яблоко\"], [\"собака\"], [\"дом\"]]", "[\"correct\", \"correct\", \"correct\"]", completeUnits(3));
	}

	@Test
	@DisplayName("[item-matching/R3-S2] A partly wrong answer is wrong with a mark per left item, an unanswered left item is wrong, and a resubmit is checked again")
	void aPartlyWrongAnswerIsWrongWithAMarkPerLeftItem() {
		// given a logged-in student "Anna Smith" assigned to the course "English B1" (en, en) with a lesson open holding the matching item "Animals"
		Open open = openItem("matching", "Animals", ANIMALS);
		TestClient anna = loggedInAs("anna@example.com");

		// when Anna submits an answer with nulls and reads, then a partly swapped one and reads, then the correct answer and reads
		Response first = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body("[null, \"собака\", null]"));
		Response firstRead = studentReads(anna, open.course(), open.lesson());
		testClock().advance(Duration.ofMinutes(1));
		Response second = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body("[\"дом\", null, \"яблоко\"]"));
		Response secondRead = studentReads(anna, open.course(), open.lesson());
		testClock().advance(Duration.ofMinutes(1));
		Response third = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body(jsonStrings("яблоко", "собака", "дом")));
		Response thirdRead = studentReads(anna, open.course(), open.lesson());

		// then the three submits are 200 with the results wrong, wrong and correct
		assertResults(List.of(first, second, third), open.item(),
				List.of(partialUnits(3), completeUnits(3), completeUnits(3)), "wrong", "wrong", "correct");
		// and the first read has the result wrong, the answer as sent, its marks and accepted answers
		JsonNode firstEntries = okEntries(firstRead, 1);
		assertStudentChoiceEntry(firstEntries.get(0), open.item(), "wrong", "[null, \"собака\", null]", false,
				"[[\"яблоко\"], [\"собака\"], [\"дом\"]]", "[\"wrong\", \"correct\", \"wrong\"]", partialUnits(3));
		// and the second read keeps "собака" and has its marks
		JsonNode secondEntries = okEntries(secondRead, 1);
		assertStudentChoiceEntry(secondEntries.get(0), open.item(), "wrong", "[\"дом\", \"собака\", \"яблоко\"]", false,
				"[[\"яблоко\"], [\"собака\"], [\"дом\"]]", "[\"wrong\", \"correct\", \"wrong\"]", completeUnits(3));
		// and the third read has the result correct, its marks and a later submittedAt
		JsonNode thirdEntries = okEntries(thirdRead, 1);
		assertStudentChoiceEntry(thirdEntries.get(0), open.item(), "correct", "[\"яблоко\", \"собака\", \"дом\"]",
				false, "[[\"яблоко\"], [\"собака\"], [\"дом\"]]", "[\"correct\", \"correct\", \"correct\"]",
				completeUnits(3));
		assertTrue(submittedAt(thirdEntries.get(0)).isAfter(submittedAt(firstEntries.get(0))));
	}

	@Test
	@DisplayName("[item-matching/R3-S3] In a Russian course the texts are compared exactly, so \"ё\" and \"е\" are different")
	void inARussianCourseTheTextsAreComparedExactly() {
		// given a logged-in student "Анна Иванова" in the course "Литература 9 класс" (ru, no target) with the matching item "Слова"
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		Open open = openItemFor(teacher, "Литература 9 класс", "ru", null, "Анна Иванова", "anna.i@example.com",
				"matching", "Слова", MatchingPayloads.json(MatchingPayloads.payload(
						pair("Зверь", "ёж"), pair("Новогодняя", "ёлка"), pair("Обычная", "елка"))));
		TestClient anna = loggedInAs("anna.i@example.com");

		// when "Анна Иванова" submits the three answers, reads, and then submits the correct one
		Response first = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body(jsonStrings("ёж", "елка", "ёлка")));
		Response second = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body(jsonStrings("еж", "ёлка", "елка")));
		Response third = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body(jsonStrings("Ёж", "ёлка", "елка")));
		Response read = studentReads(anna, open.course(), open.lesson());
		Response fourth = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body(jsonStrings("ёж", "ёлка", "елка")));

		// then the first submit is 200 wrong
		assertSubmitted(first, open.item(), "wrong", completeUnits(3));
		// and the second and the third are 400 at answer[0] without the sent value
		assertErrors(second, errors("answer[0]", "INVALID_FORMAT"), "еж");
		assertErrors(third, errors("answer[0]", "INVALID_FORMAT"), "Ёж");
		// and the read has the first answer with its marks and accepted answers
		JsonNode entries = okEntries(read, 1);
		assertStudentChoiceEntry(entries.get(0), open.item(), "wrong", "[\"ёж\", \"елка\", \"ёлка\"]", false,
				"[[\"ёж\"], [\"ёлка\"], [\"елка\"]]", "[\"correct\", \"wrong\", \"wrong\"]", completeUnits(3));
		// and the last submit is 200 correct
		assertSubmitted(fourth, open.item(), "correct", completeUnits(3));
	}

	@Test
	@DisplayName("[item-matching/R3-S4] A wrong length, a non-list and a missing answer are refused")
	void aWrongLengthANonListAndAMissingAnswerAreRefused() {
		// given a logged-in student with an open lesson holding a matching item with three pairs
		Open open = openItem("matching", "Animals", ANIMALS);
		TestClient student = loggedInAs("anna@example.com");

		// when the student submits the ten bodies
		List<Response> responses = submitAll(student, open, open.item(),
				body(jsonStrings("яблоко", "собака")), body(jsonStrings("яблоко", "собака", "дом", "дом")), body("[]"),
				body("\"яблоко\""), body("5"), body("null"), "{}", "", "null",
				body(jsonStrings("x", "собака", "дом", "y")));

		// then the responses are 400 VALIDATION_FAILED with the errors exactly as listed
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
		// and answers has no row
		assertEquals(0, countAnswers());
	}

	@Test
	@DisplayName("[item-matching/R3-S5] An element that is not a right, a wrong JSON type and a repeated right are refused at the element without echo")
	void anElementThatIsNotARightIsRefusedWithoutEcho() {
		// given a logged-in student with an open lesson holding a matching item with three pairs, no answer yet, and the log output being captured
		Open open = openItem("matching", "Animals", ANIMALS);
		TestClient student = loggedInAs("anna@example.com");

		try (LogCapture capture = new LogCapture()) {
			// when the student submits the eleven bodies
			List<Response> responses = submitAll(student, open, open.item(),
					body("[5, \"собака\", \"дом\"]"), body("[true, {}, [\"яблоко\"]]"),
					body(jsonStrings("cat", "собака", "дом")), body(jsonStrings("apple", "dog", "house")),
					body(jsonStrings("Яблоко", "собака", "дом")), body(jsonStrings(" яблоко", "собака", "дом ")),
					body(jsonStrings("", "собака", "дом")), body(jsonStrings("яблоко", "яблоко", "дом")),
					body(jsonStrings("яблоко", "яблоко", "яблоко")), body(jsonStrings("дом", "собака", "дом")),
					body("[\"яблоко\", null, \"яблоко\"]"));

			// then every response is 400 with the errors exactly as listed and no sent value that is not a right
			assertRejected(responses, List.of(
					errors("answer[0]", "INVALID_TYPE"),
					errors("answer[0]", "INVALID_TYPE", "answer[1]", "INVALID_TYPE", "answer[2]", "INVALID_TYPE"),
					errors("answer[0]", "INVALID_FORMAT"),
					errors("answer[0]", "INVALID_FORMAT", "answer[1]", "INVALID_FORMAT", "answer[2]",
							"INVALID_FORMAT"),
					errors("answer[0]", "INVALID_FORMAT"),
					errors("answer[0]", "INVALID_FORMAT", "answer[2]", "INVALID_FORMAT"),
					errors("answer[0]", "INVALID_FORMAT"),
					errors("answer[1]", "INVALID_FORMAT"),
					errors("answer[1]", "INVALID_FORMAT", "answer[2]", "INVALID_FORMAT"),
					errors("answer[2]", "INVALID_FORMAT"),
					errors("answer[2]", "INVALID_FORMAT")), "cat", "Яблоко", "apple");
			// and no captured log output contains a sent value that is not a right
			assertFalse(logHolds(capture, "cat"), "The log holds cat");
			assertFalse(logHolds(capture, "apple"), "The log holds apple");
			assertFalse(capture.text().contains("Яблоко"), "The log holds Яблоко");
			// and answers has no row
			assertEquals(0, countAnswers());
		}
	}

	@Test
	@DisplayName("[item-matching/R3-S6] The marks and accepted answers come from the item as answered, after an edit")
	void theMarksAndAcceptedAnswersComeFromTheItemAsAnswered() {
		// given teacher A with the course "English B1" (en, en), Anna assigned and the matching item "Animals" answered with a swap
		Open open = openItem("matching", "Animals", ANIMALS);
		createAnswer(open.student(), open.item(), "wrong", "[\"собака\", \"яблоко\", \"дом\"]");
		// and teacher A edits the item to version 2 with the title "Pets" and other pairs
		TestClient teacher = loggedInAs("a@example.com");
		succeeds(teacher.patch(itemUrl(open.course(), open.lesson(), open.part(), open.item()),
				editBody(1, "Pets", MatchingPayloads.payload(pair("apple", "собака"), pair("dog", "яблоко"),
						pair("house", "дом")))));
		TestClient anna = loggedInAs("anna@example.com");

		// when teacher A reads Anna's answers of the lesson and Anna reads her own
		Response teacherRead = teacherReads(teacher, open.course(), open.student(), open.lesson());
		Response studentRead = studentReads(anna, open.course(), open.lesson());

		// then the teacher's entry has the exact properties and the item as answered
		JsonNode teacherEntries = okEntries(teacherRead, 1);
		assertTeacherChoiceEntry(teacherEntries.get(0), open.item(), "wrong", "[\"собака\", \"яблоко\", \"дом\"]",
				true, "[[\"яблоко\"], [\"собака\"], [\"дом\"]]", "[\"wrong\", \"wrong\", \"correct\"]", "matching",
				"Animals", json(ANIMALS), completeUnits(3));
		// and Anna's entry has the same marks and accepted answers from the snapshot
		JsonNode studentEntries = okEntries(studentRead, 1);
		assertStudentChoiceEntry(studentEntries.get(0), open.item(), "wrong", "[\"собака\", \"яблоко\", \"дом\"]",
				true, "[[\"яблоко\"], [\"собака\"], [\"дом\"]]", "[\"wrong\", \"wrong\", \"correct\"]",
				completeUnits(3));
	}

	@Test
	@DisplayName("[item-matching/R3-S7] A student answers only a matching item of a lesson open for them, and only their own teacher's")
	void aStudentAnswersOnlyAnItemOfAnOpenLessonOfTheirOwnTeacher() {
		// given teacher A with Anna and the lessons "Greetings" (open) and "Food" (closed), and teacher B with "Борис" and an open lesson, each with a matching item
		Access access = accessFixture("matching", ANIMALS);
		TestClient anna = loggedInAs("anna@example.com");
		TestClient boris = loggedInAs("boris@example.com");
		TestClient teacher = loggedInAs("a@example.com");

		// when Anna submits a valid answer to the item of "Food", to B's item with B's ids and to the item of "Greetings", "Борис" submits to A's item and teacher A submits to the item of "Greetings"
		String answer = body(jsonStrings("яблоко", "собака", "дом"));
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
	@DisplayName("[item-matching/R4-S9] An extra right is a valid choice and always wrong, in English and Russian")
	void anExtraRightIsAValidChoiceAndAlwaysWrong() {
		// given the student "Anna Smith" of teacher A with an open matching item with extras, stored directly
		Open open = openItem("matching", "Hobbies", hobbies("chess", "cycling", "cooking"));
		// and in the course "Литература 9 класс" another open matching item with an extra
		UUID course = createCourse(open.teacher(), "Литература 9 класс", "ru", null);
		UUID lesson = createLesson(open.teacher(), course, "Звери", 1);
		UUID item = createItem(open.teacher(), createPart(open.teacher(), lesson, "Разминка", 1), "matching",
				MatchingPayloads.json(withExtraRights(
						MatchingPayloads.payload(pair("a", "ёж"), pair("b", "ель")), "еж")),
				1);
		assignCourse(course, open.student());
		createAccess(course, open.student(), lesson);
		TestClient anna = loggedInAs("anna@example.com");

		// when Anna reads the lesson, submits two refused answers to the English item with no answer yet, two accepted ones
		// with a read between them, and the Russian one
		Response lessonRead = read(anna, open.course(), open.lesson());
		Response repeated = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body(jsonStrings("cycling", "cycling", "drawing")));
		Response unknown = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body(jsonStrings("tennis", "swimming", "drawing")));
		Response first = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body(jsonStrings("cycling", "swimming", "drawing")));
		Response answers = studentReads(anna, open.course(), open.lesson());
		Response second = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body("[\"cooking\", \"cycling\", null]"));
		Response russian = submitRaw(anna, course, lesson, item, body(jsonStrings("еж", "ель")));

		// then the item in the lesson has exactly left and right, right holding the five values in the order of R4-S7
		lessonRead.then().statusCode(200);
		JsonNode content = tree(lessonRead).get("parts").get(0).get("items").get(0).get("content");
		assertEquals(Set.of("left", "right"), names(content));
		assertEquals(strings("Anna", "Ben", "Clara"), content.get("left"));
		assertEquals(strings("drawing", "cooking", "chess", "cycling", "swimming"), content.get("right"));
		// and a repeated extra and a text that is no option are 400 at the element, without echo
		assertErrors(repeated, errors("answer[1]", "INVALID_FORMAT"), "tennis");
		assertErrors(unknown, errors("answer[0]", "INVALID_FORMAT"), "tennis");
		// and the next submit is 200 wrong, with its marks and accepted answers
		assertSubmitted(first, open.item(), "wrong", completeUnits(3));
		assertStudentChoiceEntry(okEntries(answers, 1).get(0), open.item(), "wrong",
				"[\"cycling\", \"swimming\", \"drawing\"]", false,
				"[[\"chess\"], [\"swimming\"], [\"drawing\"]]", "[\"wrong\", \"correct\", \"correct\"]",
				completeUnits(3));
		// and the one after it is 200 wrong
		assertSubmitted(second, open.item(), "wrong", completeUnits(3));
		// and the Russian submit is 200 wrong
		assertSubmitted(russian, item, "wrong", completeUnits(2));
	}

	@Test
	@DisplayName("[item-matching/R4-S10] The marks of an answer with an extra right come from the item as answered")
	void theMarksOfAnAnswerWithAnExtraRightComeFromTheItemAsAnswered() {
		// given Anna's stored answer with an extra right to the English item of R4-S9
		String answered = hobbies("chess", "cycling", "cooking");
		Open open = openItem("matching", "Hobbies", answered);
		createAnswer(open.student(), open.item(), "wrong", "[\"cycling\", \"swimming\", \"drawing\"]");
		TestClient teacher = loggedInAs("a@example.com");
		TestClient anna = loggedInAs("anna@example.com");

		// when teacher A edits the item so that Anna's right is "cycling", and then both read Anna's answers
		Response edited = teacher.patch(itemUrl(open.course(), open.lesson(), open.part(), open.item()),
				editBody(1, "Hobbies", withExtraRights(MatchingPayloads.payload(
						pair("Anna", "cycling"), pair("Ben", "swimming"), pair("Clara", "drawing")), "chess")));
		Response teacherRead = teacherReads(teacher, open.course(), open.student(), open.lesson());
		Response studentRead = studentReads(anna, open.course(), open.lesson());

		// then the edit succeeds
		edited.then().statusCode(200);
		// and both entries are wrong, itemChanged, with the answer as sent and the marks of the item as answered
		assertTeacherChoiceEntry(okEntries(teacherRead, 1).get(0), open.item(), "wrong",
				"[\"cycling\", \"swimming\", \"drawing\"]", true,
				"[[\"chess\"], [\"swimming\"], [\"drawing\"]]", "[\"wrong\", \"correct\", \"correct\"]", "matching",
				"Hobbies", json(answered), completeUnits(3));
		assertStudentChoiceEntry(okEntries(studentRead, 1).get(0), open.item(), "wrong",
				"[\"cycling\", \"swimming\", \"drawing\"]", true,
				"[[\"chess\"], [\"swimming\"], [\"drawing\"]]", "[\"wrong\", \"correct\", \"correct\"]",
				completeUnits(3));
	}
}
