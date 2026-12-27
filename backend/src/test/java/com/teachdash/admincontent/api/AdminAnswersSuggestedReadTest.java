package com.teachdash.admincontent.api;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** items R15: the admin lesson read carries the flag of proposed answers. */
class AdminAnswersSuggestedReadTest extends AdminContentApiTest {

	@Test
	@DisplayName("[items/R15-S7] The admin lesson read carries it")
	void theAdminLessonReadCarriesTheFlag() {
		// given an English and a Russian item of teacher A in one lesson, the first flagged
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		UUID part = createPart(teacher, lesson, "Hello", 1);
		UUID english = createItem(teacher, part, "theory", "{\"text\": \"Bread is warm.\"}", 1);
		createItem(teacher, part, "theory", "{\"text\": \"Хлеб тёплый.\"}", 2);
		setAnswersSuggested(english, true);
		TestClient admin = loggedInAdmin();

		// when an admin reads the lesson
		Response response = admin.get(lesson(teacher, course, lesson));

		// then the response is 200, the first item true and the second false
		response.then().statusCode(200);
		List<String> flags = new ArrayList<>();
		for (JsonNode item : tree(response).get("parts").get(0).get("items")) {
			JsonNode flag = item.get("answersSuggested");
			flags.add(flag == null ? "missing" : flag.toString());
		}
		assertEquals(List.of("true", "false"), flags, response.asString());
	}
}
