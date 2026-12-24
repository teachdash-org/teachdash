package com.teachdash.sharelinks.support;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.session.jdbc.JdbcIndexedSessionRepository;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import com.teachdash.answers.support.AnswersApiTest;
import com.teachdash.support.TestClient;

/**
 * Base of the share-preview tests. Links, courses, lessons and items are created directly, so setup never depends
 * on the endpoints under test.
 */
public abstract class SharePreviewApiTest extends AnswersApiTest {

	protected static final String PREVIEW = "/api/teacher/share/preview";

	protected static final String PREVIEW_LESSON = "/api/teacher/share/preview/lesson";

	private static final JsonMapper JSON = JsonMapper.builder().build();

	/** An item as stored, with the type, title and payload the student view is built from. */
	protected record StoredItem(
			UUID id,
			String type,
			String title,
			String payload) {
	}

	/** A part with its stored items in position order. */
	protected record StoredPart(
			UUID id,
			String title,
			List<StoredItem> items) {
	}

	protected UUID namedTeacher(String name, String email) {
		return createUser("TEACHER", name, email, TEACHER_PASSWORD, true);
	}

	@Autowired
	private JdbcIndexedSessionRepository sessions;

	private ShareFixtures shares;

	@BeforeEach
	void shareFixtures() {
		shares = new ShareFixtures(jdbc, clock, sessions);
	}

	protected String insertCourseLink(UUID teacherId, UUID courseId) {
		return shares.courseLink(teacherId, courseId);
	}

	protected String insertLessonLink(UUID teacherId, UUID lessonId) {
		return shares.lessonLink(teacherId, lessonId);
	}

	protected static Response preview(TestClient client, String token) {
		return client.post(PREVIEW, Map.of("token", token));
	}

	protected static Response previewLesson(TestClient client, String token, Object lessonId) {
		return client.post(PREVIEW_LESSON, Map.of("token", token, "lessonId", lessonId.toString()));
	}

	/** A part of the lesson with the given items, created in order at positions 1, 2, and so on. */
	protected StoredPart storedPart(UUID teacherId, UUID lessonId, int position, String title, String[]... items) {
		UUID part = createPart(teacherId, lessonId, title, position);
		List<StoredItem> stored = new ArrayList<>();
		int itemPosition = 1;
		for (String[] item : items) {
			String type = item[0];
			String itemTitle = item[1];
			String payload = item[2];
			UUID id = createItem(teacherId, part, type, payload, itemPosition++, itemTitle);
			stored.add(new StoredItem(id, type, itemTitle, payload));
		}
		return new StoredPart(part, title, stored);
	}

	protected static String[] item(String type, String title, String payload) {
		return new String[] { type, title, payload };
	}

	/** The student projection of a lesson built from the stored items and each item type's student view. */
	protected JsonNode expectedLesson(UUID lessonId, String title, StoredPart... parts) {
		ObjectNode lesson = JSON.createObjectNode();
		lesson.put("id", lessonId.toString());
		lesson.put("title", title);
		ArrayNode partNodes = lesson.putArray("parts");
		for (StoredPart part : parts) {
			ObjectNode partNode = partNodes.addObject();
			partNode.put("id", part.id().toString());
			partNode.put("title", part.title());
			ArrayNode itemNodes = partNode.putArray("items");
			for (StoredItem item : part.items()) {
				ObjectNode itemNode = itemNodes.addObject();
				itemNode.put("id", item.id().toString());
				itemNode.put("type", item.type());
				itemNode.put("title", item.title());
				itemNode.putNull("hint");
				itemNode.putNull("maxAttempts");
				itemNode.set("content", expectedContent(item.type(), item.payload()));
			}
		}
		return lesson;
	}

	/** The two lessons are equal, the labels of a label-pictures item compared as a multiset without order. */
	protected static void assertSameLesson(JsonNode expected, JsonNode actual) {
		assertEquals(withSortedLabels(expected), withSortedLabels(actual));
	}

	private static Object withSortedLabels(JsonNode node) {
		return sortLabels(JSON.readValue(node.toString(), Object.class));
	}

	@SuppressWarnings("unchecked")
	private static Object sortLabels(Object value) {
		if (value instanceof Map<?, ?> map) {
			Map<String, Object> copy = new java.util.LinkedHashMap<>();
			for (Map.Entry<String, Object> entry : ((Map<String, Object>) map).entrySet()) {
				Object child = sortLabels(entry.getValue());
				if ("labels".equals(entry.getKey()) && child instanceof List<?> labels) {
					List<String> sorted = new ArrayList<>((List<String>) labels);
					Collections.sort(sorted);
					child = sorted;
				}
				copy.put(entry.getKey(), child);
			}
			return copy;
		}
		if (value instanceof List<?> list) {
			List<Object> copy = new ArrayList<>();
			list.forEach(element -> copy.add(sortLabels(element)));
			return copy;
		}
		return value;
	}

	protected static Set<String> propertyNames(JsonNode node) {
		Set<String> names = new HashSet<>();
		node.propertyNames().forEach(names::add);
		return names;
	}

	protected static void assertNoStore(Response response) {
		response.then().header("Cache-Control", containsString("no-store"));
	}

	/** 200 with exactly the properties of a course preview, and no-store. */
	protected static JsonNode assertCoursePreview(Response response) {
		response.then().statusCode(200);
		assertNoStore(response);
		JsonNode body = tree(response);
		assertEquals(Set.of("kind", "title", "instructionLanguage", "targetLanguage", "teacherName", "lessons"),
				propertyNames(body), body.toString());
		assertEquals("course", body.get("kind").asString());
		return body;
	}

	/** 200 with exactly the properties of a lesson preview, and no-store. */
	protected static JsonNode assertLessonPreview(Response response) {
		response.then().statusCode(200);
		assertNoStore(response);
		JsonNode body = tree(response);
		assertEquals(Set.of("kind", "teacherName", "instructionLanguage", "targetLanguage", "lesson"),
				propertyNames(body), body.toString());
		assertEquals("lesson", body.get("kind").asString());
		return body;
	}

	/** The languages of a lesson preview; a null target means the property is present and null. */
	protected static void assertLanguages(JsonNode body, String instruction, String target) {
		assertEquals(instruction, body.get("instructionLanguage").asString());
		if (target == null) {
			assertTrue(body.get("targetLanguage").isNull(), body.toString());
		}
		else {
			assertEquals(target, body.get("targetLanguage").asString());
		}
	}

	/** Every response is a 404 NOT_FOUND with no errors property, no ETag, equal apart from instance, naming nothing. */
	protected static void assertUniformNotFound(List<Response> responses, String... absent) {
		for (Response response : responses) {
			assertNotFoundResponse(response);
			assertNull(response.header("ETag"), "ETag on a 404");
			assertEquals(bodyOf(responses.get(0)), bodyOf(response));
			for (String text : absent) {
				response.then().body(not(containsString(text)));
			}
		}
	}

	protected static void assertValidationFailed(Response response, String field) {
		response.then().statusCode(400)
				.body("code", equalTo("VALIDATION_FAILED"))
				.body("errors.field", org.hamcrest.Matchers.hasItem(field));
	}

	protected static void assertNoText(Response response, String... texts) {
		for (String text : texts) {
			assertFalse(response.asString().contains(text), "body has " + text);
		}
	}
}
