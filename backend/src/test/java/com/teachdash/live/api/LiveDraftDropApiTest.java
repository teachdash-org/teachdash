package com.teachdash.live.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.TestPropertySource;

import com.teachdash.items.support.FreeTextPayloads;
import com.teachdash.live.domain.LiveDraftStore;
import com.teachdash.live.support.LiveDraftApiTest;
import com.teachdash.live.support.SseStream;
import com.teachdash.live.support.SseStream.Event;
import com.teachdash.live.support.SseStream.Item;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** The heartbeat is far longer than any wait here, so a tick runs only when a test asks for it. */
@TestPropertySource(properties = "teachdash.live.heartbeat=1h")
class LiveDraftDropApiTest extends LiveDraftApiTest {

	@Autowired
	private LiveDraftStore store;

	private static String textOfDraft(JsonNode drafts, UUID item) {
		for (JsonNode draft : drafts) {
			if (draft.get("itemId").asString().equals(item.toString())) {
				return draft.get("answer").asString();
			}
		}
		return null;
	}

	@Test
	@DisplayName("[live-lesson/R14-S5] Changes inside one second are sent once, at the end of it")
	void changesInsideOneSecondAreSentOnceAtTheEndOfIt() {
		// given an active session of teacher A with "Anna" and "Boris", two text items, an open stream and a first send of "Anna"
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID boris = openStudent(english, "Boris", "boris@example.com");
		UUID first = freeTextItem(teacherA, english.lesson(), 1, "Write");
		UUID second = freeTextItem(teacherA, english.lesson(), 2, "Write");
		UUID session = activeSession(english, anna, boris);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient annaClient = loggedInAs("anna@example.com");
		SseStream stream = stream(teacher, teacherEvents(session));
		stream.awaitEvent("state");
		send(annaClient, first, "one");

		// when she sends three more for the first item and one for the second, "Boris" sends, and the drain runs inside the second
		send(annaClient, first, "two");
		send(annaClient, first, "three");
		send(annaClient, first, "four");
		send(annaClient, second, "other");
		send(loggedInAs("boris@example.com"), first, "boris");
		hub.drainDrafts();
		List<Event> afterFirstRun = collectDraftChanges(stream, 3);
		// and the clock is advanced to the end of the second and the drain runs again
		testClock().advance(Duration.ofSeconds(1));
		hub.drainDrafts();
		List<Event> afterSecondRun = collectDraftChanges(stream, 1);
		JsonNode drafts = json(readDrafts(teacher, session, anna));

		// then the first run left the first change of each draft, "Anna" first item (already announced), second item and "Boris"
		assertEquals(sorted(change(anna, first), change(anna, second), change(boris, first)), changesOf(afterFirstRun));
		// and the second run sent exactly one more change for the first item of "Anna"
		assertEquals(List.of(change(anna, first)), changesOf(afterSecondRun));
		// and the read shows the last of the four texts
		assertEquals("four", textOfDraft(drafts, first));
	}

	@Test
	@DisplayName("[live-lesson/R14-S6] A submit, a restart and a reset drop the draft, a verdict does not")
	void aSubmitARestartAndAResetDropTheDraftAVerdictDoesNot() {
		// given an active session of teacher A with "Anna", four text items with drafts, answers to the last three and a pending change of the first
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID first = freeTextItem(teacherA, english.lesson(), 1, "Write");
		UUID second = freeTextItem(teacherA, english.lesson(), 2, "Write");
		UUID third = freeTextItem(teacherA, english.lesson(), 3, "Write");
		UUID fourth = freeTextItem(teacherA, english.lesson(), 4, "Write");
		for (UUID item : List.of(second, third, fourth)) {
			storeTextAnswer(anna, item, "stored");
		}
		UUID session = activeSession(english, anna);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient annaClient = loggedInAs("anna@example.com");
		for (UUID item : List.of(first, second, third, fourth)) {
			send(annaClient, item, "draft of " + item);
		}
		send(annaClient, first, "second change of the first");
		SseStream stream = stream(teacher, teacherEvents(session));
		stream.awaitEvent("state");

		// when she submits the first item, restarts the second, the teacher resets the third and sets a verdict and a comment on the fourth
		Response submitted = submitAnswer(annaClient, english.course(), english.lesson(), first, textAnswer("done"));
		Response restarted = annaClient.delete(studentItemPath(english.course(), english.lesson(), second));
		Response reset = teacher.delete(teacherItemPath(english.course(), anna, english.lesson(), third));
		Response verdict = teacher.put(verdictPath(english.course(), anna, english.lesson(), fourth),
				verdictBody("correct", submittedAtOf(anna, fourth)));
		Response comment = teacher.put(commentPath(english.course(), anna, english.lesson(), fourth),
				commentBody("Good", submittedAtOf(anna, fourth)));
		List<Event> changes = collectDraftChanges(stream, 3);
		// and the clock is advanced by 5 s and the drain runs
		testClock().advance(Duration.ofSeconds(5));
		hub.drainDrafts();
		List<Event> afterDrain = collectDraftChanges(stream, 0);
		JsonNode drafts = json(readDrafts(teacher, session, anna));

		// then the writes succeeded
		submitted.then().statusCode(200);
		restarted.then().statusCode(204);
		reset.then().statusCode(204);
		verdict.then().statusCode(204);
		comment.then().statusCode(204);
		// and the stream got one draft-changed for each of the first three items and no other
		assertEquals(sorted(change(anna, first), change(anna, second), change(anna, third)), changesOf(changes));
		// and they came at once, so the drain sends no more, not even the second change of the first item
		assertEquals(List.of(), changesOf(afterDrain));
		// and the read holds only the fourth draft, unchanged
		assertEquals(1, drafts.size());
		assertEquals("draft of " + fourth, textOfDraft(drafts, fourth));
	}

	@Test
	@DisplayName("[live-lesson/R14-S7] The end of the session drops the drafts without events")
	void theEndOfTheSessionDropsTheDraftsWithoutEvents() {
		// given an active session of teacher A with "Anna" and "Boris" with drafts, a stream of A, and teacher B with a draft and a stream
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID boris = openStudent(english, "Boris", "boris@example.com");
		UUID item = freeTextItem(teacherA, english.lesson(), 1, "Write");
		UUID session = activeSession(english, anna, boris);
		UUID teacherB = teacher("Teacher B", "b@example.com");
		Teaching german = teaching(teacherB, "German A1", "Akkusativ");
		UUID vera = openStudent(german, "Vera", "vera@example.com");
		UUID itemB = freeTextItem(teacherB, german.lesson(), 1, "Schreib");
		UUID sessionB = activeSession(german, vera);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient teacherBClient = loggedInAs("b@example.com");
		send(loggedInAs("anna@example.com"), item, "anna");
		send(loggedInAs("boris@example.com"), item, "boris");
		send(loggedInAs("vera@example.com"), itemB, "vera");
		SseStream stream = stream(teacher, teacherEvents(session));
		SseStream streamB = stream(teacherBClient, teacherEvents(sessionB));
		stream.awaitEvent("state");
		streamB.awaitEvent("state");

		// when teacher A ends the session
		Response ended = teacher.post(endPath(session));
		List<Item> seen = stream.awaitClosed();

		// then the stream received ended and no draft-changed, and was closed
		ended.then().statusCode(204);
		List<Event> events = eventsOf(seen);
		assertEquals(1, events.size(), seen.toString());
		assertEnded(events.get(0), session);
		// and a read of the ended session is 404
		assertNotFound(readDrafts(teacher, session, anna));
		// and the store holds nothing of that session
		assertFalse(store.holdsDraftsOf(session));
		// and the draft and the stream of teacher B are unaffected
		JsonNode draftsB = json(readDrafts(teacherBClient, sessionB, vera));
		assertEquals(1, draftsB.size());
		assertTrue(store.holdsDraftsOf(sessionB));
		assertTrue(eventsOf(streamB.readFor(QUIET)).isEmpty());
	}

	@Test
	@DisplayName("[live-lesson/R14-S8] A removed participant is dropped by the next tick, an expired session silently")
	void aRemovedParticipantIsDroppedByTheNextTickAnExpiredSessionSilently() {
		// given an active session of teacher A with "Anna" and "Boris" with drafts for a text item and an open stream of A
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID boris = openStudent(english, "Boris", "boris@example.com");
		UUID item = freeTextItem(teacherA, english.lesson(), 1, "Write");
		UUID session = activeSession(english, anna, boris);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient annaClient = loggedInAs("anna@example.com");
		send(annaClient, item, "anna");
		send(loggedInAs("boris@example.com"), item, "boris");
		SseStream stream = stream(teacher, teacherEvents(session));
		stream.awaitEvent("state");

		// when "Boris" is removed by closing his lesson access, a tick passes, the clock passes the maximum duration and a tick passes
		jdbc.sql("delete from lesson_access where student_id = :student").param("student", boris).update();
		Response borisBeforeTick = readDrafts(teacher, session, boris);
		hub.tickNow();
		List<Event> afterFirstTick = collectDraftChanges(stream, 1);
		Response annaAfterFirstTick = readDrafts(teacher, session, anna);
		testClock().advance(Duration.ofHours(12).plusMinutes(1));
		hub.tickNow();
		List<Item> afterSecondTick = stream.readFor(Duration.ofSeconds(1));
		Response newDraft = send(annaClient, item, "again");

		// then the read of "Boris" is 404 already before the first tick
		assertNotFound(borisBeforeTick);
		// and after it the stream received one draft-changed for "Boris" and "Anna"'s draft remains
		assertEquals(List.of(change(boris, item)), changesOf(afterFirstTick));
		annaAfterFirstTick.then().statusCode(200);
		assertEquals(1, json(annaAfterFirstTick).size());
		// and after the second tick the stream received ended and no draft-changed
		List<Event> events = eventsOf(afterSecondTick);
		assertEquals(1, events.size(), afterSecondTick.toString());
		assertEnded(events.get(0), session);
		// and the store holds nothing of the session and a new draft is refused
		assertFalse(store.holdsDraftsOf(session));
		assertNotFound(newDraft);
	}

	@Test
	@DisplayName("[live-lesson/R14-S9] A draft unchanged for 30 minutes is dropped")
	void aDraftUnchangedFor30MinutesIsDropped() {
		// given an active session of teacher A with "Anna", drafts for two items sent at the same time and an open stream
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID first = freeTextItem(teacherA, english.lesson(), 1, "Write");
		UUID second = freeTextItem(teacherA, english.lesson(), 2, "Write");
		UUID session = activeSession(english, anna);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient annaClient = loggedInAs("anna@example.com");
		send(annaClient, first, "old");
		send(annaClient, second, "old");
		SseStream stream = stream(teacher, teacherEvents(session));
		stream.awaitEvent("state");

		// when 20 min pass, "Anna" sends a new draft for the second item, 11 min pass and a tick passes, then 20 min pass and a tick passes
		testClock().advance(Duration.ofMinutes(20));
		send(annaClient, second, "new");
		List<Event> afterSend = collectDraftChanges(stream, 1);
		testClock().advance(Duration.ofMinutes(11));
		hub.tickNow();
		List<Event> afterFirstTick = collectDraftChanges(stream, 1);
		JsonNode afterFirstRead = json(readDrafts(teacher, session, anna));
		testClock().advance(Duration.ofMinutes(20));
		hub.tickNow();
		List<Event> afterSecondTick = collectDraftChanges(stream, 1);
		JsonNode afterSecondRead = json(readDrafts(teacher, session, anna));

		// then the new send gave one draft-changed for the second item
		assertEquals(List.of(change(anna, second)), changesOf(afterSend));
		// and after the first tick one draft-changed for the first item and only the second draft with the new text
		assertEquals(List.of(change(anna, first)), changesOf(afterFirstTick));
		assertEquals(1, afterFirstRead.size());
		assertEquals("new", textOfDraft(afterFirstRead, second));
		// and after the second one more for the second item and an empty read
		assertEquals(List.of(change(anna, second)), changesOf(afterSecondTick));
		assertEquals(0, afterSecondRead.size());
	}

	@Test
	@DisplayName("[live-lesson/R14-S10] A restart or a reset that deletes no answer keeps the draft")
	void aRestartOrAResetThatDeletesNoAnswerKeepsTheDraft() {
		// given an active session of teacher A with "Anna", two text items with drafts, no stored answer, and a stream opened after the sends
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID first = freeTextItem(teacherA, english.lesson(), 1, "Write");
		UUID second = freeTextItem(teacherA, english.lesson(), 2, "Write");
		UUID session = activeSession(english, anna);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient annaClient = loggedInAs("anna@example.com");
		send(annaClient, first, "first draft");
		send(annaClient, second, "second draft");
		SseStream stream = stream(teacher, teacherEvents(session));
		stream.awaitEvent("state");

		// when she restarts the first item and the lesson, and the teacher resets the second item and the lesson
		Response itemRestart = annaClient.delete(studentItemPath(english.course(), english.lesson(), first));
		Response lessonRestart = annaClient.delete(studentLessonPath(english.course(), english.lesson()));
		Response itemReset = teacher.delete(teacherItemPath(english.course(), anna, english.lesson(), second));
		Response lessonReset = teacher.delete(teacherLessonPath(english.course(), anna, english.lesson()));
		JsonNode drafts = json(readDrafts(teacher, session, anna));
		List<Event> changes = collectDraftChanges(stream, 0);

		// then all four responses are 204
		for (Response response : List.of(itemRestart, lessonRestart, itemReset, lessonReset)) {
			assertEmpty(response, 204);
		}
		// and both drafts are unchanged
		assertEquals(2, drafts.size());
		assertEquals("first draft", textOfDraft(drafts, first));
		assertEquals("second draft", textOfDraft(drafts, second));
		// and the stream received no draft-changed
		assertEquals(List.of(), changesOf(changes));
	}

	@Test
	@DisplayName("[live-lesson/R14-S11] The delete of an item, alone or with its part, drops its draft")
	void theDeleteOfAnItemAloneOrWithItsPartDropsItsDraft() {
		// given an active session of teacher A with "Anna" and a lesson of three text items, the first the only one of its part
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID firstPart = createPart(teacherA, english.lesson(), "Part 1", 1);
		UUID first = textItem(teacherA, firstPart, 1);
		UUID secondPart = createPart(teacherA, english.lesson(), "Part 2", 2);
		UUID second = textItem(teacherA, secondPart, 1);
		UUID third = textItem(teacherA, secondPart, 2);
		UUID session = activeSession(english, anna);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient annaClient = loggedInAs("anna@example.com");
		for (UUID item : List.of(first, second, third)) {
			send(annaClient, item, "draft of " + item);
		}
		// and a stream of teacher A opened after the sends
		SseStream stream = stream(teacher, teacherEvents(session));
		stream.awaitEvent("state");

		// when teacher A deletes the second item and waits for its draft-changed, and then deletes the part of the first item
		String partsPath = "/api/teacher/courses/" + english.course() + "/lessons/" + english.lesson() + "/parts/";
		Response itemDelete = teacher.delete(partsPath + secondPart + "/items/" + second);
		List<Event> changes = new ArrayList<>(collectDraftChanges(stream, 1));
		Response partDelete = teacher.delete(partsPath + firstPart);
		changes.addAll(collectDraftChanges(stream, 1));
		// and the clock is advanced by 5 s and the drain runs
		testClock().advance(Duration.ofSeconds(5));
		hub.drainDrafts();
		List<Event> afterDrain = collectDraftChanges(stream, 0);
		JsonNode drafts = json(readDrafts(teacher, session, anna));

		// then both deletes are 204
		assertEmpty(itemDelete, 204);
		assertEmpty(partDelete, 204);
		// and the stream received one draft-changed for the second item and then one for the first item, and no other
		assertEquals(List.of(change(anna, second), change(anna, first)),
				changes.stream().map(LiveDraftApiTest::changeOf).toList());
		// and they came at once, so the drain sends no more
		assertEquals(List.of(), changesOf(afterDrain));
		// and the read holds only the third item's draft, with its text unchanged
		assertEquals(1, drafts.size());
		assertEquals("draft of " + third, textOfDraft(drafts, third));
	}

	@Test
	@DisplayName("[live-lesson/R14-S13] A repeated submit keeps the draft")
	void aRepeatedSubmitKeepsTheDraft() {
		// given an active session of teacher A with "Anna", who has answered a gap-fill item and then drafted another text
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID item = gapFillItem(teacherA, english.lesson(), 1);
		storeGapAnswer(anna, item);
		UUID session = activeSession(english, anna);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient annaClient = loggedInAs("anna@example.com");
		send(annaClient, item, "gone");
		SseStream stream = stream(teacher, teacherEvents(session));
		stream.awaitEvent("state");

		// when "Anna" submits the stored answer again
		Response repeat = submitAnswer(annaClient, english.course(), english.lesson(), item, gapAnswer("went"));
		List<Event> changes = collectDraftChanges(stream, 0);
		JsonNode drafts = json(readDrafts(teacher, session, anna));

		// then it is 200, no draft-changed comes and the draft is still read
		repeat.then().statusCode(200);
		assertEquals(List.of(), changesOf(changes));
		assertEquals(1, drafts.size());
		assertEquals("gone", textOfDraft(drafts, item));
	}

	private UUID textItem(UUID teacher, UUID part, int position) {
		return createItem(teacher, part, "free-text", FreeTextPayloads.json(FreeTextPayloads.payload("Write")),
				position);
	}
}
