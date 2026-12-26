package com.teachdash.answers.api;

import static com.teachdash.items.support.ChoicePayloads.option;
import static com.teachdash.items.support.ChoicePayloads.question;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import com.teachdash.answers.support.AnswerReviewApiTest;
import com.teachdash.items.support.ChoicePayloads;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.node.ObjectNode;

/**
 * Design of item-test R5: the verdict and the attempt limit read a stored {@code test} payload. A missing or
 * unconvertible one is a 500 that logs ids only and changes nothing.
 */
class UncheckedTestCorruptPayloadTest extends AnswerReviewApiTest {

	private static final String STORED_TEXT = "секретныйвопрос";

	/**
	 * Valid JSON that cannot become the class of the type: a question is a text. The conversion message quotes that
	 * text, so a 500 that keeps the conversion exception as its cause would log it.
	 */
	private static final String UNCONVERTIBLE = "{\"questions\": [\"" + STORED_TEXT + "\"]}";

	/** A response with what the log got during the request and the row around it. */
	private record Outcome(
			Response response,
			String log,
			String errors,
			Object before,
			Object after) {
	}

	private static Outcome send(Supplier<Object> row, Supplier<Response> request) {
		Object before = row.get();
		// qualified: a base class has a nested LogCapture without errorText
		try (var capture = new com.teachdash.media.support.LogCapture()) {
			Response response = request.get();
			return new Outcome(response, capture.text(), capture.errorText("ApiExceptionHandler"), before, row.get());
		}
	}

	private static Executable failsWithoutTheStoredText(String name, Outcome outcome, UUID... ids) {
		List<Executable> checks = new ArrayList<>();
		checks.add(() -> assertEquals(500, outcome.response().statusCode(),
				name + ": " + outcome.response().asString()));
		checks.add(() -> assertEquals("INTERNAL_ERROR",
				outcome.response().asString().isEmpty() ? null : outcome.response().jsonPath().getString("code"),
				name));
		checks.add(() -> assertFalse(outcome.response().asString().contains(STORED_TEXT), name + ": response"));
		checks.add(() -> assertEquals(outcome.before(), outcome.after(), name + ": the row"));
		checks.add(() -> assertTrue(outcome.errors().contains("java.lang.IllegalStateException"),
				name + ": logged " + outcome.errors()));
		for (UUID id : ids) {
			checks.add(() -> assertTrue(outcome.errors().contains(id.toString()),
					name + ": no " + id + " in " + outcome.errors()));
		}
		checks.add(() -> assertFalse(outcome.errors().contains("Caused by"), name + ": a cause"));
		checks.add(() -> assertFalse(outcome.log().contains(STORED_TEXT), name + ": the stored text is logged"));
		return () -> assertAll(name, checks);
	}

	private String itemRow(UUID item) {
		return jdbc.sql("""
				select concat_ws('|', coalesce(max_attempts::text, '<null>'), version, payload::text, updated_at)
				from items where id = :id
				""")
				.param("id", item)
				.query(String.class)
				.single();
	}

	@Test
	@DisplayName("A verdict on a test answer whose snapshot payload is missing, null or unconvertible is a 500 without it")
	void aVerdictOnACorruptSnapshotPayloadIsA500() {
		// given teacher A with a student's answer to a test item, its snapshot to be damaged
		UUID teacherId = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacherId, "English B1", "en", "en");
		UUID lesson = createLesson(teacherId, course, "Geography", 1);
		UUID part = createPart(teacherId, lesson, "Cities", 1);
		UUID item = createItem(teacherId, part, "test", "Quiz", ChoicePayloads.json(ChoicePayloads.payload(
				question("Capital of France?", option("Paris", true), option("Rome", false)))), 1, 1);
		UUID student = assignedStudent(teacherId, course, "Anna", "anna@example.com");
		createAccess(course, student, lesson);
		createAnswer(student, item, "unchecked", "[[1]]");
		TestClient teacher = loggedInAs("a@example.com");
		String path = verdictPath(course, student, lesson, item);
		String verdict = verdictBody("wrong", submittedAtOf(student, item));

		ObjectNode missing = snapshotCopy(student, item);
		missing.remove("payload");
		ObjectNode nullPayload = snapshotCopy(student, item);
		nullPayload.putNull("payload");
		ObjectNode unconvertible = snapshotCopy(student, item);
		unconvertible.set("payload", json(UNCONVERTIBLE));
		Map<String, ObjectNode> snapshots = new LinkedHashMap<>();
		snapshots.put("no payload", missing);
		snapshots.put("null payload", nullPayload);
		snapshots.put("unconvertible payload", unconvertible);

		// when teacher A sends a verdict and takes it back on each snapshot, the answer holding a verdict each time
		Map<String, Outcome> outcomes = new LinkedHashMap<>();
		snapshots.forEach((name, snapshot) -> {
			storeSnapshot(student, item, snapshot);
			Map<String, Supplier<Response>> requests = new LinkedHashMap<>();
			requests.put("PUT", () -> teacher.put(path, verdict));
			requests.put("DELETE", () -> teacher.delete(path));
			requests.forEach((method, request) -> {
				setVerdict(student, item, "correct", now());
				testClock().advance(Duration.ofMinutes(1));
				outcomes.put(method + " with " + name, send(this::tableState, request));
			});
		});

		// then each is a 500 with no stored text, the row is unchanged and the log names the answer by ids only
		List<Executable> checks = new ArrayList<>();
		outcomes.forEach((name, outcome) -> checks.add(failsWithoutTheStoredText(name, outcome, item, student)));
		assertAll(checks);
	}

	@Test
	@DisplayName("An attempt limit on a test item whose stored payload is unconvertible is a 500 without it")
	void aLimitOnACorruptStoredPayloadIsA500() {
		// given teacher A with a test item whose stored payload cannot be converted
		UUID teacherId = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacherId, "English B1", "en", "en");
		UUID lesson = createLesson(teacherId, course, "Geography", 1);
		UUID part = createPart(teacherId, lesson, "Cities", 1);
		UUID item = createItem(teacherId, part, "test", "Quiz", UNCONVERTIBLE, 1, 1);
		TestClient teacher = loggedInAs("a@example.com");
		String attempts = itemUrl(course, lesson, part, item) + "/attempts";
		Map<String, Supplier<Response>> requests = new LinkedHashMap<>();
		requests.put("PUT", () -> teacher.put(attempts, "{\"maxAttempts\": 3}"));
		requests.put("DELETE", () -> teacher.delete(attempts));

		// when teacher A sets a limit and clears it, the item holding the limit 2 each time
		Map<String, Outcome> outcomes = new LinkedHashMap<>();
		requests.forEach((method, request) -> {
			setMaxAttempts(item, 2);
			testClock().advance(Duration.ofMinutes(1));
			outcomes.put(method, send(() -> itemRow(item), request));
		});

		// then each is a 500 with no stored text, the row is unchanged and the log names the item by id only
		List<Executable> checks = new ArrayList<>();
		outcomes.forEach((name, outcome) -> checks.add(failsWithoutTheStoredText(name, outcome, item)));
		assertAll(checks);
	}
}
