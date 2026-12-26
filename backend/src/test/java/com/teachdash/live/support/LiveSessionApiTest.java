package com.teachdash.live.support;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasKey;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import com.teachdash.lessonaccess.support.LessonAccessApiTest;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Base of the live-lesson tests. Teachers, courses, lessons, students, access rows, sessions and participants are
 * created directly, so setup never depends on the endpoints under test.
 */
public abstract class LiveSessionApiTest extends LessonAccessApiTest {

	protected static final String START = "/api/teacher/live-sessions";

	protected static final String CURRENT = "/api/teacher/live-sessions/current";

	protected static final String STUDENT_SESSION = "/api/student/live-session";

	protected static final Set<String> SESSION_KEYS = Set.of("id", "courseId", "lessonId", "startedAt", "endedAt",
			"participants");

	protected static final Set<String> STUDENT_SESSION_KEYS = Set.of("id", "courseId", "lessonId", "lessonTitle",
			"teacherName", "startedAt");

	private static final JsonMapper JSON = JsonMapper.builder().build();

	/** A teacher with one course and one lesson in it. */
	public record Teaching(
			UUID teacher,
			UUID course,
			UUID lesson) {
	}

	/** A session as stored. */
	public record SessionRow(
			UUID id,
			UUID teacherId,
			UUID courseId,
			UUID lessonId,
			Instant startedAt,
			Instant endedAt) {
	}

	protected static String sessionPath(Object id) {
		return START + "/" + id;
	}

	protected static String endPath(Object id) {
		return START + "/" + id + "/end";
	}

	protected static JsonNode json(Response response) {
		return JSON.readTree(response.asString());
	}

	protected static String body(Object courseId, Object lessonId, Object... studentIds) {
		Map<String, Object> body = new LinkedHashMap<>();
		body.put("courseId", courseId);
		body.put("lessonId", lessonId);
		body.put("studentIds", List.of(studentIds));
		return JSON.writeValueAsString(body);
	}

	protected static Response start(TestClient client, String body) {
		return client.post(START, body);
	}

	protected static Response start(TestClient client, Object courseId, Object lessonId, Object... studentIds) {
		return start(client, body(courseId, lessonId, studentIds));
	}

	protected static String participantsPath(Object id) {
		return START + "/" + id + "/participants";
	}

	protected static Response addParticipants(TestClient client, Object sessionId, Object... studentIds) {
		return client.post(participantsPath(sessionId),
				JSON.writeValueAsString(Map.of("studentIds", List.of(studentIds))));
	}

	protected static Map<String, String> error(String field, String code) {
		return Map.of("field", field, "code", code);
	}

	protected UUID teacher(String name, String email) {
		return createUser("TEACHER", name, email, "teacher-pass-1", true);
	}

	protected Teaching teaching(UUID teacher, String courseTitle, String lessonTitle) {
		UUID course = createCourse(teacher, courseTitle, "en", "en");
		return new Teaching(teacher, course, createLesson(teacher, course, lessonTitle, 1));
	}

	/** A second lesson in the course of the teaching. */
	protected UUID anotherLesson(Teaching teaching, String title) {
		return createLesson(teaching.teacher(), teaching.course(), title, 2);
	}

	/** A student of the teacher assigned to the course, with no lesson open. */
	protected UUID assignedStudent(UUID teacher, UUID course, String name, String email) {
		UUID student = createUser("STUDENT", name, email, null, true);
		assignStudent(teacher, student);
		assignCourse(course, student);
		return student;
	}

	/** A student of the teacher assigned to the course with the lesson open. */
	protected UUID openStudent(UUID teacher, UUID course, UUID lesson, String name, String email) {
		UUID student = assignedStudent(teacher, course, name, email);
		createAccess(course, student, lesson);
		return student;
	}

	protected UUID openStudent(Teaching teaching, String name, String email) {
		return openStudent(teaching.teacher(), teaching.course(), teaching.lesson(), name, email);
	}

	/** Inserts a session with a participant row for each student; the students must have the lesson open. */
	protected UUID createSession(
			UUID teacher,
			UUID course,
			UUID lesson,
			Instant startedAt,
			Instant endedAt,
			UUID... students) {
		UUID id = UUID.randomUUID();
		jdbc.sql("""
				insert into live_sessions (id, teacher_id, course_id, lesson_id, started_at, ended_at)
				values (:id, :teacher, :course, :lesson, :started, :ended)
				""")
				.param("id", id)
				.param("teacher", teacher)
				.param("course", course)
				.param("lesson", lesson)
				.param("started", Timestamp.from(startedAt))
				.param("ended", endedAt == null ? null : Timestamp.from(endedAt))
				.update();
		for (UUID student : students) {
			jdbc.sql("""
					insert into live_session_participants (session_id, course_id, student_id, lesson_id)
					values (:session, :course, :student, :lesson)
					""")
					.param("session", id)
					.param("course", course)
					.param("student", student)
					.param("lesson", lesson)
					.update();
		}
		return id;
	}

	/** An active session started now by the clock. */
	protected UUID activeSession(Teaching teaching, UUID... students) {
		return createSession(teaching.teacher(), teaching.course(), teaching.lesson(), Instant.now(clock), null,
				students);
	}

	/** Stores the shared follow state of a session directly; null clears a column. */
	protected void storeState(UUID session, UUID part, UUID item, Instant updatedAt) {
		jdbc.sql("""
				update live_sessions
				set follow_part_id = :part, focus_item_id = :item, state_updated_at = :updatedAt
				where id = :session
				""")
				.param("session", session)
				.param("part", part)
				.param("item", item)
				.param("updatedAt", updatedAt == null ? null : Timestamp.from(updatedAt))
				.update();
	}

	protected List<SessionRow> readSessions() {
		return jdbc.sql("""
				select id, teacher_id, course_id, lesson_id, started_at, ended_at
				from live_sessions order by started_at, id
				""")
				.query((rs, i) -> new SessionRow(
						rs.getObject("id", UUID.class),
						rs.getObject("teacher_id", UUID.class),
						rs.getObject("course_id", UUID.class),
						rs.getObject("lesson_id", UUID.class),
						rs.getTimestamp("started_at").toInstant(),
						rs.getTimestamp("ended_at") == null ? null : rs.getTimestamp("ended_at").toInstant()))
				.list();
	}

	protected SessionRow readSession(UUID id) {
		return readSessions().stream().filter(row -> row.id().equals(id)).findFirst().orElseThrow();
	}

	protected long countSessions() {
		return countRows("live_sessions");
	}

	protected long countParticipants() {
		return countRows("live_session_participants");
	}

	protected long countParticipantsOf(UUID student) {
		return jdbc.sql("select count(*) from live_session_participants where student_id = :student")
				.param("student", student)
				.query(Long.class)
				.single();
	}

	protected long countActiveSessionsOf(UUID teacher) {
		return jdbc.sql("select count(*) from live_sessions where teacher_id = :teacher and ended_at is null")
				.param("teacher", teacher)
				.query(Long.class)
				.single();
	}

	protected void deactivate(UUID userId) {
		jdbc.sql("update users set active = false where id = :id").param("id", userId).update();
	}

	protected static void assertForbidden(Response response) {
		response.then().statusCode(403).body("code", equalTo("FORBIDDEN"));
	}

	protected static void assertUnauthenticated(Response response) {
		response.then().statusCode(401).body("code", equalTo("UNAUTHENTICATED"));
	}

	protected static void assertCsrf(Response response) {
		response.then().statusCode(403).body("code", equalTo("CSRF_INVALID"));
	}

	protected static void assertConflict(Response response, String code) {
		response.then().statusCode(409)
				.body("code", equalTo(code))
				.body("$", not(hasKey("errors")));
	}

	protected static void assertNoStore(Response response) {
		response.then().header("Cache-Control", containsString("no-store"));
	}

	protected static void assertEmpty(Response response, int status) {
		response.then().statusCode(status);
		assertEquals("", response.asString());
	}

	/** 400 VALIDATION_FAILED with exactly the one field error. */
	protected static void assertFieldError(Response response, String field, String code) {
		response.then().statusCode(400).body("code", equalTo("VALIDATION_FAILED"));
		assertEquals(List.of(error(field, code)), response.jsonPath().getList("errors"));
	}

	/**
	 * A 200 or 201 session of the full shape: the ids, the start, the end (null when ended is null) and the names of the
	 * participants in the order given, each participant with exactly studentId and name.
	 */
	protected static void assertSession(
			Response response,
			UUID course,
			UUID lesson,
			Instant startedAt,
			Instant endedAt,
			String... names) {
		JsonNode session = json(response);
		assertEquals(SESSION_KEYS, keys(session));
		assertEquals(course.toString(), session.get("courseId").asString());
		assertEquals(lesson.toString(), session.get("lessonId").asString());
		assertEquals(startedAt, Instant.parse(session.get("startedAt").asString()));
		if (endedAt == null) {
			assertTrue(session.get("endedAt").isNull(), "endedAt is null");
		}
		else {
			assertEquals(endedAt, Instant.parse(session.get("endedAt").asString()));
		}
		List<String> actual = new ArrayList<>();
		for (JsonNode participant : session.get("participants")) {
			assertEquals(Set.of("studentId", "name"), keys(participant));
			actual.add(participant.get("name").asString());
		}
		assertEquals(List.of(names), actual);
	}

	protected static Set<String> keys(JsonNode node) {
		Set<String> keys = new java.util.HashSet<>();
		node.propertyNames().forEach(keys::add);
		return keys;
	}
}
