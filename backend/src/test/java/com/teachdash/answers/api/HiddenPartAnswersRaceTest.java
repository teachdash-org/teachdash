package com.teachdash.answers.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import javax.sql.DataSource;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.beans.factory.annotation.Autowired;

import com.teachdash.answers.support.AnswersReadApiTest;
import com.teachdash.answers.support.HeldRace;
import com.teachdash.answers.support.HeldRace.Held;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** parts R8: hiding a part racing the student's submit and restart, each behind a row held by the test. */
class HiddenPartAnswersRaceTest extends AnswersReadApiTest {

	private static final String LOCK_SESSION = "select 1 from live_sessions where id = ? for update";

	private static final String LOCK_ITEM = "select 1 from items where id = ? for update";

	private static final String LOCK_TEACHER = "select 1 from users where id = ? for update";

	@Autowired
	private DataSource dataSource;

	private static String hiddenPath(UUID course, UUID lesson, UUID part) {
		return "/api/teacher/courses/" + course + "/lessons/" + lesson + "/parts/" + part + "/hidden";
	}

	private static void assertStatus(String run, Response response, int status) {
		assertEquals(status, response.statusCode(), run + ": " + response.asString());
	}

	/** An active session of the fixture's lesson that follows the part. */
	private UUID followingSession(Open open, UUID part) {
		UUID id = UUID.randomUUID();
		Timestamp now = Timestamp.from(Instant.now(clock));
		jdbc.sql("""
				insert into live_sessions (id, teacher_id, course_id, lesson_id, started_at, follow_part_id,
				                           state_updated_at)
				values (:id, :teacher, :course, :lesson, :now, :part, :now)
				""")
				.param("id", id)
				.param("teacher", open.teacher())
				.param("course", open.course())
				.param("lesson", open.lesson())
				.param("part", part)
				.param("now", now)
				.update();
		return id;
	}

	@Test
	@DisplayName("[parts/R8-S17] Hiding racing a submit never stores an answer of a hidden part")
	void hidingRacingASubmitNeverStoresAnAnswerOfAHiddenPart() throws Exception {
		// given answerable gap-fill items of two parts of an open lesson, the first part followed in an active session
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID secondPart = createPart(open.teacher(), open.lesson(), "Second", 2);
		UUID secondItem = createGapFillItem(open.teacher(), secondPart, "Dogs", 1, 1, gap("dog"));
		UUID session = followingSession(open, open.part());
		TestClient teacher = loggedInAs("a@example.com");
		TestClient anna = loggedInAs("anna@example.com");

		// when the hide PUT waits at the held session row, having changed the part, and then the submit is sent
		Held hideFirst = HeldRace.behind(dataSource, jdbc, "hide first", LOCK_SESSION, session,
				() -> teacher.put(hiddenPath(open.course(), open.lesson(), open.part())),
				() -> submit(anna, open.course(), open.lesson(), open.item(), "cat"));
		// and, in the second run, the submit waits at the held item row and then the hide PUT of its part
		Held submitFirst = HeldRace.behind(dataSource, jdbc, "submit first", LOCK_ITEM, secondItem,
				() -> submit(anna, open.course(), open.lesson(), secondItem, "dog"),
				() -> teacher.put(hiddenPath(open.course(), open.lesson(), secondPart)));

		// then in the first run the submit does not answer while the PUT is pending, then 200, 404 and no answer
		assertAll(
				hideFirst::assertQueued,
				() -> assertStatus("hide first, PUT", hideFirst.first(), 200),
				() -> assertStatus("hide first, submit", hideFirst.second(), 404),
				() -> assertNull(readAnswer(open.student(), open.item()), "hide first: an answer is stored"),
				() -> assertTrue(isPartHidden(open.part()), "hide first: not hidden"),
				// and in the second both are 200 and the stored answer stays
				submitFirst::assertQueued,
				() -> assertStatus("submit first, submit", submitFirst.first(), 200),
				() -> assertStatus("submit first, PUT", submitFirst.second(), 200),
				() -> assertNotNull(readAnswer(open.student(), secondItem), "submit first: no answer"),
				() -> assertEquals("correct", readAnswer(open.student(), secondItem).result()),
				() -> assertTrue(isPartHidden(secondPart), "submit first: not hidden"));
	}

	/** An open lesson of the fixture's course with one part holding one answered item. */
	private record Answered(
			UUID lesson,
			UUID part,
			UUID item) {
	}

	private Answered answered(Open open, int position) {
		UUID lesson = createLesson(open.teacher(), open.course(), "Lesson " + position, position);
		createAccess(open.course(), open.student(), lesson);
		UUID part = createPart(open.teacher(), lesson, "Part", 1);
		UUID item = createGapFillItem(open.teacher(), part, "Item " + position, 1, 1, gap("cat"));
		createAnswer(open.student(), item, "correct", "[\"cat\"]");
		return new Answered(lesson, part, item);
	}

	@Test
	@DisplayName("[parts/R8-S18] Hiding racing a restart never deletes an answer of a hidden part")
	void hidingRacingARestartNeverDeletesAnAnswerOfAHiddenPart() throws Exception {
		// given a student with an answer to an item of an open lesson, one lesson for each run
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		TestClient teacher = loggedInAs("a@example.com");
		TestClient anna = loggedInAs("anna@example.com");
		List<Executable> checks = new ArrayList<>();
		int position = 2;

		// when the hide PUT and the restart are sent in both orders behind the held teacher row
		for (String kind : List.of("item", "lesson")) {
			Answered hidden = answered(open, position++);
			Held hideFirst = HeldRace.behind(dataSource, jdbc, kind + " restart, hide first", LOCK_TEACHER,
					open.teacher(),
					() -> teacher.put(hiddenPath(open.course(), hidden.lesson(), hidden.part())),
					() -> anna.delete(restartPath(kind, open.course(), hidden)));
			Answered restarted = answered(open, position++);
			Held restartFirst = HeldRace.behind(dataSource, jdbc, kind + " restart first", LOCK_TEACHER,
					open.teacher(),
					() -> anna.delete(restartPath(kind, open.course(), restarted)),
					() -> teacher.put(hiddenPath(open.course(), restarted.lesson(), restarted.part())));

			// then with the hide first the item restart is 404, the lesson restart is 204 and the answer is stored
			checks.add(hideFirst::assertQueued);
			checks.add(() -> assertStatus(hideFirst.run() + ", PUT", hideFirst.first(), 200));
			checks.add(() -> assertStatus(hideFirst.run() + ", restart", hideFirst.second(),
					kind.equals("item") ? 404 : 204));
			checks.add(() -> assertNotNull(readAnswer(open.student(), hidden.item()),
					hideFirst.run() + ": the answer is gone"));
			checks.add(() -> assertTrue(isPartHidden(hidden.part()), hideFirst.run() + ": not hidden"));
			// and with the restart first it is 204 and removes the answer; the PUT is 200
			checks.add(restartFirst::assertQueued);
			checks.add(() -> assertStatus(restartFirst.run() + ", restart", restartFirst.first(), 204));
			checks.add(() -> assertStatus(restartFirst.run() + ", PUT", restartFirst.second(), 200));
			checks.add(() -> assertNull(readAnswer(open.student(), restarted.item()),
					restartFirst.run() + ": the answer is kept"));
			checks.add(() -> assertTrue(isPartHidden(restarted.part()), restartFirst.run() + ": not hidden"));
		}
		assertAll(checks);
	}

	private static String restartPath(String kind, UUID course, Answered answered) {
		return kind.equals("item")
				? answerPath(course, answered.lesson(), answered.item())
				: studentAnswersPath(course, answered.lesson());
	}
}
