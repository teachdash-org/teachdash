package com.teachdash.homework.support;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasKey;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** Base of the tests of the student's homework (homework R4 to R6): paths, exact shapes and direct setup of the rows. */
public abstract class StudentHomeworkApiTest extends HomeworkApiTest {

	protected static final Set<String> STUDENT_LIST_KEYS = Set.of("id", "courseId", "courseTitle", "title", "dueDate",
			"status", "createdAt", "itemCount", "answeredCount");

	protected static final Set<String> STUDENT_READ_KEYS = Set.of("id", "courseId", "courseTitle", "teacherName",
			"title", "instruction", "dueDate", "status", "createdAt", "sentAt", "completedAt", "reviewComment",
			"reviewCommentAt",
			"items");

	protected static final Set<String> STUDENT_ITEM_KEYS = Set.of("id", "type", "title", "hint", "maxAttempts",
			"content", "lessonId",
			"lessonTitle", "available", "state", "locked", "answer");

	/** The item of the student's read with its unfinished answer (homework R4). */
	protected static final Set<String> STUDENT_ITEM_UNFINISHED_KEYS = Stream
			.concat(STUDENT_ITEM_KEYS.stream(), Stream.of("unfinished"))
			.collect(Collectors.toSet());

	protected static String studentHomeworkPath() {
		return "/api/student/homework";
	}

	protected static String studentHomeworkPath(Object homeworkId) {
		return "/api/student/homework/" + homeworkId;
	}

	protected static String sendPath(Object homeworkId) {
		return studentHomeworkPath(homeworkId) + "/send";
	}

	protected static Response listHomework(TestClient client) {
		return client.get(studentHomeworkPath());
	}

	protected static Response readHomework(TestClient client, Object homeworkId) {
		return client.get(studentHomeworkPath(homeworkId));
	}

	protected static Response sendHomework(TestClient client, Object homeworkId) {
		return client.post(sendPath(homeworkId));
	}

	/** A 200 read with no-store and the exact homework properties; returns the body. */
	protected static JsonNode okHomework(Response response) {
		response.then().statusCode(200).header("Cache-Control", containsString("no-store"));
		JsonNode body = tree(response);
		assertEquals(STUDENT_READ_KEYS, keysOf(body));
		return body;
	}

	/** A 200 list with no-store and a plain array of the given size; returns it. */
	protected static JsonNode okList(Response response, int size) {
		response.then().statusCode(200).header("Cache-Control", containsString("no-store"));
		JsonNode body = tree(response);
		assertTrue(body.isArray());
		assertEquals(size, body.size());
		return body;
	}

	protected static void assertNoContentBody(Response response) {
		assertEquals(204, response.statusCode(), response.asString());
		assertEquals("", response.asString());
	}

	protected static void assertNotSendable(Response response) {
		response.then().statusCode(409)
				.body("code", equalTo("HOMEWORK_NOT_SENDABLE"))
				.body("$", not(hasKey("errors")));
	}

	protected void setStatus(UUID homework, String status) {
		jdbc.sql("update homework set status = :status where id = :id")
				.param("status", status)
				.param("id", homework)
				.update();
	}

	protected void setSentAt(UUID homework, Instant at) {
		jdbc.sql("update homework set sent_at = :at where id = :id")
				.param("at", Timestamp.from(at))
				.param("id", homework)
				.update();
	}

	protected void setCompletedAt(UUID homework, Instant at) {
		jdbc.sql("update homework set completed_at = :at where id = :id")
				.param("at", Timestamp.from(at))
				.param("id", homework)
				.update();
	}

	protected void closeLesson(UUID course, UUID student, UUID lesson) {
		jdbc.sql(
				"delete from lesson_access where course_id = :course and student_id = :student and lesson_id = :lesson")
				.param("course", course)
				.param("student", student)
				.param("lesson", lesson)
				.update();
	}

	/** The item of a student lesson read (parts, then items) with the given id. */
	protected static JsonNode lessonItem(JsonNode lesson, UUID item) {
		for (JsonNode part : lesson.get("parts")) {
			for (JsonNode candidate : part.get("items")) {
				if (item.toString().equals(candidate.get("id").asString())) {
					return candidate;
				}
			}
		}
		throw new IllegalStateException("No item " + item + " in the lesson read");
	}

	/** The entry of the answers read for the item. */
	protected static JsonNode entryOf(JsonNode entries, UUID item) {
		for (JsonNode entry : entries) {
			if (item.toString().equals(entry.get("itemId").asString())) {
				return entry;
			}
		}
		throw new IllegalStateException("No entry for item " + item);
	}

	/** A row of homework with the given status, one item, and the answer of the student if given. */
	protected UUID homeworkOf(UUID teacher, UUID course, UUID student, String status, UUID... items) {
		return createHomework(teacher, course, student, null, null, null, status, Instant.now(clock), items);
	}

	protected static void assertSameNotFound(Response reference, Response... others) {
		assertNotFoundResponse(reference);
		for (Response other : others) {
			assertNotFoundResponse(other);
			assertEquals(bodyOf(reference), bodyOf(other));
		}
	}
}
