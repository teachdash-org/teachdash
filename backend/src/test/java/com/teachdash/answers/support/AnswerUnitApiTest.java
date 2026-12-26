package com.teachdash.answers.support;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** Base of the tests of answers R31 and R32: short requests and checks of a submit response with units. */
public abstract class AnswerUnitApiTest extends ChoiceAnswersApiTest {

	/** "Анна Иванова" (anna.i@example.com) in a Russian course with a lesson holding one item. */
	protected Open openRussian(String type, String title, String payloadJson) {
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		return openItemFor(teacher, "Русский язык", "ru", null, "Анна Иванова", "anna.i@example.com", type, title,
				payloadJson);
	}

	protected static Response put(TestClient student, Open open, UUID item, String answerJson) {
		return submitRaw(student, open.course(), open.lesson(), item, body(answerJson));
	}

	protected static JsonNode ok(Response response) {
		response.then().statusCode(200);
		return tree(response);
	}

	protected JsonNode storedAnswer(Open open, UUID item) {
		return answerOf(readAnswer(open.student(), item));
	}

	protected static void assertKeys(JsonNode response, String... keys) {
		List<String> actual = new ArrayList<>();
		JsonNode units = response.get("units");
		if (units != null) {
			units.forEach(unit -> actual.add(unit.path("key").asString(null)));
		}
		assertEquals(List.of(keys), actual, "unit keys of " + response);
	}

	protected static void assertResult(JsonNode response, String result) {
		assertEquals(json("\"" + result + "\""), response.get("result"), "result of " + response);
	}

	protected static void assertComplete(JsonNode response) {
		assertComplete(response, true);
	}

	protected static void assertComplete(JsonNode response, boolean complete) {
		assertEquals(json(Boolean.toString(complete)), response.get("complete"), "complete of " + response);
	}
}
