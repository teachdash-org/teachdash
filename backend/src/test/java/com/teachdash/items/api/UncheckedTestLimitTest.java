package com.teachdash.items.api;

import static com.teachdash.items.support.ChoicePayloads.option;
import static com.teachdash.items.support.ChoicePayloads.payload;
import static com.teachdash.items.support.ChoicePayloads.question;
import static com.teachdash.items.support.UncheckedTestPayloads.withUnchecked;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.answers.support.AnswersReadApiTest;
import com.teachdash.items.support.ChoicePayloads;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** item-test R5: the attempt limit of an item that the teacher makes unchecked. */
class UncheckedTestLimitTest extends AnswersReadApiTest {

	private static final List<Map<String, String>> LIMIT_REFUSED = List.of(error("maxAttempts", "INVALID_FORMAT"));

	/** "Capital of France?" with "Paris" marked or not, "Rome" and "Oslo"; a null flag is left out. */
	private static Map<String, Object> capital(boolean parisCorrect, Boolean unchecked) {
		Map<String, Object> payload = payload(
				question("Capital of France?", option("Paris", parisCorrect), option("Rome", false),
						option("Oslo", false)));
		return unchecked == null ? payload : withUnchecked(payload, unchecked);
	}

	private static Response submitSelection(TestClient student, UUID course, UUID lesson, UUID item, String answer) {
		return submitRaw(student, course, lesson, item, "{\"answer\": " + answer + "}");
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
	@DisplayName("[item-test/R5-S11] The save that switches the flag on clears the attempt limit for good")
	void theSaveThatSwitchesTheFlagOnClearsTheAttemptLimitForGood() {
		// given a checked test item with three options and maxAttempts 2, "Anna" with one wrong answer and "Борис" with
		// a correct one
		UUID teacherId = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacherId, "English B1", "en", "en");
		UUID lesson = createLesson(teacherId, course, "Geography", 1);
		UUID part = createPart(teacherId, lesson, "Cities", 1);
		UUID item = createItem(teacherId, part, "test", "Quiz", ChoicePayloads.json(capital(true, null)), 1, 1);
		setMaxAttempts(item, 2);
		UUID anna = assignedStudent(teacherId, course, "Anna", "anna@example.com");
		UUID boris = assignedStudent(teacherId, course, "Борис", "boris@example.com");
		createAccess(course, anna, lesson);
		createAccess(course, boris, lesson);
		TestClient annaClient = loggedInAs("anna@example.com");
		TestClient borisClient = loggedInAs("boris@example.com");
		submitSelection(annaClient, course, lesson, item, "[[1]]").then().statusCode(200);
		submitSelection(borisClient, course, lesson, item, "[[0]]").then().statusCode(200);
		JsonNode hidden = okEntries(studentReads(annaClient, course, lesson), 1).get(0);
		assertEquals(json("null"), hidden.get("marks"), "Anna's marks are hidden while attempts are left");
		assertEquals(json("null"), hidden.get("acceptedAnswers"));
		TestClient teacher = loggedInAs("a@example.com");
		String itemPath = itemUrl(course, lesson, part, item);
		String attempts = itemPath + "/attempts";

		// when teacher A sends the save with a marked option, then a valid one with version 9, then with version 1
		Response marked = teacher.patch(itemPath, Map.of("version", 1, "payload", capital(true, true)));
		Integer limitAfterMarked = storedMaxAttempts(item);
		Response stale = teacher.patch(itemPath, Map.of("version", 9, "payload", capital(false, true)));
		Integer limitAfterStale = storedMaxAttempts(item);
		Response saved = teacher.patch(itemPath, Map.of("version", 1, "payload", capital(false, true)));

		// then 400, 409 VERSION_CONFLICT (the limit stays 2) and 200 with version 2 and no limit
		assertEquals(400, marked.statusCode(), marked.asString());
		assertEquals(2, limitAfterMarked);
		assertEquals(409, stale.statusCode(), stale.asString());
		assertEquals("VERSION_CONFLICT", stale.jsonPath().getString("code"));
		assertEquals(2, limitAfterStale);
		assertEquals(200, saved.statusCode(), saved.asString());
		assertEquals(2, saved.jsonPath().getInt("version"));
		assertNull(saved.jsonPath().get("maxAttempts"), saved.asString());
		assertNull(storedMaxAttempts(item));

		// and Anna's old entry now shows its marks and accepted answers, and Борис submits again
		JsonNode shown = okEntries(studentReads(annaClient, course, lesson), 1).get(0);
		assertEquals(json("[\"wrong\"]"), shown.get("marks"));
		assertEquals(json("[[\"Paris\"]]"), shown.get("acceptedAnswers"));
		Response again = submitSelection(borisClient, course, lesson, item, "[[0]]");
		assertEquals(200, again.statusCode(), again.asString());
		assertEquals("unchecked", again.jsonPath().getString("result"));

		// and PUT attempts 3 is refused, DELETE is 200 and changes nothing
		Response put = teacher.put(attempts, "{\"maxAttempts\": 3}");
		assertEquals(400, put.statusCode(), put.asString());
		assertEquals(LIMIT_REFUSED, put.jsonPath().getList("errors"));
		// later than every save above, so a write by the DELETE would change updated_at
		testClock().advance(Duration.ofMinutes(1));
		String before = itemRow(item);
		Response delete = teacher.delete(attempts);
		assertEquals(200, delete.statusCode(), delete.asString());
		assertNull(delete.jsonPath().get("maxAttempts"), delete.asString());
		assertEquals(before, itemRow(item));

		// and switching the flag off does not bring the limit back, and a later limit is kept by a further save
		Response off = teacher.patch(itemPath, Map.of("version", 2, "payload", capital(true, false)));
		assertEquals(200, off.statusCode(), off.asString());
		assertNull(off.jsonPath().get("maxAttempts"), off.asString());
		assertNull(storedMaxAttempts(item));
		Response limited = teacher.put(attempts, "{\"maxAttempts\": 3}");
		assertEquals(200, limited.statusCode(), limited.asString());
		Response further = teacher.patch(itemPath,
				Map.of("version", limited.jsonPath().getInt("version"), "payload", capital(true, null)));
		assertAll(
				() -> assertEquals(200, further.statusCode(), further.asString()),
				() -> assertEquals(3, further.jsonPath().<Integer>get("maxAttempts")),
				() -> assertEquals(3, storedMaxAttempts(item)));
	}
}
