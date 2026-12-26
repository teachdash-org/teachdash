package com.teachdash.parts.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.homework.support.HomeworkReviewApiTest;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** parts R8: hiding and showing a part loses nothing the student had. */
class HiddenPartShowTest extends HomeworkReviewApiTest {

	/** The student's five reads: lesson, answers, progress, homework and vocabulary, as JSON trees. */
	private List<JsonNode> reads(TestClient student, Setup setup, UUID homework) {
		List<JsonNode> bodies = new ArrayList<>();
		for (Response response : List.of(
				student.get(lessonPath(setup.course(), setup.lesson())),
				student.get(studentAnswersPath(setup.course(), setup.lesson())),
				student.get("/api/student/courses/" + setup.course() + "/progress"),
				readHomework(student, homework),
				student.get("/api/student/vocabulary"))) {
			assertEquals(200, response.statusCode(), response.asString());
			bodies.add(tree(response));
		}
		return bodies;
	}

	@Test
	@DisplayName("[parts/R8-S14] Show brings back answers, dictionary links and homework rows")
	void showBringsBackAnswersDictionaryLinksAndHomeworkRows() {
		// given a student with an answered item with a comment and a verdict, held by a completed homework, and a
		// vocabulary entry added from it
		Setup setup = englishSetup();
		UUID other = item(setup, "Visible task");
		UUID secretPart = createPart(setup.teacher(), setup.lesson(), "Secret part", 2);
		UUID hidden = createGapFillItem(setup.teacher(), secretPart, "Secret task", 1, 1, gap("cat"));
		createAnswer(setup.student(), hidden, "wrong", "[\"dog\"]");
		setComment(setup.student(), hidden, "Try again", Instant.now(clock));
		setVerdict(setup.student(), hidden, "correct", Instant.now(clock));
		UUID homework = homeworkOf(setup.teacher(), setup.course(), setup.student(), "completed", other, hidden);
		jdbc.sql("""
				insert into vocabulary_entries (id, student_id, teacher_id, course_id, lesson_id, item_id, text,
				    translation, context, source_language, translation_language, added_by, created_at, updated_at)
				values (:id, :student, :teacher, :course, :lesson, :item, 'apple', 'яблоко', 'An apple', 'en', 'ru',
				    'STUDENT', :now, :now)
				""")
				.param("id", UUID.randomUUID())
				.param("student", setup.student())
				.param("teacher", setup.teacher())
				.param("course", setup.course())
				.param("lesson", setup.lesson())
				.param("item", hidden)
				.param("now", Timestamp.from(Instant.now(clock)))
				.update();
		TestClient anna = loggedInAs("anna@example.com");
		TestClient owner = loggedInAs("a@example.com");
		List<JsonNode> before = reads(anna, setup, homework);
		for (JsonNode body : List.of(before.get(0), before.get(1), before.get(3), before.get(4))) {
			assertTrue(body.toString().contains(hidden.toString()), body.toString());
		}
		String hiddenPath = "/api/teacher/courses/" + setup.course() + "/lessons/" + setup.lesson() + "/parts/"
				+ secretPart + "/hidden";

		// when teacher A hides the part and then shows it, and the student reads after each step
		Response hide = owner.put(hiddenPath);
		List<JsonNode> whileHidden = reads(anna, setup, homework);
		Response show = owner.delete(hiddenPath);
		List<JsonNode> after = reads(anna, setup, homework);

		// then while hidden the item, its answer and its itemId are absent from all five reads, and after the show
		// all five equal what they were before
		assertAll(
				() -> assertEquals(200, hide.statusCode(), hide.asString()),
				() -> assertFalse(whileHidden.get(0).toString().contains(hidden.toString()), "lesson"),
				() -> assertFalse(whileHidden.get(1).toString().contains(hidden.toString()), "answers"),
				() -> assertEquals(1, whileHidden.get(2).get("total").get("answerable").asInt(), "progress"),
				() -> assertEquals(0, whileHidden.get(2).get("total").get("correct").asInt(), "progress"),
				() -> assertFalse(whileHidden.get(3).toString().contains(hidden.toString()), "homework"),
				() -> assertFalse(whileHidden.get(4).toString().contains(hidden.toString()), "vocabulary"),
				() -> assertTrue(whileHidden.get(4).toString().contains("apple"), "vocabulary entry kept"),
				() -> assertEquals(200, show.statusCode(), show.asString()),
				() -> assertEquals(before.get(0), after.get(0), "lesson"),
				() -> assertEquals(before.get(1), after.get(1), "answers"),
				() -> assertEquals(before.get(2), after.get(2), "progress"),
				() -> assertEquals(before.get(3), after.get(3), "homework"),
				() -> assertEquals(before.get(4), after.get(4), "vocabulary"));
	}
}
