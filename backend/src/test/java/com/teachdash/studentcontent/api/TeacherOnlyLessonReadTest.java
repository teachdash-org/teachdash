package com.teachdash.studentcontent.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.util.ArrayList;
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

/** student-content R3: teacher-only items are absent from the lesson and from the share previews. */
class TeacherOnlyLessonReadTest extends StudentContentApiTest {

	private static final String PREVIEW = "/api/teacher/share/preview";

	@Autowired
	private JdbcIndexedSessionRepository sessions;

	/** A course with a lesson of the parts "Hello" and "Notes", its visible item and the hidden ones. */
	private record Built(
			UUID course,
			UUID lesson,
			UUID visible,
			List<String> secrets) {
	}

	private Built build(UUID teacher, UUID student, String language, String word) {
		UUID course = createCourse(teacher, "Course " + language, language, language);
		assignCourse(course, student);
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		createAccess(course, student, lesson);
		UUID hello = createPart(teacher, lesson, "Hello", 1);
		UUID notes = createPart(teacher, lesson, "Notes", 2);
		List<String> secrets = new ArrayList<>();
		List<UUID> hidden = new ArrayList<>();
		hidden.add(hiddenItem(teacher, hello, 1, word + " one " + language, secrets));
		UUID visible = createItem(teacher, hello, "theory", "{\"text\":\"Visible text\"}", 2, "Visible");
		hidden.add(hiddenItem(teacher, hello, 3, word + " two " + language, secrets));
		hidden.add(hiddenItem(teacher, notes, 1, word + " three " + language, secrets));
		hidden.add(hiddenItem(teacher, notes, 2, word + " four " + language, secrets));
		hidden.forEach(id -> secrets.add(id.toString()));
		return new Built(course, lesson, visible, secrets);
	}

	private UUID hiddenItem(UUID teacher, UUID part, int position, String word, List<String> secrets) {
		String title = "title " + word;
		String text = "text " + word;
		UUID id = createItem(teacher, part, "theory", "{\"text\":\"" + text + "\"}", position, title);
		hideItem(id);
		secrets.add(title);
		secrets.add(text);
		return id;
	}

	@Test
	@DisplayName("[student-content/R3-S6] Teacher-only items are left out of the lesson and of both share previews")
	void teacherOnlyItemsAreLeftOutOfTheLessonAndOfBothSharePreviews() {
		// given an open English and Russian lesson with hidden items, and teacher B with links to them
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID anna = teacherStudent(teacher, "Anna Smith", "anna@example.com");
		Built english = build(teacher, anna, "en", "zq-secret");
		Built russian = build(teacher, anna, "ru", "зщ-секрет");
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

		// then every response is 200 with only the visible item and an empty "Notes", and no hidden text
		List<Executable> checks = new ArrayList<>();
		responses.forEach((name, response) -> {
			Built built = builts.get(name);
			checks.add(() -> {
				assertEquals(200, response.statusCode(), name);
				JsonNode body = tree(response);
				JsonNode lesson = name.startsWith("student") ? body : body.get("lesson");
				JsonNode parts = lesson.get("parts");
				assertEquals(2, parts.size(), name);
				assertEquals("Hello", parts.get(0).get("title").asString(), name);
				assertEquals("Notes", parts.get(1).get("title").asString(), name);
				List<String> ids = new ArrayList<>();
				parts.get(0).get("items").forEach(item -> ids.add(item.get("id").asString()));
				assertEquals(List.of(built.visible().toString()), ids, name);
				assertEquals(0, parts.get(1).get("items").size(), name);
				for (String secret : built.secrets()) {
					assertFalse(response.asString().contains(secret), name + " has " + secret);
				}
			});
		});
		assertAll(checks);
	}

	@Test
	@DisplayName("[student-content/R3-S7] A hidden item is not projected at all")
	void aHiddenItemIsNotProjectedAtAll() {
		// given an open lesson with a valid item and a hidden item whose stored payload its type cannot project
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID anna = assignedStudent(teacher, course, "Anna Smith", "anna@example.com");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		createAccess(course, anna, lesson);
		UUID part = createPart(teacher, lesson, "Hello", 1);
		UUID valid = createItem(teacher, part, "theory", "{\"text\":\"Valid text\"}", 1, "Valid item");
		UUID corrupt = createItem(teacher, part, "gap-fill",
				"{\"segments\":[{\"type\":\"bogus\",\"text\":\"" + CORRUPT_TEXT + "\"}]}", 2, "Corrupt item");
		hideItem(corrupt);
		TestClient student = loggedInAs("anna@example.com");

		// when the student reads the lesson
		Response response = read(student, course, lesson);

		// then the response is 200 with the valid item only
		response.then().statusCode(200);
		List<String> ids = new ArrayList<>();
		tree(response).get("parts").get(0).get("items").forEach(item -> ids.add(item.get("id").asString()));
		assertEquals(List.of(valid.toString()), ids);
		assertFalse(response.asString().contains(CORRUPT_TEXT));
	}
}
