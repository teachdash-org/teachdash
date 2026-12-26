package com.teachdash.answers.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.sql.SQLException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import io.restassured.response.Response;

import com.teachdash.answers.support.AnswerReviewApiTest;
import com.teachdash.answers.support.HeldLock;
import com.teachdash.support.Parallel;
import com.teachdash.support.TestClient;

/** answers R23: the races of a student restart of a limited item. */
class AnswerRestartLimitRaceTest extends AnswerReviewApiTest {

	private static final long REQUEST_LIMIT_SECONDS = 30;

	private static final String LOCK_TEACHER = "select 1 from users where id = ? for update";

	/** A submit held back by a lock and a restart sent after it, and what was seen before the lock was released. */
	private record Held(
			boolean submitWaited,
			boolean restartAnsweredFirst,
			Response submit,
			Response restart) {
	}

	private static Executable status(Response response, int status) {
		return () -> assertEquals(status, response.statusCode(), response.asString());
	}

	private static Executable restartNotAllowed(Response response) {
		return () -> assertConflict(response, "RESTART_NOT_ALLOWED");
	}

	/** Sends the submit, sees it wait, sends the restart, and releases once that ended or is seen waiting too. */
	private Held submitHeld(HeldLock lock, TestClient student, Open open, Placed placed, boolean wholeLesson,
			TestClient other) throws Exception {
		ExecutorService pool = Executors.newFixedThreadPool(2);
		try {
			Set<Integer> waiting = new HashSet<>();
			Future<Response> submit = pool
					.submit(() -> submit(student, open.course(), placed.lesson(), placed.item(), "cow"));
			boolean submitWaited = waits(lock, waiting, "the submit", submit);
			Future<Response> restart = pool.submit(() -> other.delete(wholeLesson
					? studentAnswersPath(open.course(), placed.lesson())
					: answerPath(open.course(), placed.lesson(), placed.item())));
			boolean restartAnsweredFirst = !waits(lock, waiting, "the restart", restart) && restart.isDone();
			lock.release();
			return new Held(submitWaited, restartAnsweredFirst,
					submit.get(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS),
					restart.get(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS));
		}
		finally {
			lock.release();
			pool.shutdownNow();
			pool.awaitTermination(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS);
		}
	}

	private boolean waits(HeldLock lock, Set<Integer> waiting, String name, Future<Response> request) {
		try {
			lock.awaitNewWaiter(jdbc, waiting, name, request);
			return true;
		}
		catch (AssertionError e) {
			return false;
		}
	}

	private HeldLock answerRow(UUID student, UUID item) throws SQLException {
		return new HeldLock(dataSource, LOCK_ANSWER, student, item);
	}

	/** Holds the answers table so that no row of it can be inserted or deleted, while it can still be read. */
	private HeldLock answersTable() throws SQLException {
		HeldLock lock = new HeldLock(dataSource, "select 1");
		lock.execute("lock table answers in share row exclusive mode");
		return lock;
	}

	@Test
	@DisplayName("[answers/R23-S7] A submit and a student restart of a limited item never lose the answer")
	void aSubmitAndARestartOfALimitedItemNeverLoseTheAnswer() throws Exception {
		// given limited items, each in its own lesson: two with a wrong answer of 1 attempt, two with no answer
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		Placed storedItem = new Placed(open.lesson(), open.part(), open.item());
		Placed storedLesson = openLesson(open, "Второй урок", 2);
		Placed freshItem = openLesson(open, "Third", 3);
		Placed freshLesson = openLesson(open, "Четвёртый урок", 4);
		List<Placed> all = List.of(storedItem, storedLesson, freshItem, freshLesson);
		all.forEach(placed -> setMaxAttempts(placed.item(), 3));
		used(open.student(), storedItem.item(), 1);
		used(open.student(), storedLesson.item(), 1);
		TestClient student = loggedInAs("anna@example.com");
		TestClient other = student.snapshot();
		List<Held> runs = new ArrayList<>();

		// when each submit is held back and a restart is sent, the item DELETE for one of a pair, the lesson DELETE for the other
		try (HeldLock lock = answerRow(open.student(), storedItem.item())) {
			runs.add(submitHeld(lock, student, open, storedItem, false, other));
		}
		try (HeldLock lock = answerRow(open.student(), storedLesson.item())) {
			runs.add(submitHeld(lock, student, open, storedLesson, true, other));
		}
		try (HeldLock lock = answersTable()) {
			runs.add(submitHeld(lock, student, open, freshItem, false, other));
		}
		try (HeldLock lock = answersTable()) {
			runs.add(submitHeld(lock, student, open, freshLesson, true, other));
		}

		// then each restart answers while its submit waits, each submit is stored and counted
		List<Executable> checks = new ArrayList<>();
		for (int i = 0; i < runs.size(); i++) {
			Held run = runs.get(i);
			Placed placed = all.get(i);
			String name = "run " + i;
			int attempts = i < 2 ? 2 : 1;
			checks.add(() -> assertEquals(true, run.submitWaited(), name + ": the submit waits"));
			checks.add(() -> assertEquals(true, run.restartAnsweredFirst(),
					name + ": the restart answers while the submit waits"));
			checks.add(status(run.submit(), 200));
			checks.add(i == 0 ? restartNotAllowed(run.restart()) : status(run.restart(), 204));
			checks.add(() -> {
				assertNotNull(readAnswer(open.student(), placed.item()), name + ": the answer is stored");
				assertEquals(json("[\"cow\"]"), answerOf(readAnswer(open.student(), placed.item())), name);
				assertEquals(attempts, storedAttempts(open.student(), placed.item()), name);
			});
		}
		assertAll(checks);
	}

	@Test
	@DisplayName("[answers/R23-S8] Two restarts at once keep a limited answer")
	void twoRestartsAtOnceKeepALimitedAnswer() throws Exception {
		// given a stored answer to an item with a limit of 3
		Open open = openGapFill("Анна", "anna@example.com", gap("кот"));
		setMaxAttempts(open.item(), 3);
		used(open.student(), open.item(), 1);
		TestClient student = loggedInAs("anna@example.com");
		TestClient other = student.snapshot();
		String item = answerPath(open.course(), open.lesson(), open.item());
		String lesson = studentAnswersPath(open.course(), open.lesson());
		List<String> rows = wholeAnswerRows();

		// when the student sends the item DELETE twice at once, and then the item DELETE and the lesson DELETE at once
		List<Response> twice = Parallel.run(List.of(() -> student.delete(item), () -> other.delete(item)));
		List<Response> both = Parallel.run(List.of(() -> student.delete(item), () -> other.delete(lesson)));

		// then every item DELETE is refused, the lesson DELETE is 204 and the row is unchanged
		assertAll(
				restartNotAllowed(twice.get(0)),
				restartNotAllowed(twice.get(1)),
				restartNotAllowed(both.get(0)),
				status(both.get(1), 204),
				() -> assertEquals(rows, wholeAnswerRows()));
	}

	@Test
	@DisplayName("[answers/R23-S9] A restart and the teacher setting or removing the limit are ordered")
	void aRestartAndALimitChangeAreOrdered() throws Exception {
		// given stored answers to four items, two with no limit and two with a limit of 3
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		List<UUID> items = new ArrayList<>(List.of(open.item()));
		for (int i = 2; i <= 4; i++) {
			items.add(createGapFillItem(open.teacher(), open.part(), "Item " + i, i, 1, gap("cat")));
		}
		items.forEach(item -> used(open.student(), item, 1));
		UUID putFirst = items.get(0);
		UUID putLast = items.get(1);
		UUID removeFirst = items.get(2);
		UUID removeLast = items.get(3);
		setMaxAttempts(removeFirst, 3);
		setMaxAttempts(removeLast, 3);
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");
		String limit = "{\"maxAttempts\": 3}";

		// when both wait for the held teacher row, in each order, and it is released
		List<Response> a = raceOnTeacher(open,
				step("the PUT", () -> teacher.put(attemptsPath(open, putFirst), limit)),
				step("the restart", () -> student.delete(answerPath(open.course(), open.lesson(), putFirst))));
		List<Response> b = raceOnTeacher(open,
				step("the restart", () -> student.delete(answerPath(open.course(), open.lesson(), putLast))),
				step("the PUT", () -> teacher.put(attemptsPath(open, putLast), limit)));
		List<Response> c = raceOnTeacher(open,
				step("the limit DELETE", () -> teacher.delete(attemptsPath(open, removeFirst))),
				step("the restart", () -> student.delete(answerPath(open.course(), open.lesson(), removeFirst))));
		List<Response> d = raceOnTeacher(open,
				step("the restart", () -> student.delete(answerPath(open.course(), open.lesson(), removeLast))),
				step("the limit DELETE", () -> teacher.delete(attemptsPath(open, removeLast))));

		// then every teacher request is 200 and each restart follows the limit that was there when it ran
		assertAll(
				status(a.get(0), 200),
				restartNotAllowed(a.get(1)),
				() -> assertNotNull(readAnswer(open.student(), putFirst)),
				status(b.get(0), 204),
				status(b.get(1), 200),
				() -> assertNull(readAnswer(open.student(), putLast)),
				status(c.get(0), 200),
				status(c.get(1), 204),
				() -> assertNull(readAnswer(open.student(), removeFirst)),
				restartNotAllowed(d.get(0)),
				status(d.get(1), 200),
				() -> assertNotNull(readAnswer(open.student(), removeLast)),
				() -> assertEquals(3, storedMaxAttempts(putFirst)),
				() -> assertEquals(3, storedMaxAttempts(putLast)),
				() -> assertNull(storedMaxAttempts(removeFirst)),
				() -> assertNull(storedMaxAttempts(removeLast)));
	}

	private static Step step(String name, java.util.concurrent.Callable<Response> request) {
		return new Step(name, () -> {
		}, request);
	}

	/** Fails unless each request is seen waiting for the teacher row before the next one is sent. */
	private List<Response> raceOnTeacher(Open open, Step first, Step second) throws Exception {
		try (HeldLock lock = new HeldLock(dataSource, LOCK_TEACHER, open.teacher())) {
			return race(lock, first, second).responses();
		}
	}
}
