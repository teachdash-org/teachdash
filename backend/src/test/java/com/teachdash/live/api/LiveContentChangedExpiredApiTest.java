package com.teachdash.live.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.time.Duration;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

import io.restassured.response.Response;

import com.teachdash.live.support.LiveAnswerChangeApiTest;
import com.teachdash.live.support.SseStream;
import com.teachdash.live.support.SseStream.Event;
import com.teachdash.live.support.SseStream.Item;
import com.teachdash.support.TestClient;

/** The heartbeat is far longer than any wait here, so no tick closes the streams of the expired session. */
@TestPropertySource(properties = "teachdash.live.heartbeat=1h")
class LiveContentChangedExpiredApiTest extends LiveAnswerChangeApiTest {

	private static final Duration QUIET = Duration.ofSeconds(1);

	@Test
	@DisplayName("[live-lesson/R19-S11] A session past the maximum duration is not told while its streams are still open")
	void aSessionPastTheMaximumDurationIsNotToldWhileItsStreamsAreStillOpen() {
		// given an active session started at T on "Past simple" with "Anna", and the open streams of both
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID session = activeSession(english, anna);
		TestClient teacher = loggedInAs("a@example.com");
		SseStream owner = stream(teacher, teacherEvents(session));
		owner.awaitEvent("state");
		SseStream annaStream = stream(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		annaStream.awaitEvent("state");
		String path = "/api/teacher/courses/" + english.course() + "/lessons/" + english.lesson();

		// when teacher A renames the lesson at T plus 3 h 59 min
		testClock().advance(Duration.ofHours(3).plusMinutes(59));
		Response first = teacher.patch(path, "{\"title\": \"Past\"}");
		assertEquals(200, first.statusCode(), first.asString());
		// then each stream receives one content-changed
		for (SseStream stream : List.of(owner, annaStream)) {
			Event event = stream.awaitEvent("content-changed");
			assertEquals("{}", event.data());
		}

		// when teacher A renames it again at T plus 4 h
		testClock().advance(Duration.ofMinutes(1));
		Response second = teacher.patch(path, "{\"title\": \"Simple\"}");

		// then no stream receives an event and both stay open
		assertEquals(200, second.statusCode(), second.asString());
		for (SseStream stream : List.of(owner, annaStream)) {
			List<Item> seen = stream.readFor(QUIET);
			assertEquals(List.of(), eventsOf(seen), seen.toString());
			assertFalse(stream.isClosed(), "the stream was closed");
		}
	}
}
