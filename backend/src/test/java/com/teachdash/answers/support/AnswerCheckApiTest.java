package com.teachdash.answers.support;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.UUID;

import com.teachdash.support.OverLimitBodies;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** Base of the tests of the teacher's check of an answer (answers R30). */
public abstract class AnswerCheckApiTest extends AnswerUnitApiTest {

	protected static String checkPath(Object courseId, Object lessonId, Object itemId) {
		return "/api/teacher/courses/" + courseId + "/lessons/" + lessonId + "/items/" + itemId + "/check";
	}

	/** Sends the body text as is, as UTF-8, with the content type application/json. */
	protected static Response checkRaw(TestClient client, Object courseId, Object lessonId, Object itemId,
			String body) {
		return client.post(checkPath(courseId, lessonId, itemId), "application/json", body);
	}

	/** Checks the answer (a JSON value) against the item of the course and lesson of the fixture. */
	protected static Response check(TestClient client, Open open, UUID item, String answerJson) {
		return checkRaw(client, open.course(), open.lesson(), item, body(answerJson));
	}

	/** A 200 whose whole body is the given JSON: the exact properties, values and array order. */
	protected static void assertChecked(String expectedBody, Response response) {
		assertEquals(200, response.statusCode(), response.asString());
		assertEquals(json(expectedBody), tree(response));
	}

	/** The one-line outcome of the response, as {@link OverLimitBodies#outcome}. */
	protected static void assertOutcome(String expected, Response response) {
		assertEquals(expected, OverLimitBodies.outcome(response), response.asString());
	}
}
