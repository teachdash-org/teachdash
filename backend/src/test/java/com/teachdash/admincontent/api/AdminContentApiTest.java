package com.teachdash.admincontent.api;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import com.teachdash.support.ApiTest;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/** Shared helpers of the admin content read tests. */
abstract class AdminContentApiTest extends ApiTest {

	protected static final JsonMapper MAPPER = JsonMapper.builder().build();

	protected static final Set<String> COURSE_FIELDS = Set.of("id", "title", "instructionLanguage", "targetLanguage",
			"createdAt", "updatedAt");

	protected static final Set<String> LESSON_FIELDS = Set.of("id", "title", "position", "createdAt", "updatedAt");

	protected static final Set<String> LESSON_AGGREGATE_FIELDS = Set.of("id", "title", "position", "createdAt",
			"updatedAt", "parts");

	protected static final Set<String> PART_AGGREGATE_FIELDS = Set.of("id", "title", "position", "createdAt",
			"updatedAt", "items");

	protected static final Set<String> ITEM_FIELDS = Set.of("id", "type", "title", "payload", "teacherOnly", "hint",
			"maxAttempts", "answersSuggested",
			"position", "version", "createdAt", "updatedAt");

	protected static String courses(Object teacher) {
		return "/api/admin/teachers/" + teacher + "/courses";
	}

	protected static String course(Object teacher, Object course) {
		return courses(teacher) + "/" + course;
	}

	protected static String lessons(Object teacher, Object course) {
		return course(teacher, course) + "/lessons";
	}

	protected static String lesson(Object teacher, Object course, Object lesson) {
		return lessons(teacher, course) + "/" + lesson;
	}

	protected UUID teacherNamed(String name, String email, boolean active) {
		return createUser("TEACHER", name, email, "teacher-pass-1", active);
	}

	protected static JsonNode tree(Response response) {
		return MAPPER.readTree(response.asString());
	}

	protected static Set<String> fieldsOf(JsonNode node) {
		Set<String> names = new java.util.HashSet<>();
		node.propertyNames().forEach(names::add);
		return names;
	}

	/** The body without the instance property, which is the request path. */
	protected static JsonNode bodyWithoutInstance(Response response) {
		ObjectNode node = (ObjectNode) tree(response);
		node.remove("instance");
		return node;
	}

	/** Every response is 404 NOT_FOUND with no errors property, bodies equal apart from instance, none has the texts. */
	protected static void assertUniformNotFound(List<Response> responses, String... absent) {
		assertTrue(!responses.isEmpty());
		for (Response response : responses) {
			response.then().statusCode(404).body("code", equalTo("NOT_FOUND"));
			assertTrue(!tree(response).has("errors"), "errors in " + response.asString());
			assertEquals(bodyWithoutInstance(responses.get(0)), bodyWithoutInstance(response));
			for (String text : absent) {
				response.then().body(not(containsString(text)));
			}
		}
	}

	protected UUID insertMedia(UUID teacherId) {
		UUID id = UUID.randomUUID();
		jdbc.sql("""
				insert into media_files (id, teacher_id, kind, content_type, size_bytes, sha256, storage_key, created_at)
				values (:id, :teacher, 'audio', 'audio/mpeg', 10, :sha, :key, :now)
				""")
				.param("id", id)
				.param("teacher", teacherId)
				.param("sha", "a".repeat(64))
				.param("key", "admin-content/" + id)
				.param("now", Timestamp.from(Instant.now(clock)))
				.update();
		return id;
	}

	protected void linkMedia(UUID itemId, UUID mediaId) {
		jdbc.sql("insert into item_media (item_id, media_id) values (:item, :media)")
				.param("item", itemId)
				.param("media", mediaId)
				.update();
	}

	/** A stored answer of the student to the item; the student must be assigned to the item's course. */
	protected void storeAnswer(UUID studentId, UUID itemId, UUID courseId, String answerJson, String result) {
		jdbc.sql("""
				insert into answers (student_id, item_id, course_id, item_type, result, answer, item_version,
				                     item_snapshot, submitted_at)
				values (:student, :item, :course, 'gap-fill', :result, cast(:answer as jsonb), 1,
				        cast('{}' as jsonb), :now)
				""")
				.param("student", studentId)
				.param("item", itemId)
				.param("course", courseId)
				.param("result", result)
				.param("answer", answerJson)
				.param("now", Timestamp.from(Instant.now(clock)))
				.update();
	}

	/** An answer file of the student linked to the answer; returns its media id. */
	protected UUID storeAnswerFile(UUID teacherId, UUID studentId, UUID itemId) {
		UUID id = UUID.randomUUID();
		jdbc.sql("""
				insert into media_files (id, teacher_id, student_id, kind, content_type, size_bytes, sha256, storage_key, created_at)
				values (:id, :teacher, :student, 'audio', 'audio/mpeg', 10, :sha, :key, :now)
				""")
				.param("id", id)
				.param("teacher", teacherId)
				.param("student", studentId)
				.param("sha", "b".repeat(64))
				.param("key", "admin-content/answer-" + id)
				.param("now", Timestamp.from(Instant.now(clock)))
				.update();
		jdbc.sql("insert into answer_media (student_id, item_id, media_id) values (:student, :item, :media)")
				.param("student", studentId)
				.param("item", itemId)
				.param("media", id)
				.update();
		return id;
	}

	protected void openLesson(UUID courseId, UUID studentId, UUID lessonId) {
		jdbc.sql("""
				insert into lesson_access (course_id, student_id, lesson_id, opened_at)
				values (:course, :student, :lesson, :now)
				""")
				.param("course", courseId)
				.param("student", studentId)
				.param("lesson", lessonId)
				.param("now", Timestamp.from(Instant.now(clock)))
				.update();
	}

	protected static List<String> titles(JsonNode array) {
		List<String> result = new ArrayList<>();
		array.forEach(node -> result.add(node.get("title").asString()));
		return result;
	}

	protected static void assertFields(Set<String> expected, JsonNode node) {
		assertNotNull(node);
		assertEquals(expected, fieldsOf(node));
	}
}
