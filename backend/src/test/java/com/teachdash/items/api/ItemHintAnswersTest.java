package com.teachdash.items.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

import com.teachdash.live.support.LiveAnswerChangeApiTest;
import com.teachdash.live.support.SseStream;
import com.teachdash.support.FakeLlmClient;
import com.teachdash.support.TestClient;

/** items R13: a hint is not part of an answer, sends content-changed and is not translatable. */
@Import(FakeLlmClient.class)
class ItemHintAnswersTest extends LiveAnswerChangeApiTest {

	@Autowired
	private FakeLlmClient llm;

	/** A new homework of the student that holds the item. */
	private void newHomework(Teaching teaching, UUID student, UUID item) {
		UUID homework = UUID.randomUUID();
		jdbc.sql("""
				insert into homework (id, teacher_id, course_id, student_id, status, created_at, updated_at)
				values (:id, :teacher, :course, :student, 'new', :now, :now)
				""")
				.param("id", homework)
				.param("teacher", teaching.teacher())
				.param("course", teaching.course())
				.param("student", student)
				.param("now", Timestamp.from(Instant.now(clock)))
				.update();
		jdbc.sql("insert into homework_items (homework_id, item_id, position, state) values (:h, :item, 1, 'todo')")
				.param("h", homework)
				.param("item", item)
				.update();
	}

	private static JsonNode read(TestClient client, String path) {
		Response response = client.get(path);
		response.then().statusCode(200);
		return json(response);
	}

	private static List<String> described(List<SseStream.Item> items) {
		return eventsOf(items).stream().map(event -> event.name() + " " + event.data()).toList();
	}

	@Test
	@DisplayName("[items/R13-S14] A hint is not part of an answer, sends content-changed and adds no translatable words")
	void aHintIsNotPartOfAnAnswerSendsContentChangedAndAddsNoTranslatableWords() {
		// given an open English lesson with a gap-fill item, a Russian speaking student with a stored answer, a new homework and both event streams
		llm.reset();
		UUID teacherId = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherId, "English B1", "Chimneys");
		UUID anna = createUser("STUDENT", "Anna", "anna@example.com", null, true, "ru");
		assignStudent(teacherId, anna);
		assignCourse(english.course(), anna);
		createAccess(english.course(), anna, english.lesson());
		UUID item = gapFillItem(teacherId, english.lesson(), 1);
		UUID part = jdbc.sql("select part_id from items where id = :id")
				.param("id", item)
				.query(UUID.class)
				.single();
		storeGapAnswer(anna, item);
		newHomework(english, anna, item);
		UUID session = activeSession(english, anna);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient student = loggedInAs("anna@example.com");
		SseStream studentStream = stream(student, STUDENT_EVENTS);
		studentStream.awaitEvent("state");
		SseStream teacherStream = stream(teacher, teacherEvents(session));
		teacherStream.awaitEvent("state");
		readQuiet(studentStream);
		readQuiet(teacherStream);
		String studentAnswers = studentLessonPath(english.course(), english.lesson());
		String teacherAnswers = teacherLessonPath(english.course(), anna, english.lesson());
		JsonNode studentBefore = read(student, studentAnswers);
		JsonNode teacherBefore = read(teacher, teacherAnswers);
		assertTrue(studentBefore.toString().contains(item.toString()), studentBefore.toString());
		assertTrue(teacherBefore.toString().contains("\"itemChanged\":false"), teacherBefore.toString());
		String lesson = "/api/student/courses/" + english.course() + "/lessons/" + english.lesson();
		String text = "Think of a chimney.";

		// when teacher A sends the PUT, both read the answers, and the student reads the lesson and translates "chimney"
		Response put = teacher.put("/api/teacher/courses/" + english.course() + "/lessons/" + english.lesson()
				+ "/parts/" + part + "/items/" + item + "/hint", "{\"text\": \"" + text + "\"}");
		JsonNode studentAfter = read(student, studentAnswers);
		JsonNode teacherAfter = read(teacher, teacherAnswers);
		JsonNode lessonRead = read(student, lesson);
		Response translation = student.post(lesson + "/items/" + item + "/translate",
				Map.of("selection", "chimney", "context", "chimney"));
		List<String> studentHeard = described(readQuiet(studentStream));
		List<String> teacherHeard = described(readQuiet(teacherStream));

		// then the PUT is 200
		assertEquals(200, put.statusCode(), put.asString());
		List<String> hints = new ArrayList<>();
		for (JsonNode lessonPart : lessonRead.get("parts")) {
			for (JsonNode lessonItem : lessonPart.get("items")) {
				hints.add(String.valueOf(lessonItem.path("hint").asString("")));
			}
		}
		assertAll(
				// and both answer reads equal what they were before, with no hint
				() -> assertEquals(studentBefore, studentAfter),
				() -> assertEquals(teacherBefore, teacherAfter),
				() -> assertFalse(studentAfter.toString().contains("chimney"), studentAfter.toString()),
				() -> assertFalse(teacherAfter.toString().contains("chimney"), teacherAfter.toString()),
				// and each stream receives exactly one content-changed and no other event
				() -> assertEquals(List.of("content-changed {}"), studentHeard),
				() -> assertEquals(List.of("content-changed {}"), teacherHeard),
				// and the lesson read shows the hint
				() -> assertEquals(List.of(text), hints),
				// and the translation is refused
				() -> assertEquals(400, translation.statusCode(), translation.asString()),
				() -> assertEquals("VALIDATION_FAILED", translation.jsonPath().getString("code")),
				() -> assertEquals(List.of(error("context", "NOT_IN_ITEM")),
						translation.jsonPath().getList("errors")),
				() -> assertEquals(0, llm.requests().size()));
	}
}
