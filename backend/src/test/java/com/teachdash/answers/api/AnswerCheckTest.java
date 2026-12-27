package com.teachdash.answers.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import com.teachdash.answers.support.AnswerCheckApiTest;
import com.teachdash.items.support.ChoicePayloads;
import com.teachdash.items.support.FreeTextPayloads;
import com.teachdash.items.support.SortPayloads;
import com.teachdash.items.support.UncheckedTestPayloads;
import com.teachdash.live.support.SseStream;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** answers R30: what a check gives, and that it stores and announces nothing. */
class AnswerCheckTest extends AnswerCheckApiTest {

	private static final String TEACHER = "a@example.com";

	private static final String STUDENT = "anna@example.com";

	/** Every row of the table as the database gives it, all columns. */
	private List<String> rowsOf(String table) {
		return jdbc.sql("select row_to_json(t)::text from " + table + " t order by 1").query(String.class).list();
	}

	@Test
	@DisplayName("[answers/R30-S1] A right answer gives the result, the marks, the accepted answers and the units")
	void aRightAnswerGivesTheResultTheMarksTheAcceptedAnswersAndTheUnits() {
		// given a logged-in teacher A with "English B1" (en, en), "Greetings" holding the gap-fill item "Cats"
		Open open = openGapFill("Anna Smith", STUDENT, gap("cat", "kitty"), gap("mat", "rug"));
		TestClient teacher = loggedInAs(TEACHER);

		// when teacher A checks ["kitty", "rug"]
		Response response = check(teacher, open, open.item(), "[\"kitty\", \"rug\"]");

		// then 200 with Cache-Control exactly no-store and exactly the four properties and the two units
		assertAll(
				() -> assertEquals(200, response.statusCode(), response.asString()),
				() -> assertEquals(List.of("no-store"), response.getHeaders().getValues("Cache-Control")),
				() -> assertChecked("""
						{"result": "correct", "marks": ["correct", "correct"],
						 "acceptedAnswers": [["cat", "kitty"], ["mat", "rug"]],
						 "units": [
						  {"key": "0", "mark": "correct", "attemptsMax": null, "acceptedAnswers": ["cat", "kitty"]},
						  {"key": "1", "mark": "correct", "attemptsMax": null, "acceptedAnswers": ["mat", "rug"]}]}
						""", response));
	}

	@Test
	@DisplayName("[answers/R30-S2] A wrong and partly empty answer marks the empty unit null in units and wrong in marks")
	void aWrongAndPartlyEmptyAnswerMarksTheEmptyUnitNullInUnitsAndWrongInMarks() {
		// given teacher A with "Литература 9 класс" (ru) holding "Звери" with three gaps and maxAttempts 5
		UUID teacherId = createTeacher(TEACHER, TEACHER_PASSWORD);
		Open open = openGapFillFor(teacherId, "Литература 9 класс", "ru", null, "Анна Иванова", STUDENT, "Звери",
				gap("кот"), gap("пёс"), gap("дом"));
		setMaxAttempts(open.item(), 5);
		TestClient teacher = loggedInAs(TEACHER);

		// when teacher A checks ["кот", "кит", ""]
		Response response = check(teacher, open, open.item(), "[\"кот\", \"кит\", \"\"]");

		// then 200 wrong, the empty unit null in units and wrong in marks
		assertChecked("""
				{"result": "wrong", "marks": ["correct", "wrong", "wrong"],
				 "acceptedAnswers": [["кот"], ["пёс"], ["дом"]],
				 "units": [
				  {"key": "0", "mark": "correct", "attemptsMax": 5, "acceptedAnswers": ["кот"]},
				  {"key": "1", "mark": "wrong", "attemptsMax": 5, "acceptedAnswers": ["пёс"]},
				  {"key": "2", "mark": null, "attemptsMax": 5, "acceptedAnswers": ["дом"]}]}
				""", response);
	}

	@Test
	@DisplayName("[answers/R30-S3] An all-empty answer has no result but lists its units")
	void anAllEmptyAnswerHasNoResultButListsItsUnits() {
		// given teacher A with a course (en, en) holding a gap-fill item and a sort item
		Open open = openGapFill("Anna Smith", STUDENT, gap("cat"), gap("mat"));
		UUID sort = createItem(open.teacher(), open.part(), "sort", "Sort", SortPayloads.json(SortPayloads.payload(
				SortPayloads.column("Animals", "cat", "dog"), SortPayloads.column("Things", "table"))), 2, 1);
		TestClient teacher = loggedInAs(TEACHER);

		// when teacher A checks ["", "  "] on the gap-fill item and [[], []] on the sort item
		Response gapResponse = check(teacher, open, open.item(), "[\"\", \"  \"]");
		Response sortResponse = check(teacher, open, sort, "[[], []]");

		// then both are 200 with result null and their units with mark null
		assertAll(
				() -> assertChecked("""
						{"result": null, "marks": ["wrong", "wrong"], "acceptedAnswers": [["cat"], ["mat"]],
						 "units": [
						  {"key": "0", "mark": null, "attemptsMax": null, "acceptedAnswers": ["cat"]},
						  {"key": "1", "mark": null, "attemptsMax": null, "acceptedAnswers": ["mat"]}]}
						""", gapResponse),
				() -> {
					assertEquals(200, sortResponse.statusCode(), sortResponse.asString());
					JsonNode body = tree(sortResponse);
					assertEquals(Set.of("result", "marks", "acceptedAnswers", "units"), names(body));
					assertEquals(json("null"), body.get("result"));
					assertEquals(json("[]"), body.get("marks"));
					assertEquals(json("[]"), body.get("acceptedAnswers"));
					assertEquals(3, body.get("units").size());
					Set<JsonNode> units = new HashSet<>();
					body.get("units").forEach(units::add);
					assertEquals(Set.of(
							json("{\"key\":\"cat\",\"mark\":null,\"attemptsMax\":null,\"acceptedAnswers\":[\"Animals\"]}"),
							json("{\"key\":\"dog\",\"mark\":null,\"attemptsMax\":null,\"acceptedAnswers\":[\"Animals\"]}"),
							json("{\"key\":\"table\",\"mark\":null,\"attemptsMax\":null,\"acceptedAnswers\":[\"Things\"]}")),
							units);
				});
	}

	@Test
	@DisplayName("[answers/R30-S5] Checks are never refused or counted, whatever the limit and the homework say")
	void checksAreNeverRefusedOrCountedWhateverTheLimitAndTheHomeworkSay() {
		// given a gap-fill item with maxAttempts 1 in an "on review" homework, the attempt used up by a wrong answer
		Open open = openGapFill("Anna Smith", STUDENT, gap("cat"));
		setMaxAttempts(open.item(), 1);
		usedUnit(open.student(), open.item(), 1);
		createHomework(open.teacher(), open.course(), open.student(), null, null, null, "on review",
				Instant.now(clock), open.item());
		TestClient teacher = loggedInAs(TEACHER);
		List<String> rows = wholeAnswerRows();

		// when teacher A checks four answers one after another
		List<Response> responses = new ArrayList<>();
		for (String word : List.of("dog", "cow", "hen", "cat")) {
			responses.add(check(teacher, open, open.item(), "[\"" + word + "\"]"));
		}

		// then all are 200 with the results, the limit and the accepted answers, and the row is unchanged
		List<String> results = List.of("wrong", "wrong", "wrong", "correct");
		List<Executable> checks = new ArrayList<>();
		for (int i = 0; i < responses.size(); i++) {
			Response response = responses.get(i);
			String result = results.get(i);
			checks.add(() -> assertChecked("""
					{"result": "%1$s", "marks": ["%1$s"], "acceptedAnswers": [["cat"]],
					 "units": [{"key": "0", "mark": "%1$s", "attemptsMax": 1, "acceptedAnswers": ["cat"]}]}
					""".formatted(result), response));
		}
		checks.add(() -> assertEquals(rows, wholeAnswerRows()));
		assertAll(checks);
	}

	@Test
	@DisplayName("[answers/R30-S6] An item that is not checked automatically gives unchecked and three nulls")
	void anItemThatIsNotCheckedAutomaticallyGivesUncheckedAndThreeNulls() {
		// given teacher A with a free-text item and an unchecked test item with one question
		Open open = openItem("free-text", "About", FreeTextPayloads.json(FreeTextPayloads.payload("Напишите о себе")));
		UUID test = createItem(open.teacher(), open.part(), "test", "Free day", ChoicePayloads.json(
				UncheckedTestPayloads.unchecked(UncheckedTestPayloads.freeDayRussian())), 2, 1);
		TestClient teacher = loggedInAs(TEACHER);

		// when teacher A checks a text, [null] on the test and then a blank text
		Response text = check(teacher, open, open.item(), "\"Меня зовут Анна\"");
		Response selected = check(teacher, open, test, "[null]");
		Response blank = check(teacher, open, open.item(), "\"  \"");

		// then the first two are unchecked with three nulls and the third is REQUIRED
		String unchecked = """
				{"result": "unchecked", "marks": null, "acceptedAnswers": null, "units": null}
				""";
		assertAll(
				() -> assertChecked(unchecked, text),
				() -> assertChecked(unchecked, selected),
				() -> assertErrors(blank, errors("answer", "REQUIRED")));
	}

	@Test
	@DisplayName("[answers/R30-S10] Teacher-only, hidden, closed and unassigned do not stop the check")
	void teacherOnlyHiddenClosedAndUnassignedDoNotStopTheCheck() {
		// given "English B1" with no student and a closed lesson with a teacher-only, a hidden and a plain item
		UUID teacherId = createTeacher(TEACHER, TEACHER_PASSWORD);
		UUID course = createCourse(teacherId, "English B1", "en", "en");
		UUID lesson = createLesson(teacherId, course, "Greetings", 1);
		UUID part = createPart(teacherId, lesson, "Hello", 1);
		UUID hidden = createPart(teacherId, lesson, "Hidden", 2);
		UUID teacherOnly = createGapFillItem(teacherId, part, "Teacher only", 1, 1, gap("cat"));
		UUID plain = createGapFillItem(teacherId, part, "Plain", 2, 1, gap("cat"));
		UUID inHidden = createGapFillItem(teacherId, hidden, "In hidden", 1, 1, gap("cat"));
		hideItem(teacherOnly);
		hidePart(hidden);
		TestClient teacher = loggedInAs(TEACHER);

		// when teacher A checks ["cat"] on each of the three
		List<Response> responses = new ArrayList<>();
		for (UUID item : List.of(teacherOnly, inHidden, plain)) {
			responses.add(checkRaw(teacher, course, lesson, item, body("[\"cat\"]")));
		}

		// then all three are 200 correct
		List<Executable> checks = new ArrayList<>();
		for (Response response : responses) {
			checks.add(() -> {
				assertEquals(200, response.statusCode(), response.asString());
				assertEquals("correct", response.jsonPath().getString("result"));
			});
		}
		assertAll(checks);
	}

	@Test
	@DisplayName("[answers/R30-S11] A check stores and announces nothing")
	void aCheckStoresAndAnnouncesNothing() {
		// given an answered and commented item, an unanswered item and a waiting free-text answer in a new homework
		UUID teacherId = createTeacher(TEACHER, TEACHER_PASSWORD);
		Open open = openGapFillFor(teacherId, "Русский язык", "ru", null, "Анна Иванова", STUDENT, "Кот",
				gap("кот"));
		UUID second = createGapFillItem(teacherId, open.part(), "Второй", 2, 1, gap("кот"));
		UUID text = createItem(teacherId, open.part(), "free-text",
				FreeTextPayloads.json(FreeTextPayloads.payload("О себе")), 3, "О себе");
		createAnswer(open.student(), open.item(), "wrong", "[\"пёс\"]");
		setAttempts(open.student(), open.item(), 1);
		createAnswer(open.student(), text, "unchecked", "\"Меня зовут Анна\"");
		Instant now = Instant.now(clock);
		jdbc.sql("""
				update answers set comment_text = 'Ещё раз', commented_at = :now
				where student_id = :student and item_id = :item
				""")
				.param("now", Timestamp.from(now))
				.param("student", open.student())
				.param("item", open.item())
				.update();
		storePrevious(open.student(), open.item(), "wrong", now, "Подумай", now, now);
		createHomework(teacherId, open.course(), open.student(), open.item(), second, text);
		UUID session = UUID.randomUUID();
		jdbc.sql("""
				insert into live_sessions (id, teacher_id, course_id, lesson_id, started_at)
				values (:id, :teacher, :course, :lesson, :now)
				""")
				.param("id", session)
				.param("teacher", teacherId)
				.param("course", open.course())
				.param("lesson", open.lesson())
				.param("now", Timestamp.from(now))
				.update();
		jdbc.sql("""
				insert into live_session_participants (session_id, course_id, student_id, lesson_id)
				values (:session, :course, :student, :lesson)
				""")
				.param("session", session)
				.param("course", open.course())
				.param("student", open.student())
				.param("lesson", open.lesson())
				.update();
		TestClient teacher = loggedInAs(TEACHER);
		TestClient anna = loggedInAs(STUDENT);
		String sessionPath = "/api/teacher/live-sessions/" + session;
		List<String> reads = List.of(
				teacherAnswersPath(open.course(), open.student(), open.lesson()),
				"/api/teacher/courses/" + open.course() + "/students/" + open.student() + "/progress",
				"/api/teacher/courses/" + open.course() + "/students/" + open.student() + "/answers/unchecked");

		try (SseStream teacherStream = SseStream.open(port, sessionPath + "/events", teacher.cookie("SESSION"),
				Map.of());
				SseStream annaStream = SseStream.open(port, "/api/student/live-session/events",
						anna.cookie("SESSION"), Map.of())) {
			teacherStream.awaitEvent("state");
			annaStream.awaitEvent("state");
			List<String> answers = wholeAnswerRows();
			List<String> homework = rowsOf("homework");
			List<String> homeworkItems = rowsOf("homework_items");
			List<String> notifications = rowsOf("notifications");
			List<JsonNode> before = reads.stream().map(path -> ok(teacher.get(path))).toList();

			// when teacher A checks the right answer on both gap-fill items and a text on the free-text item
			List<Response> responses = List.of(
					check(teacher, open, open.item(), "[\"кот\"]"),
					check(teacher, open, second, "[\"кот\"]"),
					check(teacher, open, text, "\"Мой дом\""));
			List<JsonNode> after = reads.stream().map(path -> ok(teacher.get(path))).toList();
			// the control: ending the session sends one event to each stream, after any event of the checks
			teacher.post(sessionPath + "/end").then().statusCode(204);

			// then all are 200, nothing stored or read changes and the next event of each stream is the control
			assertAll(
					() -> assertEquals(200, responses.get(0).statusCode(), responses.get(0).asString()),
					() -> assertEquals(200, responses.get(1).statusCode(), responses.get(1).asString()),
					() -> assertEquals(200, responses.get(2).statusCode(), responses.get(2).asString()),
					() -> assertEquals(answers, wholeAnswerRows()),
					() -> assertEquals(homework, rowsOf("homework")),
					() -> assertEquals(homeworkItems, rowsOf("homework_items")),
					() -> assertEquals(notifications, rowsOf("notifications")),
					() -> assertEquals(before, after),
					() -> teacherStream.awaitEvent("ended"),
					() -> annaStream.awaitEvent("ended"));
		}
	}

	@Test
	@DisplayName("[answers/R30-S15] The current item and the course languages decide")
	void theCurrentItemAndTheCourseLanguagesDecide() {
		// given an item read and then edited to "dog", and items "ёлка" in a Russian and in an English course
		Open open = openGapFill("Anna Smith", STUDENT, gap("cat"));
		TestClient teacher = loggedInAs(TEACHER);
		teacher.get("/api/teacher/courses/" + open.course() + "/lessons/" + open.lesson() + "/parts/" + open.part()
				+ "/items").then().statusCode(200);
		editGapFill(teacher, open, 1, gap("dog")).then().statusCode(200);
		Open russian = openGapFillFor(open.teacher(), "Русский язык", "ru", null, "Борис", "boris@example.com",
				"Ёлка", gap("ёлка"));
		Open english = openGapFillFor(open.teacher(), "English B2", "en", "en", "Carl", "carl@example.com",
				"Ёлка", gap("ёлка"));

		// when teacher A checks ["dog"] and ["cat"] on the edited item and ["Елка"] on both others
		Response dog = check(teacher, open, open.item(), "[\"dog\"]");
		Response cat = check(teacher, open, open.item(), "[\"cat\"]");
		Response inRussian = check(teacher, russian, russian.item(), "[\"Елка\"]");
		Response inEnglish = check(teacher, english, english.item(), "[\"Елка\"]");

		// then all are 200 by the current item and the course languages
		assertAll(
				() -> assertResultAndAccepted(dog, "correct", "[[\"dog\"]]"),
				() -> assertResultAndAccepted(cat, "wrong", "[[\"dog\"]]"),
				() -> assertResultAndAccepted(inRussian, "correct", "[[\"ёлка\"]]"),
				() -> assertResultAndAccepted(inEnglish, "wrong", "[[\"ёлка\"]]"));
	}

	private static void assertResultAndAccepted(Response response, String result, String acceptedAnswers) {
		assertEquals(200, response.statusCode(), response.asString());
		assertResult(tree(response), result);
		assertEquals(json(acceptedAnswers), tree(response).get("acceptedAnswers"), response.asString());
	}
}
