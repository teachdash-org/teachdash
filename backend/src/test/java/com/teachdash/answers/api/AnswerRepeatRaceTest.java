package com.teachdash.answers.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.sql.SQLException;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import io.restassured.response.Response;

import com.teachdash.answers.support.AnswerReviewApiTest;
import com.teachdash.answers.support.HeldLock;
import com.teachdash.support.TestClient;

/** answers R24: the races of a repeat, each ordered by a lock held by the test. */
class AnswerRepeatRaceTest extends AnswerReviewApiTest {

	private static final String LOCK_ITEM = "select 1 from items where id = ? for update";

	private static final String LOCK_ASSIGNMENT = "select 1 from course_assignments "
			+ "where course_id = ? and student_id = ? for update";

	private static final Duration LATER = Duration.ofMinutes(1);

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

	private List<String> answerRowOf(UUID student, UUID item) {
		return jdbc.sql(
				"select row_to_json(a)::text from answers a where student_id = :student and item_id = :item")
				.param("student", student)
				.param("item", item)
				.query(String.class)
				.list();
	}

	@Test
	@DisplayName("[answers/R24-S9] Two equal submits at once are counted once")
	void twoEqualSubmitsAtOnceAreCountedOnce() throws Exception {
		// given an unanswered item with a limit of 1, one wrong with 2 of 3 attempts, one unlimited with 1
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID nearLast = createGapFillItem(open.teacher(), open.part(), "Near", 2, 1, gap("cat"));
		UUID unlimited = createGapFillItem(open.teacher(), open.part(), "Free", 3, 1, gap("cat"));
		setMaxAttempts(open.item(), 1);
		setMaxAttempts(nearLast, 3);
		usedUnit(open.student(), nearLast, 2);
		usedUnit(open.student(), unlimited, 1);
		testClock().advance(LATER);
		TestClient student = loggedInAs("anna@example.com");
		TestClient other = student.snapshot();
		List<UUID> items = List.of(open.item(), nearLast, unlimited);
		List<List<Response>> runs = new ArrayList<>();

		// when both submits of each item wait behind the lock, the second at a later time, and it is released
		for (UUID item : items) {
			HeldLock lock = item.equals(open.item()) ? HeldLock.answersTable(dataSource)
					: answerRow(open.student(), item);
			runs.add(behind(lock,
					step("the first submit", () -> submit(student, open.course(), open.lesson(), item, "cow")),
					new Step("the second submit", () -> testClock().advance(Duration.ofSeconds(1)),
							() -> submit(other, open.course(), open.lesson(), item, "cow"))));
		}

		// then both responses of each item are the one stored write, counted once
		List<Integer> attempts = List.of(1, 3, 2);
		List<Executable> checks = new ArrayList<>();
		for (int i = 0; i < items.size(); i++) {
			UUID item = items.get(i);
			int expected = attempts.get(i);
			List<Response> responses = runs.get(i);
			for (Response response : responses) {
				checks.add(() -> {
					assertEquals(200, response.statusCode(), response.asString());
					assertEquals("wrong", response.jsonPath().getString("result"), response.asString());
					assertEquals(readAnswer(open.student(), item).submittedAt(), timeOf(response));
				});
			}
			checks.add(() -> assertEquals(expected, storedAttempts(open.student(), item)));
			checks.add(() -> assertEquals(json("[\"cow\"]"), answerOf(readAnswer(open.student(), item))));
		}
		assertAll(checks);
	}

	@Test
	@DisplayName("[answers/R24-S10] An equal and a different submit at once are applied one after the other")
	void anEqualAndADifferentSubmitAreAppliedInTurn() throws Exception {
		// given unlimited items with a stored answer "x" with 1 attempt, one for each order
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID second = createGapFillItem(open.teacher(), open.part(), "Second", 2, 1, gap("cat"));
		String once = "{\"0\": {\"n\": 1, \"ok\": false}}";
		createUnitAnswer(open.student(), open.item(), "wrong", "[\"x\"]", once, true, 1);
		createUnitAnswer(open.student(), second, "wrong", "[\"x\"]", once, true, 1);
		testClock().advance(LATER);
		TestClient student = loggedInAs("anna@example.com");
		TestClient other = student.snapshot();

		// when the equal submit waits first in one run and the different one in the other
		List<Response> equalFirst = behind(answerRow(open.student(), open.item()),
				step("the equal submit", () -> submit(student, open.course(), open.lesson(), open.item(), "x")),
				step("the other submit", () -> submit(other, open.course(), open.lesson(), open.item(), "y")));
		List<Response> otherFirst = behind(answerRow(open.student(), second),
				step("the other submit", () -> submit(student, open.course(), open.lesson(), second, "y")),
				step("the equal submit", () -> submit(other, open.course(), open.lesson(), second, "x")));

		// then all are 200 and each row holds the last answer
		assertAll(
				status(equalFirst.get(0), 200),
				status(equalFirst.get(1), 200),
				status(otherFirst.get(0), 200),
				status(otherFirst.get(1), 200),
				() -> assertEquals(json("[\"y\"]"), answerOf(readAnswer(open.student(), open.item()))),
				() -> assertEquals(2, storedAttempts(open.student(), open.item())),
				() -> assertEquals(json("[\"x\"]"), answerOf(readAnswer(open.student(), second))),
				() -> assertEquals(3, storedAttempts(open.student(), second)));
	}

	@Test
	@DisplayName("[answers/R24-S11] A repeat and the send of the homework are ordered")
	void aRepeatAndTheSendOfTheHomeworkAreOrdered() throws Exception {
		// given two new homeworks, each with a limited item with a stored answer
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID second = createGapFillItem(open.teacher(), open.part(), "Second", 2, 1, gap("cat"));
		setMaxAttempts(open.item(), 3);
		setMaxAttempts(second, 3);
		used(open.student(), open.item(), 1);
		used(open.student(), second, 1);
		UUID one = createHomework(open.teacher(), open.course(), open.student(), open.item());
		UUID two = createHomework(open.teacher(), open.course(), open.student(), second);
		Instant submittedAt = readAnswer(open.student(), open.item()).submittedAt();
		List<String> rows = wholeAnswerRows();
		testClock().advance(LATER);
		TestClient student = loggedInAs("anna@example.com");
		TestClient other = student.snapshot();

		// when the submit goes first for one homework and the send first for the other
		List<Response> submitFirst = behind(
				new HeldLock(dataSource, LOCK_ASSIGNMENT, open.course(), open.student()),
				step("the submit", () -> submit(student, open.course(), open.lesson(), open.item(), "dog")),
				step("the send", () -> other.post("/api/student/homework/" + one + "/send")));
		List<Response> sendFirst = behind(
				new HeldLock(dataSource, LOCK_ASSIGNMENT, open.course(), open.student()),
				step("the send", () -> student.post("/api/student/homework/" + two + "/send")),
				step("the submit", () -> submit(other, open.course(), open.lesson(), second, "dog")));

		// then both sends are 204, the earlier submit gives the stored time, the later is locked, no row changes
		assertAll(
				status(submitFirst.get(1), 204),
				status(sendFirst.get(0), 204),
				status(submitFirst.get(0), 200),
				() -> assertEquals(submittedAt, timeOf(submitFirst.get(0))),
				() -> assertConflict(sendFirst.get(1), "HOMEWORK_LOCKED"),
				() -> assertEquals(rows, wholeAnswerRows()));
	}

	@Test
	@DisplayName("[answers/R24-S12] A repeat and a teacher reset are ordered")
	void aRepeatAndATeacherResetAreOrdered() throws Exception {
		// given two used-up answers to items with a limit of 1
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID second = createGapFillItem(open.teacher(), open.part(), "Second", 2, 1, gap("cat"));
		setMaxAttempts(open.item(), 1);
		setMaxAttempts(second, 1);
		used(open.student(), open.item(), 1);
		used(open.student(), second, 1);
		testClock().advance(LATER);
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");

		// when the reset goes first for one item and the submit first for the other
		List<Response> resetFirst = behind(answerRow(open.student(), open.item()),
				step("the reset", () -> teacher.delete(resetItemPath(open, open.lesson(), open.item()))),
				step("the submit", () -> submit(student, open.course(), open.lesson(), open.item(), "dog")));
		List<Response> submitFirst = behind(answerRow(open.student(), second),
				step("the submit", () -> submit(student, open.course(), open.lesson(), second, "dog")),
				step("the reset", () -> teacher.delete(resetItemPath(open, open.lesson(), second))));

		// then all succeed, a submit after the reset stores a first attempt, a reset after the submit removes it
		assertAll(
				status(resetFirst.get(0), 204),
				status(resetFirst.get(1), 200),
				status(submitFirst.get(0), 200),
				status(submitFirst.get(1), 204),
				() -> assertEquals(1, answerRowOf(open.student(), open.item()).size()),
				() -> assertEquals(1, storedAttempts(open.student(), open.item())),
				() -> assertNull(readAnswer(open.student(), second)));
	}

	@Test
	@DisplayName("[answers/R24-S13] A repeat and an edit of the item are ordered")
	void aRepeatAndAnEditOfTheItemAreOrdered() throws Exception {
		// given two unlimited items, each with a stored answer
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID second = createGapFillItem(open.teacher(), open.part(), "Second", 2, 1, gap("cat"));
		usedUnit(open.student(), open.item(), 2);
		usedUnit(open.student(), second, 1);
		List<String> secondRow = answerRowOf(open.student(), second);
		testClock().advance(LATER);
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");
		Map<String, Object> edit = Map.of("version", 1, "payload", gapFillPayload(gap("cat", "kitten")));
		Instant later = Instant.now(clock).truncatedTo(ChronoUnit.MILLIS);

		// when the edit waits first for one item and the submit first for the other
		List<Response> editFirst = behind(new HeldLock(dataSource, LOCK_ITEM, open.item()),
				step("the edit", () -> teacher.patch(
						itemUrl(open.course(), open.lesson(), open.part(), open.item()), edit)),
				step("the submit", () -> submit(student, open.course(), open.lesson(), open.item(), "dog")));
		List<Response> submitFirst = behind(new HeldLock(dataSource, LOCK_ITEM, second),
				step("the submit", () -> submit(student, open.course(), open.lesson(), second, "dog")),
				step("the edit", () -> teacher.patch(
						itemUrl(open.course(), open.lesson(), open.part(), second), edit)));

		// then all are 200, the submit after the edit writes the row anew, the one before it changes nothing
		assertAll(
				status(editFirst.get(0), 200),
				status(editFirst.get(1), 200),
				status(submitFirst.get(0), 200),
				status(submitFirst.get(1), 200),
				() -> assertEquals(1, storedAttempts(open.student(), open.item())),
				() -> assertEquals(2, readAnswer(open.student(), open.item()).itemVersion()),
				() -> assertEquals(later,
						readAnswer(open.student(), open.item()).submittedAt().truncatedTo(ChronoUnit.MILLIS)),
				() -> assertEquals(secondRow, answerRowOf(open.student(), second)));
	}
}
