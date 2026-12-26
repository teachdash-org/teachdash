package com.teachdash.answers.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.SQLException;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.stream.Stream;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import io.restassured.response.Response;

import com.teachdash.answers.support.AnswerReviewApiTest;
import com.teachdash.answers.support.HeldLock;
import com.teachdash.items.support.MatchingPayloads;
import com.teachdash.support.TestClient;

/**
 * answers R31: submits of units at once, each ordered by a lock held by the test. {@code race} fails unless each
 * request is seen waiting before the next one is sent.
 */
class AnswerUnitRaceTest extends AnswerReviewApiTest {

	private static final String LOCK_ASSIGNMENT = "select 1 from course_assignments "
			+ "where course_id = ? and student_id = ? for update";

	private static final String ONE_WRONG = "{\"0\": {\"n\": 1, \"ok\": false}}";

	private static final String BOTH_WRONG = "{\"0\": {\"n\": 1, \"ok\": false}, \"1\": {\"n\": 1, \"ok\": false}}";

	private static final String FIRST_RIGHT = "{\"0\": {\"n\": 1, \"ok\": true}}";

	private static final String BOTH_RIGHT = "{\"0\": {\"n\": 1, \"ok\": true}, \"1\": {\"n\": 1, \"ok\": true}}";

	private static final String PAIRS = MatchingPayloads.json(MatchingPayloads.payload(
			MatchingPayloads.pair("Dog", "bark"), MatchingPayloads.pair("Cat", "meow"),
			MatchingPayloads.pair("Cow", "moo")));

	private static Executable status(Response response, int status) {
		return () -> assertEquals(status, response.statusCode(), response.asString());
	}

	private static Step step(String name, Callable<Response> request) {
		return new Step(name, () -> {
		}, request);
	}

	private List<Response> behind(HeldLock lock, Step first, Step second) throws Exception {
		try (lock) {
			return race(lock, first, second).responses();
		}
	}

	private HeldLock answerRow(UUID student, UUID item) throws SQLException {
		return new HeldLock(dataSource, LOCK_ANSWER, student, item);
	}

	private Executable row(
			UUID student,
			UUID item,
			String result,
			String answer,
			String unitAttempts,
			boolean complete,
			int attempts) {
		return () -> {
			AnswerRow row = readAnswer(student, item);
			assertNotNull(row, "the answer is stored");
			UnitState state = readUnitState(student, item);
			assertAll(
					() -> assertEquals(result, row.result(), "result"),
					() -> assertEquals(json(answer), answerOf(row), "answer"),
					() -> assertEquals(json(unitAttempts), state.unitAttempts(), "unit_attempts"),
					() -> assertEquals(complete, state.complete(), "complete"),
					() -> assertEquals(attempts, storedAttempts(student, item), "attempts"));
		};
	}

	private List<String> wholeRow(UUID student, UUID item) {
		return jdbc.sql(
				"select row_to_json(a)::text from answers a where student_id = :student and item_id = :item")
				.param("student", student)
				.param("item", item)
				.query(String.class)
				.list();
	}

	@Test
	@DisplayName("[answers/R31-S31] Two submits of different gaps at once keep both")
	void twoSubmitsOfDifferentGapsAtOnceKeepBoth() throws Exception {
		// given a two-gap item with a stored wrong answer, and one with none
		Open open = openGapFill("Анна", "anna@example.com", gap("кот"), gap("дом"));
		UUID fresh = createGapFillItem(open.teacher(), open.part(), "Fresh", 2, 1, gap("кот"), gap("дом"));
		createUnitAnswer(open.student(), open.item(), "wrong", "[\"кит\", \"дым\"]", BOTH_WRONG, true, 1);
		TestClient student = loggedInAs("anna@example.com");
		TestClient other = student.snapshot();

		// when two submits, each filling another gap, wait for the held answer row, then for the held table
		List<Response> stored = behind(answerRow(open.student(), open.item()),
				step("the first gap", () -> submit(student, open.course(), open.lesson(), open.item(), "кот", "")),
				step("the second gap", () -> submit(other, open.course(), open.lesson(), open.item(), "", "дом")));
		List<Response> none = behind(HeldLock.answersTable(dataSource),
				step("the first gap", () -> submit(student, open.course(), open.lesson(), fresh, "кот", "")),
				step("the second gap", () -> submit(other, open.course(), open.lesson(), fresh, "", "дом")));

		// then both are 200 and each row holds both values, each gap counted once more
		assertAll(
				status(stored.get(0), 200),
				status(stored.get(1), 200),
				row(open.student(), open.item(), "correct", "[\"кот\", \"дом\"]",
						"{\"0\": {\"n\": 2, \"ok\": true}, \"1\": {\"n\": 2, \"ok\": true}}", true, 2),
				status(none.get(0), 200),
				status(none.get(1), 200),
				row(open.student(), fresh, "correct", "[\"кот\", \"дом\"]", BOTH_RIGHT, true, 1));
	}

	@Test
	@DisplayName("[answers/R31-S32] Two submits of one gap at once")
	void twoSubmitsOfOneGapAtOnce() throws Exception {
		// given one-gap items with no limit, two with no answer and one with a stored wrong answer
		Open open = openGapFill("Анна", "anna@example.com", gap("кот"));
		UUID different = createGapFillItem(open.teacher(), open.part(), "Different", 2, 1, gap("кот"));
		UUID stored = createGapFillItem(open.teacher(), open.part(), "Stored", 3, 1, gap("кот"));
		createUnitAnswer(open.student(), stored, "wrong", "[\"кит\"]", ONE_WRONG, true, 1);
		TestClient student = loggedInAs("anna@example.com");
		TestClient other = student.snapshot();

		// when two submits wait on each item: the same value, different values, and "a" then "b" on the stored one
		List<Response> sameRun = behind(HeldLock.answersTable(dataSource),
				step("the first submit", () -> submit(student, open.course(), open.lesson(), open.item(), "кит")),
				step("the second submit", () -> submit(other, open.course(), open.lesson(), open.item(), "кит")));
		List<Response> differentRun = behind(HeldLock.answersTable(dataSource),
				step("the first submit", () -> submit(student, open.course(), open.lesson(), different, "кит")),
				step("the second submit", () -> submit(other, open.course(), open.lesson(), different, "кто")));
		List<Response> storedRun = behind(answerRow(open.student(), stored),
				step("the submit of a", () -> submit(student, open.course(), open.lesson(), stored, "a")),
				step("the submit of b", () -> submit(other, open.course(), open.lesson(), stored, "b")));

		// then all are 200, the same value counts once, different values twice, and b is stored as the third
		assertAll(
				status(sameRun.get(0), 200),
				status(sameRun.get(1), 200),
				row(open.student(), open.item(), "wrong", "[\"кит\"]", ONE_WRONG, true, 1),
				status(differentRun.get(0), 200),
				status(differentRun.get(1), 200),
				() -> assertTrue(List.of(json("[\"кит\"]"), json("[\"кто\"]"))
						.contains(answerOf(readAnswer(open.student(), different))), "one of the two is stored"),
				() -> assertEquals(json("{\"0\": {\"n\": 2, \"ok\": false}}"),
						readUnitState(open.student(), different).unitAttempts()),
				() -> assertEquals(2, storedAttempts(open.student(), different)),
				status(storedRun.get(0), 200),
				status(storedRun.get(1), 200),
				row(open.student(), stored, "wrong", "[\"b\"]", "{\"0\": {\"n\": 3, \"ok\": false}}", true, 3));
	}

	@Test
	@DisplayName("[answers/R31-S33] A submit and a delete of the answer at once")
	void aSubmitAndADeleteOfTheAnswerAtOnce() throws Exception {
		// given stored answers to four two-gap items with no limit
		Open open = openGapFill("Анна", "anna@example.com", gap("кот"), gap("дом"));
		UUID resetSubmitFirst = open.item();
		UUID resetFirst = createGapFillItem(open.teacher(), open.part(), "Two", 2, 1, gap("кот"), gap("дом"));
		UUID restartSubmitFirst = createGapFillItem(open.teacher(), open.part(), "Three", 3, 1, gap("кот"),
				gap("дом"));
		UUID restartFirst = createGapFillItem(open.teacher(), open.part(), "Four", 4, 1, gap("кот"), gap("дом"));
		Stream.of(resetSubmitFirst, resetFirst, restartSubmitFirst, restartFirst).forEach(item -> createUnitAnswer(
				open.student(), item, "wrong", "[\"кит\", \"дым\"]", BOTH_WRONG, true, 1));
		TestClient student = loggedInAs("anna@example.com");
		TestClient other = student.snapshot();
		TestClient teacher = loggedInAs("a@example.com");

		// when a submit of one gap and a delete wait on the held answer row, in both orders, for reset and restart
		List<Response> a = behind(answerRow(open.student(), resetSubmitFirst),
				step("the submit", () -> submit(student, open.course(), open.lesson(), resetSubmitFirst, "кот", "")),
				step("the reset", () -> teacher.delete(resetItemPath(open, open.lesson(), resetSubmitFirst))));
		List<Response> b = behind(answerRow(open.student(), resetFirst),
				step("the reset", () -> teacher.delete(resetItemPath(open, open.lesson(), resetFirst))),
				step("the submit", () -> submit(student, open.course(), open.lesson(), resetFirst, "кот", "")));
		List<Response> c = behind(answerRow(open.student(), restartSubmitFirst),
				step("the submit",
						() -> submit(student, open.course(), open.lesson(), restartSubmitFirst, "кот", "")),
				step("the restart",
						() -> other.delete(answerPath(open.course(), open.lesson(), restartSubmitFirst))));
		List<Response> d = behind(answerRow(open.student(), restartFirst),
				step("the restart", () -> other.delete(answerPath(open.course(), open.lesson(), restartFirst))),
				step("the submit", () -> submit(student, open.course(), open.lesson(), restartFirst, "кот", "")));

		// then no row is left after a later delete, and after an earlier one the row holds the sent gap alone
		assertAll(
				status(a.get(0), 200),
				status(a.get(1), 204),
				() -> assertNull(readAnswer(open.student(), resetSubmitFirst)),
				status(b.get(0), 204),
				status(b.get(1), 200),
				row(open.student(), resetFirst, "wrong", "[\"кот\", \"\"]", FIRST_RIGHT, false, 1),
				status(c.get(0), 200),
				status(c.get(1), 204),
				() -> assertNull(readAnswer(open.student(), restartSubmitFirst)),
				status(d.get(0), 204),
				status(d.get(1), 200),
				row(open.student(), restartFirst, "wrong", "[\"кот\", \"\"]", FIRST_RIGHT, false, 1));
	}

	@Test
	@DisplayName("[answers/R31-S34] A submit and a homework send or a comment at once")
	void aSubmitAndAHomeworkSendOrACommentAtOnce() throws Exception {
		// given stored answers to two-gap homework items with one gap filled, and the clock advanced after
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"), gap("dog"));
		UUID sendSecond = open.item();
		UUID sendFirst = createGapFillItem(open.teacher(), open.part(), "Two", 2, 1, gap("cat"), gap("dog"));
		UUID commentSecond = createGapFillItem(open.teacher(), open.part(), "Three", 3, 1, gap("cat"), gap("dog"));
		UUID commentFirst = createGapFillItem(open.teacher(), open.part(), "Four", 4, 1, gap("cat"), gap("dog"));
		Stream.of(sendSecond, sendFirst, commentSecond, commentFirst).forEach(item -> createUnitAnswer(
				open.student(), item, "wrong", "[\"cat\", \"\"]", FIRST_RIGHT, false, 1));
		UUID one = createHomework(open.teacher(), open.course(), open.student(), sendSecond);
		UUID two = createHomework(open.teacher(), open.course(), open.student(), sendFirst);
		createHomework(open.teacher(), open.course(), open.student(), commentSecond, commentFirst);
		Instant before = readAnswer(open.student(), commentSecond).submittedAt();
		String staleForSecond = body("Почти", before);
		Instant firstBefore = readAnswer(open.student(), commentFirst).submittedAt();
		String commentOfFirst = body("Почти", firstBefore);
		List<String> sentRow = wholeRow(open.student(), sendFirst);
		testClock().advance(Duration.ofMinutes(1));
		TestClient student = loggedInAs("anna@example.com");
		TestClient other = student.snapshot();
		TestClient teacher = loggedInAs("a@example.com");

		// when the submit and the send wait on the assignment row, the submit and the comment on the answer row
		List<Response> beforeSend = behind(
				new HeldLock(dataSource, LOCK_ASSIGNMENT, open.course(), open.student()),
				step("the submit", () -> submit(student, open.course(), open.lesson(), sendSecond, "", "dog")),
				step("the send", () -> other.post("/api/student/homework/" + one + "/send")));
		List<Response> afterSend = behind(
				new HeldLock(dataSource, LOCK_ASSIGNMENT, open.course(), open.student()),
				step("the send", () -> student.post("/api/student/homework/" + two + "/send")),
				step("the submit", () -> submit(other, open.course(), open.lesson(), sendFirst, "", "dog")));
		List<Response> beforeComment = behind(answerRow(open.student(), commentSecond),
				step("the submit", () -> submit(student, open.course(), open.lesson(), commentSecond, "", "dog")),
				step("the comment", () -> put(teacher, open.course(), open.student(), open.lesson(), commentSecond,
						staleForSecond)));
		List<Response> afterComment = behind(answerRow(open.student(), commentFirst),
				step("the comment", () -> put(teacher, open.course(), open.student(), open.lesson(), commentFirst,
						commentOfFirst)),
				step("the submit", () -> submit(student, open.course(), open.lesson(), commentFirst, "", "dog")));

		// then a submit before the send or the comment is stored whole, one after the send is locked
		assertAll(
				status(beforeSend.get(0), 200),
				status(beforeSend.get(1), 204),
				row(open.student(), sendSecond, "correct", "[\"cat\", \"dog\"]", BOTH_RIGHT, true, 1),
				() -> assertNotEquals(before, readAnswer(open.student(), sendSecond).submittedAt()),
				status(afterSend.get(0), 204),
				() -> assertConflict(afterSend.get(1), "HOMEWORK_LOCKED"),
				() -> assertEquals(sentRow, wholeRow(open.student(), sendFirst)),
				status(beforeComment.get(0), 200),
				() -> assertConflict(beforeComment.get(1), "ANSWER_CHANGED"),
				row(open.student(), commentSecond, "correct", "[\"cat\", \"dog\"]", BOTH_RIGHT, true, 1),
				() -> assertNull(commentOf(open.student(), commentSecond).text()),
				() -> assertNull(commentOf(open.student(), commentSecond).commentedAt()),
				status(afterComment.get(0), 204),
				status(afterComment.get(1), 200),
				row(open.student(), commentFirst, "correct", "[\"cat\", \"dog\"]", BOTH_RIGHT, true, 1),
				() -> assertNull(commentOf(open.student(), commentFirst).text()),
				() -> assertEquals("Почти", previousComment(open.student(), commentFirst)),
				() -> assertEquals(firstBefore, previousSubmittedAt(open.student(), commentFirst)));
	}

	@Test
	@DisplayName("Two submits at once, one with a matching value sent twice, keep both")
	void twoSubmitsOneWithAMatchingValueSentTwiceKeepBoth() throws Exception {
		// given a matching item with a limit of 1 whose first pair holds the right of the second, so it is finished
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID item = createItem(open.teacher(), open.part(), "matching", PAIRS, 2);
		setMaxAttempts(item, 1);
		createUnitAnswer(open.student(), item, "wrong", "[\"meow\", null, null]", ONE_WRONG, false, 1);
		TestClient student = loggedInAs("anna@example.com");
		TestClient other = student.snapshot();

		// when a submit of the third pair waits for the held answer row, then one that sends that value for the second
		// pair too: it has nothing to insert, and it must not read the row before the first one is stored
		List<Response> both = behind(answerRow(open.student(), item),
				step("the third pair", () -> submitRaw(student, open.course(), open.lesson(), item,
						"{\"answer\": [null, null, \"moo\"]}")),
				step("the value sent twice", () -> submitRaw(other, open.course(), open.lesson(), item,
						"{\"answer\": [\"meow\", \"meow\", null]}")));

		// then both are 200 and the row holds all three values, the first pair counted as before
		assertAll(
				status(both.get(0), 200),
				status(both.get(1), 200),
				row(open.student(), item, "wrong", "[\"meow\", \"meow\", \"moo\"]",
						"{\"0\": {\"n\": 1, \"ok\": false}, \"1\": {\"n\": 1, \"ok\": true}, "
								+ "\"2\": {\"n\": 1, \"ok\": true}}",
						true, 1));
	}

	private String previousComment(UUID student, UUID item) {
		return jdbc.sql("select previous_comment from answers where student_id = :student and item_id = :item")
				.param("student", student)
				.param("item", item)
				.query((rs, i) -> rs.getString("previous_comment"))
				.list()
				.get(0);
	}

	private Instant previousSubmittedAt(UUID student, UUID item) {
		return jdbc.sql("select previous_submitted_at from answers where student_id = :student and item_id = :item")
				.param("student", student)
				.param("item", item)
				.query((rs, i) -> rs.getTimestamp("previous_submitted_at") == null ? null
						: rs.getTimestamp("previous_submitted_at").toInstant())
				.list()
				.get(0);
	}
}
