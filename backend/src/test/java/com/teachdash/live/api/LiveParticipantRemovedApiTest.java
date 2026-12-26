package com.teachdash.live.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.teachdash.live.domain.LiveEventHub;
import com.teachdash.live.support.LiveEventApiTest;
import com.teachdash.live.support.SseStream;
import com.teachdash.live.support.SseStream.Event;
import com.teachdash.live.support.SseStream.Item;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** Teacher streams told of removed participants (live-lesson R17), on the short heartbeat of the test profile. */
class LiveParticipantRemovedApiTest extends LiveEventApiTest {

	private static final String REMOVED = "participant-removed";

	@Autowired
	private LiveEventHub hub;

	private SseStream openedStream(TestClient client, String path) {
		SseStream stream = stream(client, path);
		stream.awaitEvent("state");
		return stream;
	}

	/** The next event of each stream is participant-removed for the student, within two heartbeats. */
	private void assertRemoved(List<SseStream> streams, UUID student) {
		for (SseStream stream : streams) {
			assertEquals(student, studentOf(stream.awaitEvent(heartbeats(2)), REMOVED));
		}
	}

	/** Waits for a presence check that started after the call to finish: the second to finish since. */
	private void awaitPresenceCheck() throws InterruptedException {
		long before = hub.presenceChecksCompleted();
		long deadline = System.nanoTime() + heartbeats(3).toNanos();
		while (hub.presenceChecksCompleted() < before + 2) {
			assertTrue(System.nanoTime() < deadline, "no presence check finished within the bound");
			Thread.sleep(10);
		}
	}

	@Test
	@DisplayName("[live-lesson/R17-S1] Every kind of removal is told to every teacher stream")
	void everyKindOfRemovalIsToldToEveryTeacherStream() {
		// given an active session of teacher A with "Anna", "Борис", "Вера" and "Глеб", two teacher streams, a stream of "Anna", and a teacher B with an active session and a stream
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID boris = openStudent(english, "Борис", "boris@example.com");
		UUID vera = openStudent(english, "Вера", "vera@example.com");
		UUID gleb = openStudent(english, "Глеб", "gleb@example.com");
		Instant startedAt = Instant.now(clock);
		UUID session = createSession(teacherA, english.course(), english.lesson(), startedAt, null, anna, boris, vera,
				gleb);
		UUID teacherB = teacher("Teacher B", "b@example.com");
		Teaching german = teaching(teacherB, "German A1", "Akkusativ");
		UUID sessionB = activeSession(german, openStudent(german, "Ида", "ida@example.com"));
		TestClient teacher = loggedInAs("a@example.com");
		List<SseStream> teacherStreams = List.of(openedStream(teacher, teacherEvents(session)),
				openedStream(teacher, teacherEvents(session)));
		SseStream annaStream = openedStream(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		SseStream streamB = openedStream(loggedInAs("b@example.com"), teacherEvents(sessionB));

		// when teacher A closes the lesson for "Борис"
		close(teacher, english.course(), boris, english.lesson()).then().statusCode(204);

		// then each teacher stream receives participant-removed for him with exactly studentId
		assertRemoved(teacherStreams, boris);

		// when teacher A unassigns the course from "Вера"
		teacher.delete("/api/teacher/courses/" + english.course() + "/students/" + vera).then().statusCode(204);

		// then each teacher stream receives participant-removed for her
		assertRemoved(teacherStreams, vera);

		// when teacher A removes "Глеб" from the teacher's students
		teacher.delete("/api/teacher/students/" + gleb).then().statusCode(204);

		// then each teacher stream receives participant-removed for him
		assertRemoved(teacherStreams, gleb);
		// and no more on later ticks
		teacherStreams.forEach(this::assertOpenAndQuiet);
		// and the streams of "Anna" and teacher B receive no participant-removed
		for (SseStream other : List.of(annaStream, streamB)) {
			List<Item> items = readQuiet(other);
			assertTrue(items.stream().noneMatch(item -> item instanceof Event event && REMOVED.equals(event.name())),
					items.toString());
			assertTrue(items.stream().noneMatch(SseStream.Closed.class::isInstance), "the stream was closed");
		}
		// and the session is still active with "Anna"
		Response current = teacher.get(CURRENT);
		current.then().statusCode(200);
		assertSession(current, english.course(), english.lesson(), startedAt, null, "Anna");
	}

	@Test
	@DisplayName("[live-lesson/R17-S2] A student announced by participant-added is told when removed, without a presence event")
	void aStudentAnnouncedByParticipantAddedIsToldWhenRemovedWithoutAPresenceEvent() throws InterruptedException {
		// given an active session of teacher A with "Anna", a teacher stream opened before the add, and "Борис" with the lesson open
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID boris = openStudent(english, "Борис", "boris@example.com");
		UUID session = activeSession(english, anna);
		TestClient teacher = loggedInAs("a@example.com");
		SseStream stream = openedStream(teacher, teacherEvents(session)).showPresence();

		// when teacher A adds "Борис"
		addParticipants(teacher, session, boris).then().statusCode(200);

		// then the stream receives participant-added for him
		assertEquals(boris, studentOf(stream.awaitEvent(heartbeats(2)), "participant-added"));

		// when "Борис" opens the student stream
		SseStream borisStream = openedStream(loggedInAs("boris@example.com"), STUDENT_EVENTS);

		// then the stream receives presence-changed with connected true for him
		Event connected = stream.awaitEvent("presence-changed");
		assertEquals(boris.toString(), connected.json().get("studentId").asString());
		assertTrue(connected.json().get("connected").asBoolean(), connected.data());

		// when teacher A closes the lesson for him
		close(teacher, english.course(), boris, english.lesson()).then().statusCode(204);

		// then the stream receives participant-removed for him and the stream of "Борис" is closed
		assertRemoved(List.of(stream), boris);
		borisStream.awaitClosed(heartbeats(2));

		// when the presence grace passes with a further heartbeat tick
		testClock().advance(Duration.ofSeconds(11));
		awaitPresenceCheck();

		// then no presence-changed with connected false and no second participant-removed came
		assertOpenAndQuiet(stream);
	}

	@Test
	@DisplayName("[live-lesson/R17-S6] A student removed again after being added again is told again")
	void aStudentRemovedAgainAfterBeingAddedAgainIsToldAgain() {
		// given an active session of teacher A with "Anna" and "Борис", and a teacher stream
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID boris = openStudent(english, "Борис", "boris@example.com");
		UUID session = activeSession(english, anna, boris);
		TestClient teacher = loggedInAs("a@example.com");
		SseStream stream = openedStream(teacher, teacherEvents(session));

		// when teacher A closes the lesson for "Борис"
		close(teacher, english.course(), boris, english.lesson()).then().statusCode(204);

		// then the stream receives participant-removed for him
		assertRemoved(List.of(stream), boris);

		// when teacher A opens the lesson again and adds him
		open(teacher, english.course(), boris, english.lesson()).then().statusCode(204);
		addParticipants(teacher, session, boris).then().statusCode(200);

		// then the stream receives participant-added for him
		assertEquals(boris, studentOf(stream.awaitEvent(heartbeats(2)), "participant-added"));

		// when teacher A closes the lesson once more
		close(teacher, english.course(), boris, english.lesson()).then().statusCode(204);

		// then the stream receives a second participant-removed for him and no further one on later ticks
		assertRemoved(List.of(stream), boris);
		assertOpenAndQuiet(stream);
	}
}
