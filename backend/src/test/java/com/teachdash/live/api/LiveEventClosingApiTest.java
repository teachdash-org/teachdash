package com.teachdash.live.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.session.jdbc.JdbcIndexedSessionRepository;
import org.springframework.test.context.TestPropertySource;

import com.teachdash.live.support.LiveEventApiTest;
import com.teachdash.live.support.SseStream;
import com.teachdash.live.support.SseStream.Comment;
import com.teachdash.live.support.SseStream.Event;
import com.teachdash.live.support.SseStream.Item;
import com.teachdash.media.support.LogCapture;
import com.teachdash.support.TestClient;

@TestPropertySource(properties = "teachdash.live.heartbeat=2s")
class LiveEventClosingApiTest extends LiveEventApiTest {

	@Autowired
	private JdbcIndexedSessionRepository httpSessions;

	/** After the state event the stream holds only ping events until the server closes it. */
	private void assertClosedWithOnlyPings(SseStream stream) {
		stream.awaitEvent("state");
		List<Item> after = stream.awaitClosed(heartbeats(2));
		for (Item item : after) {
			assertInstanceOf(Comment.class, item, item.toString());
		}
		List<String> lines = stream.rawLines();
		for (String line : lines.subList(lines.indexOf("") + 1, lines.size())) {
			assertTrue(List.of("event:ping", "data:{}", "").contains(line), lines.toString());
		}
		String text = String.join("\n", stream.rawLines());
		assertFalse(text.contains("UNAUTHENTICATED"), text);
		assertFalse(text.contains("\"code\""), text);
	}

	@Test
	@DisplayName("[live-lesson/R6-S1] A deactivated user's streams close at the next tick")
	void aDeactivatedUsersStreamsCloseAtTheNextTick() {
		// given a teacher A with an open stream on an active session with "Anna" and "Boris", each with an open student stream
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID session = activeSession(english, openStudent(english, "Anna", "anna@example.com"),
				openStudent(english, "Boris", "boris@example.com"));
		SseStream teacherStream = stream(loggedInAs("a@example.com"), teacherEvents(session));
		SseStream annaStream = stream(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		SseStream borisStream = stream(loggedInAs("boris@example.com"), STUDENT_EVENTS);
		TestClient admin = loggedInAdmin();

		// when the admin deactivates teacher A
		admin.post("/api/admin/teachers/" + teacherA + "/deactivate").then().statusCode(204);

		// then within one heartbeat teacher A's stream is closed with no further event, and so are the streams of "Anna" and "Boris", with no ended event on any of them
		for (SseStream stream : List.of(teacherStream, annaStream, borisStream)) {
			stream.awaitEvent("state");
			assertClosedWithNoEvent(stream, heartbeats(2));
		}
	}

	@Test
	@DisplayName("[live-lesson/R6-S2] A password change elsewhere closes the stream")
	void aPasswordChangeElsewhereClosesTheStream() {
		// given a logged-in teacher A with an open stream on an active session, and a second login of teacher A
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID session = activeSession(english, openStudent(english, "Anna", "anna@example.com"));
		TestClient first = loggedInAs("a@example.com");
		TestClient second = loggedInAs("a@example.com");
		SseStream stream = stream(first, teacherEvents(session));

		// when the password of teacher A is changed from the second login
		second.post("/api/me/password", Map.of("currentPassword", "teacher-pass-1", "newPassword", "brand-new-pass-1"))
				.then().statusCode(204);

		// then within one heartbeat the stream opened with the first login is closed with no further event
		stream.awaitEvent("state");
		assertClosedWithNoEvent(stream, heartbeats(2));
		// and a new stream opened with the first login's session is 401 UNAUTHENTICATED
		SseStream again = stream(first, teacherEvents(session));
		assertEquals(401, again.status());
		assertEquals("UNAUTHENTICATED", again.problem().get("code").asString());
	}

	@Test
	@DisplayName("[live-lesson/R6-S3] Logging out closes the stream without a late error body")
	void loggingOutClosesTheStreamWithoutALateErrorBody() {
		// given a logged-in teacher A with an open stream on an active session
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID session = activeSession(english, openStudent(english, "Anna", "anna@example.com"));
		TestClient teacher = loggedInAs("a@example.com");
		SseStream stream = stream(teacher, teacherEvents(session));

		// when teacher A logs out
		teacher.logout().then().statusCode(200);

		// then within one heartbeat the stream is closed by the server, the bytes read after the first state hold only ping events, no UNAUTHENTICATED and no error body
		assertClosedWithOnlyPings(stream);
	}

	@Test
	@DisplayName("[live-lesson/R6-S4] An expired HTTP session closes the stream")
	void anExpiredHttpSessionClosesTheStream() {
		// given a logged-in student "Анна" with an open student stream, and her HTTP session removed from the session store as an idle expiry does
		UUID teacher = teacher("Мария Петрова", "maria@example.com");
		UUID course = createCourse(teacher, "Литература 9 класс", "ru", null);
		UUID lesson = createLesson(teacher, course, "Падежи и склонения", 1);
		UUID anna = openStudent(teacher, course, lesson, "Анна", "anna@example.com");
		createSession(teacher, course, lesson, Instant.now(clock), null, anna);
		TestClient client = loggedInAs("anna@example.com");
		SseStream stream = stream(client, STUDENT_EVENTS);
		httpSessions.deleteById(new String(Base64.getDecoder().decode(client.cookie("SESSION")),
				StandardCharsets.UTF_8));

		// when one heartbeat passes
		// then the stream is closed with no further event and no error body
		assertClosedWithOnlyPings(stream);
	}

	@Test
	@DisplayName("[live-lesson/R6-S5] A participant removed from the lesson loses the stream, the session goes on")
	void aParticipantRemovedFromTheLessonLosesTheStreamTheSessionGoesOn() {
		// given an active session of teacher A with "Anna" and "Борис", an open stream of each and an open teacher stream
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID boris = openStudent(english, "Борис", "boris@example.com");
		UUID session = activeSession(english, anna, boris);
		TestClient teacher = loggedInAs("a@example.com");
		SseStream teacherStream = stream(teacher, teacherEvents(session));
		SseStream annaStream = stream(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		TestClient borisClient = loggedInAs("boris@example.com");
		SseStream borisStream = stream(borisClient, STUDENT_EVENTS);

		// when teacher A closes the lesson for "Борис"
		close(teacher, english.course(), boris, english.lesson()).then().statusCode(204);

		// then within one heartbeat the stream of "Борис" is closed with no further event
		borisStream.awaitEvent("state");
		assertClosedWithNoEvent(borisStream, heartbeats(2));
		// and teacher A's stream receives exactly one participant-removed, for "Борис"
		teacherStream.awaitEvent("state");
		assertEquals(boris, studentOf(teacherStream.awaitEvent(heartbeats(2)), "participant-removed"));
		// and the streams of "Anna" and teacher A stay open and still receive ping, with no other event
		annaStream.awaitEvent("state");
		for (SseStream open : List.of(annaStream, teacherStream)) {
			List<Item> items = open.awaitComments(2, heartbeats(3));
			assertTrue(items.stream().noneMatch(Event.class::isInstance), items.toString());
			assertTrue(items.stream().noneMatch(SseStream.Closed.class::isInstance), items.toString());
		}
		// and "Борис" opening the student stream is 404 NOT_FOUND
		assertProblemWithoutErrors(stream(borisClient, STUDENT_EVENTS), 404, "NOT_FOUND");
	}

	@Test
	@DisplayName("A deactivated user's stream logs the close reason TICK_REVOKED")
	void aDeactivatedUsersStreamLogsTheCloseReason() throws InterruptedException {
		// given a teacher A with an open stream on an active session with "Anna"
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID session = activeSession(english, openStudent(english, "Anna", "anna@example.com"));
		SseStream stream = stream(loggedInAs("a@example.com"), teacherEvents(session));
		stream.awaitEvent("state");

		try (LogCapture log = new LogCapture()) {
			// when the admin deactivates teacher A and the next tick closes the stream
			loggedInAdmin().post("/api/admin/teachers/" + teacherA + "/deactivate").then().statusCode(204);
			stream.awaitClosed(heartbeats(2));

			// then the hub logs the close with the reason TICK_REVOKED
			String line = closeLine(log, session);
			assertTrue(line != null && line.endsWith("reason TICK_REVOKED"), String.valueOf(line));
		}
	}
}
