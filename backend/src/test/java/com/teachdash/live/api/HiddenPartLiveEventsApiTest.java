package com.teachdash.live.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.test.context.bean.override.convention.TestBean;

import com.teachdash.items.support.FreeTextPayloads;
import com.teachdash.live.domain.LiveDraftStore;
import com.teachdash.live.support.LiveDraftApiTest;
import com.teachdash.live.support.SseStream;
import com.teachdash.live.support.SseStream.Event;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** parts R8: drafts and answer events of items of hidden parts. */
class HiddenPartLiveEventsApiTest extends LiveDraftApiTest {

	private interface PutHook {
		void before(UUID sessionId, UUID studentId, UUID itemId);
	}

	private static final PutHook NO_HOOK = (sessionId, studentId, itemId) -> {
	};

	private static final AtomicReference<PutHook> BEFORE_PUT = new AtomicReference<>(NO_HOOK);

	/** The real store with a hook, to hide a part between the first check and the keeping of a draft. */
	@TestBean(methodName = "hookedStore")
	private LiveDraftStore store;

	static LiveDraftStore hookedStore() {
		return new LiveDraftStore() {
			@Override
			public Put put(UUID sessionId, UUID studentId, UUID itemId, String answer, Instant now) {
				BEFORE_PUT.get().before(sessionId, studentId, itemId);
				return super.put(sessionId, studentId, itemId, answer, now);
			}
		};
	}

	@AfterEach
	void removeTheHook() {
		BEFORE_PUT.set(NO_HOOK);
	}

	private static List<String> draftItems(Response response) {
		response.then().statusCode(200);
		List<String> items = new ArrayList<>();
		for (JsonNode draft : json(response)) {
			items.add(draft.get("itemId").asString());
		}
		return items;
	}

	private UUID textItem(UUID teacher, UUID part, int position) {
		return createItem(teacher, part, "free-text", FreeTextPayloads.json(FreeTextPayloads.payload("Write")),
				position);
	}

	@Test
	@DisplayName("[parts/R8-S15] A live draft of an item of a hidden part is not found and held drafts are dropped")
	void aLiveDraftOfAnItemOfAHiddenPartIsNotFoundAndHeldDraftsAreDropped() {
		// given "Anna" in an active session with a held draft, a visible item of another part and a hidden part
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID heldPart = createPart(teacherA, english.lesson(), "Held", 1);
		UUID visiblePart = createPart(teacherA, english.lesson(), "Visible", 2);
		UUID hiddenPart = createPart(teacherA, english.lesson(), "Hidden", 3);
		UUID held = textItem(teacherA, heldPart, 1);
		UUID visible = textItem(teacherA, visiblePart, 1);
		UUID hidden = textItem(teacherA, hiddenPart, 1);
		hidePart(hiddenPart);
		UUID session = activeSession(english, anna);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient student = loggedInAs("anna@example.com");
		assertEmpty(send(student, held, "held"), 204);
		SseStream stream = stream(teacher, teacherEvents(session));
		stream.awaitEvent("state");
		Response unknown = send(student, UUID.randomUUID(), "text");

		// when she sends a draft for the item of the hidden part, one for the visible item whose part is hidden
		// between the first check and the keeping, and teacher A hides the part of the held draft
		Response toHidden = send(student, hidden, "text");
		BEFORE_PUT.set((sessionId, studentId, itemId) -> {
			if (List.of(sessionId, studentId, itemId).equals(List.of(session, anna, visible))) {
				hidePart(visiblePart);
			}
		});
		Response hiddenMeanwhile = send(student, visible, "text");
		Response hide = teacher.put("/api/teacher/courses/" + english.course() + "/lessons/" + english.lesson()
				+ "/parts/" + heldPart + "/hidden");
		List<Event> changes = collectDraftChanges(stream, 1);
		Response drafts = readDrafts(teacher, session, anna);

		// then both sends are the identical 404 NOT_FOUND, the teacher gets draft-changed for the held draft only
		// and reads none of the three drafts
		List<Executable> checks = new ArrayList<>();
		checks.add(() -> assertEquals(404, unknown.statusCode(), unknown.asString()));
		for (Response response : List.of(toHidden, hiddenMeanwhile)) {
			checks.add(() -> assertEquals(404, response.statusCode(), response.asString()));
			checks.add(() -> assertEquals("NOT_FOUND", response.jsonPath().getString("code")));
			checks.add(() -> assertEquals(bodyWithoutInstance(unknown), bodyWithoutInstance(response)));
		}
		checks.add(() -> assertTrue(isPartHidden(visiblePart), "the part was hidden during the call"));
		checks.add(() -> assertEquals(200, hide.statusCode(), hide.asString()));
		checks.add(() -> assertEquals(List.of(change(anna, held)), changesOf(changes)));
		checks.add(() -> assertEquals(List.of(), draftItems(drafts)));
		assertAll(checks);
	}

	@Test
	@DisplayName("[parts/R8-S16] A change to an answer of an item of a hidden part is not announced to the student")
	void aChangeToAnAnswerOfAnItemOfAHiddenPartIsNotAnnouncedToTheStudent() {
		// given "Anna" in an active session with open streams, two answered free-text items in a hidden part and one
		// in a visible part
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Greetings");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID secretPart = createPart(teacherA, english.lesson(), "Secret", 1);
		UUID first = textItem(teacherA, secretPart, 1);
		UUID second = textItem(teacherA, secretPart, 2);
		UUID visible = freeTextItem(teacherA, english.lesson(), 2, "Task");
		UUID later = freeTextItem(teacherA, english.lesson(), 3, "Later");
		for (UUID item : List.of(first, second, visible)) {
			storeTextAnswer(anna, item, "текст");
		}
		hidePart(secretPart);
		UUID session = activeSession(english, anna);
		TestClient teacher = loggedInAs("a@example.com");
		SseStream owner = stream(teacher, teacherEvents(session));
		owner.awaitEvent("state");
		SseStream student = stream(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		student.awaitEvent("state");

		// when teacher A sets a verdict and a comment on the first hidden answer, then resets the lesson
		var submittedAt = submittedAtOf(anna, first);
		assertEmpty(teacher.put(verdictPath(english.course(), anna, english.lesson(), first),
				verdictBody("correct", submittedAt)), 204);
		assertEmpty(teacher.put(commentPath(english.course(), anna, english.lesson(), first),
				commentBody("Good", submittedAt)), 204);
		assertEmpty(teacher.delete(teacherLessonPath(english.course(), anna, english.lesson())), 204);
		long left = countAnswers(anna, first) + countAnswers(anna, second) + countAnswers(anna, visible);
		List<Event> saved = new ArrayList<>(answerEventsOf(readQuiet(owner)));
		List<Event> updated = new ArrayList<>(answerEventsOf(readQuiet(student)));
		// and a later verdict on a visible answer, whose events bound the wait
		storeTextAnswer(anna, later, "after");
		assertEmpty(teacher.put(verdictPath(english.course(), anna, english.lesson(), later),
				verdictBody("correct", submittedAtOf(anna, later))), 204);
		do {
			updated.add(student.awaitEvent("answer-updated"));
		}
		while (!updated.getLast().json().get("itemId").asString().equals(later.toString()));
		updated.addAll(answerEventsOf(readQuiet(student)));
		saved.addAll(answerEventsOf(readQuiet(owner)));

		// then all three answers are deleted
		assertEquals(0, left);
		// and the teacher gets answer-saved for the verdict, the comment, each deleted answer and the later verdict
		List<String> savedItems = saved.stream().map(event -> {
			assertEquals("answer-saved", event.name());
			return event.json().get("itemId").asString();
		}).sorted().toList();
		assertEquals(sorted(first.toString(), first.toString(), first.toString(), second.toString(),
				visible.toString(), later.toString()), savedItems);
		// and the student gets one answer-updated for the visible item, and that of the later verdict
		assertUpdatedSet(updated, visible, later);
	}
}
