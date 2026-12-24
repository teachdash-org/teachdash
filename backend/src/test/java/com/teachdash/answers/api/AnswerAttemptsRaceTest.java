package com.teachdash.answers.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.sql.SQLException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;

import javax.sql.DataSource;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.beans.factory.annotation.Autowired;

import io.restassured.response.Response;

import com.teachdash.answers.support.HeldLock;
import com.teachdash.homework.support.HomeworkReviewApiTest;
import com.teachdash.support.TestClient;

/** answers R19: the races of the attempt limit, each started from a lock held by the test. */
class AnswerAttemptsRaceTest extends HomeworkReviewApiTest {

	private static final long REQUEST_LIMIT_SECONDS = 30;

	@Autowired
	private DataSource dataSource;

	/** The responses of two requests sent in order behind a held lock, and those not seen waiting for it. */
	private record Raced(
			Response first,
			Response second,
			List<String> notWaiting) {
	}

	/** Sends both requests, each once the one before is seen waiting, then ends the held transaction. */
	private Raced race(HeldLock lock, boolean commit, String firstName, Callable<Response> first, String secondName,
			Callable<Response> second) throws Exception {
		List<String> notWaiting = new ArrayList<>();
		ExecutorService pool = Executors.newFixedThreadPool(2);
		try {
			Set<Integer> waiting = new HashSet<>();
			Future<Response> firstRequest = pool.submit(first);
			awaitWaiting(lock, waiting, firstName, firstRequest, notWaiting);
			Future<Response> secondRequest = second == null ? null : pool.submit(second);
			if (secondRequest != null) {
				awaitWaiting(lock, waiting, secondName, secondRequest, notWaiting);
			}
			if (commit) {
				lock.commit();
			}
			else {
				lock.release();
			}
			return new Raced(firstRequest.get(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS),
					secondRequest == null ? null : secondRequest.get(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS),
					notWaiting);
		}
		finally {
			lock.release();
			pool.shutdownNow();
			pool.awaitTermination(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS);
		}
	}

	private void awaitWaiting(HeldLock lock, Set<Integer> waiting, String name, Future<Response> request,
			List<String> notWaiting) {
		try {
			lock.awaitNewWaiter(jdbc, waiting, name, request);
		}
		catch (AssertionError e) {
			notWaiting.add(e.getMessage());
		}
	}

	private HeldLock answerRow(UUID student, UUID item) throws SQLException {
		return new HeldLock(dataSource, "select 1 from answers where student_id = ? and item_id = ? for update",
				student, item);
	}

	/** Holds the answers table so that no row of it can be inserted or updated, while it can still be read. */
	private HeldLock answersTable() throws SQLException {
		HeldLock lock = new HeldLock(dataSource, "select 1");
		lock.execute("lock table answers in share row exclusive mode");
		return lock;
	}

	private void used(UUID student, UUID item, int attempts) {
		createAnswer(student, item, "wrong", "[\"dog\"]");
		setAttempts(student, item, attempts);
	}

	private static Executable status(Response response, int status) {
		return () -> assertEquals(status, response.statusCode(), response.asString());
	}

	private static Executable waited(Raced raced) {
		return () -> assertEquals(List.of(), raced.notWaiting());
	}

	/** One response is 200 and the other 409, and the row holds the answer of the accepted one. */
	private Executable oneAccepted(Raced raced, String firstAnswer, String secondAnswer, UUID student, UUID item,
			int attempts) {
		return () -> {
			String seen = raced.first().asString() + " / " + raced.second().asString();
			assertEquals(List.of(200, 409),
					Stream.of(raced.first(), raced.second()).map(Response::statusCode).sorted().toList(), seen);
			Response refused = raced.first().statusCode() == 409 ? raced.first() : raced.second();
			assertEquals("NO_ATTEMPTS_LEFT", refused.jsonPath().getString("code"), seen);
			String accepted = raced.first().statusCode() == 200 ? firstAnswer : secondAnswer;
			assertEquals(json("[\"" + accepted + "\"]"), answerOf(readAnswer(student, item)));
			assertEquals(attempts, storedAttempts(student, item));
		};
	}

	@Test
	@DisplayName("[answers/R19-S9] Two submits at once cannot both take the last attempt")
	void twoSubmitsAtOnceCannotBothTakeTheLastAttempt() throws Exception {
		// given an item with a limit of 3 and 2 attempts, and one with a limit of 1 and no answer
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID fresh = createGapFillItem(open.teacher(), open.part(), "Fresh", 2, 1, gap("cat"));
		setMaxAttempts(open.item(), 3);
		setMaxAttempts(fresh, 1);
		used(open.student(), open.item(), 2);
		UUID boris = anotherOpenStudent(open, "Boris", "boris@example.com");
		used(boris, open.item(), 2);
		TestClient student = loggedInAs("anna@example.com");
		TestClient other = student.snapshot();
		Raced last;
		Raced first;

		// when two submits wait on the answer row, then two on the table, and the lock is released
		try (HeldLock lock = answerRow(open.student(), open.item())) {
			last = race(lock, false,
					"the first submit", () -> submit(student, open.course(), open.lesson(), open.item(), "one"),
					"the second submit", () -> submit(other, open.course(), open.lesson(), open.item(), "two"));
		}
		try (HeldLock lock = answersTable()) {
			first = race(lock, false,
					"the first submit", () -> submit(student, open.course(), open.lesson(), fresh, "one"),
					"the second submit", () -> submit(other, open.course(), open.lesson(), fresh, "two"));
		}

		// then in each run one is accepted and one refused
		assertAll(
				oneAccepted(last, "one", "two", open.student(), open.item(), 3),
				oneAccepted(first, "one", "two", open.student(), fresh, 1),
				waited(last),
				waited(first),
				() -> assertEquals(2, storedAttempts(boris, open.item())));
	}

	@Test
	@DisplayName("[answers/R19-S10] A limit change and a submit are ordered")
	void aLimitChangeAndASubmitAreOrdered() throws Exception {
		// given four items with a stored wrong answer of 1 attempt, for each order of the PUT and the DELETE
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		List<UUID> items = new ArrayList<>(List.of(open.item()));
		for (int i = 2; i <= 4; i++) {
			items.add(createGapFillItem(open.teacher(), open.part(), "Item " + i, i, 1, gap("cat")));
		}
		items.forEach(item -> used(open.student(), item, 1));
		UUID putAfter = items.get(0);
		UUID deleteAfter = items.get(1);
		UUID putBefore = items.get(2);
		UUID deleteBefore = items.get(3);
		setMaxAttempts(deleteAfter, 3);
		setMaxAttempts(deleteBefore, 1);
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");
		String limit = "{\"maxAttempts\": 1}";
		Raced submitThenPut;
		Raced submitThenDelete;
		Raced putThenSubmit;
		Raced deleteThenSubmit;

		// when the submit comes first behind the held table, then the change first behind the held item row
		try (HeldLock lock = answersTable()) {
			submitThenPut = race(lock, false,
					"the submit", () -> submit(student, open.course(), open.lesson(), putAfter, "cow"),
					"the PUT", () -> teacher.put(attemptsPath(open, putAfter), limit));
		}
		try (HeldLock lock = answersTable()) {
			submitThenDelete = race(lock, false,
					"the submit", () -> submit(student, open.course(), open.lesson(), deleteAfter, "cow"),
					"the DELETE", () -> teacher.delete(attemptsPath(open, deleteAfter)));
		}
		try (HeldLock lock = new HeldLock(dataSource, "select id from items where id = ? for update", putBefore)) {
			putThenSubmit = race(lock, false,
					"the PUT", () -> teacher.put(attemptsPath(open, putBefore), limit),
					"the submit", () -> submit(student, open.course(), open.lesson(), putBefore, "cow"));
		}
		try (HeldLock lock = new HeldLock(dataSource, "select id from items where id = ? for update",
				deleteBefore)) {
			deleteThenSubmit = race(lock, false,
					"the DELETE", () -> teacher.delete(attemptsPath(open, deleteBefore)),
					"the submit", () -> submit(student, open.course(), open.lesson(), deleteBefore, "cow"));
		}

		// then with the submit first both are 200, and with the change first the submit follows the new limit
		assertAll(
				() -> assertEquals(2, storedAttempts(open.student(), putAfter)),
				() -> assertEquals(2, storedAttempts(open.student(), deleteAfter)),
				() -> assertEquals(1, storedAttempts(open.student(), putBefore)),
				() -> assertEquals(2, storedAttempts(open.student(), deleteBefore)),
				status(submitThenPut.first(), 200),
				status(submitThenPut.second(), 200),
				status(submitThenDelete.first(), 200),
				status(submitThenDelete.second(), 200),
				status(putThenSubmit.first(), 200),
				status(putThenSubmit.second(), 409),
				() -> assertEquals("NO_ATTEMPTS_LEFT", putThenSubmit.second().jsonPath().getString("code")),
				status(deleteThenSubmit.first(), 200),
				status(deleteThenSubmit.second(), 200),
				waited(submitThenPut),
				waited(submitThenDelete),
				waited(putThenSubmit),
				waited(deleteThenSubmit),
				() -> assertEquals(1, storedMaxAttempts(putAfter)),
				() -> assertNull(storedMaxAttempts(deleteAfter)));
	}

	private static String attemptsPath(Open open, UUID item) {
		return itemUrl(open.course(), open.lesson(), open.part(), item) + "/attempts";
	}

	@Test
	@DisplayName("[answers/R19-S11] A submit and a restart at once are ordered")
	void aSubmitAndARestartAtOnceAreOrdered() throws Exception {
		// given an item with a used-up limit of 1, and one with a limit of 3 and 1 attempt
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID second = createGapFillItem(open.teacher(), open.part(), "Second", 2, 1, gap("cat"));
		setMaxAttempts(open.item(), 1);
		setMaxAttempts(second, 3);
		used(open.student(), open.item(), 1);
		used(open.student(), second, 1);
		UUID boris = anotherOpenStudent(open, "Boris", "boris@example.com");
		used(boris, second, 2);
		TestClient student = loggedInAs("anna@example.com");
		TestClient other = student.snapshot();
		Raced deleted;
		Raced restarted;

		// when the submit waits on a delete that commits, then a submit and a restart wait on the held row
		try (HeldLock lock = answerRow(open.student(), open.item())) {
			lock.execute("delete from answers where student_id = ? and item_id = ?", open.student(), open.item());
			deleted = race(lock, true,
					"the submit", () -> submit(student, open.course(), open.lesson(), open.item(), "cow"),
					null, null);
		}
		int attemptsAfterDelete = readAnswer(open.student(), open.item()) == null ? 0
				: storedAttempts(open.student(), open.item());
		try (HeldLock lock = answerRow(open.student(), second)) {
			restarted = race(lock, false,
					"the submit", () -> submit(student, open.course(), open.lesson(), second, "cow"),
					"the restart", () -> other.delete(answerPath(open.course(), open.lesson(), second)));
		}

		// then the first submit is stored with 1 attempt, and the second is 200, the restart 204 and no row is left
		assertAll(
				status(deleted.first(), 200),
				() -> assertEquals(1, attemptsAfterDelete),
				status(restarted.first(), 200),
				status(restarted.second(), 204),
				() -> assertNull(readAnswer(open.student(), second)),
				waited(deleted),
				waited(restarted),
				() -> assertEquals(2, storedAttempts(boris, second)));
	}

	@Test
	@DisplayName("[answers/R19-S12] A submit waits for a return of the homework and then has the redo exemption")
	void aSubmitWaitsForAReturnAndThenHasTheExemption() throws Exception {
		// given an on review homework with an item to do, its limit of 1 used up
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		setMaxAttempts(open.item(), 1);
		used(open.student(), open.item(), 1);
		UUID homework = homeworkOf(open.teacher(), open.course(), open.student(), "on review", open.item());
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");
		Raced raced;

		// when teacher A returns it while the homework row is held, the student submits, and the row is released
		try (HeldLock lock = new HeldLock(dataSource, "select id from homework where id = ? for update", homework)) {
			raced = race(lock, false,
					"the return",
					() -> teacher.post(returnPath(open.course(), open.student(), homework), VALID_COMMENT),
					"the submit", () -> submit(student, open.course(), open.lesson(), open.item(), "cow"));
		}

		// then the return is 204 and the submit is 200 as the second attempt
		assertAll(
				status(raced.first(), 204),
				status(raced.second(), 200),
				() -> assertEquals(2, storedAttempts(open.student(), open.item())),
				waited(raced));
	}
}
