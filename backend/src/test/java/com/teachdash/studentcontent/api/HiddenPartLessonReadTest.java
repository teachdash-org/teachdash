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

/** student-content R3: hidden parts are absent from the lesson and from the share previews. */
class HiddenPartLessonReadTest extends StudentContentApiTest {

	private static final String PREVIEW = "/api/teacher/share/preview";

	@Autowired
	private JdbcIndexedSessionRepository sessions;

	/** A lesson in its own course, the titles of the parts the student may see and every text that must not show. */
	private record Built(
			UUID course,
			UUID lesson,
			List<String> visibleParts,
			List<String> secrets) {
	}

	private Built lesson(UUID teacher, UUID student, String language) {
		UUID course = createCourse(teacher, "Course " + language, language, language);
		assignCourse(course, student);
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		createAccess(course, student, lesson);
		return new Built(course, lesson, new ArrayList<>(), new ArrayList<>());
	}

	private void hiddenPart(UUID teacher, Built built, String word, int position) {
		UUID part = createPart(teacher, built.lesson(), "part " + word, position);
		built.secrets().add("part " + word);
		built.secrets().add(part.toString());
		for (int i = 1; i <= 2; i++) {
			String title = "title " + i + " " + word;
			String text = "text " + i + " " + word;
			UUID item = createItem(teacher, part, "theory", "{\"text\":\"" + text + "\"}", i, title);
			built.secrets().add(title);
			built.secrets().add(text);
			built.secrets().add(item.toString());
		}
		hidePart(part);
	}

	@Test
	@DisplayName("[student-content/R3-S10] A hidden part is left out of the lesson and of both share previews, title included")
	void aHiddenPartIsLeftOutOfTheLessonAndOfBothSharePreviewsTitleIncluded() {
		// given an open English lesson with a visible part and a hidden one, a Russian lesson with only hidden parts,
		// and teacher B with a course link and a lesson link to them
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID anna = teacherStudent(teacher, "Anna Smith", "anna@example.com");
		Built english = lesson(teacher, anna, "en");
		UUID hello = createPart(teacher, english.lesson(), "Hello", 1);
		createItem(teacher, hello, "theory", "{\"text\":\"Visible text\"}", 1, "Visible");
		english.visibleParts().add("Hello");
		hiddenPart(teacher, english, "zq-secret", 2);
		Built russian = lesson(teacher, anna, "ru");
		hiddenPart(teacher, russian, "зщ-секрет", 1);
		hiddenPart(teacher, russian, "зщ-тайна", 2);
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

		// then every response is 200, the English lesson holds only "Hello", the Russian one no part, and no body
		// holds an id, title or text of a hidden part or its items
		List<Executable> checks = new ArrayList<>();
		responses.forEach((name, response) -> {
			Built built = builts.get(name);
			checks.add(() -> {
				assertEquals(200, response.statusCode(), name);
				JsonNode body = tree(response);
				JsonNode lesson = name.startsWith("student") ? body : body.get("lesson");
				List<String> titles = new ArrayList<>();
				lesson.get("parts").forEach(part -> titles.add(part.get("title").asString()));
				assertEquals(built.visibleParts(), titles, name);
			});
			checks.add(() -> {
				for (String secret : built.secrets()) {
					assertFalse(response.asString().contains(secret), name + " has " + secret);
				}
			});
		});
		assertAll(checks);
	}
}
