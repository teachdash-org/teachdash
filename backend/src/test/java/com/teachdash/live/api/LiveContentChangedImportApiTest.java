package com.teachdash.live.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import com.teachdash.imports.support.ImportDraftSaveTestBase;
import com.teachdash.live.support.SseStream;
import com.teachdash.live.support.SseStream.Event;
import com.teachdash.live.support.SseStream.Item;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/**
 * live-lesson R19 for the import draft save. A class of its own: it needs the draft context of content-import, not the
 * base of the live tests.
 */
class LiveContentChangedImportApiTest extends ImportDraftSaveTestBase {

	private static final JsonMapper JSON = JsonMapper.builder().build();

	private final List<SseStream> opened = new ArrayList<>();

	@AfterEach
	void closeStreams() {
		opened.forEach(SseStream::close);
	}

	private SseStream open(TestClient client, String path) {
		SseStream stream = SseStream.open(port, path, client.cookie("SESSION"), Map.of());
		opened.add(stream);
		stream.awaitEvent("state");
		return stream;
	}

	/** An active session on the lesson with the student, who is assigned to the course and has the lesson open. */
	private UUID session(UUID teacher, UUID course, UUID lesson, UUID student) {
		assignStudent(teacher, student);
		assignCourse(course, student);
		Timestamp now = Timestamp.from(Instant.now(clock));
		jdbc.sql("insert into lesson_access (course_id, student_id, lesson_id, opened_at) values (:c, :s, :l, :now)")
				.param("c", course)
				.param("s", student)
				.param("l", lesson)
				.param("now", now)
				.update();
		UUID id = UUID.randomUUID();
		jdbc.sql("""
				insert into live_sessions (id, teacher_id, course_id, lesson_id, started_at, ended_at)
				values (:id, :teacher, :course, :lesson, :now, null)
				""")
				.param("id", id)
				.param("teacher", teacher)
				.param("course", course)
				.param("lesson", lesson)
				.param("now", now)
				.update();
		jdbc.sql("""
				insert into live_session_participants (session_id, course_id, student_id, lesson_id)
				values (:session, :course, :student, :lesson)
				""")
				.param("session", id)
				.param("course", course)
				.param("student", student)
				.param("lesson", lesson)
				.update();
		return id;
	}

	/** Reads until a heartbeat passes with no further event; returns the events. */
	private static List<Event> readUntilQuiet(SseStream stream) {
		List<Event> heard = new ArrayList<>();
		List<Event> batch;
		do {
			batch = stream.readThroughComments(1, Duration.ofSeconds(1), SseStream.WAIT)
					.stream()
					.filter(Event.class::isInstance)
					.map(Event.class::cast)
					.toList();
			heard.addAll(batch);
		}
		while (!batch.isEmpty());
		return heard;
	}

	@Test
	@DisplayName("[live-lesson/R19-S5] An import draft saved into the lesson is announced")
	void anImportDraftSavedIntoTheLessonIsAnnounced() {
		// given an active session on an existing Russian lesson with "Анна Иванова", both streams, and a PDF import draft
		Desk en = desk("a@example.com", 1);
		UUID course = createCourse(en.teacher(), "Пекарня", "ru", null);
		Desk a = new Desk(en.teacher(), en.client(), course, newLesson(en.teacher(), course), en.importId());
		UUID anna = createUser("STUDENT", "Анна Иванова", "anna@example.com", null, true);
		UUID session = session(a.teacher(), course, a.lesson(), anna);
		TestClient student = loggedInAs("anna@example.com");
		SseStream owner = open(a.client(), "/api/teacher/live-sessions/" + session + "/events");
		SseStream annaStream = open(student, "/api/student/live-session/events");
		willLayOut(block("theory", "0,0,1,0.5"), block("matching", "0,0.5,1,0.5"));
		willExtract(RUSSIAN_THEORY, "page");
		willExtract(RUSSIAN_PAIRS, "page");

		// when the draft run saves the page into the lesson, and each stream is read until it is quiet
		draftAndRun(a, a.lesson(), 1);
		List<Event> ownerHeard = readUntilQuiet(owner);
		List<Event> annaHeard = readUntilQuiet(annaStream);
		// the import saves its page as a hidden part, which the teacher's reads show
		String partsPath = "/api/teacher/courses/" + course + "/lessons/" + a.lesson() + "/parts";
		Response lesson = a.client().get(partsPath);

		// then each stream has received at least one content-changed and no other event
		for (List<Event> heard : List.of(ownerHeard, annaHeard)) {
			assertFalse(heard.isEmpty(), "no content-changed");
			for (Event event : heard) {
				assertEquals("content-changed {}", event.name() + " " + event.data());
			}
		}
		// and the lesson read shows the new part with all its items
		assertEquals(200, lesson.statusCode(), lesson.asString());
		JsonNode parts = JSON.readTree(lesson.asString());
		assertEquals(1, parts.size(), lesson.asString());
		assertEquals("Page 1", parts.get(0).get("title").asString());
		Response items = a.client().get(partsPath + "/" + parts.get(0).get("id").asString() + "/items");
		assertEquals(200, items.statusCode(), items.asString());
		List<String> types = new ArrayList<>();
		for (JsonNode item : JSON.readTree(items.asString())) {
			types.add(item.get("type").asString());
		}
		assertEquals(List.of("theory", "matching"), types);
	}
}
