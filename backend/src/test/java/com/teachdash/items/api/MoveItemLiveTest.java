package com.teachdash.items.api;

import static com.teachdash.items.support.MoveRequests.targetBody;
import static com.teachdash.items.support.MoveRequests.path;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

import com.teachdash.items.support.FreeTextPayloads;
import com.teachdash.live.support.LiveDraftApiTest;
import com.teachdash.live.support.SseStream;
import com.teachdash.live.support.SseStream.Event;
import com.teachdash.live.support.SseStream.Item;
import com.teachdash.support.TestClient;

/** items R11: what a move does to the live focus and the live drafts. */
class MoveItemLiveTest extends LiveDraftApiTest {

	private record Stored(
			UUID partId,
			UUID itemId,
			Instant updatedAt) {
	}

	private UUID freeText(UUID teacher, UUID part, String prompt, int position) {
		return createItem(teacher, part, "free-text", FreeTextPayloads.json(FreeTextPayloads.payload(prompt)),
				position);
	}

	private Stored stored(UUID session) {
		return jdbc.sql("select follow_part_id, focus_item_id, state_updated_at from live_sessions where id = :id")
				.param("id", session)
				.query((rs, i) -> new Stored(
						rs.getObject("follow_part_id", UUID.class),
						rs.getObject("focus_item_id", UUID.class),
						rs.getTimestamp("state_updated_at").toInstant()))
				.single();
	}

	private SseStream open(TestClient client, String path) {
		SseStream stream = stream(client, path);
		stream.awaitEvent("state");
		return stream;
	}

	/** The next state-changed, after any draft-changed of the given student and item that the hub sent first. */
	private static Event awaitStateChanged(SseStream stream, UUID student, UUID droppedItem) {
		Event event = stream.awaitEvent();
		while ("draft-changed".equals(event.name())) {
			assertEquals(change(student, droppedItem), changeOf(event));
			event = stream.awaitEvent();
		}
		assertEquals("state-changed", event.name(), event.data());
		return event;
	}

	private static void assertChanged(SseStream stream, UUID part) {
		assertChanged(stream.awaitEvent("state-changed"), part);
	}

	private static void assertChanged(Event event, UUID part) {
		JsonNode data = event.json();
		assertEquals(Set.of("partId", "itemId"), keys(data));
		assertEquals(part.toString(), data.get("partId").asString());
		assertTrue(data.get("itemId").isNull(), data.toString());
	}

	private void assertNoStateChanged(SseStream... streams) {
		for (SseStream stream : streams) {
			List<Item> items = stream.awaitComments(2, heartbeats(2));
			assertTrue(
					items.stream()
							.noneMatch(item -> item instanceof Event event && "state-changed".equals(event.name())),
					items.toString());
		}
	}

	/**
	 * The events up to the first content-changed, draft-changed left out; without one, the events seen until the wait
	 * ran out. Nothing fails here: the caller asserts the result at its THEN.
	 */
	private static List<String> readUntilContentChanged(SseStream stream) {
		List<String> seen = new ArrayList<>();
		long deadline = System.nanoTime() + SseStream.WAIT.toNanos();
		while (true) {
			Item item = stream.poll(Duration.ofNanos(Math.max(deadline - System.nanoTime(), 0)));
			if (item == null || item instanceof SseStream.Closed) {
				return seen;
			}
			if (item instanceof Event event && !"draft-changed".equals(event.name())) {
				seen.add(event.name() + " " + event.data());
				if ("content-changed".equals(event.name())) {
					return seen;
				}
			}
		}
	}

	private boolean hasDraftFor(Response drafts, UUID item) {
		for (JsonNode entry : json(drafts)) {
			if (item.toString().equals(entry.get("itemId").asString())) {
				return true;
			}
		}
		return false;
	}

	@Test
	@DisplayName("[items/R11-S5] A move to another lesson clears a focus on the item and drops its drafts")
	void aMoveToAnotherLessonClearsAFocusOnTheItemAndDropsItsDrafts() {
		// given an active live session of teacher A on the lesson "Past simple" whose stored state is the part "Reading" and the item "Exercise 2", an open teacher stream and an open stream of the student "Anna" who has sent a draft for "Exercise 2", the item "Exercise 1" in "Reading", a lesson "Future" with a part, and teacher B with an active session and an open stream
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID session = activeSession(english, anna);
		UUID reading = createPart(teacherA, english.lesson(), "Reading", 1);
		UUID exercise1 = freeText(teacherA, reading, "Exercise 1", 1);
		UUID exercise2 = freeText(teacherA, reading, "Exercise 2", 2);
		UUID future = anotherLesson(english, "Future");
		UUID futurePart = createPart(teacherA, future, "Plans", 1);
		Instant storedAt = Instant.now(clock);
		storeState(session, reading, exercise2, storedAt);
		UUID teacherB = teacher("Teacher B", "b@example.com");
		Teaching german = teaching(teacherB, "German A1", "Akkusativ");
		UUID sessionB = activeSession(german, openStudent(german, "Борис", "boris@example.com"));
		TestClient teacher = loggedInAs("a@example.com");
		SseStream owner = open(teacher, teacherEvents(session));
		SseStream annaStream = open(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		SseStream other = open(loggedInAs("b@example.com"), teacherEvents(sessionB));
		send(loggedInAs("anna@example.com"), exercise2, "my draft").then().statusCode(204);
		testClock().advance(Duration.ofMinutes(5));
		String sourcePath = path(english.course(), english.lesson(), reading, exercise1);

		// when teacher A moves "Exercise 1" to the part of "Future", and then moves "Exercise 2" to it
		Response first = teacher.post(sourcePath, targetBody(english.course(), future, futurePart));
		Stored afterFirst = stored(session);
		// the content-changed of this move may be queued behind pings already read ahead, so it is read here
		List<String> ownerFirst = readUntilContentChanged(owner);
		List<String> annaFirst = readUntilContentChanged(annaStream);
		assertNoStateChanged(owner, annaStream);
		Response second = teacher.post(path(english.course(), english.lesson(), reading, exercise2),
				targetBody(english.course(), future, futurePart));

		// then both responses are 200
		first.then().statusCode(200);
		second.then().statusCode(200);
		// and after the first the stored state is unchanged and no state-changed was sent, only content-changed
		assertEquals(List.of("content-changed {}"), ownerFirst);
		assertEquals(List.of("content-changed {}"), annaFirst);
		assertEquals(new Stored(reading, exercise2, storedAt), afterFirst);
		// and after the second the streams of teacher A and "Anna" each receive state-changed with the partId of "Reading" and itemId null
		// (the owner's stream may get the dropped draft's draft-changed first: the hub sends the two events from two tasks)
		assertChanged(awaitStateChanged(owner, anna, exercise2), reading);
		assertChanged(annaStream, reading);
		// and teacher B's stream holds no state-changed
		List<Item> otherItems = readQuiet(other);
		assertTrue(
				otherItems.stream()
						.noneMatch(item -> item instanceof Event event && "state-changed".equals(event.name())),
				otherItems.toString());
		assertTrue(otherItems.stream().noneMatch(SseStream.Closed.class::isInstance), "the stream was closed");
		// and the stored state is "Reading" with no item and the same updatedAt as before
		Stored afterSecond = stored(session);
		assertEquals(reading, afterSecond.partId());
		assertNull(afterSecond.itemId());
		assertEquals(storedAt, afterSecond.updatedAt());
		// and the teacher reads no draft for "Exercise 2"
		assertTrue(!hasDraftFor(readDrafts(teacher, session, anna), exercise2));
	}

	@Test
	@DisplayName("[items/R11-S6] A move inside one lesson clears a focus on the moved item and keeps its drafts")
	void aMoveInsideOneLessonClearsAFocusOnTheMovedItemAndKeepsItsDrafts() {
		// given an active live session of teacher A on the lesson "Past simple" focused on the part "Reading" and the item "Exercise 2", the lesson's parts "Reading" and "Writing", and an open stream of the student "Anna" who has sent a draft for "Exercise 2"
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID session = activeSession(english, anna);
		UUID reading = createPart(teacherA, english.lesson(), "Reading", 1);
		UUID writing = createPart(teacherA, english.lesson(), "Writing", 2);
		UUID exercise2 = freeText(teacherA, reading, "Exercise 2", 1);
		Instant storedAt = Instant.now(clock);
		storeState(session, reading, exercise2, storedAt);
		TestClient teacher = loggedInAs("a@example.com");
		SseStream annaStream = open(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		send(loggedInAs("anna@example.com"), exercise2, "my draft").then().statusCode(204);
		testClock().advance(Duration.ofMinutes(5));

		// when teacher A moves "Exercise 2" to the part "Writing"
		Response response = teacher.post(path(english.course(), english.lesson(), reading, exercise2),
				targetBody(english.course(), english.lesson(), writing));

		// then the response is 200
		response.then().statusCode(200);
		// and "Anna"'s stream receives state-changed with the partId of "Reading" and itemId null
		assertChanged(annaStream, reading);
		// and the stored state is "Reading" with no item and the same updatedAt as before
		Stored after = stored(session);
		assertEquals(reading, after.partId());
		assertNull(after.itemId());
		assertEquals(storedAt, after.updatedAt());
		// and the teacher still reads the draft for "Exercise 2"
		Response drafts = readDrafts(teacher, session, anna);
		assertNotNull(drafts);
		assertTrue(hasDraftFor(drafts, exercise2));
	}
}
