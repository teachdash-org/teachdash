package com.teachdash.live.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.test.context.TestPropertySource;

import com.teachdash.live.support.LiveDraftApiTest;
import com.teachdash.live.support.SseStream;
import com.teachdash.live.support.SseStream.Comment;
import com.teachdash.live.support.SseStream.Event;
import com.teachdash.live.support.SseStream.Item;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/**
 * Participants added and removed with no heartbeat tick by itself (live-lesson R16, R17): the heartbeat is far longer
 * than any wait here, so a tick runs only when a test asks for it.
 */
@TestPropertySource(properties = "teachdash.live.heartbeat=1h")
class LiveParticipantChangeNoTickApiTest extends LiveDraftApiTest {

	@Value("${teachdash.live.max-duration}")
	private Duration maxDuration;

	/** A teacher with a running session of one student, the login and an open teacher stream. */
	private record Room(
			Teaching teaching,
			UUID student,
			UUID session,
			TestClient client,
			SseStream stream) {
	}

	private Room room(String letter, Instant startedAt) {
		UUID teacher = teacher("Teacher " + letter, letter + "@example.com");
		Teaching teaching = teaching(teacher, "Course " + letter, "Lesson " + letter);
		UUID student = openStudent(teaching, "Student " + letter, "student-" + letter + "@example.com");
		UUID session = createSession(teacher, teaching.course(), teaching.lesson(), startedAt, null, student);
		TestClient client = loggedInAs(letter + "@example.com");
		SseStream stream = stream(client, teacherEvents(session));
		stream.awaitEvent("state");
		return new Room(teaching, student, session, client, stream);
	}

	private static void closeLesson(Room room) {
		close(room.client(), room.teaching().course(), room.student(), room.teaching().lesson())
				.then().statusCode(204);
	}

	/**
	 * Ticks until the stream gets a ping and returns what came up to it. A tick is skipped for a stream whose last one
	 * still runs, so it is asked for again; a second ping shows that the tick of the first one is over.
	 */
	private List<Item> tickUntilPing(SseStream stream) {
		List<Item> seen = new ArrayList<>();
		long deadline = System.nanoTime() + SseStream.WAIT.toNanos();
		while (System.nanoTime() < deadline) {
			hub.tickNow();
			Item item;
			while ((item = stream.poll(Duration.ofMillis(200))) != null) {
				seen.add(item);
				assertFalse(item instanceof SseStream.Closed, "the stream was closed: " + seen);
				if (item instanceof Comment) {
					return seen;
				}
			}
		}
		throw new AssertionError("no ping after a tick; seen " + seen);
	}

	@Test
	@DisplayName("[live-lesson/R17-S3] A stream the tick closes gets no participant-removed")
	void aStreamTheTickClosesGetsNoParticipantRemoved() {
		// given teachers A, B, C and D, each with an active session with a student and an open teacher stream, and teacher E as a control; D's session started earlier than the others
		Instant now = Instant.now(clock);
		Room a = room("a", now);
		Room b = room("b", now);
		Room c = room("c", now);
		Room d = room("d", now.minus(maxDuration).plus(Duration.ofMinutes(1)));
		Room e = room("e", now);
		TestClient admin = loggedInAdmin();

		// when A is deactivated, the lesson of B's student is closed and B logs out, C's lesson is deleted, D's session expires with its student's lesson closed, the lesson of E's student is closed, and a tick passes
		admin.post("/api/admin/teachers/" + a.teaching().teacher() + "/deactivate").then().statusCode(204);
		closeLesson(b);
		b.client().logout().then().statusCode(200);
		c.client().delete("/api/teacher/courses/" + c.teaching().course() + "/lessons/" + c.teaching().lesson())
				.then().statusCode(204);
		closeLesson(d);
		closeLesson(e);
		testClock().advance(Duration.ofMinutes(2));
		hub.tickNow();

		// then the streams of A and B are closed with no further event
		assertClosedWithNoEvent(a.stream(), SseStream.WAIT);
		assertClosedWithNoEvent(b.stream(), SseStream.WAIT);
		// and those of C and D receive only ended and are closed
		for (Room room : List.of(c, d)) {
			List<Item> seen = room.stream().awaitClosed();
			List<Event> events = eventsOf(seen);
			assertEquals(1, events.size(), seen.toString());
			assertEnded(events.get(0), room.session());
		}
		// and E's stream receives one participant-removed and stays open
		assertEquals(e.student(), studentOf(e.stream().awaitEvent(), "participant-removed"));
		List<Item> more = e.stream().readFor(QUIET);
		assertTrue(more.stream().noneMatch(Event.class::isInstance), more.toString());
		assertTrue(more.stream().noneMatch(SseStream.Closed.class::isInstance), "the stream was closed");
	}

	@Test
	@DisplayName("[live-lesson/R17-S4] Removed and added again between two ticks gives no participant-removed")
	void removedAndAddedAgainBetweenTwoTicksGivesNoParticipantRemoved() {
		// given an active session of teacher A with "Anna" and "Борис", a teacher stream, a stream of "Борис", and no tick by itself
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID boris = openStudent(english, "Борис", "boris@example.com");
		UUID session = activeSession(english, anna, boris);
		TestClient teacher = loggedInAs("a@example.com");
		SseStream stream = stream(teacher, teacherEvents(session));
		stream.awaitEvent("state");
		SseStream borisStream = stream(loggedInAs("boris@example.com"), STUDENT_EVENTS);
		borisStream.awaitEvent("state");

		// when teacher A closes the lesson for "Борис", opens it again, adds him, and two heartbeat ticks pass
		close(teacher, english.course(), boris, english.lesson()).then().statusCode(204);
		open(teacher, english.course(), boris, english.lesson()).then().statusCode(204);
		Response added = addParticipants(teacher, session, boris);
		List<Item> seen = new ArrayList<>(tickUntilPing(stream));
		seen.addAll(tickUntilPing(stream));
		seen.addAll(stream.readFor(QUIET));
		List<Item> borisSeen = borisStream.readFor(QUIET);

		// then the teacher stream receives participant-added for "Борис" and nothing else, so no participant-removed
		List<Event> events = eventsOf(seen);
		assertEquals(1, events.size(), seen.toString());
		assertEquals(boris, studentOf(events.get(0), "participant-added"));
		added.then().statusCode(200);
		assertTrue(seen.stream().filter(Comment.class::isInstance).count() >= 2, seen.toString());
		// and the stream of "Борис" was ticked and is still open
		assertTrue(borisSeen.stream().anyMatch(Comment.class::isInstance), borisSeen.toString());
		assertTrue(borisSeen.stream().noneMatch(SseStream.Closed.class::isInstance), "the stream was closed");
	}

	@Test
	@DisplayName("[live-lesson/R16-S13] A student added again starts without the old drafts")
	void aStudentAddedAgainStartsWithoutTheOldDrafts() {
		// given an active session of teacher A with "Anna" and "Борис", a draft of each for a text item, a teacher stream, and the lesson closed and opened again for "Борис" with no tick in between
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID boris = openStudent(english, "Борис", "boris@example.com");
		UUID item = freeTextItem(teacherA, english.lesson(), 1, "Write");
		UUID session = activeSession(english, anna, boris);
		TestClient teacher = loggedInAs("a@example.com");
		send(loggedInAs("anna@example.com"), item, "anna").then().statusCode(204);
		send(loggedInAs("boris@example.com"), item, "boris").then().statusCode(204);
		SseStream stream = stream(teacher, teacherEvents(session));
		stream.awaitEvent("state");
		JsonNode annaBefore = json(readDrafts(teacher, session, anna));
		close(teacher, english.course(), boris, english.lesson()).then().statusCode(204);
		open(teacher, english.course(), boris, english.lesson()).then().statusCode(204);

		// when teacher A adds "Anna" and "Борис"
		Response added = addParticipants(teacher, session, anna, boris);

		// then the response is 200
		added.then().statusCode(200);
		// and the stream receives participant-added for "Борис" only and one draft-changed for him
		List<Event> events = List.of(stream.awaitEvent(), stream.awaitEvent());
		List<Event> addedEvents = events.stream().filter(event -> "participant-added".equals(event.name())).toList();
		assertEquals(1, addedEvents.size(), events.toString());
		assertEquals(boris, studentOf(addedEvents.get(0), "participant-added"));
		assertEquals(List.of(change(boris, item)),
				changesOf(events.stream().filter(event -> "draft-changed".equals(event.name())).toList()));
		List<Item> more = stream.readFor(QUIET);
		assertTrue(more.stream().noneMatch(Event.class::isInstance), more.toString());
		assertTrue(more.stream().noneMatch(SseStream.Closed.class::isInstance), "the stream was closed");
		// and the draft read of "Борис" is empty and the draft of "Anna" is unchanged
		assertEquals(0, json(readDrafts(teacher, session, boris)).size());
		assertEquals(1, annaBefore.size());
		assertEquals(annaBefore, json(readDrafts(teacher, session, anna)));
	}
}
