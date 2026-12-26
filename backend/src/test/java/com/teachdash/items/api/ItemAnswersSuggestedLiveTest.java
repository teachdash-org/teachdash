package com.teachdash.items.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import io.restassured.response.Response;

import com.teachdash.live.support.LiveAnswerChangeApiTest;
import com.teachdash.live.support.SseStream;
import com.teachdash.live.support.SseStream.Event;
import com.teachdash.live.support.SseStream.Item;
import com.teachdash.support.TestClient;

/** items R16: clearing the flag sends no live event. */
class ItemAnswersSuggestedLiveTest extends LiveAnswerChangeApiTest {

	/** The events of a quiet window as "name data", and "closed" when the stream ended. */
	private List<String> quietEvents(SseStream stream) {
		return readQuiet(stream).stream()
				.filter(item -> !(item instanceof SseStream.Comment))
				.map(ItemAnswersSuggestedLiveTest::described)
				.toList();
	}

	private static String described(Item item) {
		return item instanceof Event event ? event.name() + " " + event.data() : "closed";
	}

	/** Reads the quiet window now; the returned check fails unless only keepalive comments came. */
	private Executable quietAfter(SseStream stream) {
		try {
			assertOnlyKeepalives(stream);
			return () -> {
			};
		}
		catch (AssertionError e) {
			return () -> {
				throw e;
			};
		}
	}

	@Test
	@DisplayName("[items/R16-S9] Clearing sends no live event")
	void clearingSendsNoLiveEvent() {
		// given an active session on a lesson of teacher A with a flagged item, both event streams open
		UUID teacher = teacher("Teacher A", "a@example.com");
		Teaching teaching = teaching(teacher, "English B1", "Past simple");
		UUID anna = openStudent(teaching, "Anna", "anna@example.com");
		UUID part = createPart(teacher, teaching.lesson(), "Reading", 1);
		UUID item = createItem(teacher, part, "theory", "{\"text\": \"Bread is warm.\"}", 1);
		setAnswersSuggested(item, true);
		UUID session = activeSession(teaching, anna);
		TestClient client = loggedInAs("a@example.com");
		SseStream owner = stream(client, teacherEvents(session));
		owner.awaitEvent("state");
		SseStream student = stream(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		student.awaitEvent("state");
		String path = "/api/teacher/courses/" + teaching.course() + "/lessons/" + teaching.lesson() + "/parts/" + part
				+ "/items/" + item;

		// when teacher A sends the DELETE, then sets a hint
		Response cleared = client.delete(path + "/answers-suggested");
		Executable ownerAfterClear = quietAfter(owner);
		Executable studentAfterClear = quietAfter(student);
		Response hinted = client.put(path + "/hint", Map.of("text", "Think of bread."));
		List<String> ownerAfterHint = quietEvents(owner);
		List<String> studentAfterHint = quietEvents(student);

		// then the DELETE is 200 with only keepalives after it, and the hint gives exactly one content-changed
		assertAll(
				() -> assertEquals(200, cleared.statusCode(), cleared.asString()),
				ownerAfterClear,
				studentAfterClear,
				() -> assertEquals(200, hinted.statusCode(), hinted.asString()),
				() -> assertEquals(List.of("content-changed {}"), ownerAfterHint, "teacher after the hint"),
				() -> assertEquals(List.of("content-changed {}"), studentAfterHint, "student after the hint"));
	}
}
