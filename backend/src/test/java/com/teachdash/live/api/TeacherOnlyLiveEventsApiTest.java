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

import com.teachdash.live.domain.LiveDraftStore;
import com.teachdash.live.support.LiveDraftApiTest;
import com.teachdash.live.support.SseStream;
import com.teachdash.live.support.SseStream.Event;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** live-lesson R12, R13 and R14 for teacher-only items. */
class TeacherOnlyLiveEventsApiTest extends LiveDraftApiTest {

	private interface PutHook {
		void before(UUID sessionId, UUID studentId, UUID itemId);
	}

	private static final PutHook NO_HOOK = (sessionId, studentId, itemId) -> {
	};

	private static final AtomicReference<PutHook> BEFORE_PUT = new AtomicReference<>(NO_HOOK);

	/**
	 * The real store with a hook, to run a write between the first check and the keeping of a draft. Not a Mockito spy:
	 * stubbing one races with the live schedulers, which call the store all the time.
	 */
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

	@Test
	@DisplayName("[live-lesson/R12-S10] A change to an answer of a teacher-only item is not announced to the student")
	void aChangeToAnAnswerOfATeacherOnlyItemIsNotAnnouncedToTheStudent() {
		// given "Anna" in an active session, with answers to two hidden and one visible free-text item
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Greetings");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID first = freeTextItem(teacherA, english.lesson(), 1, "Note one");
		UUID second = freeTextItem(teacherA, english.lesson(), 2, "Note two");
		UUID visible = freeTextItem(teacherA, english.lesson(), 3, "Task");
		UUID later = freeTextItem(teacherA, english.lesson(), 4, "Later");
		for (UUID item : List.of(first, second, visible)) {
			storeTextAnswer(anna, item, "текст");
		}
		hideItem(first);
		hideItem(second);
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

	@Test
	@DisplayName("[live-lesson/R13-S9] A draft of a teacher-only item is not found, also when hidden during the call")
	void aDraftOfATeacherOnlyItemIsNotFoundAlsoWhenHiddenDuringTheCall() {
		// given "Anna" in an active session, a hidden item and a visible item of its lesson
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID hidden = freeTextItem(teacherA, english.lesson(), 1, "Note");
		UUID visible = freeTextItem(teacherA, english.lesson(), 2, "Task");
		hideItem(hidden);
		UUID session = activeSession(english, anna);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient student = loggedInAs("anna@example.com");
		Response unknown = send(student, UUID.randomUUID(), "text");

		// when she sends a draft for the hidden item
		Response toHidden = send(student, hidden, "text");
		// and one with a wrong body, which the lookup refuses before the body is read
		Response wrongBody = student.put(STUDENT_SESSION + "/drafts/" + hidden, "[]");
		// and one for the visible item that is hidden between the first check and the keeping of the draft
		BEFORE_PUT.set((sessionId, studentId, itemId) -> {
			if (List.of(sessionId, studentId, itemId).equals(List.of(session, anna, visible))) {
				hideItem(visible);
			}
		});
		Response hiddenMeanwhile = send(student, visible, "text");

		// then all are the identical 404 NOT_FOUND
		List<Executable> checks = new ArrayList<>();
		checks.add(() -> assertEquals(404, unknown.statusCode(), unknown.asString()));
		for (Response response : List.of(toHidden, wrongBody, hiddenMeanwhile)) {
			checks.add(() -> assertEquals(404, response.statusCode(), response.asString()));
			checks.add(() -> assertEquals("NOT_FOUND", response.jsonPath().getString("code")));
			checks.add(() -> assertEquals(bodyWithoutInstance(unknown), bodyWithoutInstance(response)));
		}
		checks.add(() -> assertTrue(isHidden(visible), "the item was hidden during the call"));
		// and the teacher reads no draft
		checks.add(() -> assertEquals(List.of(), draftItems(readDrafts(teacher, session, anna))));
		assertAll(checks);
	}

	@Test
	@DisplayName("[live-lesson/R14-S12] Hiding an item drops its drafts")
	void hidingAnItemDropsItsDrafts() {
		// given "Anna"'s drafts for two items in an active session
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID part = createPart(teacherA, english.lesson(), "Part", 1);
		UUID hidden = createItem(teacherA, part, "free-text", "{\"prompt\":\"One\",\"minLength\":1,\"maxLength\":100}",
				1);
		UUID kept = createItem(teacherA, part, "free-text", "{\"prompt\":\"Two\",\"minLength\":1,\"maxLength\":100}",
				2);
		UUID session = activeSession(english, anna);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient student = loggedInAs("anna@example.com");
		assertEmpty(send(student, hidden, "one"), 204);
		assertEmpty(send(student, kept, "two"), 204);
		SseStream stream = stream(teacher, teacherEvents(session));
		stream.awaitEvent("state");

		// when the teacher hides one item
		Response hide = teacher.put("/api/teacher/courses/" + english.course() + "/lessons/" + english.lesson()
				+ "/parts/" + part + "/items/" + hidden + "/teacher-only");

		// then the teacher's stream gets draft-changed for it, and the read holds only the other draft
		assertEquals(200, hide.statusCode(), hide.asString());
		List<Event> changes = collectDraftChanges(stream, 1);
		assertAll(
				() -> assertEquals(List.of(change(anna, hidden)), changesOf(changes)),
				() -> assertEquals(List.of(kept.toString()), draftItems(readDrafts(teacher, session, anna))));
	}
}
