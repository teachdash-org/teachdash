package com.teachdash.vocabulary.support;

import static com.teachdash.items.support.WordlistPayloads.json;
import static com.teachdash.items.support.WordlistPayloads.payload;
import static com.teachdash.items.support.WordlistPayloads.row;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasKey;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import io.restassured.response.Response;

import com.teachdash.support.TestClient;

/** Base of the tests of the add endpoint of a wordlist item; setup is created directly. */
public abstract class WordlistAddApiTest extends VocabularyApiTest {

	protected static String addPath(Object courseId, Object lessonId, Object itemId) {
		return "/api/student/courses/" + courseId + "/lessons/" + lessonId + "/items/" + itemId + "/vocabulary";
	}

	/** A lesson of the course holding one wordlist item, open for the student when the student is given. */
	protected record WordlistLesson(
			UUID courseId,
			UUID lessonId,
			UUID itemId,
			String title) {

		String path() {
			return addPath(courseId, lessonId, itemId);
		}
	}

	protected static List<Map<String, Object>> rowsOf(String translationPrefix, String... words) {
		List<Map<String, Object>> rows = new ArrayList<>();
		for (String word : words) {
			rows.add(row(word, translationPrefix + word));
		}
		return rows;
	}

	/**
	 * Creates a lesson with a theory item and a wordlist item; opens it for the student unless the student is null. A
	 * null translation language leaves the property out of the payload.
	 */
	protected WordlistLesson wordlistLesson(
			UUID teacherId,
			UUID courseId,
			UUID studentId,
			String lessonTitle,
			int position,
			String translationLanguage,
			List<Map<String, Object>> rows) {
		UUID lesson = createLesson(teacherId, courseId, lessonTitle, position);
		UUID part = createPart(teacherId, lesson, "Part", 1);
		createItem(teacherId, part, "theory", "{\"text\":\"Rule text\"}", 1, "Rule");
		Map<String, Object> stored = payload(translationLanguage, new ArrayList<>(rows));
		if (translationLanguage == null) {
			stored.remove("translationLanguage");
		}
		UUID item = createItem(teacherId, part, "wordlist", json(stored), 2, "Fruit words");
		if (studentId != null) {
			createAccess(courseId, studentId, lesson);
		}
		return new WordlistLesson(courseId, lesson, item, lessonTitle);
	}

	protected static Response postWords(TestClient client, WordlistLesson lesson, String body) {
		return client.post(lesson.path(), body);
	}

	/** 200 with no-store and exactly the properties added and skipped. */
	protected static Response assertAdded(Response response) {
		response.then().statusCode(200).header("Cache-Control", containsString("no-store"));
		assertEquals(Set.of("added", "skipped"), response.jsonPath().getMap("$").keySet());
		return response;
	}

	protected static List<String> addedTexts(Response response) {
		return response.jsonPath().getList("added.text");
	}

	protected static Map<String, String> skipped(String word) {
		return Map.of("word", word, "reason", "DUPLICATE");
	}

	protected static void assertSkipped(Response response, String... words) {
		List<Map<String, String>> expected = new ArrayList<>();
		for (String word : words) {
			expected.add(skipped(word));
		}
		assertEquals(expected, response.jsonPath().getList("skipped"));
	}

	/** 404 NOT_FOUND with no errors property. */
	protected static void assertMissing(Response response) {
		response.then().statusCode(404)
				.body("code", equalTo("NOT_FOUND"))
				.body("$", not(hasKey("errors")));
	}

	protected static void assertMalformed(Response response) {
		response.then().statusCode(400)
				.body("code", equalTo("MALFORMED_REQUEST"))
				.body("$", not(hasKey("errors")));
	}
}
