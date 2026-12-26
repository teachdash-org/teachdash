package com.teachdash.live.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

import com.teachdash.live.support.LiveEventApiTest;
import com.teachdash.live.support.SseStream;
import com.teachdash.live.support.SseStream.Event;
import com.teachdash.media.support.LogCapture;
import com.teachdash.support.TestClient;

import tools.jackson.databind.JsonNode;

@TestPropertySource(properties = "teachdash.live.heartbeat=2s")
class LiveEventClosingOtherApiTest extends LiveEventApiTest {

	@Test
	@DisplayName("[live-lesson/R6-S6] An expired or deleted session sends ended and closes the streams")
	void anExpiredOrDeletedSessionSendsEndedAndClosesTheStreams() {
		// given teacher A with an active session started at T with "Anna" and open streams of both
		Instant startedA = testClock().instant();
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID sessionA = activeSession(english, openStudent(english, "Anna", "anna@example.com"));
		TestClient teacherAClient = loggedInAs("a@example.com");
		SseStream aTeacher = stream(teacherAClient, teacherEvents(sessionA));
		SseStream aAnna = stream(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		// and teacher B with an active session started an hour later with "Борис", an open teacher stream and an open stream of "Борис"
		testClock().advance(Duration.ofHours(1));
		UUID teacherB = teacher("Teacher B", "b@example.com");
		Teaching german = teaching(teacherB, "German A1", "Akkusativ");
		UUID sessionB = activeSession(german, openStudent(german, "Борис", "boris@example.com"));
		TestClient teacherBClient = loggedInAs("b@example.com");
		SseStream bTeacher = stream(teacherBClient, teacherEvents(sessionB));
		SseStream bBoris = stream(loggedInAs("boris@example.com"), STUDENT_EVENTS);

		// when the clock reaches T plus 4 hours and a heartbeat passes, and teacher B deletes the lesson and a heartbeat passes
		testClock().advance(Duration.ofHours(3));
		teacherBClient.delete("/api/teacher/courses/" + german.course() + "/lessons/" + german.lesson())
				.then().statusCode(204);

		// then both streams of teacher A's session receive ended with exactly sessionId and endedAt and are closed
		for (SseStream stream : List.of(aTeacher, aAnna)) {
			stream.awaitEvent("state");
			// an expired session ends at started_at plus max-duration (4 hours)
			assertEquals(startedA.plus(Duration.ofHours(4)),
					assertEnded(stream.awaitEvent("ended", heartbeats(2)), sessionA));
			stream.awaitClosed(heartbeats(2));
		}
		// and teacher B's stream and "Борис"'s stream receive ended with the same two fields and are closed
		for (SseStream stream : List.of(bTeacher, bBoris)) {
			stream.awaitEvent("state");
			// a deleted session ends at the clock instant of the tick, which has not moved since the deletion
			assertEquals(startedA.plus(Duration.ofHours(4)),
					assertEnded(stream.awaitEvent("ended", heartbeats(2)), sessionB));
			stream.awaitClosed(heartbeats(2));
		}
		// and a new stream request on each of the two sessions is 404 NOT_FOUND
		assertProblemWithoutErrors(stream(teacherAClient, teacherEvents(sessionA)), 404, "NOT_FOUND");
		assertProblemWithoutErrors(stream(teacherBClient, teacherEvents(sessionB)), 404, "NOT_FOUND");
	}

	@Test
	@DisplayName("[live-lesson/R6-S7] At most five streams per user, the sixth is 429")
	void atMostFiveStreamsPerUserTheSixthIs429() throws InterruptedException {
		// given a logged-in teacher A with five open streams on an active session, a logged-in teacher B with one open stream, and the heartbeat of the test profile
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Анна", "anna@example.com");
		UUID session = activeSession(english, anna);
		UUID teacherB = teacher("Teacher B", "b@example.com");
		Teaching german = teaching(teacherB, "German A1", "Akkusativ");
		UUID sessionB = activeSession(german, openStudent(german, "Борис", "boris@example.com"));
		TestClient teacherAClient = loggedInAs("a@example.com");
		TestClient teacherBClient = loggedInAs("b@example.com");
		List<SseStream> five = new ArrayList<>();
		for (int i = 0; i < 5; i++) {
			five.add(stream(teacherAClient, teacherEvents(session)));
		}
		stream(teacherBClient, teacherEvents(sessionB));

		// when teacher A opens a sixth stream, then closes one of the five, then polls opening a stream until it is 200 within three heartbeats
		SseStream sixth = stream(teacherAClient, teacherEvents(session));
		five.get(0).close();
		SseStream next = null;
		long deadline = System.nanoTime() + heartbeat.multipliedBy(3).plusSeconds(2).toNanos();
		while (next == null || next.status() != 200) {
			next = stream(teacherAClient, teacherEvents(session));
			if (next.status() != 200 && System.nanoTime() > deadline) {
				break;
			}
			if (next.status() != 200) {
				Thread.sleep(100);
			}
		}
		// and teacher B opens a second stream, and teacher A, at five streams again, opens the stream of an unknown session id
		SseStream secondOfB = stream(teacherBClient, teacherEvents(sessionB));
		SseStream unknown = stream(teacherAClient, teacherEvents(UUID.randomUUID()));
		// and a student "Анна" opens five streams and a sixth
		TestClient annaClient = loggedInAs("anna@example.com");
		for (int i = 0; i < 5; i++) {
			stream(annaClient, STUDENT_EVENTS);
		}
		SseStream annaSixth = stream(annaClient, STUDENT_EVENTS);

		// then the sixth is 429 problem+json with code RATE_LIMITED, no errors property and a Retry-After equal to the heartbeat in whole seconds
		assertProblemWithoutErrors(sixth, 429, "RATE_LIMITED");
		assertEquals(String.valueOf(heartbeat.toSeconds()), sixth.header("Retry-After"));
		// and the next is 200 with a first state event
		assertEquals(200, next.status());
		assertEquals("state", next.awaitEvent().name());
		// and teacher B's second is 200
		assertEquals(200, secondOfB.status());
		// and teacher A's request for the unknown id is 404 NOT_FOUND, not 429
		assertProblemWithoutErrors(unknown, 404, "NOT_FOUND");
		// and "Анна"'s sixth is 429 in the same way
		assertProblemWithoutErrors(annaSixth, 429, "RATE_LIMITED");
		assertEquals(String.valueOf(heartbeat.toSeconds()), annaSixth.header("Retry-After"));
	}

	@Test
	@DisplayName("[live-lesson/R6-S8] A reconnect starts with the current state and replays nothing")
	void aReconnectStartsWithTheCurrentStateAndReplaysNothing() {
		// given an active session of teacher A with "Anna" and an open teacher stream that is then closed by the client
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID item = gapFillItem(teacherA, english.lesson(), 1);
		UUID session = activeSession(english, anna);
		TestClient teacher = loggedInAs("a@example.com");
		stream(teacher, teacherEvents(session)).close();
		// and "Anna" has saved an answer while no stream was open
		submitAnswer(loggedInAs("anna@example.com"), english.course(), english.lesson(), item, gapAnswer("went"))
				.then().statusCode(200);

		// when teacher A opens the stream again, and once more
		SseStream again = stream(teacher, teacherEvents(session));
		SseStream third = stream(teacher, teacherEvents(session));

		// then the first event is state with the session id, the lesson id and endedAt null
		for (SseStream stream : List.of(again, third)) {
			Event state = stream.awaitEvent();
			assertEquals("state", state.name());
			JsonNode data = state.json();
			assertEquals(session.toString(), data.get("sessionId").asString());
			assertEquals(english.lesson().toString(), data.get("lessonId").asString());
			assertTrue(data.get("endedAt").isNull());
			assertTrue(data.get("partId").isNull());
			assertTrue(data.get("itemId").isNull());
			// and the missed answer-saved is not sent, so state stays the single event
			assertOpenAndQuiet(stream);
		}
	}

	@Test
	@DisplayName("[live-lesson/R6-S9] A session that was ended while the stream connected still sends ended")
	void aSessionThatWasEndedWhileTheStreamConnectedStillSendsEnded() {
		// given an active session of teacher A with "Anna", an open teacher stream and an open stream of "Anna"
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID session = activeSession(english, openStudent(english, "Anna", "anna@example.com"));
		SseStream teacherStream = stream(loggedInAs("a@example.com"), teacherEvents(session));
		SseStream annaStream = stream(loggedInAs("anna@example.com"), STUDENT_EVENTS);

		// when ended_at is set directly in the database with no event published, and one heartbeat passes
		jdbc.sql("update live_sessions set ended_at = :ended where id = :id")
				.param("ended", Timestamp.from(Instant.now(clock).plusSeconds(5)))
				.param("id", session)
				.update();

		// then both streams receive ended with exactly sessionId and the stored end time, and are closed by the server
		Instant stored = readSession(session).endedAt();
		for (SseStream stream : List.of(teacherStream, annaStream)) {
			stream.awaitEvent("state");
			assertEquals(stored, assertEnded(stream.awaitEvent("ended", heartbeats(2)), session));
			stream.awaitClosed(heartbeats(2));
		}
	}

	@Test
	@DisplayName("A stream closed by the client logs a close reason of its own")
	void aStreamClosedByTheClientLogsACloseReason() throws InterruptedException {
		// given a teacher A with an open stream on an active session with "Anna"
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID session = activeSession(english, openStudent(english, "Anna", "anna@example.com"));
		SseStream stream = stream(loggedInAs("a@example.com"), teacherEvents(session));
		stream.awaitEvent("state");

		try (LogCapture log = new LogCapture()) {
			// when the client closes the stream
			stream.close();

			// then the hub logs the close with a reason that is neither the session end nor a revoked tick
			String line = closeLine(log, session);
			assertTrue(line != null && !line.endsWith("SESSION_ENDED") && !line.endsWith("TICK_REVOKED"),
					String.valueOf(line));
			assertTrue(line.matches(".*reason (COMPLETED|ERROR|WRITE_FAILED)"), line);
		}
	}
}
