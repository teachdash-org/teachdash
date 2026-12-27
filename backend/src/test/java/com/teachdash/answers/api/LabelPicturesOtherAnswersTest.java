package com.teachdash.answers.api;

import static com.teachdash.answers.support.AnswerJson.jsonStrings;
import static com.teachdash.items.support.LabelPicturesPayloads.payload;
import static com.teachdash.items.support.LabelPicturesPayloads.picture;
import static com.teachdash.items.support.LabelPicturesPayloads.pictures;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.answers.support.ChoiceAnswersApiTest;
import com.teachdash.items.support.LabelPicturesPayloads;
import com.teachdash.support.EchoCheck;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** item-label-pictures R4 and R6: marking with the further answers of a picture. */
class LabelPicturesOtherAnswersTest extends ChoiceAnswersApiTest {

	private static final String TYPE = "label-pictures";

	private static final String TEACHER_EMAIL = "a@example.com";

	/** A picture with further answers; with none the property is left out. */
	private static Map<String, Object> accepting(Object file, String label, String... otherAnswers) {
		Map<String, Object> picture = new LinkedHashMap<>(picture(file, label));
		if (otherAnswers.length > 0) {
			picture.put("otherAnswers", List.of(otherAnswers));
		}
		return picture;
	}

	private static Map<String, Object> captioned(Map<String, Object> picture, String caption) {
		picture.put("caption", caption);
		return picture;
	}

	/** A "type" item of an English student "Anna Smith", stored directly. */
	private Open openEnglish(UUID teacher, String title, Map<String, Object> payload) {
		return openItemFor(teacher, "English B1", "en", "en", "Anna Smith", "anna@example.com", TYPE, title,
				LabelPicturesPayloads.json(payload));
	}

	/** A "type" item of a Russian student "Анна Иванова", stored directly. */
	private Open openRussian(String title, Map<String, Object> payload) {
		UUID teacher = createTeacher(TEACHER_EMAIL, TEACHER_PASSWORD);
		return openItemFor(teacher, "Литература 9 класс", "ru", null, "Анна Иванова", "anna.i@example.com", TYPE, title,
				LabelPicturesPayloads.json(payload));
	}

	/** Submits each body as a first answer; each result is the expected one. */
	private List<Response> submitFirstAnswers(TestClient student, Open open, List<String> answers,
			List<String> results) {
		List<Response> responses = new ArrayList<>();
		for (String answer : answers) {
			removeAnswer(open.student(), open.item());
			responses.add(submitRaw(student, open.course(), open.lesson(), open.item(), body(answer)));
		}
		for (int i = 0; i < answers.size(); i++) {
			assertEquals(200, responses.get(i).statusCode(), answers.get(i) + ": " + responses.get(i).asString());
			assertEquals(results.get(i), responses.get(i).path("result"), answers.get(i));
		}
		return responses;
	}

	@Test
	@DisplayName("[item-label-pictures/R4-S9] An English type item accepts the label and every further answer, each picture by its own")
	void anEnglishTypeItemAcceptsTheLabelAndEveryFurtherAnswer() {
		// given Anna with the "type" item "Moves" with shared labels and further answers
		UUID teacher = createTeacher(TEACHER_EMAIL, TEACHER_PASSWORD);
		Open open = openEnglish(teacher, "Moves", payload("type", pictures(
				accepting(UUID.randomUUID(), "ran", "sprinted", "jogged"),
				accepting(UUID.randomUUID(), "ran", "dashed"),
				accepting(UUID.randomUUID(), "sat"))));
		TestClient anna = loggedInAs("anna@example.com");

		// when Anna submits three answers, each as a first answer, and then reads the answers
		List<String> answers = List.of(jsonStrings("ran", "dashed", "sat"), jsonStrings("  SPRINTED ", "ran.", "SAT"),
				jsonStrings("dashed", "sprinted", "ran"));

		// then the submits are 200 with the results correct, correct and wrong
		List<Response> responses = submitFirstAnswers(anna, open, answers, List.of("correct", "correct", "wrong"));
		assertResults(responses, open.item(), List.of(completeUnits(3), completeUnits(3), completeUnits(3)), "correct",
				"correct", "wrong");
		// and the read has the marks and the accepted answers, the label first
		JsonNode entries = okEntries(studentReads(anna, open.course(), open.lesson()), 1);
		assertStudentChoiceEntry(entries.get(0), open.item(), "wrong", jsonStrings("dashed", "sprinted", "ran"), false,
				"[[\"ran\", \"sprinted\", \"jogged\"], [\"ran\", \"dashed\"], [\"sat\"]]",
				"[\"wrong\", \"wrong\", \"wrong\"]", completeUnits(3));
	}

	@Test
	@DisplayName("[item-label-pictures/R4-S10] A Russian type item compares further answers after ё, case and spaces are levelled")
	void aRussianTypeItemComparesFurtherAnswersAfterNormalisation() {
		// given Анна with the "type" item "Движения"
		Open open = openRussian("Движения", payload("type", pictures(
				accepting(UUID.randomUUID(), "шёл", "брёл"),
				accepting(UUID.randomUUID(), "бежал", "мчался", "нёсся"),
				accepting(UUID.randomUUID(), "шёл"))));
		TestClient anna = loggedInAs("anna.i@example.com");

		// when Анна submits three answers, each as a first answer, and then reads the answers
		List<String> answers = List.of(jsonStrings("ШЕЛ", "  несся ", "шёл"), jsonStrings("брел", "МЧАЛСЯ", "Шел"),
				jsonStrings("мчался", "брёл", "брёл"));

		// then the submits are 200 with the results correct, correct and wrong
		List<Response> responses = submitFirstAnswers(anna, open, answers, List.of("correct", "correct", "wrong"));
		assertResults(responses, open.item(), List.of(completeUnits(3), completeUnits(3), completeUnits(3)), "correct",
				"correct", "wrong");
		// and the read has the marks and the accepted answers
		JsonNode entries = okEntries(studentReads(anna, open.course(), open.lesson()), 1);
		assertStudentChoiceEntry(entries.get(0), open.item(), "wrong", jsonStrings("мчался", "брёл", "брёл"), false,
				"[[\"шёл\", \"брёл\"], [\"бежал\", \"мчался\", \"нёсся\"], [\"шёл\"]]",
				"[\"wrong\", \"wrong\", \"wrong\"]", completeUnits(3));
	}

	@Test
	@DisplayName("[item-label-pictures/R4-S11] A limited item shows no further answer of a picture before it is finished, and the teacher sees them")
	void aLimitedItemShowsNoFurtherAnswerBeforeThePictureIsFinished() {
		// given Анна with a "type" item with three attempts
		Open open = openRussian("Движения", payload("type", pictures(
				accepting(UUID.randomUUID(), "бежал", "мчался"),
				accepting(UUID.randomUUID(), "сидел", "ждал"))));
		setMaxAttempts(open.item(), 3);
		TestClient anna = loggedInAs("anna.i@example.com");
		TestClient teacher = loggedInAs(TEACHER_EMAIL);
		List<String> first = List.of("бежал", "мчался");
		List<String> second = List.of("сидел", "ждал");

		// when Анна submits ["шёл", "стоял"]
		JsonNode submitted = submitOk(anna, open, "шёл", "стоял");
		JsonNode read = entry(anna, open);
		JsonNode teacherEntry = okEntries(teacherReads(teacher, open.course(), open.student(), open.lesson()), 1)
				.get(0);

		// then both units are wrong and hide the accepted answers from the student, and the teacher sees them
		for (JsonNode node : List.of(submitted, read)) {
			assertUnit(node, "0", "wrong", 1, 3, false, null);
			assertUnit(node, "1", "wrong", 1, 3, false, null);
		}
		assertHidden(submitted, "бежал", "мчался", "сидел", "ждал");
		assertHidden(read, "бежал", "мчался", "сидел", "ждал");
		assertEquals(json("[[\"бежал\", \"мчался\"], [\"сидел\", \"ждал\"]]"), teacherEntry.get("acceptedAnswers"));

		// when she submits ["мчался", "стоял"]
		submitted = submitOk(anna, open, "мчался", "стоял");
		read = entry(anna, open);

		// then unit 0 is correct and finished, unit 1 keeps its count and stays hidden
		for (JsonNode node : List.of(submitted, read)) {
			assertUnit(node, "0", "correct", 2, 3, true, first);
			assertUnit(node, "1", "wrong", 1, 3, false, null);
			assertHidden(node, "сидел", "ждал");
		}
		assertEquals(json("null"), read.get("acceptedAnswers"));
		assertEquals(json("null"), read.get("marks"));

		// when she submits ["", "лежал"]
		submitted = submitOk(anna, open, "", "лежал");
		read = entry(anna, open);

		// then unit 1 is still hidden
		for (JsonNode node : List.of(submitted, read)) {
			assertUnit(node, "1", "wrong", 2, 3, false, null);
			assertHidden(node, "сидел", "ждал");
		}
		assertEquals(json("null"), read.get("acceptedAnswers"));
		assertEquals(json("null"), read.get("marks"));

		// when she submits ["", "плыл"]
		submitted = submitOk(anna, open, "", "плыл");
		read = entry(anna, open);

		// then unit 1 is finished and the entry has every accepted answer
		for (JsonNode node : List.of(submitted, read)) {
			assertUnit(node, "1", "wrong", 3, 3, true, second);
		}
		assertEquals(json("[[\"бежал\", \"мчался\"], [\"сидел\", \"ждал\"]]"), read.get("acceptedAnswers"));
		assertEquals(json("[\"correct\", \"wrong\"]"), read.get("marks"));
	}

	private static JsonNode submitOk(TestClient student, Open open, String... answers) {
		Response response = submit(student, open.course(), open.lesson(), open.item(), answers);
		assertEquals(200, response.statusCode(), List.of(answers) + ": " + response.asString());
		return tree(response);
	}

	private static JsonNode entry(TestClient student, Open open) {
		return okEntries(studentReads(student, open.course(), open.lesson()), 1).get(0);
	}

	private static void assertHidden(JsonNode body, String... texts) {
		EchoCheck.assertAbsent(body.toString(), texts);
	}

	@Test
	@DisplayName("[item-label-pictures/R4-S12] An answer given with a further answer keeps its snapshot after the teacher edits the list")
	void anAnswerKeepsItsSnapshotAfterTheTeacherEditsTheList() {
		// given teacher A with Anna and a "type" item with version 1
		UUID teacherId = createTeacher(TEACHER_EMAIL, TEACHER_PASSWORD);
		TestClient teacher = loggedInAs(TEACHER_EMAIL);
		List<UUID> files = LabelPicturesPayloads.uploadImages(teacher, 2);
		Map<String, Object> answered = payload("type", pictures(
				accepting(files.get(0), "ran", "sprinted"), accepting(files.get(1), "dog")));
		Open open = openEnglish(teacherId, "Moves", answered);
		TestClient anna = loggedInAs("anna@example.com");

		// when Anna submits, teacher A edits the further answers and both read
		Response submitted = submit(anna, open.course(), open.lesson(), open.item(), "sprinted", "dog");
		Response edit = teacher.patch(itemUrl(open.course(), open.lesson(), open.part(), open.item()),
				Map.of("version", 1, "payload", payload("type", pictures(
						accepting(files.get(0), "ran", "jogged"), accepting(files.get(1), "dog")))));
		Response teacherRead = teacherReads(teacher, open.course(), open.student(), open.lesson());
		Response studentRead = studentReads(anna, open.course(), open.lesson());

		// then the submit is correct and the edit gives version 2
		assertSubmitted(submitted, open.item(), "correct", completeUnits(2));
		assertEquals(200, edit.statusCode(), edit.asString());
		assertEquals(2, edit.<Integer>path("version"));
		// and both reads are marked from the snapshot
		String accepted = "[[\"ran\", \"sprinted\"], [\"dog\"]]";
		String marks = "[\"correct\", \"correct\"]";
		assertTeacherChoiceEntry(okEntries(teacherRead, 1).get(0), open.item(), "correct", "[\"sprinted\", \"dog\"]",
				true, accepted, marks, TYPE, "Moves", json(LabelPicturesPayloads.json(answered)), completeUnits(2));
		assertStudentChoiceEntry(okEntries(studentRead, 1).get(0), open.item(), "correct", "[\"sprinted\", \"dog\"]",
				true, accepted, marks, completeUnits(2));
	}

	@Test
	@DisplayName("[item-label-pictures/R6-S6] Another teacher cannot reach an item with captions and further answers, at any level")
	void anotherTeacherCannotReachTheItemAtAnyLevel() {
		// given teacher A with Anna and a captioned "type" item with a further answer
		UUID teacherA = createTeacher(TEACHER_EMAIL, TEACHER_PASSWORD);
		TestClient clientA = loggedInAs(TEACHER_EMAIL);
		List<UUID> f = LabelPicturesPayloads.uploadImages(clientA, 2);
		Open a = openEnglish(teacherA, "Moves", captionedPayload(f));
		String before = readItem(a.item()).payload();
		// and teacher B with a course, a lesson, a part, images G1 and G2 and the student "Борис"
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		TestClient clientB = loggedInAs("b@example.com");
		List<UUID> g = LabelPicturesPayloads.uploadImages(clientB, 2);
		UUID courseB = createCourse(teacherB, "Грамматика", "ru", null);
		UUID lessonB = createLesson(teacherB, courseB, "Глагол", 1);
		UUID partB = createPart(teacherB, lessonB, "Разминка", 1);
		createAccess(courseB, assignedStudent(teacherB, courseB, "Борис", "boris@example.com"), lessonB);
		TestClient boris = loggedInAs("boris@example.com");
		TestClient anna = loggedInAs("anna@example.com");

		Map<String, Object> forB = captionedPayload(g);
		Map<String, Object> add = Map.of("type", TYPE, "payload", forB);
		Map<String, Object> edit = Map.of("version", 1, "payload", forB);

		// when teacher B adds, edits and lists, and "Борис" reads A's lesson and submits to A's item
		Map<String, Response> refused = new LinkedHashMap<>();
		refused.put("add with A's ids", clientB.post(itemsUrl(a.course(), a.lesson(), a.part()), add));
		refused.put("add with B's course", clientB.post(itemsUrl(courseB, a.lesson(), a.part()), add));
		refused.put("add with B's lesson", clientB.post(itemsUrl(courseB, lessonB, a.part()), add));
		refused.put("edit with A's ids", clientB.patch(itemUrl(a.course(), a.lesson(), a.part(), a.item()), edit));
		refused.put("edit with B's course", clientB.patch(itemUrl(courseB, a.lesson(), a.part(), a.item()), edit));
		refused.put("edit with B's lesson", clientB.patch(itemUrl(courseB, lessonB, a.part(), a.item()), edit));
		refused.put("edit with B's part", clientB.patch(itemUrl(courseB, lessonB, partB, a.item()), edit));
		refused.put("list A's part", clientB.get(itemsUrl(a.course(), a.lesson(), a.part())));
		refused.put("Борис reads", boris.get("/api/student/courses/" + a.course() + "/lessons/" + a.lesson()));
		refused.put("Борис submits", submit(boris, a.course(), a.lesson(), a.item(), "sprinted", "x"));
		Response own = submit(anna, a.course(), a.lesson(), a.item(), "sprinted", "x");

		// then the ten are 404 and hold no stored text
		assertEquals(10, refused.size());
		refused.forEach((request, response) -> {
			assertEquals(404, response.statusCode(), request + ": " + response.asString());
			EchoCheck.assertAbsent(response, "sprinted", "In the park", "Кот на окне");
		});
		// and A's part still has only A's item, unchanged, and "Борис" has no answer row
		assertEquals(1, countItems(a.part()));
		assertEquals(before, readItem(a.item()).payload());
		assertEquals(1, readItem(a.item()).version());
		// and Anna's submit is 200 and unit "0" is correct
		assertEquals(200, own.statusCode(), own.asString());
		assertEquals("correct", own.<String>path("units.find { it.key == '0' }.mark"));
		assertEquals(java.util.Set.of(answerKey(a.student(), a.item())), answerKeys());
	}

	private static Map<String, Object> captionedPayload(List<UUID> files) {
		return payload("type", pictures(
				captioned(accepting(files.get(0), "ran", "sprinted"), "In the park"),
				captioned(accepting(files.get(1), "sat"), "Кот на окне")));
	}

	private static String itemsUrl(UUID course, UUID lesson, UUID part) {
		return "/api/teacher/courses/" + course + "/lessons/" + lesson + "/parts/" + part + "/items";
	}
}
