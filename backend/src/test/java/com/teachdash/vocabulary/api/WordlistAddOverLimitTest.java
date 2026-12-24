package com.teachdash.vocabulary.api;

import static com.teachdash.items.support.WordlistPayloads.row;
import static com.teachdash.support.OverLimitBodies.NOT_FOUND;
import static com.teachdash.support.OverLimitBodies.TOO_LARGE;
import static com.teachdash.support.OverLimitBodies.outcome;
import static com.teachdash.support.OverLimitBodies.over;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.assertj.core.api.SoftAssertions;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.media.support.LogCapture;
import com.teachdash.support.TestClient;
import com.teachdash.vocabulary.support.WordlistAddApiTest;

import io.restassured.response.Response;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/** api-errors R4: the order of the over-limit refusal of the wordlist add. */
class WordlistAddOverLimitTest extends WordlistAddApiTest {

	private static final String SECRET = "секретноеслово";

	private static final JsonMapper MAPPER = JsonMapper.builder().build();

	private static List<Map<String, Object>> fruit() {
		return List.of(row("apple", "Apfel"), row("pear", "Birne"));
	}

	private static String pathOf(WordlistLesson lesson) {
		return addPath(lesson.courseId(), lesson.lessonId(), lesson.itemId());
	}

	private static ObjectNode withoutInstance(Response response) {
		ObjectNode body = (ObjectNode) MAPPER.readTree(response.asString());
		body.remove("instance");
		return body;
	}

	@Test
	@DisplayName("[api-errors/R4-S3] An over-limit wordlist add is 404 for a hidden item, else 413, and its words stay out of the log")
	void anOverLimitAddIsNotFoundForAHiddenItemElseTooLarge() {
		// given a student with native language "en" assigned to "English B1" and "Русский язык A1", with a closed lesson, a teacher-only and a theory item, and courses of A and B that they are not assigned to
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID english = createCourse(teacher, "English B1", "en", "en");
		UUID russian = createCourse(teacher, "Русский язык A1", "en", "ru");
		UUID student = assignedStudent(teacher, english, "Anna", "anna@example.com", "en");
		assignCourse(russian, student);
		WordlistLesson openEnglish = wordlistLesson(teacher, english, student, "Fruit", 1, "de", fruit());
		WordlistLesson openRussian = wordlistLesson(teacher, russian, student, "Фрукты", 1, "en", fruit());
		WordlistLesson closed = wordlistLesson(teacher, english, null, "Closed", 2, "de", fruit());
		WordlistLesson teacherOnly = wordlistLesson(teacher, english, student, "Hidden", 3, "de", fruit());
		hideItem(teacherOnly.itemId());
		UUID theory = jdbc.sql("""
				select i.id from items i join parts p on p.id = i.part_id
				where p.lesson_id = :lesson and i.type = 'theory'
				""")
				.param("lesson", openEnglish.lessonId())
				.query(UUID.class)
				.single();
		UUID other = createCourse(teacher, "English B2", "en", "en");
		WordlistLesson unassigned = wordlistLesson(teacher, other, null, "Other", 1, "de", fruit());
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		UUID courseB = createCourse(teacherB, "German", "en", "de");
		WordlistLesson foreign = wordlistLesson(teacherB, courseB, null, "Obst", 1, "en", fruit());
		TestClient client = loggedInAs("anna@example.com");
		String words = "{\"words\": [\"" + SECRET + "\"]}";

		Map<String, String> hidden = new LinkedHashMap<>();
		hidden.put("closed lesson", pathOf(closed));
		hidden.put("teacher-only item", pathOf(teacherOnly));
		hidden.put("unknown item", addPath(english, openEnglish.lessonId(), UUID.randomUUID()));
		hidden.put("theory item", addPath(english, openEnglish.lessonId(), theory));
		Map<String, String> notMine = new LinkedHashMap<>();
		notMine.put("teacher B's course", pathOf(foreign));
		notMine.put("unassigned course", pathOf(unassigned));
		SoftAssertions soft = new SoftAssertions();

		try (LogCapture log = new LogCapture()) {
			// when the student posts the 65537 bytes to the hidden items and to each open wordlist of their two courses
			hidden.forEach((name, path) -> soft.assertThat(outcome(client.post(path, "application/json", over(words))))
					.as("65537 bytes, " + name)
					.isEqualTo(NOT_FOUND));
			soft.assertThat(outcome(client.post(pathOf(openEnglish), "application/json", over(words))))
					.as("65537 bytes, open English wordlist (TRANSLATION_NOT_APPLICABLE)")
					.isEqualTo(TOO_LARGE);
			soft.assertThat(outcome(client.post(pathOf(openRussian), "application/json", over(words))))
					.as("65537 bytes, open Russian wordlist")
					.isEqualTo(TOO_LARGE);
			// and that body and {"all": true} to the items of teacher B's course and of the unassigned course
			notMine.forEach((name, path) -> {
				Response large = client.post(path, "application/json", over(words));
				Response small = client.post(path, "{\"all\": true}");
				soft.assertThat(outcome(large)).as("65537 bytes, " + name).isEqualTo(NOT_FOUND);
				soft.assertThat(outcome(small)).as("small body, " + name).isEqualTo(NOT_FOUND);
				if (large.statusCode() == 404 && small.statusCode() == 404) {
					soft.assertThat(withoutInstance(large)).as("equal bodies, " + name)
							.isEqualTo(withoutInstance(small));
				}
			});
			// and the word in a small body, which the service reads: the text of an over-limit body is dropped, so
			// without this the log check would prove little
			Response inLimit = client.post(pathOf(openRussian), "application/json", words);
			soft.assertThat(inLimit.statusCode()).as("small body, open Russian wordlist, status").isEqualTo(400);
			soft.assertThat(inLimit.jsonPath().getString("code")).as("small body, open Russian wordlist, code")
					.isEqualTo("VALIDATION_FAILED");
			soft.assertThat(inLimit.jsonPath().getList("errors")).as("small body, open Russian wordlist, errors")
					.containsExactly(error("words[0]", "INVALID_FORMAT"));

			// then no entry is added and the log does not contain the word
			soft.assertThat(countRows("vocabulary_entries")).as("vocabulary entries").isZero();
			soft.assertThat(log.text()).as("log").doesNotContain(SECRET);
		}
		soft.assertAll();
	}
}
