package com.teachdash.items.api;

import static com.teachdash.items.support.ChoicePayloads.option;
import static com.teachdash.items.support.ChoicePayloads.payload;
import static com.teachdash.items.support.ChoicePayloads.question;
import static com.teachdash.items.support.UncheckedTestPayloads.unchecked;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.SQLException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import javax.sql.DataSource;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.beans.factory.annotation.Autowired;

import com.teachdash.answers.support.AnswersReadApiTest;
import com.teachdash.answers.support.HeldLock;
import com.teachdash.items.support.ChoicePayloads;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** item-test R5: the save that switches the flag on against a submit and a limit, each ordered by a held lock. */
class UncheckedTestRaceTest extends AnswersReadApiTest {

	private static final long REQUEST_LIMIT_SECONDS = 30;

	private static final Map<String, Object> CHECKED = payload(
			question("Capital of France?", option("Paris", true), option("Rome", false), option("Oslo", false)));

	private static final Map<String, Object> UNCHECKED = unchecked(payload(
			question("Capital of France?", option("Paris", false), option("Rome", false), option("Oslo", false))));

	@Autowired
	private DataSource dataSource;

	/** A checked test item of its own course, lesson and part. */
	private record Target(
			UUID course,
			UUID lesson,
			UUID part,
			UUID item) {

		String itemPath() {
			return itemUrl(course, lesson, part, item);
		}
	}

	/** The responses of two requests sent in order behind a held lock, and those not seen waiting for it. */
	private record Raced(
			Response first,
			Response second,
			List<String> notWaiting) {
	}

	/** A stored answer: its result, the version of the item it answered and the payload of its snapshot. */
	private record Stored(
			String result,
			long itemVersion,
			JsonNode snapshotPayload) {
	}

	private Target target(UUID teacher, int number) {
		UUID course = createCourse(teacher, "Course " + number, "en", "en");
		UUID lesson = createLesson(teacher, course, "Geography", 1);
		UUID part = createPart(teacher, lesson, "Cities", 1);
		UUID item = createItem(teacher, part, "test", "Quiz", ChoicePayloads.json(CHECKED), 1, 1);
		return new Target(course, lesson, part, item);
	}

	/**
	 * Sends the first request, waits until the database shows it blocked on the held lock, then does the same with the
	 * second, and ends the held transaction. So the second starts only while the first is already waiting.
	 */
	private Raced race(HeldLock lock, String firstName, Callable<Response> first, String secondName,
			Callable<Response> second) throws Exception {
		List<String> notWaiting = new ArrayList<>();
		ExecutorService pool = Executors.newFixedThreadPool(2);
		try {
			Set<Integer> waiting = new HashSet<>();
			Future<Response> firstRequest = pool.submit(first);
			awaitWaiting(lock, waiting, firstName, firstRequest, notWaiting);
			Future<Response> secondRequest = pool.submit(second);
			awaitWaiting(lock, waiting, secondName, secondRequest, notWaiting);
			lock.release();
			return new Raced(firstRequest.get(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS),
					secondRequest.get(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS), notWaiting);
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

	private HeldLock row(String table, UUID id) throws SQLException {
		return new HeldLock(dataSource, "select id from " + table + " where id = ? for update", id);
	}

	/** Holds the answers table so that no row of it can be inserted or updated, while it can still be read. */
	private HeldLock answersTable() throws SQLException {
		HeldLock lock = new HeldLock(dataSource, "select 1");
		try {
			lock.execute("lock table answers in share row exclusive mode");
		}
		catch (SQLException | RuntimeException e) {
			lock.close();
			throw e;
		}
		return lock;
	}

	private Stored stored(UUID student, UUID item) {
		return jdbc.sql("""
				select result, item_version, cast(item_snapshot -> 'payload' as text) as payload
				from answers where student_id = :student and item_id = :item
				""")
				.param("student", student)
				.param("item", item)
				.query((rs, i) -> new Stored(rs.getString("result"), rs.getLong("item_version"),
						json(rs.getString("payload"))))
				.single();
	}

	private static Executable status(String name, Response response, int status) {
		return () -> assertEquals(status, response.statusCode(), name + ": " + response.asString());
	}

	private static Executable waited(Raced raced) {
		return () -> assertEquals(List.of(), raced.notWaiting());
	}

	private Executable versionTwoWithNoLimit(UUID item) {
		return () -> assertAll(
				() -> assertEquals(2, readItem(item).version()),
				() -> assertNull(storedMaxAttempts(item)));
	}

	@Test
	@DisplayName("[item-test/R5-S12] A submit racing the save that switches the flag on follows the order")
	void aSubmitRacingTheSaveThatSwitchesTheFlagOnFollowsTheOrder() throws Exception {
		// given two checked test items of three options with maxAttempts 2, each with a student's one wrong answer
		UUID teacherId = createTeacher("a@example.com", TEACHER_PASSWORD);
		Target saveFirst = target(teacherId, 1);
		Target submitFirst = target(teacherId, 2);
		UUID anna = assignedStudent(teacherId, saveFirst.course(), "Anna", "anna@example.com");
		assignCourse(submitFirst.course(), anna);
		createAccess(saveFirst.course(), anna, saveFirst.lesson());
		createAccess(submitFirst.course(), anna, submitFirst.lesson());
		setMaxAttempts(saveFirst.item(), 2);
		setMaxAttempts(submitFirst.item(), 2);
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");
		for (Target target : List.of(saveFirst, submitFirst)) {
			submitRaw(student, target.course(), target.lesson(), target.item(), "{\"answer\": [[1]]}")
					.then().statusCode(200);
		}
		Map<String, Object> save = Map.of("version", 1, "payload", UNCHECKED);
		Raced savedThenSubmitted;
		Raced submittedThenSaved;

		// when the save waits first on the held item row, and in the other run the submit first on the held table
		try (HeldLock lock = row("items", saveFirst.item())) {
			savedThenSubmitted = race(lock,
					"the save", () -> teacher.patch(saveFirst.itemPath(), save),
					"the submit", () -> submitRaw(student, saveFirst.course(), saveFirst.lesson(), saveFirst.item(),
							"{\"answer\": [[0]]}"));
		}
		try (HeldLock lock = answersTable()) {
			submittedThenSaved = race(lock,
					"the submit", () -> submitRaw(student, submitFirst.course(), submitFirst.lesson(),
							submitFirst.item(), "{\"answer\": [[0]]}"),
					"the save", () -> teacher.patch(submitFirst.itemPath(), save));
		}

		// then all four requests are 200 and both items end with version 2 and no limit
		Stored afterSave = stored(anna, saveFirst.item());
		Stored beforeSave = stored(anna, submitFirst.item());
		JsonNode entry = okEntries(studentReads(student, submitFirst.course(), submitFirst.lesson()), 1).get(0);
		assertAll(
				waited(savedThenSubmitted),
				waited(submittedThenSaved),
				status("save first, the save", savedThenSubmitted.first(), 200),
				status("save first, the submit", savedThenSubmitted.second(), 200),
				status("submit first, the submit", submittedThenSaved.first(), 200),
				status("submit first, the save", submittedThenSaved.second(), 200),
				versionTwoWithNoLimit(saveFirst.item()),
				versionTwoWithNoLimit(submitFirst.item()),
				// and with the save first the stored answer is unchecked, of version 2, its snapshot unchecked
				() -> assertEquals("unchecked", afterSave.result(), "save first: result"),
				() -> assertEquals(2, afterSave.itemVersion(), "save first: item version"),
				() -> assertEquals(json(ChoicePayloads.json(UNCHECKED)), afterSave.snapshotPayload()),
				// and with the submit first it is checked, of version 1, its snapshot without the flag, item changed
				() -> assertTrue(Set.of("correct", "wrong").contains(beforeSave.result()), beforeSave.result()),
				() -> assertEquals("correct", beforeSave.result(), "submit first: result"),
				() -> assertEquals(1, beforeSave.itemVersion()),
				() -> assertEquals(json(ChoicePayloads.json(CHECKED)), beforeSave.snapshotPayload()),
				() -> assertEquals(beforeSave.result(), entry.get("result").asString()),
				() -> assertTrue(entry.get("itemChanged").asBoolean(), "submit first: itemChanged"));
	}

	@Test
	@DisplayName("[item-test/R5-S13] A limit set racing the save that switches the flag on leaves no limit")
	void aLimitSetRacingTheSaveThatSwitchesTheFlagOnLeavesNoLimit() throws Exception {
		// given two checked test items with no limit
		UUID teacherId = createTeacher("a@example.com", TEACHER_PASSWORD);
		Target putFirst = target(teacherId, 1);
		Target saveFirst = target(teacherId, 2);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient other = teacher.snapshot();
		Map<String, Object> save = Map.of("version", 1, "payload", UNCHECKED);
		String limit = "{\"maxAttempts\": 2}";
		Raced putThenSave;
		Raced saveThenPut;

		// when the PUT and the save wait on the held part row, in each order, and the row is released
		try (HeldLock lock = row("parts", putFirst.part())) {
			putThenSave = race(lock,
					"the PUT", () -> teacher.put(putFirst.itemPath() + "/attempts", limit),
					"the save", () -> other.patch(putFirst.itemPath(), save));
		}
		try (HeldLock lock = row("parts", saveFirst.part())) {
			saveThenPut = race(lock,
					"the save", () -> teacher.patch(saveFirst.itemPath(), save),
					"the PUT", () -> other.put(saveFirst.itemPath() + "/attempts", limit));
		}

		// then with the PUT first both are 200; with the save first it is 200 and the PUT 400 at maxAttempts
		assertAll(
				waited(putThenSave),
				waited(saveThenPut),
				status("PUT first, the PUT", putThenSave.first(), 200),
				status("PUT first, the save", putThenSave.second(), 200),
				status("save first, the save", saveThenPut.first(), 200),
				status("save first, the PUT", saveThenPut.second(), 400),
				() -> assertEquals(List.of(error("maxAttempts", "INVALID_FORMAT")),
						saveThenPut.second().jsonPath().getList("errors")),
				// and both items end unchecked with no limit and version 2
				() -> assertEquals(json(ChoicePayloads.json(UNCHECKED)), storedPayload(putFirst.item())),
				() -> assertEquals(json(ChoicePayloads.json(UNCHECKED)), storedPayload(saveFirst.item())),
				versionTwoWithNoLimit(putFirst.item()),
				versionTwoWithNoLimit(saveFirst.item()));
	}
}
