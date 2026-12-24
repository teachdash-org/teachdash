package com.teachdash.answers.api;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import com.teachdash.answers.support.AnswerReviewApiTest;
import com.teachdash.media.support.AnswerFiles;
import com.teachdash.media.support.AnswerFiles.Row;
import com.teachdash.media.support.RecordingFixtures;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** answers R2, R8, R9, R14, R15, R17 and R18 for teacher-only items. */
class TeacherOnlyAnswersTest extends AnswerReviewApiTest {

	private static final String FREE_TEXT = "{\"prompt\":\"Write\",\"minLength\":1,\"maxLength\":100}";

	private static final Set<String> UNCHECKED_ENTRY = Set.of("lessonId", "lessonTitle", "itemId", "itemType",
			"itemTitle", "submittedAt");

	/** Every answer row with all its columns, the kept review included. */
	private List<String> answerRows() {
		return jdbc.sql("select row_to_json(a)::text from answers a order by a.student_id, a.item_id")
				.query(String.class)
				.list();
	}

	/** The answer row of the student to the item with all its columns, or an empty list. */
	private List<String> answerRow(UUID student, UUID item) {
		return jdbc.sql(
				"select row_to_json(a)::text from answers a where a.student_id = :student and a.item_id = :item")
				.param("student", student)
				.param("item", item)
				.query(String.class)
				.list();
	}

	private static JsonNode ok(Response response) {
		response.then().statusCode(200).header("Cache-Control", containsString("no-store"));
		return tree(response);
	}

	/** The five counts in the order answerable, correct, wrong, unchecked, unanswered. */
	private static void assertCounts(JsonNode node, int... counts) {
		assertEquals(List.of(counts[0], counts[1], counts[2], counts[3], counts[4]),
				List.of(node.get("answerable").asInt(), node.get("correct").asInt(), node.get("wrong").asInt(),
						node.get("unchecked").asInt(), node.get("unanswered").asInt()),
				node.toString());
	}

	private static void assertTeacherOnly(JsonNode entry, boolean teacherOnly) {
		assertTrue(entry.path("teacherOnly").isBoolean(), "no boolean teacherOnly in " + entry);
		assertEquals(teacherOnly, entry.path("teacherOnly").asBoolean(), entry.toString());
	}

	@Test
	@DisplayName("[answers/R2-S17] A teacher-only item is the same 404, and its stored answer is untouched")
	void aTeacherOnlyItemIsTheSameNotFoundAndItsAnswerIsUntouched() {
		// given Anna with an open English and an open Russian lesson, each with an answered gap-fill item with a kept review
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		Open en = openGapFillFor(teacher, "English B1", "en", "en", "Anna", "anna@example.com", "Cats", gap("cat"));
		UUID course = createCourse(teacher, "Литература 9 класс", "ru", null);
		assignCourse(course, en.student());
		UUID lesson = createLesson(teacher, course, "Сказки", 1);
		UUID item = createGapFillItem(teacher, createPart(teacher, lesson, "Часть", 1), "Кот", 1, 1, gap("кот"));
		createAccess(course, en.student(), lesson);
		createAnswer(en.student(), en.item(), "correct", "[\"cat\"]");
		createAnswer(en.student(), item, "correct", "[\"кот\"]");
		storePrevious(en.student(), en.item(), "wrong", now(), "Check", now(), now());
		storePrevious(en.student(), item, "wrong", now(), "Проверь", now(), now());
		// and both items hidden, the Russian one also in a completed homework
		createHomework(teacher, course, en.student(), null, null, null, "completed", now(), item);
		hideItem(en.item());
		hideItem(item);
		List<String> before = answerRows();
		assertEquals(2, before.size());
		TestClient anna = loggedInAs("anna@example.com");

		// when she submits to each, once with a valid body and once with "{", and to an unknown item id
		List<Response> responses = new ArrayList<>();
		responses.add(submit(anna, en.course(), en.lesson(), en.item(), "cat"));
		responses.add(submitRaw(anna, en.course(), en.lesson(), en.item(), "{"));
		responses.add(submit(anna, en.course(), en.lesson(), UUID.randomUUID(), "cat"));
		responses.add(submit(anna, course, lesson, item, "кот"));
		responses.add(submitRaw(anna, course, lesson, item, "{"));
		responses.add(submit(anna, course, lesson, UUID.randomUUID(), "кот"));

		// then every response is the identical 404 and every answer row is unchanged
		List<Executable> checks = new ArrayList<>();
		for (Response response : responses) {
			checks.add(() -> assertNotFoundResponse(response));
			checks.add(() -> assertEquals(bodyOf(responses.get(2)), bodyOf(response)));
		}
		checks.add(() -> assertEquals(before, answerRows()));
		assertAll(checks);
	}

	@Test
	@DisplayName("[answers/R8-S17] Answers of teacher-only items are left out and kept")
	void answersOfTeacherOnlyItemsAreLeftOutAndKept() {
		// given Anna with answers to two items of an English lesson and to the only item of a Russian lesson
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		Open en = openGapFillFor(teacher, "English B1", "en", "en", "Anna", "anna@example.com", "Cats", gap("cat"));
		UUID dogs = createGapFillItem(teacher, en.part(), "Dogs", 2, 1, gap("dog"));
		UUID course = createCourse(teacher, "Литература 9 класс", "ru", null);
		assignCourse(course, en.student());
		UUID lesson = createLesson(teacher, course, "Сказки", 1);
		UUID item = createGapFillItem(teacher, createPart(teacher, lesson, "Часть", 1), "Кот", 1, 1, gap("кот"));
		createAccess(course, en.student(), lesson);
		createAnswer(en.student(), en.item(), "correct", "[\"cat\"]");
		createAnswer(en.student(), dogs, "correct", "[\"dog\"]");
		createAnswer(en.student(), item, "correct", "[\"кот\"]");
		// and one English item and the Russian item then hidden
		hideItem(dogs);
		hideItem(item);
		List<String> before = answerRows();
		TestClient anna = loggedInAs("anna@example.com");

		// when she reads the answers of both lessons
		Response english = studentReads(anna, en.course(), en.lesson());
		Response russian = studentReads(anna, course, lesson);

		// then only the visible entry, an empty 200 for the Russian lesson, and all three rows stored
		assertAll(
				() -> assertEquals(en.item().toString(), okEntries(english, 1).get(0).get("itemId").asString()),
				() -> okEntries(russian, 0),
				() -> assertEquals(3, before.size()),
				() -> assertEquals(before, answerRows()));
	}

	@Test
	@DisplayName("[answers/R9-S11] The teacher reads and marks answers of hidden items")
	void theTeacherReadsAndMarksAnswersOfHiddenItems() {
		// given answers to an English and a Russian free-text item of one lesson, the Russian item then hidden
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID student = assignedStudent(teacher, course, "Anna", "anna@example.com");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		UUID part = createPart(teacher, lesson, "Hello", 1);
		UUID english = createItem(teacher, part, "free-text", FREE_TEXT, 1, "My day");
		UUID russian = createItem(teacher, part, "free-text", FREE_TEXT, 2, "Мой день");
		createAccess(course, student, lesson);
		createAnswer(student, english, "unchecked", "\"My day is good\"");
		createAnswer(student, russian, "unchecked", "\"Мой день хороший\"");
		Instant submitted = now();
		setSubmittedAt(student, english, submitted);
		setSubmittedAt(student, russian, submitted);
		hideItem(russian);
		TestClient client = loggedInAs("a@example.com");

		// when the teacher reads, sets a verdict and a comment on the hidden item's answer, reads again and resets it
		Response first = teacherReads(client, course, student, lesson);
		Response verdict = client.put(verdictPath(course, student, lesson, russian),
				verdictBody("correct", submitted));
		Response comment = put(client, course, student, lesson, russian, body("Хорошо", submitted));
		Response second = teacherReads(client, course, student, lesson);
		Response reset = client.delete("/api/teacher/courses/" + course + "/students/" + student + "/lessons/" + lesson
				+ "/items/" + russian + "/answer");

		// then both reads hold both entries with teacherOnly false and true, the writes are 204 and the reset deletes
		assertAll(
				() -> {
					JsonNode entries = okEntries(first, 2);
					assertEquals(english.toString(), entries.get(0).get("itemId").asString());
					assertEquals(russian.toString(), entries.get(1).get("itemId").asString());
					assertTeacherOnly(entries.get(0), false);
					assertTeacherOnly(entries.get(1), true);
					assertEquals(false, entries.get(0).get("itemChanged").asBoolean());
					assertEquals(false, entries.get(1).get("itemChanged").asBoolean());
				},
				() -> assertNoContent(verdict),
				() -> assertNoContent(comment),
				() -> {
					JsonNode entries = okEntries(second, 2);
					assertTeacherOnly(entries.get(0), false);
					assertTeacherOnly(entries.get(1), true);
					assertEquals(false, entries.get(1).get("itemChanged").asBoolean());
					assertEquals("correct", entries.get(1).get("result").asString());
					assertEquals("Хорошо", entries.get(1).get("comment").asString());
				},
				() -> assertNoContent(reset),
				() -> assertNull(readAnswer(student, russian)),
				() -> assertNotNull(readAnswer(student, english)));
	}

	@Test
	@DisplayName("[answers/R14-S7] An unchecked answer of a teacher-only item stays listed")
	void anUncheckedAnswerOfATeacherOnlyItemStaysListed() {
		// given unchecked answers to an English and a Russian free-text item, the Russian one then hidden
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID student = assignedStudent(teacher, course, "Anna", "anna@example.com");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		UUID part = createPart(teacher, lesson, "Hello", 1);
		UUID english = createItem(teacher, part, "free-text", FREE_TEXT, 1, "My day");
		UUID russian = createItem(teacher, part, "free-text", FREE_TEXT, 2, "Мой день");
		createAnswer(student, english, "unchecked", "\"My day is good\"");
		createAnswer(student, russian, "unchecked", "\"Мой день хороший\"");
		Instant firstTime = now();
		setSubmittedAt(student, english, firstTime);
		Instant secondTime = firstTime.plus(Duration.ofMinutes(1));
		setSubmittedAt(student, russian, secondTime);
		hideItem(russian);
		assertTrue(isHidden(russian));
		TestClient client = loggedInAs("a@example.com");

		// when the teacher reads the unchecked list
		Response response = client
				.get("/api/teacher/courses/" + course + "/students/" + student + "/answers/unchecked");

		// then it holds both entries with the same properties as before
		JsonNode entries = okEntries(response, 2);
		List<UUID> items = List.of(english, russian);
		List<String> titles = List.of("My day", "Мой день");
		List<Instant> times = List.of(firstTime, secondTime);
		for (int i = 0; i < 2; i++) {
			JsonNode entry = entries.get(i);
			assertEquals(UNCHECKED_ENTRY, names(entry));
			assertEquals(lesson.toString(), entry.get("lessonId").asString());
			assertEquals("Greetings", entry.get("lessonTitle").asString());
			assertEquals(items.get(i).toString(), entry.get("itemId").asString());
			assertEquals("free-text", entry.get("itemType").asString());
			assertEquals(titles.get(i), entry.get("itemTitle").asString());
			assertEquals(times.get(i), submittedAt(entry));
		}
	}

	@Test
	@DisplayName("[answers/R15-S13] A teacher-only item cannot be restarted and survives a lesson restart")
	void aTeacherOnlyItemCannotBeRestartedAndSurvivesALessonRestart() {
		// given Анна with answers to a visible and two hidden items of an open Russian lesson
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen open = openVoiceLesson(teacher, "Литература 9 класс", "ru", null, "Анна", "anna@example.com");
		UUID anna = open.student();
		UUID visible = createGapFillItem(teacher, open.part(), "Кот", 1, 1, gap("кот"));
		UUID hiddenVoice = voiceItem(teacher, open.part(), 2);
		UUID hiddenInHomework = createGapFillItem(teacher, open.part(), "Дом", 3, 1, gap("дом"));
		createAnswer(anna, visible, "correct", "[\"кот\"]");
		Row file = files().linkedFile(anna, teacher, hiddenVoice, RecordingFixtures.webm(800));
		createAnswer(anna, hiddenInHomework, "correct", "[\"дом\"]");
		createHomework(teacher, open.course(), anna, null, null, null, "completed", now(), hiddenInHomework);
		hideItem(hiddenVoice);
		hideItem(hiddenInHomework);
		List<String> voiceBefore = answerRow(anna, hiddenVoice);
		List<String> homeworkBefore = answerRow(anna, hiddenInHomework);
		List<AnswerFiles.Link> linksBefore = files().links();
		assertEquals(1, linksBefore.size());
		TestClient client = loggedInAs("anna@example.com");

		// when she sends the item DELETE for each hidden item and then the lesson DELETE
		Response deleteVoice = client.delete(answerPath(open.course(), open.lesson(), hiddenVoice));
		Response deleteHomework = client.delete(answerPath(open.course(), open.lesson(), hiddenInHomework));
		Response deleteLesson = client.delete(studentAnswersPath(open.course(), open.lesson()));

		// then the item deletes are 404, the lesson delete 204 and removes only the visible item's answer
		assertAll(
				() -> assertNotFoundResponse(deleteVoice),
				() -> assertNotFoundResponse(deleteHomework),
				() -> assertNoContent(deleteLesson),
				() -> assertNull(readAnswer(anna, visible)),
				() -> assertEquals(voiceBefore, answerRow(anna, hiddenVoice)),
				() -> assertEquals(homeworkBefore, answerRow(anna, hiddenInHomework)),
				() -> assertEquals(linksBefore, files().links()),
				() -> assertTrue(files().rowExists(file.id())),
				() -> assertTrue(files().bytesExist(file)));
	}

	@Test
	@DisplayName("[answers/R17-S11] Teacher-only items and their answers are not counted")
	void teacherOnlyItemsAndTheirAnswersAreNotCountedForTheTeacher() {
		// given an English lesson with a correct, a wrong and an unanswered item, and a Russian lesson with one answered item
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		Open en = openGapFillFor(teacher, "English B1", "en", "en", "Anna", "anna@example.com", "Cats", gap("cat"));
		UUID wrong = createGapFillItem(teacher, en.part(), "Dogs", 2, 1, gap("dog"));
		UUID unanswered = createGapFillItem(teacher, en.part(), "Fish", 3, 1, gap("fish"));
		UUID russianLesson = createLesson(teacher, en.course(), "Сказки", 2);
		UUID russian = createGapFillItem(teacher, createPart(teacher, russianLesson, "Часть", 1), "Кот", 1, 1,
				gap("кот"));
		createAnswer(en.student(), en.item(), "correct", "[\"cat\"]");
		createAnswer(en.student(), wrong, "wrong", "[\"cow\"]");
		createAnswer(en.student(), russian, "correct", "[\"кот\"]");
		// and the correct, the unanswered and the Russian item then hidden
		hideItem(en.item());
		hideItem(unanswered);
		hideItem(russian);
		TestClient client = loggedInAs("a@example.com");

		// when the teacher reads the progress
		JsonNode body = ok(client.get(
				"/api/teacher/courses/" + en.course() + "/students/" + en.student() + "/progress"));

		// then only the wrong item counts, the Russian lesson has five zeros, and the total sums them
		assertEquals(2, body.get("lessons").size());
		assertAll(
				() -> assertCounts(body.get("lessons").get(0), 1, 0, 1, 0, 0),
				() -> assertCounts(body.get("lessons").get(1), 0, 0, 0, 0, 0),
				() -> assertCounts(body.get("total"), 1, 0, 1, 0, 0));
	}

	@Test
	@DisplayName("[answers/R18-S9] The student's counts leave teacher-only items out")
	void theStudentsCountsLeaveTeacherOnlyItemsOut() {
		// given Anna with an English lesson with an answered visible and an answered hidden item, and a Russian lesson whose only item is hidden
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		Open en = openGapFillFor(teacher, "English B1", "en", "en", "Anna", "anna@example.com", "Cats", gap("cat"));
		UUID dogs = createGapFillItem(teacher, en.part(), "Dogs", 2, 1, gap("dog"));
		UUID course = createCourse(teacher, "Литература 9 класс", "ru", null);
		assignCourse(course, en.student());
		UUID lesson = createLesson(teacher, course, "Сказки", 1);
		UUID russian = createGapFillItem(teacher, createPart(teacher, lesson, "Часть", 1), "Кот", 1, 1, gap("кот"));
		createAccess(course, en.student(), lesson);
		createAnswer(en.student(), en.item(), "correct", "[\"cat\"]");
		createAnswer(en.student(), dogs, "wrong", "[\"cow\"]");
		hideItem(dogs);
		hideItem(russian);
		TestClient anna = loggedInAs("anna@example.com");

		// when she reads the progress of each course
		JsonNode english = ok(anna.get("/api/student/courses/" + en.course() + "/progress"));
		JsonNode literature = ok(anna.get("/api/student/courses/" + course + "/progress"));

		// then the English lesson counts only the visible item, the Russian one has five zeros, and total sums them
		assertAll(
				() -> assertCounts(english.get("lessons").get(0), 1, 1, 0, 0, 0),
				() -> assertCounts(english.get("total"), 1, 1, 0, 0, 0),
				() -> assertCounts(literature.get("lessons").get(0), 0, 0, 0, 0, 0),
				() -> assertCounts(literature.get("total"), 0, 0, 0, 0, 0));
	}
}
