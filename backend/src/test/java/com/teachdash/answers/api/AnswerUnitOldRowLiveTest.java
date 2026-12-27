package com.teachdash.answers.api;

import static com.teachdash.answers.support.AnswerUnitApiTest.assertResult;
import static com.teachdash.answers.support.AnswersApiTest.assertUnit;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.sql.Timestamp;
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

/** answers R31: the writes of old and hand-written unit state that are announced, and one that is not. */
class AnswerUnitOldRowLiveTest extends LiveAnswerChangeApiTest {

	private static final Duration LATER = Duration.ofMinutes(1);

	/** Teacher A's lesson open for Anna, in an active session. */
	private record Lesson(
			Teaching english,
			UUID anna,
			UUID session) {
	}

	/** The streams of the session, opened after the rows are stored. */
	private record Streams(
			SseStream teacher,
			SseStream anna) {
	}

	private Lesson lesson() {
		UUID teacherId = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherId, "English B1", "Greetings");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		return new Lesson(english, anna, activeSession(english, anna));
	}

	private Streams streams(Lesson lesson) {
		SseStream teacher = stream(loggedInAs("a@example.com"), teacherEvents(lesson.session()));
		SseStream anna = stream(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		teacher.awaitEvent("state");
		anna.awaitEvent("state");
		return new Streams(teacher, anna);
	}

	/** A two-gap item "cat", "dog". */
	private UUID item(Lesson lesson, int position) {
		UUID teacher = lesson.english().teacher();
		UUID part = createPart(teacher, lesson.english().lesson(), "Part " + position, position);
		return createItem(teacher, part, "gap-fill", GapFillPayloads.json(GapFillPayloads.payload(
				GapFillPayloads.text(" / "), GapFillPayloads.gap("cat"),
				GapFillPayloads.text(" / "), GapFillPayloads.gap("dog"))), 1);
	}

	private void storeRow(Lesson lesson, UUID item, String result, String answerJson, String unitsJson, int attempts) {
		storeAnswer(lesson.anna(), item, result, answerJson);
		setAttempts(lesson.anna(), item, attempts);
		if (unitsJson != null) {
			jdbc.sql("update answers set unit_attempts = cast(:units as jsonb) where item_id = :item")
					.param("units", unitsJson)
					.param("item", item)
					.update();
		}
	}

	private Response submit(TestClient student, Lesson lesson, UUID item, String... values) {
		return submitAnswer(student, lesson.english().course(), lesson.english().lesson(), item, gapAnswer(values));
	}

	private String textOf(UUID item, String column) {
		return jdbc.sql("select coalesce(" + column + "::text, 'null') from answers where item_id = :item")
				.param("item", item)
				.query(String.class)
				.single();
	}

	private static Instant timeOf(Response response) {
		return OffsetDateTime.parse(response.jsonPath().getString("submittedAt")).toInstant();
	}

	/** A returned homework of Anna holding the items to redo. */
	private UUID redoHomework(Lesson lesson, UUID... items) {
		UUID homework = UUID.randomUUID();
		jdbc.sql("""
				insert into homework (id, teacher_id, course_id, student_id, status, created_at, updated_at)
				values (:id, :teacher, :course, :student, 'returned', :now, :now)
				""")
				.param("id", homework)
				.param("teacher", lesson.english().teacher())
				.param("course", lesson.english().course())
				.param("student", lesson.anna())
				.param("now", Timestamp.from(Instant.now(clock)))
				.update();
		for (int i = 0; i < items.length; i++) {
			jdbc.sql(
					"insert into homework_items (homework_id, item_id, position, state) values (:h, :item, :p, 'redo')")
					.param("h", homework)
					.param("item", items[i])
					.param("p", i + 1)
					.update();
		}
		return homework;
	}

	@Test
	@DisplayName("[answers/R31-S26] A redo item is written at every submit")
	void aRedoItemIsWrittenAtEverySubmit() {
		// given a returned homework with redo items, all gaps right, one old and one with unit state, commented
		Lesson lesson = lesson();
		UUID oldRow = item(lesson, 1);
		UUID counted = item(lesson, 2);
		String units = "{\"0\": {\"n\": 1, \"ok\": true}, \"1\": {\"n\": 2, \"ok\": true}}";
		storeRow(lesson, oldRow, "correct", "[\"cat\", \"dog\"]", null, 2);
		storeRow(lesson, counted, "correct", "[\"cat\", \"dog\"]", units, 2);
		storeComment(lesson.anna(), oldRow, "Once more");
		storeComment(lesson.anna(), counted, "Once more");
		UUID homework = redoHomework(lesson, oldRow, counted);
		Instant before = submittedAtOf(lesson.anna(), oldRow);
		String countedUnits = textOf(counted, "unit_attempts");
		testClock().advance(LATER);
		Streams streams = streams(lesson);
		TestClient student = loggedInAs("anna@example.com");

		// when the student submits the stored answers and sends the homework
		Response first = submit(student, lesson, oldRow, "cat", "dog");
		Response second = submit(student, lesson, counted, "cat", "dog");
		Response sent = student.post("/api/student/homework/" + homework + "/send");

		// then each submit is written with a new time, the comment moves, the counts stay, and each is announced
		List<Executable> checks = new ArrayList<>();
		for (Response response : List.of(first, second)) {
			checks.add(() -> {
				assertEquals(200, response.statusCode(), response.asString());
				assertEquals(before.plus(LATER), timeOf(response), response.asString());
			});
		}
		for (UUID item : List.of(oldRow, counted)) {
			checks.add(() -> assertEquals(before.plus(LATER), submittedAtOf(lesson.anna(), item)));
			checks.add(() -> assertEquals("Once more", textOf(item, "previous_comment")));
			checks.add(() -> assertEquals("null", textOf(item, "comment_text")));
			checks.add(() -> assertEquals("2", textOf(item, "attempts")));
			checks.add(() -> assertEquals("correct", textOf(item, "result")));
		}
		checks.add(() -> assertEquals("null", textOf(oldRow, "unit_attempts")));
		checks.add(() -> assertEquals(countedUnits, textOf(counted, "unit_attempts")));
		checks.add(() -> assertUnit(json(second), "0", "correct", 1, null, true, List.of("cat")));
		checks.add(() -> assertUnit(json(second), "1", "correct", 2, null, true, List.of("dog")));
		checks.add(() -> assertUnit(json(first), "0", "correct", 0, null, true, List.of("cat")));
		checks.add(() -> assertSavedSet(awaitEvents(streams.teacher(), 2), lesson.anna(), oldRow, counted));
		checks.add(() -> assertEquals(204, sent.statusCode(), sent.asString()));
		assertAll(checks);
	}

	@Test
	@DisplayName("[answers/R31-S30] A right unit stays right and a once wrong equal value can become right")
	void aRightUnitStaysRightAndAWrongEqualValueBecomesRight() {
		// given unit state: gap 0 right with a value not accepted now, gap 1 wrong with a value that is, commented
		Lesson lesson = lesson();
		UUID item = item(lesson, 1);
		storeRow(lesson, item, "wrong", "[\"kitty\", \"dog\"]",
				"{\"0\": {\"n\": 1, \"ok\": true}, \"1\": {\"n\": 2, \"ok\": false}}", 2);
		storeComment(lesson.anna(), item, "Once more");
		Instant before = submittedAtOf(lesson.anna(), item);
		testClock().advance(LATER);
		Streams streams = streams(lesson);
		TestClient student = loggedInAs("anna@example.com");

		// when the student submits both stored values and reads
		Response response = submit(student, lesson, item, "kitty", "dog");
		Response read = student.get(studentLessonPath(lesson.english().course(), lesson.english().lesson()));

		// then it is correct, both are right, the count stays, and it is a write like any other
		assertAll(
				() -> assertEquals(200, response.statusCode(), response.asString()),
				() -> assertResult(json(response), "correct"),
				() -> assertUnit(json(response), "0", "correct", 1, null, true, List.of("cat")),
				() -> assertUnit(json(response), "1", "correct", 2, null, true, List.of("dog")),
				() -> {
					JsonNode entry = json(read).get(0);
					assertUnit(entry, "0", "correct", 1, null, true, List.of("cat"));
					assertUnit(entry, "1", "correct", 2, null, true, List.of("dog"));
					assertEquals(List.of("correct", "correct"), read.jsonPath().getList("[0].marks"));
				},
				() -> assertEquals("correct", textOf(item, "result")),
				() -> assertEquals("2", textOf(item, "attempts")),
				() -> assertEquals("Once more", textOf(item, "previous_comment")),
				() -> assertEquals("null", textOf(item, "comment_text")),
				() -> assertEquals(before.plus(LATER), submittedAtOf(lesson.anna(), item)),
				() -> assertSaved(streams.teacher().awaitEvent(), lesson.anna(), item));
	}

	@Test
	@DisplayName("[answers/R31-S38] An old answer that is right now becomes correct at an empty submit")
	void anOldAnswerThatIsRightNowBecomesCorrectAtAnEmptySubmit() {
		// given an old wrong row with two accepted values, 2 attempts and a comment, and both streams
		Lesson lesson = lesson();
		UUID item = item(lesson, 1);
		storeRow(lesson, item, "wrong", "[\"cat\", \"dog\"]", null, 2);
		storeComment(lesson.anna(), item, "Once more");
		Instant before = submittedAtOf(lesson.anna(), item);
		List<String> rows = wholeAnswerRows();
		testClock().advance(LATER);
		Streams streams = streams(lesson);
		TestClient student = loggedInAs("anna@example.com");

		// when the student reads and then submits two empty gaps
		Response read = student.get(studentLessonPath(lesson.english().course(), lesson.english().lesson()));
		List<String> afterRead = wholeAnswerRows();
		Response response = submit(student, lesson, item, "", "");

		// then the read writes nothing, and the submit stores correct with no count and announces it
		assertAll(
				() -> assertResult(json(read).get(0), "wrong"),
				() -> assertEquals(rows, afterRead),
				() -> assertEquals(200, response.statusCode(), response.asString()),
				() -> assertResult(json(response), "correct"),
				() -> assertUnit(json(response), "0", "correct", 0, null, true, List.of("cat")),
				() -> assertUnit(json(response), "1", "correct", 0, null, true, List.of("dog")),
				() -> assertEquals("correct", textOf(item, "result")),
				() -> assertEquals("2", textOf(item, "attempts")),
				() -> assertEquals("[\"cat\", \"dog\"]", textOf(item, "answer")),
				() -> assertEquals(before.plus(LATER), submittedAtOf(lesson.anna(), item)),
				() -> assertEquals("Once more", textOf(item, "previous_comment")),
				() -> assertEquals("null", textOf(item, "comment_text")),
				() -> assertSaved(streams.teacher().awaitEvent(), lesson.anna(), item));
	}

	@Test
	@DisplayName("[answers/R31-S40] A stored correct answer is never lowered")
	void aStoredCorrectAnswerIsNeverLowered() {
		// given a correct row with both units right, holding values that are not accepted now
		Lesson lesson = lesson();
		UUID item = item(lesson, 1);
		storeRow(lesson, item, "correct", "[\"kitty\", \"puppy\"]",
				"{\"0\": {\"n\": 1, \"ok\": true}, \"1\": {\"n\": 1, \"ok\": true}}", 1);
		List<String> rows = wholeAnswerRows();
		testClock().advance(LATER);
		Streams streams = streams(lesson);
		TestClient student = loggedInAs("anna@example.com");

		// when the student submits other values for both gaps and then two empty ones
		List<Response> responses = List.of(
				submit(student, lesson, item, "cow", "pig"),
				submit(student, lesson, item, "", ""));

		// then both are correct, the row is unchanged and no event is sent
		List<Executable> checks = new ArrayList<>();
		for (Response response : responses) {
			checks.add(() -> {
				assertEquals(200, response.statusCode(), response.asString());
				assertResult(json(response), "correct");
			});
		}
		checks.add(() -> assertEquals(rows, wholeAnswerRows()));
		checks.add(() -> assertNoMoreEvents(streams.teacher()));
		checks.add(() -> assertNoMoreEvents(streams.anna()));
		assertAll(checks);
	}
}
