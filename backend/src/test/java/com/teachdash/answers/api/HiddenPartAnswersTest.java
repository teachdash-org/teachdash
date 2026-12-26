package com.teachdash.answers.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.HashSet;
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

/** parts R8: the answers read, progress, submit and the restarts for items of a hidden part. */
class HiddenPartAnswersTest extends AnswerReviewApiTest {

	/** Every answer row with all its columns. */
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

	/** The five counts in the order answerable, correct, wrong, unchecked, unanswered. */
	private static void assertCounts(JsonNode node, int... counts) {
		assertEquals(List.of(counts[0], counts[1], counts[2], counts[3], counts[4]),
				List.of(node.get("answerable").asInt(), node.get("correct").asInt(), node.get("wrong").asInt(),
						node.get("unchecked").asInt(), node.get("unanswered").asInt()),
				node.toString());
	}

	private static JsonNode progressOf(Response response) {
		assertEquals(200, response.statusCode(), response.asString());
		return tree(response);
	}

	private static Set<String> itemIds(JsonNode entries) {
		Set<String> ids = new HashSet<>();
		for (JsonNode entry : entries) {
			ids.add(entry.get("itemId").asString());
		}
		return ids;
	}

	@Test
	@DisplayName("[parts/R8-S1] Answers of a hidden part are left out of the answers read and kept")
	void answersOfAHiddenPartAreLeftOutOfTheAnswersReadAndKept() {
		// given Anna with answers to items of a visible and a hidden part of an English lesson
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		Open en = openGapFillFor(teacher, "English B1", "en", "en", "Anna", "anna@example.com", "Cats", gap("cat"));
		UUID secretPart = createPart(teacher, en.lesson(), "Secret part", 2);
		UUID dogs = createGapFillItem(teacher, secretPart, "Dogs", 1, 1, gap("dog"));
		// and to the only item of a Russian lesson, whose only part is hidden
		UUID course = createCourse(teacher, "Литература 9 класс", "ru", null);
		assignCourse(course, en.student());
		UUID lesson = createLesson(teacher, course, "Сказки", 1);
		UUID russianPart = createPart(teacher, lesson, "Часть", 1);
		UUID item = createGapFillItem(teacher, russianPart, "Кот", 1, 1, gap("кот"));
		createAccess(course, en.student(), lesson);
		createAnswer(en.student(), en.item(), "correct", "[\"cat\"]");
		createAnswer(en.student(), dogs, "correct", "[\"dog\"]");
		createAnswer(en.student(), item, "correct", "[\"кот\"]");
		hidePart(secretPart);
		hidePart(russianPart);
		List<String> before = answerRows();
		TestClient anna = loggedInAs("anna@example.com");

		// when she reads the answers of both lessons
		Response english = studentReads(anna, en.course(), en.lesson());
		Response russian = studentReads(anna, course, lesson);

		// then only the visible entry, an empty 200 for the Russian lesson, and all three rows stored
		assertAll(
				() -> assertEquals(Set.of(en.item().toString()), itemIds(okEntries(english, 1))),
				() -> okEntries(russian, 0),
				() -> assertEquals(3, before.size()),
				() -> assertEquals(before, answerRows()));
	}

	@Test
	@DisplayName("[parts/R8-S2] Progress does not count a hidden part, for the student and the teacher")
	void progressDoesNotCountAHiddenPartForTheStudentAndTheTeacher() {
		// given an English lesson with an answered item in a visible part, and in a hidden part a correct, a wrong
		// and an unanswered item
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		Open en = openGapFillFor(teacher, "English B1", "en", "en", "Anna", "anna@example.com", "Cats", gap("cat"));
		UUID secretPart = createPart(teacher, en.lesson(), "Secret part", 2);
		UUID correct = createGapFillItem(teacher, secretPart, "Dogs", 1, 1, gap("dog"));
		UUID wrong = createGapFillItem(teacher, secretPart, "Fish", 2, 1, gap("fish"));
		createGapFillItem(teacher, secretPart, "Bird", 3, 1, gap("bird"));
		// and a Russian lesson whose only part is hidden
		UUID russianLesson = createLesson(teacher, en.course(), "Сказки", 2);
		createAccess(en.course(), en.student(), russianLesson);
		UUID russianPart = createPart(teacher, russianLesson, "Часть", 1);
		UUID russian = createGapFillItem(teacher, russianPart, "Кот", 1, 1, gap("кот"));
		createAnswer(en.student(), en.item(), "correct", "[\"cat\"]");
		createAnswer(en.student(), correct, "correct", "[\"dog\"]");
		createAnswer(en.student(), wrong, "wrong", "[\"cow\"]");
		createAnswer(en.student(), russian, "correct", "[\"кот\"]");
		hidePart(secretPart);
		hidePart(russianPart);
		TestClient anna = loggedInAs("anna@example.com");
		TestClient owner = loggedInAs("a@example.com");

		// when the student and the teacher read the progress
		Response byStudent = anna.get("/api/student/courses/" + en.course() + "/progress");
		Response byTeacher = owner.get(
				"/api/teacher/courses/" + en.course() + "/students/" + en.student() + "/progress");

		// then both count only the visible item, give five zeros for the Russian lesson, list both and sum them
		JsonNode student = progressOf(byStudent);
		JsonNode teacherBody = progressOf(byTeacher);
		assertAll(
				() -> assertEquals(2, student.get("lessons").size(), student.toString()),
				() -> assertCounts(student.get("lessons").get(0), 1, 1, 0, 0, 0),
				() -> assertCounts(student.get("lessons").get(1), 0, 0, 0, 0, 0),
				() -> assertCounts(student.get("total"), 1, 1, 0, 0, 0),
				() -> assertEquals(2, teacherBody.get("lessons").size(), teacherBody.toString()),
				() -> assertCounts(teacherBody.get("lessons").get(0), 1, 1, 0, 0, 0),
				() -> assertCounts(teacherBody.get("lessons").get(1), 0, 0, 0, 0, 0),
				() -> assertCounts(teacherBody.get("total"), 1, 1, 0, 0, 0));
	}

	@Test
	@DisplayName("[parts/R8-S3] An item of a hidden part cannot be answered or restarted")
	void anItemOfAHiddenPartCannotBeAnsweredOrRestarted() {
		// given Anna with an English and a Russian lesson, each with a hidden part with an answered gap-fill item
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		Open en = openGapFillFor(teacher, "English B1", "en", "en", "Anna", "anna@example.com", "Cats", gap("cat"));
		UUID course = createCourse(teacher, "Литература 9 класс", "ru", null);
		assignCourse(course, en.student());
		UUID lesson = createLesson(teacher, course, "Сказки", 1);
		UUID russianPart = createPart(teacher, lesson, "Часть", 1);
		UUID item = createGapFillItem(teacher, russianPart, "Кот", 1, 1, gap("кот"));
		createAccess(course, en.student(), lesson);
		createAnswer(en.student(), en.item(), "correct", "[\"cat\"]");
		createAnswer(en.student(), item, "correct", "[\"кот\"]");
		hidePart(en.part());
		hidePart(russianPart);
		List<String> before = answerRows();
		TestClient anna = loggedInAs("anna@example.com");

		// when she submits to each, once with a valid body and once with "{", restarts each and submits to an
		// unknown item id
		Response unknown = submit(anna, en.course(), en.lesson(), UUID.randomUUID(), "cat");
		List<Response> responses = new ArrayList<>();
		responses.add(submit(anna, en.course(), en.lesson(), en.item(), "cat"));
		responses.add(submitRaw(anna, en.course(), en.lesson(), en.item(), "{"));
		responses.add(submit(anna, course, lesson, item, "кот"));
		responses.add(submitRaw(anna, course, lesson, item, "{"));
		responses.add(anna.delete(answerPath(en.course(), en.lesson(), en.item())));
		responses.add(anna.delete(answerPath(course, lesson, item)));

		// then every response is the identical 404 and every answer row is unchanged
		List<Executable> checks = new ArrayList<>();
		checks.add(() -> assertNotFoundResponse(unknown));
		for (Response response : responses) {
			checks.add(() -> {
				assertNotFoundResponse(response);
				assertEquals(bodyOf(unknown), bodyOf(response));
			});
		}
		checks.add(() -> assertEquals(2, before.size()));
		checks.add(() -> assertEquals(before, answerRows()));
		assertAll(checks);
	}

	@Test
	@DisplayName("[parts/R8-S4] A lesson restart keeps the answers of a hidden part")
	void aLessonRestartKeepsTheAnswersOfAHiddenPart() {
		// given Анна with answers, one a voice answer with a file, to items of a visible and a hidden part
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen open = openVoiceLesson(teacher, "Литература 9 класс", "ru", null, "Анна", "anna@example.com");
		UUID anna = open.student();
		UUID visible = createGapFillItem(teacher, open.part(), "Кот", 1, 1, gap("кот"));
		UUID secretPart = createPart(teacher, open.lesson(), "Тайная часть", 2);
		UUID hiddenVoice = voiceItem(teacher, secretPart, 1);
		UUID hiddenGap = createGapFillItem(teacher, secretPart, "Дом", 2, 1, gap("дом"));
		createAnswer(anna, visible, "correct", "[\"кот\"]");
		Row file = files().linkedFile(anna, teacher, hiddenVoice, RecordingFixtures.webm(800));
		createAnswer(anna, hiddenGap, "correct", "[\"дом\"]");
		hidePart(secretPart);
		List<String> voiceBefore = answerRow(anna, hiddenVoice);
		List<String> gapBefore = answerRow(anna, hiddenGap);
		List<AnswerFiles.Link> linksBefore = files().links();
		assertEquals(1, voiceBefore.size());
		assertEquals(1, linksBefore.size());
		TestClient client = loggedInAs("anna@example.com");

		// when she restarts the lesson, and the teacher then shows the part and she reads the answers
		Response restart = client.delete(studentAnswersPath(open.course(), open.lesson()));
		showPart(secretPart);
		Response read = studentReads(client, open.course(), open.lesson());

		// then 204 removes only the visible part's answer, and the hidden part's rows, links and file are unchanged
		assertAll(
				() -> assertNoContent(restart),
				() -> assertNull(readAnswer(anna, visible)),
				() -> assertEquals(voiceBefore, answerRow(anna, hiddenVoice)),
				() -> assertEquals(gapBefore, answerRow(anna, hiddenGap)),
				() -> assertEquals(linksBefore, files().links()),
				() -> assertTrue(files().rowExists(file.id())),
				() -> assertTrue(files().bytesExist(file)),
				// and its answers are read again
				() -> assertEquals(Set.of(hiddenVoice.toString(), hiddenGap.toString()),
						itemIds(okEntries(read, 2))));
	}
}
