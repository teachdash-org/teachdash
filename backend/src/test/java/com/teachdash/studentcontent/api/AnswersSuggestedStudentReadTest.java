package com.teachdash.studentcontent.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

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

import com.teachdash.sharelinks.support.ShareFixtures;
import com.teachdash.studentcontent.support.StudentContentApiTest;
import com.teachdash.support.TestClient;

/** items R15: the student lesson and both share previews do not carry the flag. */
class AnswersSuggestedStudentReadTest extends StudentContentApiTest {

	private static final String PREVIEW = "/api/teacher/share/preview";

	@Autowired
	private JdbcIndexedSessionRepository sessions;

	@Test
	@DisplayName("[items/R15-S8] The student lesson and the share previews do not carry it")
	void theStudentLessonAndTheSharePreviewsDoNotCarryTheFlag() {
		// given a student with an open lesson whose item is flagged, a lesson link, a course link and teacher B
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID anna = teacherStudent(teacher, "Anna Smith", "anna@example.com");
		UUID course = createCourse(teacher, "English B1", "en", "en");
		assignCourse(course, anna);
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		createAccess(course, anna, lesson);
		UUID part = createPart(teacher, lesson, "Hello", 1);
		UUID item = createItem(teacher, part, "theory", "{\"text\":\"Bread is warm.\"}", 1);
		setAnswersSuggested(item, true);
		ShareFixtures shares = new ShareFixtures(jdbc, clock, sessions);
		String lessonToken = shares.lessonLink(teacher, lesson);
		String courseToken = shares.courseLink(teacher, course);
		createTeacher("b@example.com", TEACHER_PASSWORD);
		TestClient other = loggedInAs("b@example.com");
		TestClient student = loggedInAs("anna@example.com");

		// when the student reads the lesson and teacher B opens both previews
		Map<String, Response> responses = new LinkedHashMap<>();
		responses.put("student lesson", read(student, course, lesson));
		responses.put("lesson link preview", other.post(PREVIEW, Map.of("token", lessonToken)));
		responses.put("course link preview",
				other.post(PREVIEW + "/lesson", Map.of("token", courseToken, "lessonId", lesson.toString())));

		// then each is 200 with the item and holds no flag
		List<Executable> checks = new ArrayList<>();
		responses.forEach((name, response) -> checks.add(() -> {
			assertEquals(200, response.statusCode(), name + " " + response.asString());
			assertTrue(response.asString().contains(item.toString()), name + " lacks the item");
			assertFalse(response.asString().contains("answersSuggested"), name + " " + response.asString());
			assertFalse(response.asString().contains("answers_suggested"), name + " " + response.asString());
		}));
		assertAll(checks);
	}
}
