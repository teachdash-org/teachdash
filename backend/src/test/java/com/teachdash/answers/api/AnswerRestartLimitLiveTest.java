package com.teachdash.answers.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.beans.factory.annotation.Value;

import io.restassured.response.Response;

import com.teachdash.items.support.GapFillPayloads;
import com.teachdash.live.support.LiveAnswerChangeApiTest;
import com.teachdash.live.support.SseStream;
import com.teachdash.media.support.AnswerFiles;
import com.teachdash.media.support.RecordingFixtures;
import com.teachdash.support.TestClient;

/** answers R23: a student restart of limited answers, with the streams of an active session. */
class AnswerRestartLimitLiveTest extends LiveAnswerChangeApiTest {

	@Value("${teachdash.media.dir}")
	private String mediaDir;

	@BeforeEach
	void emptyStorageRoot() {
		files().emptyRoot();
	}

	private AnswerFiles files() {
		return new AnswerFiles(jdbc, clock, Path.of(mediaDir));
	}

	private UUID gapItem(UUID teacher, UUID lesson, int position, String accepted) {
		UUID part = createPart(teacher, lesson, "Часть " + position, position);
		return createItem(teacher, part, "gap-fill", GapFillPayloads.json(GapFillPayloads.payload(
				GapFillPayloads.text("Это "), GapFillPayloads.gap(accepted))), 1);
	}

	@Test
	@DisplayName("[answers/R23-S1] A restart is refused with attempts left, with the last one used and after a correct answer")
	void aRestartOfALimitedStoredAnswerIsRefused() {
		// given English and Russian items with a limit of 3: wrong once with a comment and a kept review, wrong three times, correct
		UUID teacherId = teacher("Teacher A", "a@example.com");
		UUID course = createCourse(teacherId, "Русский язык", "ru", null);
		Teaching teaching = new Teaching(teacherId, course, createLesson(teacherId, course, "Падежи", 1));
		UUID anna = openStudent(teaching, "Анна", "anna@example.com");
		UUID once = gapItem(teacherId, teaching.lesson(), 1, "кот");
		UUID usedUp = gapItem(teacherId, teaching.lesson(), 2, "cat");
		UUID correct = gapItem(teacherId, teaching.lesson(), 3, "дом");
		List<UUID> items = List.of(once, usedUp, correct);
		items.forEach(item -> setMaxAttempts(item, 3));
		storeAnswer(anna, once, "wrong", "[\"пёс\"]");
		storeComment(anna, once, "Ещё раз");
		jdbc.sql("""
				update answers set previous_result = 'wrong', previous_checked_at = submitted_at,
				    previous_comment = 'Подумай', previous_commented_at = submitted_at,
				    previous_submitted_at = submitted_at
				""").update();
		storeAnswer(anna, usedUp, "wrong", "[\"dog\"]");
		setAttempts(anna, usedUp, 3);
		storeAnswer(anna, correct, "correct", "[\"дом\"]");
		UUID session = activeSession(teaching, anna);
		TestClient student = loggedInAs("anna@example.com");
		SseStream teacherStream = stream(loggedInAs("a@example.com"), teacherEvents(session));
		SseStream annaStream = stream(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		teacherStream.awaitEvent("state");
		annaStream.awaitEvent("state");
		List<String> rows = wholeAnswerRows();

		// when the student sends the item DELETE for each
		List<Response> responses = items.stream()
				.map(item -> student.delete(studentItemPath(course, teaching.lesson(), item)))
				.toList();

		// then each is refused, every row is unchanged and no stream receives an event
		List<Executable> checks = new ArrayList<>();
		for (Response response : responses) {
			checks.add(() -> {
				assertEquals(409, response.statusCode(), response.asString());
				assertEquals("RESTART_NOT_ALLOWED", json(response).get("code").asString(), response.asString());
				assertFalse(json(response).has("errors"), response.asString());
			});
		}
		checks.add(() -> assertEquals(rows, wholeAnswerRows()));
		checks.add(() -> assertNoMoreEvents(teacherStream));
		checks.add(() -> assertNoMoreEvents(annaStream));
		assertAll(checks);
	}

	@Test
	@DisplayName("[answers/R23-S5] A lesson restart keeps the limited and the locked answers and removes the rest")
	void aLessonRestartKeepsTheLimitedAndTheLockedAnswers() {
		// given an open lesson with answers to a limited item, an unlimited one, a voice item with a file and an unlimited locked one
		UUID teacherId = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherId, "English B1", "Greetings");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID limited = gapItem(teacherId, english.lesson(), 1, "кот");
		UUID unlimited = gapItem(teacherId, english.lesson(), 2, "cat");
		UUID voice = createItem(teacherId, createPart(teacherId, english.lesson(), "Speaking", 3), "voice-recording",
				"{\"prompt\":\"Say hello.\",\"timeLimitSeconds\":60}", 1);
		UUID locked = gapItem(teacherId, english.lesson(), 4, "дом");
		setMaxAttempts(limited, 3);
		storeAnswer(anna, limited, "wrong", "[\"пёс\"]");
		storeAnswer(anna, unlimited, "wrong", "[\"dog\"]");
		storeAnswer(anna, locked, "correct", "[\"дом\"]");
		lockByHomework(teacherId, english.course(), anna, locked);
		TestClient student = loggedInAs("anna@example.com");
		UUID file = files().create(anna, teacherId, RecordingFixtures.webm(800)).id();
		submitAnswer(student, english.course(), english.lesson(), voice, "{\"mediaId\": \"" + file + "\"}")
				.then()
				.statusCode(200);
		activeSession(english, anna);
		SseStream annaStream = stream(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		annaStream.awaitEvent("state");
		List<String> kept = wholeAnswerRows().stream()
				.filter(row -> row.contains(limited.toString()) || row.contains(locked.toString()))
				.toList();

		// when the student sends the lesson DELETE
		Response response = student.delete(studentLessonPath(english.course(), english.lesson()));

		// then the limited and the locked answers are unchanged, the other two and the file are gone, with one event each
		assertAll(
				() -> assertEquals(204, response.statusCode(), response.asString()),
				() -> assertEquals(kept, wholeAnswerRows()),
				() -> assertEquals(0, countAnswers(anna, unlimited)),
				() -> assertEquals(0, countAnswers(anna, voice)),
				() -> assertFalse(files().rowExists(file)),
				() -> {
					assertUpdatedSet(awaitEvents(annaStream, 2), unlimited, voice);
					assertNoMoreEvents(annaStream);
				});
	}
}
