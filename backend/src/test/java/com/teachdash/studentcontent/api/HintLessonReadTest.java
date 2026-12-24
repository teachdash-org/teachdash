package com.teachdash.studentcontent.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.session.jdbc.JdbcIndexedSessionRepository;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

import com.teachdash.sharelinks.support.ShareFixtures;
import com.teachdash.studentcontent.support.StudentContentApiTest;
import com.teachdash.support.TestClient;

/** student-content R3: the hint is part of the student view, in the lesson and in the share previews. */
class HintLessonReadTest extends StudentContentApiTest {

	private static final String PREVIEW = "/api/teacher/share/preview";

	@Autowired
	private JdbcIndexedSessionRepository sessions;

	/** A lesson with its visible items in order, their hints (null for none) and the hint of its hidden item. */
	private record Built(
			UUID course,
			UUID lesson,
			List<String> visible,
			List<String> hints,
			String secret) {
	}

	private Built build(UUID teacher, UUID student, String language, String first, String last, String secret) {
		UUID course = createCourse(teacher, "Course " + language, language, language);
		assignCourse(course, student);
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		createAccess(course, student, lesson);
		UUID part = createPart(teacher, lesson, "Hello", 1);
		UUID one = createItem(teacher, part, "theory", "{\"text\":\"One\"}", 1, "One");
		UUID two = createItem(teacher, part, "theory", "{\"text\":\"Two\"}", 2, "Two");
		UUID hidden = createItem(teacher, part, "theory", "{\"text\":\"Hidden\"}", 3, "Hidden");
		UUID four = createItem(teacher, part, "theory", "{\"text\":\"Four\"}", 4, "Four");
		setHint(one, first);
		setHint(four, last);
		setHint(hidden, secret);
		hideItem(hidden);
		return new Built(course, lesson, List.of(one.toString(), two.toString(), four.toString()),
				Arrays.asList(first, null, last), secret);
	}

	@Test
	@DisplayName("[student-content/R3-S8] The hint is sent in the lesson and in both share previews")
	void theHintIsSentInTheLessonAndInBothSharePreviews() {
		// given an open English and Russian lesson with hinted items, one without a hint and a hidden one, and teacher B with links
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID anna = teacherStudent(teacher, "Anna Smith", "anna@example.com");
		Built english = build(teacher, anna, "en", "Think of the article", "Look at the verb", "zq-secret-hint");
		Built russian = build(teacher, anna, "ru", "Вспомните падеж", "Найдите сказуемое", "зщ-тайная-подсказка");
		ShareFixtures shares = new ShareFixtures(jdbc, clock, sessions);
		createTeacher("b@example.com", TEACHER_PASSWORD);
		TestClient other = loggedInAs("b@example.com");
		TestClient student = loggedInAs("anna@example.com");

		// when the student reads each lesson and teacher B previews each through both links
		Map<String, Response> responses = new LinkedHashMap<>();
		Map<String, Built> builts = new LinkedHashMap<>();
		for (Built built : List.of(english, russian)) {
			String lessonToken = shares.lessonLink(teacher, built.lesson());
			String courseToken = shares.courseLink(teacher, built.course());
			Map<String, Response> own = new LinkedHashMap<>();
			own.put("student " + built.lesson(), read(student, built.course(), built.lesson()));
			own.put("lesson link " + built.lesson(), other.post(PREVIEW, Map.of("token", lessonToken)));
			own.put("course link " + built.lesson(), other.post(PREVIEW + "/lesson",
					Map.of("token", courseToken, "lessonId", built.lesson().toString())));
			responses.putAll(own);
			own.keySet().forEach(name -> builts.put(name, built));
		}

		// then every response is 200, each visible item has its stored hint or null, and the hidden hint is nowhere
		List<Executable> checks = new ArrayList<>();
		responses.forEach((name, response) -> {
			Built built = builts.get(name);
			checks.add(() -> {
				assertEquals(200, response.statusCode(), name);
				JsonNode body = tree(response);
				JsonNode lesson = name.startsWith("student") ? body : body.get("lesson");
				JsonNode items = lesson.get("parts").get(0).get("items");
				List<String> ids = new ArrayList<>();
				items.forEach(item -> ids.add(item.get("id").asString()));
				assertEquals(built.visible(), ids, name);
				for (int i = 0; i < items.size(); i++) {
					JsonNode item = items.get(i);
					String hint = built.hints().get(i);
					assertTrue(item.has("hint"), name + " has no hint property");
					if (hint == null) {
						assertTrue(item.get("hint").isNull(), name);
					}
					else {
						assertEquals(hint, item.get("hint").asString(), name);
					}
				}
				assertFalse(response.asString().contains(built.secret()), name + " has the hidden hint");
			});
		});
		assertAll(checks);
	}
}
