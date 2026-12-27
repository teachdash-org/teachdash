package com.teachdash.answers.api;

import static com.teachdash.answers.support.AnswerJson.jsonArray;
import static com.teachdash.answers.support.AnswerJson.jsonStrings;
import static com.teachdash.answers.support.AnswerJson.quote;
import static com.teachdash.items.support.LabelPicturesPayloads.payload;
import static com.teachdash.items.support.LabelPicturesPayloads.picture;
import static com.teachdash.items.support.LabelPicturesPayloads.pictures;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.answers.support.ChoiceAnswersApiTest;
import com.teachdash.items.domain.labelpictures.LabelPicturesItemType;
import com.teachdash.items.support.LabelPicturesPayloads;
import com.teachdash.media.support.LogCapture;
import com.teachdash.support.EchoCheck;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** item-label-pictures R4: a student answers a label-pictures item with one label text per picture. */
class LabelPicturesAnswerTest extends ChoiceAnswersApiTest {

	private static final String TYPE = "label-pictures";

	private static final String EMOJI = LabelPicturesPayloads.EMOJI;

	private static final String TEACHER_EMAIL = "a@example.com";

	/** A payload of the mode with one picture per label, each with a file uploaded by the teacher. */
	private static Map<String, Object> labelsOf(TestClient teacher, String mode, List<String> extras,
			String... labels) {
		List<UUID> files = LabelPicturesPayloads.uploadImages(teacher, labels.length);
		List<Object> pictures = new ArrayList<>();
		for (int i = 0; i < labels.length; i++) {
			pictures.add(picture(files.get(i), labels[i]));
		}
		return payload(mode, pictures, extras);
	}

	/** The fixture of openItem with a payload built after teacher A is created, so the pictures can be uploaded. */
	private Open openWith(UUID teacher, String title, Map<String, Object> payload) {
		return openItemFor(teacher, "English B1", "en", "en", "Anna Smith", "anna@example.com", TYPE, title,
				LabelPicturesPayloads.json(payload));
	}

	private Open openLabels(String title, String mode, List<String> extras, String... labels) {
		UUID teacher = createTeacher(TEACHER_EMAIL, TEACHER_PASSWORD);
		return openWith(teacher, title, labelsOf(loggedInAs(TEACHER_EMAIL), mode, extras, labels));
	}

	@Test
	@DisplayName("[item-label-pictures/R4-S1] A fully correct pick answer is correct, and the student reads its marks and accepted answers")
	void aFullyCorrectPickAnswerIsCorrect() {
		// given a logged-in student "Anna Smith" assigned to the course "English B1" (en, en) with a lesson open holding the label-pictures item "Pets" in the mode "pick" with the pictures labelled "cat", "dog" and "Bird of prey" and the extra label "fish"
		Open open = openLabels("Pets", "pick", List.of("fish"), "cat", "dog", "Bird of prey");
		TestClient anna = loggedInAs("anna@example.com");

		// when Anna submits {"answer": ["cat", "dog", "bird of prey"]} and then reads the answers of the lesson
		Response submitted = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body(jsonStrings("cat", "dog", "bird of prey")));
		Response read = studentReads(anna, open.course(), open.lesson());

		// then the label-pictures type is checked automatically
		assertTrue(new LabelPicturesItemType().autoChecked());
		// and the submit is 200 with exactly itemId, result, submittedAt, complete and units, the result "correct" and no label outside the units
		assertSubmitted(submitted, open.item(), "correct", completeUnits(3));
		EchoCheck.assertAbsent(bodyOutsideUnits(submitted, "acceptedAnswers"), "cat", "dog", "bird of prey", "fish");
		// and the read has one entry with the exact properties, marks and accepted answers without the extra label
		JsonNode entries = okEntries(read, 1);
		assertStudentChoiceEntry(entries.get(0), open.item(), "correct", "[\"cat\", \"dog\", \"bird of prey\"]", false,
				"[[\"cat\"], [\"dog\"], [\"Bird of prey\"]]", "[\"correct\", \"correct\", \"correct\"]",
				completeUnits(3));
	}

	@Test
	@DisplayName("[item-label-pictures/R4-S2] A wrong text, a free string and an unanswered picture make the item wrong, case and spaces are ignored, and a resubmit is checked again")
	void aWrongTextAFreeStringAndAnUnansweredPictureMakeTheItemWrong() {
		// given a logged-in student "Anna Smith" assigned to the course "English B1" (en, en) with a lesson open holding the label-pictures item "Pets" in the mode "type" with the pictures labelled "cat", "dog" and "Fox"
		Open open = openLabels("Pets", "type", null, "cat", "dog", "Fox");
		TestClient anna = loggedInAs("anna@example.com");

		// when Anna submits two wrong answers and reads, then a correct one with other case and spaces and reads again
		Response first = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body(jsonArray(quote("dog"), quote("cat"), "null")));
		Response second = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body(jsonStrings("dog", "zebra", "  ")));
		Response firstRead = studentReads(anna, open.course(), open.lesson());
		testClock().advance(Duration.ofMinutes(1));
		Response third = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body(jsonStrings("  CAT ", "dog", " FOX ")));
		Response secondRead = studentReads(anna, open.course(), open.lesson());

		// then the three submits are 200 with the results wrong, wrong and correct
		assertResults(List.of(first, second, third), open.item(),
				List.of(partialUnits(3), partialUnits(3), completeUnits(3)), "wrong", "wrong", "correct");
		// and the first read has the answer with the third picture still empty, its marks and accepted answers
		JsonNode firstEntries = okEntries(firstRead, 1);
		assertStudentChoiceEntry(firstEntries.get(0), open.item(), "wrong", jsonStrings("dog", "zebra", "  "), false,
				"[[\"cat\"], [\"dog\"], [\"Fox\"]]", "[\"wrong\", \"wrong\", \"wrong\"]", partialUnits(3));
		// and the second read has the result correct, its marks and a later submittedAt
		JsonNode secondEntries = okEntries(secondRead, 1);
		assertStudentChoiceEntry(secondEntries.get(0), open.item(), "correct", "[\"  CAT \", \"dog\", \" FOX \"]",
				false,
				"[[\"cat\"], [\"dog\"], [\"Fox\"]]", "[\"correct\", \"correct\", \"correct\"]", completeUnits(3));
		assertTrue(submittedAt(secondEntries.get(0)).isAfter(submittedAt(firstEntries.get(0))));
	}

	@Test
	@DisplayName("[item-label-pictures/R4-S3] A Russian course ignores ё against е and case, and each picture is compared with its own label only")
	void aRussianCourseIgnoresYoAgainstYeAndCase() {
		// given a logged-in student "Анна Иванова" in the course "Литература 9 класс" (ru, no target) with the label-pictures item "Животные" in the mode "drag" with the pictures labelled "ёж", "Лиса" and "Еж" and the extra label "волк"
		UUID teacher = createTeacher(TEACHER_EMAIL, TEACHER_PASSWORD);
		Map<String, Object> payload = labelsOf(loggedInAs(TEACHER_EMAIL), "drag", List.of("волк"), "ёж", "Лиса", "Еж");
		Open open = openItemFor(teacher, "Литература 9 класс", "ru", null, "Анна Иванова", "anna.i@example.com", TYPE,
				"Животные", LabelPicturesPayloads.json(payload));
		TestClient anna = loggedInAs("anna.i@example.com");

		// when Анна submits an answer and reads, then two more
		Response first = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body(jsonStrings("ёж", "лиса", "волк")));
		Response read = studentReads(anna, open.course(), open.lesson());
		// each a first answer, so that its variants are checked
		removeAnswer(open.student(), open.item());
		Response second = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body(jsonStrings("еж", "ЛИСА", "ёж")));
		removeAnswer(open.student(), open.item());
		Response third = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body(jsonStrings("ёж", "лиса", "ёж")));

		// then the three submits are 200 with the results wrong, correct and correct
		assertResults(List.of(first, second, third), open.item(),
				List.of(completeUnits(3), completeUnits(3), completeUnits(3)), "wrong", "correct", "correct");
		// and the read has the result wrong, its marks and accepted answers
		JsonNode entries = okEntries(read, 1);
		assertStudentChoiceEntry(entries.get(0), open.item(), "wrong", "[\"ёж\", \"лиса\", \"волк\"]", false,
				"[[\"ёж\"], [\"Лиса\"], [\"Еж\"]]", "[\"correct\", \"correct\", \"wrong\"]", completeUnits(3));
	}

	@Test
	@DisplayName("[item-label-pictures/R4-S4] The element is checked for type, then length, then characters, and a text that is not a label is accepted")
	void theElementIsCheckedForTypeThenLengthThenCharacters() {
		// given a logged-in student with an open lesson holding a label-pictures item in the mode "pick" with the pictures labelled "a" and "b" and the extra label "c", and the log output being captured
		Open open = openLabels("Box", "pick", List.of("c"), "a", "b");
		TestClient student = loggedInAs("anna@example.com");

		try (LogCapture capture = new LogCapture()) {
			// when the student submits the ten answers
			List<Response> responses = submitAll(student, open, open.item(),
					body("[5, \"b\"]"), body("[true, {}]"), body("[\"a\", [\"b\"]]"),
					body(jsonArray(quote("a"), quote("x\u0000"))), body(jsonArray(quote("a\ud800"), quote("b"))),
					body(jsonArray(quote("a"), quote("q".repeat(101)))),
					body(jsonArray(quote("a\u0000" + "z".repeat(100)), quote("b"))));
			// each accepted one a first answer, so that every sent value is checked
			for (String accepted : List.of(jsonArray(quote("a"), quote("q".repeat(100))), jsonStrings("zebra", "c"),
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
					errors("answer[0]", "TOO_LONG")), "qqqqq", "zzzzz", "x\\u0000", "x\u0000");
			// and the last three are 200 with the result wrong
			assertResults(responses.subList(7, 10), open.item(),
					List.of(completeUnits(2), completeUnits(2), completeUnits(2)), "wrong", "wrong", "wrong");
			// and no captured log output contains a sent text
			for (String text : List.of("zebra", "qqqqq", "zzzzz", "x\\u0000", "x\u0000")) {
				assertFalse(capture.text().contains(text), "The log holds " + text);
			}
		}
	}

	@Test
	@DisplayName("[item-label-pictures/R4-S5] A wrong length, a non-list and a missing answer are refused, and null elements are accepted")
	void aWrongLengthANonListAndAMissingAnswerAreRefused() {
		// given a logged-in student with an open lesson holding a label-pictures item with two pictures
		Open open = openLabels("Box", "pick", null, "a", "b");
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
	@DisplayName("[item-label-pictures/R4-S6] The teacher reads the marks and the accepted answers of the item as answered, after an edit")
	void theTeacherReadsTheMarksAndTheAcceptedAnswersAsAnswered() {
		// given teacher A with the course "English B1" (en, en), Anna assigned to it and the label-pictures item "Pets" in the mode "pick" with the pictures labelled "cat" and "dog" and the extra label "bird", answered with ["cat", "bird"]
		UUID teacherId = createTeacher(TEACHER_EMAIL, TEACHER_PASSWORD);
		TestClient teacher = loggedInAs(TEACHER_EMAIL);
		List<UUID> files = LabelPicturesPayloads.uploadImages(teacher, 3);
		Map<String, Object> answered = payload("pick",
				pictures(picture(files.get(0), "cat"), picture(files.get(1), "dog")), List.of("bird"));
		Open open = openWith(teacherId, "Pets", answered);
		createAnswer(open.student(), open.item(), "wrong", "[\"cat\", \"bird\"]");
		// and teacher A edits the item to version 2 with the title "Animals", the first label "fox" and a third picture labelled "owl"
		Map<String, Object> edited = payload("pick", pictures(picture(files.get(0), "fox"),
				picture(files.get(1), "dog"), picture(files.get(2), "owl")), List.of("bird"));
		succeeds(teacher.patch(itemUrl(open.course(), open.lesson(), open.part(), open.item()),
				editBody(1, "Animals", edited)));
		TestClient anna = loggedInAs("anna@example.com");

		// when teacher A reads Anna's answers of the lesson and Anna reads her own
		Response teacherRead = teacherReads(teacher, open.course(), open.student(), open.lesson());
		Response studentRead = studentReads(anna, open.course(), open.lesson());

		// then the teacher's entry has the exact properties and the item as answered
		JsonNode teacherEntries = okEntries(teacherRead, 1);
		assertTeacherChoiceEntry(teacherEntries.get(0), open.item(), "wrong", "[\"cat\", \"bird\"]", true,
				"[[\"cat\"], [\"dog\"]]", "[\"correct\", \"wrong\"]", TYPE, "Pets",
				json(LabelPicturesPayloads.json(answered)), completeUnits(2));
		// and Anna's entry has the same marks and accepted answers from the snapshot
		JsonNode studentEntries = okEntries(studentRead, 1);
		assertStudentChoiceEntry(studentEntries.get(0), open.item(), "wrong", "[\"cat\", \"bird\"]", true,
				"[[\"cat\"], [\"dog\"]]", "[\"correct\", \"wrong\"]", completeUnits(2));
	}

	@Test
	@DisplayName("[item-label-pictures/R4-S7] A student answers only a label-pictures item of a lesson open for them, and only their own teacher's")
	void aStudentAnswersOnlyAnItemOfAnOpenLessonOfTheirOwnTeacher() {
		// given teacher A with Anna and the lessons "Greetings" (open) and "Food" (closed), and teacher B with "Борис" and an open lesson, each with a label-pictures item
		Map<String, Object> payload = payload("pick",
				pictures(picture(UUID.randomUUID(), "a"), picture(UUID.randomUUID(), "b")));
		Access access = accessFixture(TYPE, LabelPicturesPayloads.json(payload));
		TestClient anna = loggedInAs("anna@example.com");
		TestClient boris = loggedInAs("boris@example.com");
		TestClient teacher = loggedInAs(TEACHER_EMAIL);

		// when Anna submits a valid answer to the item of "Food", to B's item with B's ids and to the item of "Greetings", "Борис" submits to A's item and teacher A submits to the item of "Greetings"
		String answer = body("[\"a\", \"b\"]");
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
	@DisplayName("[item-label-pictures/R4-S8] The mode does not change the rule")
	void theModeDoesNotChangeTheRule() {
		// given a logged-in student with a lesson open holding three label-pictures items with the pictures labelled "cat" and "dog" and the extra label "bird" in the modes "type", "pick" and "drag" (the "type" item without the extra label)
		UUID teacherId = createTeacher(TEACHER_EMAIL, TEACHER_PASSWORD);
		TestClient teacher = loggedInAs(TEACHER_EMAIL);
		Open open = openWith(teacherId, "Typed", labelsOf(teacher, "type", null, "cat", "dog"));
		UUID pick = createItem(open.teacher(), open.part(), TYPE, "Picked",
				LabelPicturesPayloads.json(labelsOf(teacher, "pick", List.of("bird"), "cat", "dog")), 2, 1);
		UUID drag = createItem(open.teacher(), open.part(), TYPE, "Dragged",
				LabelPicturesPayloads.json(labelsOf(teacher, "drag", List.of("bird"), "cat", "dog")), 3, 1);
		List<UUID> items = List.of(open.item(), pick, drag);
		TestClient student = loggedInAs("anna@example.com");

		// when the student submits the four answers to each of the three items, and then reads the answers of the lesson
		List<List<Response>> responses = new ArrayList<>();
		for (UUID item : items) {
			responses.add(submitAll(student, open, item,
					body(jsonStrings("cat", "bird")), body(jsonArray("null", quote("cat"))),
					body(jsonStrings("Cat", " DOG ")), body(jsonArray(quote("cat"), quote("q".repeat(101))))));
		}
		Response read = studentReads(student, open.course(), open.lesson());

		// then for each item the responses are 200 wrong, 200 wrong, 200 correct and 400 TOO_LONG at answer[1]
		for (int i = 0; i < items.size(); i++) {
			List<Response> own = responses.get(i);
			assertResults(own.subList(0, 3), items.get(i),
					List.of(completeUnits(2), completeUnits(2), completeUnits(2)), "wrong", "wrong", "correct");
			assertRejected(own.subList(3, 4), List.of(errors("answer[1]", "TOO_LONG")), "qqqqq");
			// and the stored answer is ["cat", " DOG "] in the three modes alike
			assertEquals(json("[\"cat\", \" DOG \"]"), answerOf(readAnswer(open.student(), items.get(i))));
		}
		JsonNode entries = okEntries(read, 3);
		for (UUID item : items) {
			assertEquals("correct", entryOf(entries, item).get("result").asString());
			assertEquals(json("[\"cat\", \" DOG \"]"), entryOf(entries, item).get("answer"));
		}
	}

	private static JsonNode entryOf(JsonNode entries, UUID item) {
		for (JsonNode entry : entries) {
			if (item.toString().equals(entry.get("itemId").asString())) {
				return entry;
			}
		}
		throw new AssertionError("No entry for the item " + item);
	}
}
