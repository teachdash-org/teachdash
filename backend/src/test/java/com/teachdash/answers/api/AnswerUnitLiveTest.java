package com.teachdash.answers.api;

import static com.teachdash.answers.support.AnswersApiTest.assertNothingStored;
import static com.teachdash.answers.support.AnswersApiTest.assertUnit;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import com.teachdash.items.support.GapFillPayloads;
import com.teachdash.live.support.LiveAnswerChangeApiTest;
import com.teachdash.live.support.SseStream;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** answers R31 and R32: a submit that writes nothing sends no event. */
class AnswerUnitLiveTest extends LiveAnswerChangeApiTest {

	private UUID gapFillItem(UUID teacher, UUID lesson, String... accepted) {
		UUID part = createPart(teacher, lesson, "Part", 1);
		List<Object> segments = new ArrayList<>();
		for (String word : accepted) {
			segments.add(GapFillPayloads.text(" / "));
			segments.add(GapFillPayloads.gap(word));
		}
		return createItem(teacher, part, "gap-fill", GapFillPayloads.json(GapFillPayloads.payload(segments)), 1);
	}

	@Test
	@DisplayName("[answers/R31-S13] A submit with nothing to check writes nothing")
	void aSubmitWithNothingToCheckWritesNothing() {
		// given a stored answer with a right, a used-up and an open wrong gap, a comment, a kept review and both streams
		UUID teacherId = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherId, "English B1", "Greetings");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID item = gapFillItem(teacherId, english.lesson(), "cat", "dog", "fox");
		setMaxAttempts(item, 2);
		storeAnswer(anna, item, "wrong", "[\"cat\", \"cow\", \"pig\"]");
		setAttempts(anna, item, 2);
		storeComment(anna, item, "Once more");
		jdbc.sql("""
				update answers set unit_attempts = '{"0": {"n": 1, "ok": true}, "1": {"n": 2, "ok": false},
				    "2": {"n": 1, "ok": false}}', previous_result = 'wrong', previous_checked_at = submitted_at,
				    previous_comment = 'Think', previous_commented_at = submitted_at,
				    previous_submitted_at = submitted_at
				""").update();
		Instant submittedAt = submittedAtOf(anna, item);
		List<String> rows = wholeAnswerRows();
		testClock().advance(Duration.ofMinutes(1));
		UUID session = activeSession(english, anna);
		TestClient student = loggedInAs("anna@example.com");
		SseStream teacherStream = stream(loggedInAs("a@example.com"), teacherEvents(session));
		SseStream annaStream = stream(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		teacherStream.awaitEvent("state");
		annaStream.awaitEvent("state");

		// when the student submits new values for the finished gaps and, for the open one, the stored value, then ""
		List<Response> responses = List.of(
				submitAnswer(student, english.course(), english.lesson(), item, gapAnswer("cot", "cup", "pig")),
				submitAnswer(student, english.course(), english.lesson(), item, gapAnswer("cot", "cup", "")));

		// then both are 200 with the stored result, time and units, nothing is written and no event is sent
		List<Executable> checks = new ArrayList<>();
		for (Response response : responses) {
			checks.add(() -> {
				assertEquals(200, response.statusCode(), response.asString());
				JsonNode body = json(response);
				assertEquals("wrong", body.get("result").asString(), response.asString());
				assertEquals(submittedAt,
						OffsetDateTime.parse(body.get("submittedAt").asString()).toInstant()
								.truncatedTo(ChronoUnit.MILLIS),
						response.asString());
				assertUnit(body, "0", "correct", 1, 2, true, List.of("cat"));
				assertUnit(body, "1", "wrong", 2, 2, true, List.of("dog"));
				assertUnit(body, "2", "wrong", 1, 2, false, null);
			});
		}
		checks.add(() -> assertEquals(rows, wholeAnswerRows()));
		checks.add(() -> assertNoMoreEvents(teacherStream));
		checks.add(() -> assertNoMoreEvents(annaStream));
		assertAll(checks);
	}

	@Test
	@DisplayName("[answers/R32-S4] A submit that stores nothing answers without a result")
	void aSubmitThatStoresNothingAnswersWithoutAResult() {
		// given a two-gap item with no answer and a session with both streams open
		UUID teacherId = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherId, "English B1", "Greetings");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID item = gapFillItem(teacherId, english.lesson(), "cat", "dog");
		UUID session = activeSession(english, anna);
		TestClient student = loggedInAs("anna@example.com");
		SseStream teacherStream = stream(loggedInAs("a@example.com"), teacherEvents(session));
		SseStream annaStream = stream(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		teacherStream.awaitEvent("state");
		annaStream.awaitEvent("state");

		// when the student submits two blank gaps
		Response response = submitAnswer(student, english.course(), english.lesson(), item, gapAnswer("", "  "));

		// then there is no result, no row and no event
		assertAll(
				() -> assertNothingStored(response),
				() -> assertEquals(0, countAnswers(anna, item)),
				() -> assertNoMoreEvents(teacherStream),
				() -> assertNoMoreEvents(annaStream));
	}
}
