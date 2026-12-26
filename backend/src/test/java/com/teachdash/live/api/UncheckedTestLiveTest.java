package com.teachdash.live.api;

import static com.teachdash.items.support.UncheckedTestPayloads.freeDayEnglish;
import static com.teachdash.items.support.UncheckedTestPayloads.unchecked;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.items.support.ChoicePayloads;
import com.teachdash.live.support.LiveEventApiTest;
import com.teachdash.live.support.SseStream;
import com.teachdash.live.support.SseStream.Event;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** item-test R5: an unchecked test item in a live lesson. */
class UncheckedTestLiveTest extends LiveEventApiTest {

	private static final String ANSWER = "{\"answer\": [[0, 2]]}";

	/** The next answer-saved event; the events of the draft before it are skipped, and no event at all fails. */
	private static Event awaitAnswerSaved(SseStream stream) {
		Event event = stream.awaitEvent();
		while (!"answer-saved".equals(event.name())) {
			event = stream.awaitEvent();
		}
		return event;
	}

	@Test
	@DisplayName("[item-test/R5-S16] A live lesson takes the draft and announces the answer as for any item")
	void aLiveLessonTakesTheDraftAndAnnouncesTheAnswer() {
		// given an active live session on a lesson with an unchecked test item, the student in it and teacher A's stream open
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Free time");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID part = createPart(teacherA, english.lesson(), "Talk", 1);
		UUID item = createItem(teacherA, part, "test", ChoicePayloads.json(unchecked(freeDayEnglish())), 1);
		UUID session = activeSession(english, anna);
		TestClient student = loggedInAs("anna@example.com");
		SseStream teacherStream = stream(loggedInAs("a@example.com"), teacherEvents(session));
		teacherStream.awaitEvent("state");

		// when the student sends the draft and then submits it
		Response draft = student.put(STUDENT_SESSION + "/drafts/" + item, ANSWER);
		Response submitted = submitAnswer(student, english.course(), english.lesson(), item, ANSWER);

		// then the draft is 204 and the submit 200 unchecked, and teacher A gets answer-saved with the two ids
		assertAll(
				() -> assertEquals(204, draft.statusCode(), draft.asString()),
				() -> assertEquals(200, submitted.statusCode(), submitted.asString()),
				() -> assertEquals("unchecked", submitted.jsonPath().getString("result")),
				() -> {
					Event saved = awaitAnswerSaved(teacherStream);
					assertAll(
							() -> assertEquals(Set.of("studentId", "itemId"), keys(saved.json())),
							() -> assertEquals(anna.toString(), saved.json().get("studentId").asString()),
							() -> assertEquals(item.toString(), saved.json().get("itemId").asString()));
				});
	}
}
