package com.teachdash.answers.api;

import static com.teachdash.answers.support.AnswerJson.jsonArray;
import static com.teachdash.answers.support.AnswerJson.quote;
import static com.teachdash.answers.support.AnswerJson.jsonStrings;
import static com.teachdash.items.support.WordBoxPayloads.segments;
import static com.teachdash.items.support.WordBoxPayloads.text;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.answers.support.ChoiceAnswersApiTest;
import com.teachdash.items.domain.wordbox.WordBoxItemType;
import com.teachdash.items.support.WordBoxPayloads;
import com.teachdash.media.support.LogCapture;
import com.teachdash.support.EchoCheck;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** item-gap-fill-word-box R3: a student answers a word-box item with one word per gap. */
class WordBoxAnswerTest extends ChoiceAnswersApiTest {

	private static final String EMOJI = WordBoxPayloads.EMOJI;

	/** A no-break space and a figure space: whitespace to Character.isSpaceChar only. */
	private static final String BLANKS = Character.toString(0x00A0) + Character.toString(0x2007);

	/** A payload with a text between the gaps, the gaps' answers in order and the extra words. */
	private static Map<String, Object> boxOf(List<String> gapAnswers, String... extraWords) {
		List<Object> segments = new java.util.ArrayList<>();
		for (String answer : gapAnswers) {
			segments.add(text("T "));
			segments.add(WordBoxPayloads.gap(answer));
		}
		return extraWords.length == 0 ? WordBoxPayloads.payload(segments)
				: WordBoxPayloads.payloadWith(segments, extraWords);
	}

	private static String box(List<String> gapAnswers, String... extraWords) {
		return WordBoxPayloads.json(boxOf(gapAnswers, extraWords));
	}

	@Test
	@DisplayName("[item-gap-fill-word-box/R3-S1] A fully correct answer is correct, one word may fill two gaps, and the student reads its marks and accepted answers")
	void aFullyCorrectAnswerIsCorrect() {
		// given a logged-in student "Anna Smith" assigned to the course "English B1" (en, en) with a lesson open holding the word-box item "Pets" with the gaps "cat", "dog" and "cat" and the extra word "bird"
		Open open = openItem("gap-fill-word-box", "Pets", WordBoxPayloads.json(WordBoxPayloads.payloadWith(
				segments(text("The "), WordBoxPayloads.gap("cat"), text(" and the "), WordBoxPayloads.gap("dog"),
						text(" are "), WordBoxPayloads.gap("cat")),
				"bird")));
		TestClient anna = loggedInAs("anna@example.com");

		// when Anna submits {"answer": ["cat", "dog", "cat"]} and then reads the answers of the lesson
		Response submitted = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body(jsonStrings("cat", "dog", "cat")));
		Response read = studentReads(anna, open.course(), open.lesson());

		// then the word-box type is checked automatically
		assertTrue(new WordBoxItemType().autoChecked());
		// and the submit is 200 with exactly itemId, result, submittedAt, complete and units, the result "correct" and no word outside the units
		assertSubmitted(submitted, open.item(), "correct", completeUnits(3));
		EchoCheck.assertAbsent(bodyOutsideUnits(submitted, "acceptedAnswers"), "cat", "dog", "bird");
		// and the read has one entry with the exact properties, marks and accepted answers without the extra word
		JsonNode entries = okEntries(read, 1);
		assertStudentChoiceEntry(entries.get(0), open.item(), "correct", "[\"cat\", \"dog\", \"cat\"]", false,
				"[[\"cat\"], [\"dog\"], [\"cat\"]]", "[\"correct\", \"correct\", \"correct\"]", completeUnits(3));
	}

	@Test
	@DisplayName("[item-gap-fill-word-box/R3-S2] A wrong word, a word not in the box and an unanswered gap make the item wrong, case and spaces are ignored, and a resubmit is checked again")
	void aWrongWordAWordNotInTheBoxAndAnUnansweredGapMakeTheItemWrong() {
		// given a logged-in student "Anna Smith" assigned to the course "English B1" (en, en) with a lesson open holding the word-box item "Pets" with the gaps "cat", "dog" and "Fox" and the extra word "bird"
		Open open = openItem("gap-fill-word-box", "Pets", box(List.of("cat", "dog", "Fox"), "bird"));
		TestClient anna = loggedInAs("anna@example.com");

		// when Anna submits two wrong answers and reads, then a correct one with other case and spaces and reads again
		Response first = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body(jsonArray(quote("dog"), quote("cat"), "null")));
		Response second = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body(jsonStrings("dog", "zebra", BLANKS)));
		Response firstRead = studentReads(anna, open.course(), open.lesson());
		testClock().advance(Duration.ofMinutes(1));
		Response third = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body(jsonStrings("  CAT ", "dog", " FOX ")));
		Response secondRead = studentReads(anna, open.course(), open.lesson());

		// then the three submits are 200 with the results wrong, wrong and correct
		assertResults(List.of(first, second, third), open.item(),
				List.of(partialUnits(3), partialUnits(3), completeUnits(3)), "wrong", "wrong", "correct");
		// and the first read has the answer with the third gap still empty, its marks and accepted answers
		JsonNode firstEntries = okEntries(firstRead, 1);
		assertStudentChoiceEntry(firstEntries.get(0), open.item(), "wrong", jsonStrings("dog", "zebra", BLANKS), false,
				"[[\"cat\"], [\"dog\"], [\"Fox\"]]", "[\"wrong\", \"wrong\", \"wrong\"]", partialUnits(3));
		// and the second read has the result correct, its marks and a later submittedAt
		JsonNode secondEntries = okEntries(secondRead, 1);
		assertStudentChoiceEntry(secondEntries.get(0), open.item(), "correct", "[\"  CAT \", \"dog\", \" FOX \"]",
				false,
				"[[\"cat\"], [\"dog\"], [\"Fox\"]]", "[\"correct\", \"correct\", \"correct\"]", completeUnits(3));
		assertTrue(submittedAt(secondEntries.get(0)).isAfter(submittedAt(firstEntries.get(0))));
	}

	@Test
	@DisplayName("[item-gap-fill-word-box/R3-S3] A Russian course ignores ё against е and case, and a decimal comma equals a dot")
	void aRussianCourseIgnoresYoAgainstYeAndCase() {
		// given a logged-in student "Анна Иванова" in the course "Литература 9 класс" (ru, no target) with the word-box item "Лес" with the gaps "ёлка", "Лис" and "2.5"
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		Open russian = openItemFor(teacher, "Литература 9 класс", "ru", null, "Анна Иванова", "anna.i@example.com",
				"gap-fill-word-box", "Лес", box(List.of("ёлка", "Лис", "2.5"), "сосна", "уж"));
		// and a student "Anna Smith" in the course "English B1" (en, en) of teacher A with the item "Pets" with the gap "2.5"
		Open english = openItemFor(teacher, "English B1", "en", "en", "Anna Smith", "anna@example.com",
				"gap-fill-word-box", "Pets", box(List.of("2.5")));
		TestClient ru = loggedInAs("anna.i@example.com");
		TestClient en = loggedInAs("anna@example.com");

		// when "Анна Иванова" submits an answer and reads, then two more, and Anna Smith submits ["2,5"]
		Response first = submitRaw(ru, russian.course(), russian.lesson(), russian.item(),
				body(jsonStrings("сосна", "лис", "2,5")));
		Response read = studentReads(ru, russian.course(), russian.lesson());
		// each a first answer, so that its variants are checked
		removeAnswer(russian.student(), russian.item());
		Response second = submitRaw(ru, russian.course(), russian.lesson(), russian.item(),
				body(jsonStrings("елка", "лис", "2,5")));
		removeAnswer(russian.student(), russian.item());
		Response third = submitRaw(ru, russian.course(), russian.lesson(), russian.item(),
				body(jsonStrings("ёлка", "ЛИС", "2.5")));
		Response comma = submitRaw(en, english.course(), english.lesson(), english.item(), body(jsonStrings("2,5")));

		// then the Russian submits are 200 with the results wrong, correct and correct
		assertResults(List.of(first, second, third), russian.item(),
				List.of(completeUnits(3), completeUnits(3), completeUnits(3)), "wrong", "correct", "correct");
		// and the read has the result wrong, its marks and accepted answers
		JsonNode entries = okEntries(read, 1);
		assertStudentChoiceEntry(entries.get(0), russian.item(), "wrong", "[\"сосна\", \"лис\", \"2,5\"]", false,
				"[[\"ёлка\"], [\"Лис\"], [\"2.5\"]]", "[\"wrong\", \"correct\", \"correct\"]", completeUnits(3));
		// and the English submit is 200 with the result correct
		assertSubmitted(comma, english.item(), "correct", completeUnits(1));
	}

	@Test
	@DisplayName("[item-gap-fill-word-box/R3-S4] The element is checked for type, then length, then characters, and a word not in the box is accepted")
	void theElementIsCheckedForTypeThenLengthThenCharacters() {
		// given a logged-in student with an open lesson holding a word-box item with the gaps "a" and "b" and the extra word "c", and the log output being captured
		Open open = openItem("gap-fill-word-box", "Box", box(List.of("a", "b"), "c"));
		TestClient student = loggedInAs("anna@example.com");

		try (LogCapture capture = new LogCapture()) {
			// when the student submits the ten answers
			List<Response> responses = submitAll(student, open, open.item(),
					body("[5, \"b\"]"), body("[true, {}]"), body("[\"a\", [\"b\"]]"),
					body(jsonArray(quote("a"), quote("x\u0000"))), body(jsonArray(quote("a\ud800"), quote("b"))),
					body(jsonArray(quote("a"), quote("q".repeat(101)))),
					body(jsonArray(quote("a\u0000" + "z".repeat(100)), quote("b"))));
			// each accepted one a first answer, so that every sent value is checked
			for (String accepted : List.of(jsonArray(quote("a"), quote("q".repeat(100))), jsonStrings("zebra", ""),
					jsonArray(quote("a"), quote(EMOJI.repeat(50))))) {
				removeAnswer(open.student(), open.item());
				responses.add(submitRaw(student, open.course(), open.lesson(), open.item(), body(accepted)));
			}

			// then the first seven are 400 with the errors at the elements, one error per element, the length before the characters
			assertRejected(responses, List.of(
					errors("answer[0]", "INVALID_TYPE"),
					errors("answer[0]", "INVALID_TYPE", "answer[1]", "INVALID_TYPE"),
					errors("answer[1]", "INVALID_TYPE"),
					errors("answer[1]", "INVALID_FORMAT"),
					errors("answer[0]", "INVALID_FORMAT"),
					errors("answer[1]", "TOO_LONG"),
					errors("answer[0]", "TOO_LONG")), "qqqqq", "zzzzz");
			// and the last three are 200 with the result wrong
			assertResults(responses.subList(7, 10), open.item(),
					List.of(completeUnits(2), partialUnits(2), completeUnits(2)), "wrong", "wrong", "wrong");
			// and no captured log output contains a sent word
			for (String word : List.of("zebra", "qqqqq", "zzzzz")) {
				assertFalse(capture.text().contains(word), "The log holds " + word);
			}
		}
	}

	@Test
	@DisplayName("[item-gap-fill-word-box/R3-S5] A wrong length, a non-list and a missing answer are refused, and null elements are accepted")
	void aWrongLengthANonListAndAMissingAnswerAreRefused() {
		// given a logged-in student with an open lesson holding a word-box item with two gaps
		Open open = openItem("gap-fill-word-box", "Box", box(List.of("a", "b")));
		TestClient student = loggedInAs("anna@example.com");

		// when the student submits the ten refused bodies and then {"answer": [null, null]}
		List<Response> responses = submitAll(student, open, open.item(),
				body("[\"a\"]"), body("[\"a\", \"b\", \"c\"]"), body("[]"), body("\"ab\""), body("5"), body("null"),
				"{}", "", "null", body("[5, \"b\", 6]"), body("[null, null]"));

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
				errors("answer", "TOO_LONG", "answer[0]", "INVALID_TYPE")));
		// and the last response is 200 with nothing stored, and answers has no row
		assertNothingStored(responses.get(10));
		assertEquals(0, countAnswers());
	}

	@Test
	@DisplayName("[item-gap-fill-word-box/R3-S6] The teacher reads the marks and the accepted answers of the item as answered, after an edit")
	void theTeacherReadsTheMarksAndTheAcceptedAnswersAsAnswered() {
		// given teacher A with the course "English B1" (en, en), Anna assigned to it and the word-box item "Pets" with the gaps "cat" and "dog" and the extra word "bird" answered with ["cat", "bird"]
		String answered = box(List.of("cat", "dog"), "bird");
		Open open = openItem("gap-fill-word-box", "Pets", answered);
		createAnswer(open.student(), open.item(), "wrong", "[\"cat\", \"bird\"]");
		// and teacher A edits the item to version 2 with the title "Animals", the first gap "fox" and a third gap "owl"
		TestClient teacher = loggedInAs("a@example.com");
		succeeds(teacher.patch(itemUrl(open.course(), open.lesson(), open.part(), open.item()),
				editBody(1, "Animals", boxOf(List.of("fox", "dog", "owl"), "bird"))));
		TestClient anna = loggedInAs("anna@example.com");

		// when teacher A reads Anna's answers of the lesson and Anna reads her own
		Response teacherRead = teacherReads(teacher, open.course(), open.student(), open.lesson());
		Response studentRead = studentReads(anna, open.course(), open.lesson());

		// then the teacher's entry has the exact properties and the item as answered
		JsonNode teacherEntries = okEntries(teacherRead, 1);
		assertTeacherChoiceEntry(teacherEntries.get(0), open.item(), "wrong", "[\"cat\", \"bird\"]", true,
				"[[\"cat\"], [\"dog\"]]", "[\"correct\", \"wrong\"]", "gap-fill-word-box", "Pets", json(answered),
				completeUnits(2));
		// and Anna's entry has the same marks and accepted answers from the snapshot
		JsonNode studentEntries = okEntries(studentRead, 1);
		assertStudentChoiceEntry(studentEntries.get(0), open.item(), "wrong", "[\"cat\", \"bird\"]", true,
				"[[\"cat\"], [\"dog\"]]", "[\"correct\", \"wrong\"]", completeUnits(2));
	}

	@Test
	@DisplayName("[item-gap-fill-word-box/R3-S7] A student answers only a word-box item of a lesson open for them, and only their own teacher's")
	void aStudentAnswersOnlyAnItemOfAnOpenLessonOfTheirOwnTeacher() {
		// given teacher A with Anna and the lessons "Greetings" (open) and "Food" (closed), and teacher B with "Борис" and an open lesson, each with a word-box item
		Access access = accessFixture("gap-fill-word-box", box(List.of("a")));
		TestClient anna = loggedInAs("anna@example.com");
		TestClient boris = loggedInAs("boris@example.com");
		TestClient teacher = loggedInAs("a@example.com");

		// when Anna submits ["a"] to the item of "Food", to B's item with B's ids and to the item of "Greetings", "Борис" submits to A's item and teacher A submits to the item of "Greetings"
		String answer = body("[\"a\"]");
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
