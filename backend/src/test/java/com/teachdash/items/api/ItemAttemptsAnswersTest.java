package com.teachdash.items.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

import com.teachdash.items.support.GapFillPayloads;
import com.teachdash.live.support.LiveAnswerChangeApiTest;
import com.teachdash.live.support.SseStream;
import com.teachdash.support.TestClient;

/** items R12: the limit and the answers, the homework, the streams and the admin read. */
class ItemAttemptsAnswersTest extends LiveAnswerChangeApiTest {

	private void homework(Teaching teaching, UUID student, String status, UUID item) {
		UUID id = UUID.randomUUID();
		jdbc.sql("""
				insert into homework (id, teacher_id, course_id, student_id, status, created_at, updated_at)
				values (:id, :teacher, :course, :student, :status, :now, :now)
				""")
				.param("id", id)
				.param("teacher", teaching.teacher())
				.param("course", teaching.course())
				.param("student", student)
				.param("status", status)
				.param("now", Timestamp.from(Instant.now(clock)))
				.update();
		jdbc.sql("insert into homework_items (homework_id, item_id, position, state) values (:h, :item, 1, 'todo')")
				.param("h", id)
				.param("item", item)
				.update();
	}

	private List<String> answerRows() {
		return jdbc.sql("select row_to_json(a)::text from answers a order by student_id, item_id")
				.query(String.class)
				.list();
	}

	@Test
	@DisplayName("[items/R12-S5] The limit can be changed whatever the answers and homework are, and changes no answer")
	void theLimitCanBeChangedWhateverTheAnswersAndHomeworkAre() {
		// given an answered English item in homework on review and completed, an answered hidden Russian item, and open streams
		UUID teacherId = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherId, "English B1", "Greetings");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID englishItem = gapFillItem(teacherId, english.lesson(), 1);
		UUID russianCourse = createCourse(teacherId, "Русский язык", "ru", null);
		UUID russianLesson = createLesson(teacherId, russianCourse, "Падежи", 1);
		assignCourse(russianCourse, anna);
		createAccess(russianCourse, anna, russianLesson);
		UUID russianPart = createPart(teacherId, russianLesson, "Глаголы", 1);
		UUID russianItem = createItem(teacherId, russianPart, "gap-fill",
				GapFillPayloads.json(
						GapFillPayloads.payload(GapFillPayloads.text("Он "), GapFillPayloads.gap("пошёл"))),
				1);
		storeAnswer(anna, englishItem, "wrong", "[\"go\"]");
		storeAnswer(anna, russianItem, "correct", "[\"пошёл\"]");
		homework(english, anna, "on review", englishItem);
		homework(english, anna, "completed", englishItem);
		hideItem(russianItem);
		UUID session = activeSession(english, anna);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient admin = loggedInAdmin();
		SseStream teacherStream = stream(teacher, teacherEvents(session));
		SseStream annaStream = stream(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		teacherStream.awaitEvent("state");
		annaStream.awaitEvent("state");
		List<String> answers = answerRows();

		// when teacher A sets 5, raises to 10, lowers to 1, clears, sets 3 on both, and an admin reads the lessons;
		// each content-changed of the English item, whose lesson has the session, is read before the next write
		List<Response> writes = new ArrayList<>();
		for (List<Object> place : List.of(
				List.<Object>of(english.course(), english.lesson(), englishItem),
				List.<Object>of(russianCourse, russianLesson, russianItem))) {
			String path = "/api/teacher/courses/" + place.get(0) + "/lessons/" + place.get(1) + "/parts/"
					+ partOf((UUID) place.get(2)) + "/items/" + place.get(2) + "/attempts";
			for (Integer value : Arrays.asList(5, 10, 1, null, 3)) {
				writes.add(value == null ? teacher.delete(path)
						: teacher.put(path, "{\"maxAttempts\": " + value + "}"));
				if (place.get(2).equals(englishItem)) {
					for (SseStream stream : List.of(teacherStream, annaStream)) {
						assertEquals("{}", stream.awaitEvent("content-changed").data());
						assertNoMoreEvents(stream);
					}
				}
			}
		}
		String base = "/api/admin/teachers/" + teacherId + "/courses/";
		Response adminEnglish = admin.get(base + english.course() + "/lessons/" + english.lesson());
		Response adminRussian = admin.get(base + russianCourse + "/lessons/" + russianLesson);
		Response englishResults = teacher.get(teacherLessonPath(english.course(), anna, english.lesson()));
		Response russianResults = teacher.get(teacherLessonPath(russianCourse, anna, russianLesson));

		// then every write is 200, both items keep version 1 and the answers are unchanged
		List<Executable> checks = new ArrayList<>();
		writes.forEach(response -> checks.add(() -> assertEquals(200, response.statusCode(), response.asString())));
		checks.add(() -> assertEquals(1, readItem(englishItem).version()));
		checks.add(() -> assertEquals(1, readItem(russianItem).version()));
		checks.add(() -> assertEquals(answers, answerRows()));
		// and the teacher's results show the item unchanged
		for (Response results : List.of(englishResults, russianResults)) {
			checks.add(() -> {
				assertEquals(200, results.statusCode(), results.asString());
				JsonNode entries = json(results);
				assertEquals(1, entries.size(), results.asString());
				assertFalse(entries.get(0).get("itemChanged").asBoolean());
			});
		}
		// and no stream receives an event for the Russian item, whose lesson has no session
		checks.add(() -> assertNoMoreEvents(teacherStream));
		checks.add(() -> assertNoMoreEvents(annaStream));
		// and the admin read shows the limit 3
		for (Response read : List.of(adminEnglish, adminRussian)) {
			checks.add(() -> {
				assertEquals(200, read.statusCode(), read.asString());
				JsonNode item = json(read).get("parts").get(0).get("items").get(0);
				assertTrue(item.has("maxAttempts"), read.asString());
				assertEquals(3, item.get("maxAttempts").asInt(), read.asString());
			});
		}
		assertAll(checks);
	}

	private UUID partOf(UUID item) {
		return jdbc.sql("select part_id from items where id = :id").param("id", item).query(UUID.class).single();
	}
}
