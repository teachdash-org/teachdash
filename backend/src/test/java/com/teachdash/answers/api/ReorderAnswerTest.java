package com.teachdash.answers.api;

import static com.teachdash.answers.support.AnswerJson.jsonArray;
import static com.teachdash.answers.support.AnswerJson.jsonStrings;
import static com.teachdash.items.support.ReorderPayloads.entry;
import static com.teachdash.items.support.ReorderPayloads.entryWithHint;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.answers.support.AnswerJson;
import com.teachdash.answers.support.ChoiceAnswersApiTest;
import com.teachdash.items.domain.reorder.ReorderItemType;
import com.teachdash.items.support.ReorderPayloads;
import com.teachdash.media.support.LogCapture;
import com.teachdash.support.EchoCheck;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** item-reorder R4: a student answers a reorder item with the units of each entry in their order. */
class ReorderAnswerTest extends ChoiceAnswersApiTest {

	private static final String SENTENCES = ReorderPayloads.json(ReorderPayloads.payload("words",
			entry("I", "like", "green", "apples"), entry("She", "reads", "books")));

	private static final String SENTENCES_ANSWER = "[[\"I\", \"like\", \"green\", \"apples\"], [\"She\", \"reads\", \"books\"]]";

	private static boolean logHolds(LogCapture capture, String ascii) {
		return Pattern.compile("\\b" + Pattern.quote(ascii) + "\\b").matcher(capture.text()).find();
	}

	@Test
	@DisplayName("[item-reorder/R4-S1] A correct reorder answer is correct, and the student reads its marks and accepted answers")
	void aCorrectAnswerIsCorrect() {
		// given a logged-in student "Anna Smith" assigned to the course "English B1" (en, en) with a lesson open holding the reorder item "Sentences" with hints, and the injected clock fixed
		Open open = openItem("reorder", "Sentences", ReorderPayloads.json(ReorderPayloads.payload("words",
				entryWithHint("Я люблю зелёные яблоки", "I", "like", "green", "apples"),
				entry("She", "reads", "books"))));
		TestClient anna = loggedInAs("anna@example.com");

		// when Anna submits the entries in the stored order and then reads the answers of the lesson
		Response submitted = submitRaw(anna, open.course(), open.lesson(), open.item(), body(SENTENCES_ANSWER));
		Response read = studentReads(anna, open.course(), open.lesson());

		// then the reorder type is checked automatically
		assertTrue(new ReorderItemType().autoChecked());
		// and the submit is 200 with exactly itemId, result, submittedAt, complete and units, the result "correct" and no unit or hint outside the units
		assertSubmitted(submitted, open.item(), "correct", completeUnits(2));
		EchoCheck.assertAbsent(bodyOutsideUnits(submitted, "acceptedAnswers"), "apples", "reads", "Я люблю");
		// and the read has one entry with the exact properties, marks and accepted answers
		JsonNode entries = okEntries(read, 1);
		assertStudentChoiceEntry(entries.get(0), open.item(), "correct", SENTENCES_ANSWER, false, SENTENCES_ANSWER,
				"[\"correct\", \"correct\"]", completeUnits(2));
	}

	@Test
	@DisplayName("[item-reorder/R4-S2] A partly wrong answer is wrong with a mark per entry, an unanswered entry is wrong, and a resubmit is checked again")
	void aPartlyWrongAnswerIsWrongWithAMarkPerEntry() {
		// given a logged-in student "Anna Smith" assigned to the course "English B1" (en, en) with a lesson open holding the reorder item "Sentences"
		Open open = openItem("reorder", "Sentences", SENTENCES);
		TestClient anna = loggedInAs("anna@example.com");
		String she = "[\"She\", \"reads\", \"books\"]";

		// when Anna submits four answers, reading after each
		String swapped = "[\"like\", \"I\", \"green\", \"apples\"]";
		Response first = submitRaw(anna, open.course(), open.lesson(), open.item(), body("[null, " + she + "]"));
		Response firstRead = studentReads(anna, open.course(), open.lesson());
		testClock().advance(Duration.ofMinutes(1));
		Response second = submitRaw(anna, open.course(), open.lesson(), open.item(), body("[" + swapped + ", null]"));
		Response secondRead = studentReads(anna, open.course(), open.lesson());
		testClock().advance(Duration.ofMinutes(1));
		Response third = submitRaw(anna, open.course(), open.lesson(), open.item(), body("[null, null]"));
		Response thirdRead = studentReads(anna, open.course(), open.lesson());
		testClock().advance(Duration.ofMinutes(1));
		Response fourth = submitRaw(anna, open.course(), open.lesson(), open.item(), body(SENTENCES_ANSWER));
		Response fourthRead = studentReads(anna, open.course(), open.lesson());

		// then the four submits are 200 with the results wrong, wrong, wrong and correct
		assertResults(List.of(first, second, third, fourth), open.item(),
				List.of(partialUnits(2), completeUnits(2), completeUnits(2), completeUnits(2)), "wrong", "wrong",
				"wrong", "correct");
		// and the first read has the result wrong, the answer as sent, its marks and accepted answers
		JsonNode firstEntries = okEntries(firstRead, 1);
		assertStudentChoiceEntry(firstEntries.get(0), open.item(), "wrong", "[null, " + she + "]", false,
				SENTENCES_ANSWER, "[\"wrong\", \"correct\"]", partialUnits(2));
		// and the second read keeps the second entry and has its marks
		JsonNode secondEntry = okEntries(secondRead, 1).get(0);
		assertStudentChoiceEntry(secondEntry, open.item(), "wrong", "[" + swapped + ", " + she + "]", false,
				SENTENCES_ANSWER, "[\"wrong\", \"correct\"]", completeUnits(2));
		// and the third read is the same as the second, submittedAt included
		assertEquals(secondEntry, okEntries(thirdRead, 1).get(0));
		// and the fourth read has the result correct, its marks and a later submittedAt
		JsonNode fourthEntries = okEntries(fourthRead, 1);
		assertStudentChoiceEntry(fourthEntries.get(0), open.item(), "correct", SENTENCES_ANSWER, false,
				SENTENCES_ANSWER, "[\"correct\", \"correct\"]", completeUnits(2));
		assertTrue(submittedAt(fourthEntries.get(0)).isAfter(submittedAt(firstEntries.get(0))));
	}

	@Test
	@DisplayName("[item-reorder/R4-S3] In a Russian course the texts are compared exactly, so \"ё\" and \"е\" are different")
	void inARussianCourseTheTextsAreComparedExactly() {
		// given a logged-in student "Анна Иванова" in the course "Литература 9 класс" (ru, no target) with the reorder item "Буквы" with the mode "letters"
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		Open open = openItemFor(teacher, "Литература 9 класс", "ru", null, "Анна Иванова", "anna.i@example.com",
				"reorder", "Буквы", ReorderPayloads.json(ReorderPayloads.payload("letters",
						entry("Ё", "ж"), entry("е", "л", "к", "а"))));
		TestClient anna = loggedInAs("anna.i@example.com");

		// when "Анна Иванова" submits the four answers and reads
		Response first = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body("[[\"Ё\", \"ж\"], [\"к\", \"а\", \"е\", \"л\"]]"));
		Response second = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body("[[\"Ё\", \"ж\"], [\"ё\", \"л\", \"к\", \"а\"]]"));
		Response third = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body("[[\"Е\", \"ж\"], [\"е\", \"л\", \"к\", \"а\"]]"));
		Response fourth = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body("[[\"Ё\", \"ж\"], [\"е\", \"л\", \"к\", \"а\"]]"));
		Response read = studentReads(anna, open.course(), open.lesson());

		// then the first submit is 200 wrong
		assertSubmitted(first, open.item(), "wrong", completeUnits(2));
		// and the second and the third are 400 at their entry
		assertErrors(second, errors("answer[1]", "INVALID_FORMAT"));
		assertErrors(third, errors("answer[0]", "INVALID_FORMAT"));
		// and the fourth is 200 correct
		assertSubmitted(fourth, open.item(), "correct", completeUnits(2));
		// and the read has the fourth answer with its marks and accepted answers
		String answer = "[[\"Ё\", \"ж\"], [\"е\", \"л\", \"к\", \"а\"]]";
		assertStudentChoiceEntry(okEntries(read, 1).get(0), open.item(), "correct", answer, false, answer,
				"[\"correct\", \"correct\"]", completeUnits(2));
	}

	@Test
	@DisplayName("[item-reorder/R4-S4] A wrong number of entries, a non-list and a missing answer are refused")
	void aWrongNumberOfEntriesANonListAndAMissingAnswerAreRefused() {
		// given a logged-in student with an open lesson holding a reorder item with two entries
		Open open = openItem("reorder", "Sentences", SENTENCES);
		TestClient student = loggedInAs("anna@example.com");

		// when the student submits the ten bodies
		List<Response> responses = submitAll(student, open, open.item(),
				body("[[\"I\", \"like\", \"green\", \"apples\"]]"),
				body("[[\"I\", \"like\", \"green\", \"apples\"], [\"She\", \"reads\", \"books\"], [\"x\", \"y\"]]"),
				body("[]"), body("\"I like green apples\""), body("5"), body("null"), "{}", "", "null",
				body("[[\"x\", \"y\"], [\"She\", \"reads\", \"books\"], null]"));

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
				errors("answer", "TOO_LONG", "answer[0]", "TOO_SHORT")));
		// and answers has no row
		assertEquals(0, countAnswers());
	}

	@Test
	@DisplayName("[item-reorder/R4-S5] An inner value of the wrong type or length is refused at its entry without echo")
	void anInnerValueOfTheWrongTypeOrLengthIsRefusedWithoutEcho() {
		// given a logged-in student with an open lesson holding a reorder item with two entries, no answer yet, and the log output being captured
		Open open = openItem("reorder", "Sentences", SENTENCES);
		TestClient student = loggedInAs("anna@example.com");
		String she = "[\"She\", \"reads\", \"books\"]";

		try (LogCapture capture = new LogCapture()) {
			// when the student submits the seven bodies
			List<Response> responses = submitAll(student, open, open.item(),
					body("[\"I like green apples\", " + she + "]"), body("[{}, 5]"),
					body("[[\"I\", \"like\", \"green\", null], " + she + "]"),
					body("[[\"I\", \"like\", \"green\", 4], [\"She\", \"reads\", true]]"),
					body("[[\"I\", \"like\", \"green\"], " + she + "]"),
					body("[[], [\"She\", \"reads\", \"books\", \"daily\"]]"),
					body("[[\"I\", \"like\", \"green\", \"apples\", \"x\"], [\"She\"]]"));

			// then every response is 400 with the errors exactly as listed, without a sent value
			assertRejected(responses, List.of(
					errors("answer[0]", "INVALID_TYPE"),
					errors("answer[0]", "INVALID_TYPE", "answer[1]", "INVALID_TYPE"),
					errors("answer[0]", "INVALID_TYPE"),
					errors("answer[0]", "INVALID_TYPE", "answer[1]", "INVALID_TYPE"),
					errors("answer[0]", "TOO_SHORT"),
					errors("answer[0]", "TOO_SHORT", "answer[1]", "TOO_LONG"),
					errors("answer[0]", "TOO_LONG", "answer[1]", "TOO_SHORT")), "daily", "I like green apples");
			// and no captured log output contains a sent value
			assertFalse(logHolds(capture, "daily"), "The log holds daily");
			assertFalse(capture.text().contains("I like green apples"), "The log holds the sent sentence");
			// and answers has no row
			assertEquals(0, countAnswers());
		}
	}

	@Test
	@DisplayName("[item-reorder/R4-S6] Texts that are not the entry's units are refused, and equal units are interchangeable")
	void textsThatAreNotTheEntrysUnitsAreRefused() {
		// given a logged-in student with an open lesson holding a reorder item with the entries "to be or not to be" and "Yes No", no answer yet, and the log output being captured
		Open open = openItem("reorder", "Choices", ReorderPayloads.json(ReorderPayloads.payload("words",
				entry("to", "be", "or", "not", "to", "be"), entry("Yes", "No"))));
		TestClient student = loggedInAs("anna@example.com");
		String hamlet = jsonStrings("to", "be", "or", "not", "to", "be");

		try (LogCapture capture = new LogCapture()) {
			// when the student submits the four bad answers, then two good ones, and reads
			List<Response> responses = submitAll(student, open, open.item(),
					body(jsonArray(jsonStrings("to", "to", "or", "not", "to", "be"), jsonStrings("Yes", "No"))),
					body(jsonArray(hamlet, jsonStrings("yes", "No"))),
					body(jsonArray(hamlet, jsonStrings("Yes ", "No"))),
					body(jsonArray(hamlet, jsonStrings("Yes", "Maybe"))),
					body(jsonArray(jsonStrings("be", "to", "or", "not", "be", "to"), jsonStrings("No", "Yes"))),
					body(jsonArray(hamlet, jsonStrings("Yes", "No"))));
			Response read = studentReads(student, open.course(), open.lesson());

			// then the four bad answers are 400 at their entry without a sent value
			assertRejected(responses, List.of(
					errors("answer[0]", "INVALID_FORMAT"),
					errors("answer[1]", "INVALID_FORMAT"),
					errors("answer[1]", "INVALID_FORMAT"),
					errors("answer[1]", "INVALID_FORMAT")), "Maybe", "yes");
			// and the fifth is 200 wrong and the sixth is 200 correct
			assertSubmitted(responses.get(4), open.item(), "wrong", completeUnits(2));
			assertSubmitted(responses.get(5), open.item(), "correct", completeUnits(2));
			// and the read has the marks and accepted answers
			String answer = jsonArray(hamlet, jsonStrings("Yes", "No"));
			assertStudentChoiceEntry(okEntries(read, 1).get(0), open.item(), "correct", answer, false, answer,
					"[\"correct\", \"correct\"]", completeUnits(2));
			// and no captured log output contains a sent value, and answers has one row
			assertFalse(capture.text().contains("Maybe"), "The log holds Maybe");
			assertFalse(capture.text().contains("yes"), "The log holds yes");
			assertEquals(1, countAnswers());
		}
	}

	@Test
	@DisplayName("[item-reorder/R4-S7] The marks and accepted answers come from the item as answered, after an edit")
	void theMarksAndAcceptedAnswersComeFromTheItemAsAnswered() {
		// given teacher A with the course "English B1" (en, en), Anna assigned and the reorder item "Sentences" answered with the second entry reversed
		Open open = openItem("reorder", "Sentences", SENTENCES);
		String answer = "[[\"I\", \"like\", \"green\", \"apples\"], [\"books\", \"reads\", \"She\"]]";
		createAnswer(open.student(), open.item(), "wrong", answer);
		// and teacher A edits the item to version 2 with the title "Sentences 2" and the first entry reversed
		TestClient teacher = loggedInAs("a@example.com");
		succeeds(teacher.patch(itemUrl(open.course(), open.lesson(), open.part(), open.item()),
				editBody(1, "Sentences 2", ReorderPayloads.payload("words",
						entry("apples", "green", "like", "I"), entry("books", "reads", "She")))));
		TestClient anna = loggedInAs("anna@example.com");

		// when teacher A reads Anna's answers of the lesson and Anna reads her own
		Response teacherRead = teacherReads(teacher, open.course(), open.student(), open.lesson());
		Response studentRead = studentReads(anna, open.course(), open.lesson());

		// then the teacher's entry has the exact properties and the item as answered
		assertTeacherChoiceEntry(okEntries(teacherRead, 1).get(0), open.item(), "wrong", answer, true,
				SENTENCES_ANSWER, "[\"correct\", \"wrong\"]", "reorder", "Sentences", json(SENTENCES),
				completeUnits(2));
		// and Anna's entry has the same marks and accepted answers from the snapshot
		assertStudentChoiceEntry(okEntries(studentRead, 1).get(0), open.item(), "wrong", answer, true,
				SENTENCES_ANSWER, "[\"correct\", \"wrong\"]", completeUnits(2));
	}

	@Test
	@DisplayName("[item-reorder/R4-S8] A student answers only a reorder item of a lesson open for them, and only their own teacher's")
	void aStudentAnswersOnlyAnItemOfAnOpenLessonOfTheirOwnTeacher() {
		// given teacher A with Anna and the lessons "Greetings" (open) and "Food" (closed), and teacher B with "Борис" and an open lesson, each with a reorder item
		Access access = accessFixture("reorder", SENTENCES);
		TestClient anna = loggedInAs("anna@example.com");
		TestClient boris = loggedInAs("boris@example.com");
		TestClient teacher = loggedInAs("a@example.com");

		// when Anna submits a valid answer to the item of "Food", to B's item with B's ids and to the item of "Greetings", "Борис" submits to A's item and teacher A submits to the item of "Greetings"
		String answer = body(SENTENCES_ANSWER);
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
	@DisplayName("[item-reorder/R2-S15] A complete answer to an item at the cap fits the body limit")
	void aCompleteAnswerAtTheCapFitsTheBodyLimit() {
		// given Anna in the course "Литература 9 класс" (ru, no target) with a lesson open holding the reorder item "Long" at the cap
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		List<Object> entries = ReorderPayloads.capEntries(250);
		Open open = openItemFor(teacher, "Литература 9 класс", "ru", null, "Anna Smith", "anna@example.com",
				"reorder", "Long", ReorderPayloads.json(ReorderPayloads.payload("sentences", entries)));
		TestClient anna = loggedInAs("anna@example.com");
		String pair = "[" + AnswerJson.quote("Я".repeat(250)) + ", " + AnswerJson.quote("Ю".repeat(250)) + "]";
		String answer = "[" + String.join(", ", java.util.Collections.nCopies(20, pair)) + "]";
		String requestBody = body(answer);
		assertTrue(requestBody.getBytes(java.nio.charset.StandardCharsets.UTF_8).length < 65_536);
		assertTrue(requestBody.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 60_000);

		// when Anna submits the complete correct answer and reads the answers of the lesson
		Response submitted = submitRaw(anna, open.course(), open.lesson(), open.item(), requestBody);
		Response read = studentReads(anna, open.course(), open.lesson());

		// then the submit is 200 with the result correct
		assertSubmitted(submitted, open.item(), "correct", completeUnits(20));
		// and the read has one entry with the result correct, 20 marks "correct" and the accepted answers equal to the stored units
		JsonNode readEntries = okEntries(read, 1);
		String plain = "[" + String.join(", ", java.util.Collections.nCopies(20,
				"[\"" + "Я".repeat(250) + "\", \"" + "Ю".repeat(250) + "\"]")) + "]";
		String marks = "[" + String.join(", ", java.util.Collections.nCopies(20, "\"correct\"")) + "]";
		assertStudentChoiceEntry(readEntries.get(0), open.item(), "correct", answer, false, plain, marks,
				completeUnits(20));
	}

	@Test
	@DisplayName("[item-reorder/R2-S16] A stored item over the cap stays readable and answerable, and an edit that resends its payload is refused")
	void aStoredItemOverTheCapStaysReadableAndAnEditIsRefused() {
		// given teacher A, Anna with a lesson open, and a reorder item written directly to the database with 8 entries of 25 units of 500 letters
		var stored = ReorderPayloads.payload("sentences", ReorderPayloads.longEntries(8, 25));
		String storedJson = ReorderPayloads.json(stored);
		Open open = openItem("reorder", "Huge", storedJson);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient anna = loggedInAs("anna@example.com");

		// when teacher A lists the items of the part, Anna reads the lesson, Anna submits the first entry in the stored order with null for the other 7, then teacher A edits the item with version 1, a new title and the stored payload
		Response listed = teacher.get(itemUrl(open.course(), open.lesson(), open.part(), open.item())
				.replaceFirst("/[^/]+$", ""));
		Response lesson = read(anna, open.course(), open.lesson());
		String firstEntry = "[" + AnswerJson.quote("a".repeat(500)) + ", "
				+ String.join(", ", java.util.Collections.nCopies(24, AnswerJson.quote("b".repeat(500)))) + "]";
		Response submitted = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body("[" + firstEntry + ", " + String.join(", ", java.util.Collections.nCopies(7, "null")) + "]"));
		Response edited = teacher.patch(itemUrl(open.course(), open.lesson(), open.part(), open.item()),
				editBody(1, "Renamed", stored));

		// then both reads are 200 and show the item, the teacher's list with the stored payload and Anna's lesson with 8 entries of 25 units
		listed.then().statusCode(200);
		assertEquals(json(storedJson), tree(listed).get(0).get("payload"));
		lesson.then().statusCode(200);
		JsonNode content = tree(lesson).get("parts").get(0).get("items").get(0).get("content");
		assertEquals(8, content.get("entries").size());
		for (JsonNode entry : content.get("entries")) {
			assertEquals(25, entry.get("units").size());
		}
		// and the submit is 200 with the result wrong
		assertSubmitted(submitted, open.item(), "wrong", partialUnits(8));
		// and the edit is 400 with payload.entries TOO_LONG
		assertErrors(edited, errors("payload.entries", "TOO_LONG"));
		// and the item keeps its title, payload and version 1
		var row = readItem(open.item());
		assertEquals("Huge", row.title());
		assertEquals(1, row.version());
		assertEquals(json(storedJson), json(row.payload()));
	}
}
