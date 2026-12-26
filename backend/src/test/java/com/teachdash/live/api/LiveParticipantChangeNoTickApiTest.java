package com.teachdash.live.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

import com.teachdash.live.support.LiveDraftApiTest;
import com.teachdash.live.support.SseStream;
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
