package com.teachdash.answers.api;

import static com.teachdash.items.support.ChoicePayloads.option;
import static com.teachdash.items.support.ChoicePayloads.payload;
import static com.teachdash.items.support.ChoicePayloads.question;
import static com.teachdash.items.support.UncheckedTestPayloads.freeDayEnglish;
import static com.teachdash.items.support.UncheckedTestPayloads.freeDayRussian;
import static com.teachdash.items.support.UncheckedTestPayloads.unchecked;
import static com.teachdash.items.support.UncheckedTestPayloads.withUnchecked;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.items.support.ChoicePayloads;
import com.teachdash.answers.support.AnswerReviewApiTest;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** item-test R5 and answers R10: the answers of an unchecked test item. */
class UncheckedTestAnswerTest extends AnswerReviewApiTest {

	/** Teacher A with a student who has a lesson open holding one test item with the given payload. */
	private Open openTest(String instruction, String target, Map<String, Object> payload) {
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "ru".equals(instruction) ? "Русский язык" : "English B1", instruction,
				target);
		UUID student = assignedStudent(teacher, course, "Anna Smith", "anna@example.com");
		return openIn(teacher, course, student, payload);
	}

	/** A lesson of the course, open for the student, with one test item titled "Quiz". */
	private Open openIn(UUID teacher, UUID course, UUID student, Map<String, Object> payload) {
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		UUID part = createPart(teacher, lesson, "Hello", 1);
		UUID item = createItem(teacher, part, "test", "Quiz", ChoicePayloads.json(payload), 1, 1);
		createAccess(course, student, lesson);
		return new Open(teacher, course, lesson, part, item, student);
	}

	private static Response submitSelection(TestClient student, Open open, String answer) {
		return submitRaw(student, open.course(), open.lesson(), open.item(), "{\"answer\": " + answer + "}");
	}

	private static void assertResult(Response response, Open open, String result, Completion expected) {
		assertAll(
				() -> assertEquals(200, response.statusCode(), response.asString()),
				() -> assertEquals(SUBMIT_PROPERTIES, response.jsonPath().getMap("$").keySet()),
				() -> assertEquals(open.item().toString(), response.jsonPath().getString("itemId")),
				() -> assertEquals(result, response.jsonPath().getString("result")),
				() -> assertCompleteAndUnits(tree(response), expected));
	}

	private static Response edit(TestClient teacher, Open open, Map<String, Object> payload) {
		return teacher.patch(itemUrl(open.course(), open.lesson(), open.part(), open.item()),
				Map.of("version", 1, "payload", payload));
	}

	private static Response verdict(TestClient teacher, Open open, String result, Object submittedAt) {
		return teacher.put(verdictPath(open.course(), open.student(), open.lesson(), open.item()),
				verdictBody(result, submittedAt));
	}

	private static Response takeBack(TestClient teacher, Open open) {
		return teacher.delete(verdictPath(open.course(), open.student(), open.lesson(), open.item()));
	}

	private static Response waiting(TestClient teacher, Open open) {
		return teacher.get("/api/teacher/courses/" + open.course() + "/students/" + open.student()
				+ "/answers/unchecked");
	}

	private static Response studentAnswers(TestClient student, Open open) {
		return studentReads(student, open.course(), open.lesson());
	}

	private static Response teacherAnswers(TestClient teacher, Open open) {
		return teacherReads(teacher, open.course(), open.student(), open.lesson());
	}

	/** The one entry of an answers read. */
	private static JsonNode only(Response response) {
		return okEntries(response, 1).get(0);
	}

	/** The result, marks, accepted answers and itemChanged of an entry; a JSON text "null" means a JSON null. */
	private static void assertChecking(
			String name,
			JsonNode entry,
			String result,
			String marks,
			String acceptedAnswers,
			boolean itemChanged) {
		assertAll(name,
				() -> assertEquals(result, entry.get("result").asString()),
				() -> assertEquals(json(marks), entry.get("marks")),
				() -> assertEquals(json(acceptedAnswers), entry.get("acceptedAnswers")),
				() -> assertEquals(itemChanged, entry.get("itemChanged").asBoolean()));
	}

	private static List<Object> questionsOf(JsonNode content) {
		List<Object> questions = new ArrayList<>();
		content.get("questions").forEach(questions::add);
		return questions;
	}

	private static void assertLessonItem(String name, JsonNode item, String hint) {
		JsonNode content = item.get("content");
		assertAll(name,
				() -> assertEquals(hint, item.path("hint").asString("")),
				() -> assertEquals(1, questionsOf(content).size(), content.toString()),
				() -> assertTrue(content.path("unchecked").isBoolean() && content.path("unchecked").asBoolean(),
						content.toString()),
				() -> assertEquals(null, content.findValue("correct")));
	}

	@Test
	@DisplayName("[item-test/R5-S6] A submit is `unchecked` with no marks, and the hint works as before, in English and Russian")
	void aSubmitIsUncheckedWithNoMarksAndTheHintWorksAsBefore() {
		// given a student assigned to an English and a Russian course of teacher A with a lesson open in each
		Open english = openTest("en", "en", unchecked(freeDayEnglish()));
		UUID russianCourse = createCourse(english.teacher(), "Русский язык", "ru", null);
		assignCourse(russianCourse, english.student());
		Open russian = openIn(english.teacher(), russianCourse, english.student(), unchecked(freeDayRussian()));
		setHint(english.item(), "Think about last Sunday.");
		setHint(russian.item(), "Вспомните прошлое воскресенье.");
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");

		// when the student reads each lesson, submits to each item and reads, and teacher A reads the answers
		List<Response> lessons = new ArrayList<>();
		List<Response> submits = new ArrayList<>();
		List<Response> studentReads = new ArrayList<>();
		List<Response> teacherReads = new ArrayList<>();
		for (Open open : List.of(english, russian)) {
			lessons.add(read(student, open.course(), open.lesson()));
			submits.add(submitSelection(student, open, "[[0, 2, 4]]"));
			studentReads.add(studentAnswers(student, open));
			teacherReads.add(teacherAnswers(teacher, open));
		}

		// then the lessons show the hint and the unchecked content, the submits are unchecked, the reads hold no marks
		assertAll(
				() -> assertLessonItem("english lesson", tree(lessons.get(0)).get("parts").get(0).get("items").get(0),
						"Think about last Sunday."),
				() -> assertLessonItem("russian lesson", tree(lessons.get(1)).get("parts").get(0).get("items").get(0),
						"Вспомните прошлое воскресенье."),
				() -> assertResult(submits.get(0), english, "unchecked", NOT_CHECKED),
				() -> assertResult(submits.get(1), russian, "unchecked", NOT_CHECKED),
				() -> assertReads("english", studentReads.get(0), teacherReads.get(0), freeDayEnglish()),
				() -> assertReads("russian", studentReads.get(1), teacherReads.get(1), freeDayRussian()));
	}

	private static void assertReads(String name, Response studentRead, Response teacherRead,
			Map<String, Object> freeDay) {
		JsonNode own = only(studentRead);
		JsonNode seen = only(teacherRead);
		assertAll(name,
				() -> assertChecking("student", own, "unchecked", "null", "null", false),
				() -> assertEquals(json("[[0, 2, 4]]"), own.get("answer")),
				() -> assertChecking("teacher", seen, "unchecked", "null", "null", false),
				() -> assertEquals(json("[[0, 2, 4]]"), seen.get("answer")),
				() -> assertEquals(json(ChoicePayloads.json(unchecked(freeDay))), seen.get("item").get("payload")));
	}

	/** What teacher and student saw after one step: the waiting list and the student's answers. */
	private record Seen(
			Response list,
			Response answers) {
	}

	private static Seen seen(TestClient teacher, TestClient student, Open open) {
		return new Seen(waiting(teacher, open), studentAnswers(student, open));
	}

	private static void assertSeen(String name, Seen seen, Open open, boolean listed, String result, String comment) {
		JsonNode list = tree(seen.list());
		JsonNode entry = only(seen.answers());
		assertAll(name,
				() -> assertEquals(200, seen.list().statusCode(), seen.list().asString()),
				() -> assertEquals(listed ? 1 : 0, list.size(), list.toString()),
				() -> {
					if (listed) {
						assertEquals(open.item().toString(), list.path(0).path("itemId").asString(""));
						assertEquals("test", list.path(0).path("itemType").asString(""));
					}
				},
				() -> assertEquals(result, entry.get("result").asString()),
				() -> assertEquals(json("null"), entry.get("marks")),
				() -> assertEquals(json("null"), entry.get("acceptedAnswers")),
				() -> assertEquals(comment, entry.get("comment").isNull() ? null : entry.get("comment").asString()));
	}

	@Test
	@DisplayName("[item-test/R5-S8] The teacher checks an unchecked answer: verdict, take back and comment")
	void theTeacherChecksAnUncheckedAnswer() {
		// given teacher A and a student with a submitted answer to an unchecked Russian test item
		Open open = openTest("ru", null, unchecked(freeDayRussian()));
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");
		submitSelection(student, open, "[[0, 2]]").then().statusCode(200);
		String submittedAt = submittedAtOf(open.student(), open.item());

		// when teacher A reads the list, sets correct, then wrong, takes it back and adds a comment, reading after each
		Seen before = seen(teacher, student, open);
		Response correct = verdict(teacher, open, "correct", submittedAt);
		Seen afterCorrect = seen(teacher, student, open);
		Response wrong = verdict(teacher, open, "wrong", submittedAt);
		Seen afterWrong = seen(teacher, student, open);
		Response back = takeBack(teacher, open);
		Seen afterBack = seen(teacher, student, open);
		Response comment = put(teacher, open.course(), open.student(), open.lesson(), open.item(),
				body("Хороший ответ", submittedAt));
		Seen afterComment = seen(teacher, student, open);

		// then the list holds the answer except under a verdict, every write is 204 and the student reads each result
		assertAll(
				() -> assertSeen("before", before, open, true, "unchecked", null),
				() -> assertNoContent(correct),
				() -> assertSeen("correct", afterCorrect, open, false, "correct", null),
				() -> assertNoContent(wrong),
				() -> assertSeen("wrong", afterWrong, open, false, "wrong", null),
				() -> assertNoContent(back),
				() -> assertSeen("taken back", afterBack, open, true, "unchecked", null),
				() -> assertNoContent(comment),
				() -> assertSeen("comment", afterComment, open, true, "unchecked", "Хороший ответ"));
	}

	@Test
	@DisplayName("[item-test/R5-S9] Switching the flag on keeps old checked results, and a resubmit is `unchecked`")
	void switchingTheFlagOnKeepsOldCheckedResults() {
		// given a checked test item "Capital of France?" answered [[1]] by a student, which is wrong
		Open open = openTest("en", "en",
				payload(question("Capital of France?", option("Paris", true), option("Rome", false))));
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");
		submitSelection(student, open, "[[1]]").then().statusCode(200);
		String firstSubmittedAt = submittedAtOf(open.student(), open.item());

		// when teacher A makes it unchecked, both read, the verdict requests and the list follow
		Response edit = edit(teacher, open, unchecked(
				payload(question("Capital of France?", option("Paris", false), option("Rome", false)))));
		Response studentOld = studentAnswers(student, open);
		Response teacherOld = teacherAnswers(teacher, open);
		Response oldPut = verdict(teacher, open, "correct", firstSubmittedAt);
		Response oldDelete = takeBack(teacher, open);
		Response list = waiting(teacher, open);
		// and the student submits [[1]] again and teacher A sets correct
		testClock().advance(Duration.ofMinutes(1));
		Response resubmit = submitSelection(student, open, "[[1]]");
		Response studentNew = studentAnswers(student, open);
		Response newPut = verdict(teacher, open, "correct", submittedAtOf(open.student(), open.item()));

		// then the old entry keeps its result, marks and accepted answers with itemChanged, the verdicts are refused
		assertEquals(200, edit.statusCode(), edit.asString());
		assertAll(
				() -> assertChecking("student, old", only(studentOld), "wrong", "[\"wrong\"]", "[[\"Paris\"]]", true),
				() -> assertChecking("teacher, old", only(teacherOld), "wrong", "[\"wrong\"]", "[[\"Paris\"]]", true),
				() -> assertConflict(oldPut, "ANSWER_AUTO_CHECKED"),
				() -> assertConflict(oldDelete, "ANSWER_AUTO_CHECKED"),
				() -> assertEquals(0, okEntries(list, 0).size()),
				// and the resubmit is unchecked with null marks and itemChanged false, and the verdict is 204
				() -> assertResult(resubmit, open, "unchecked", NOT_CHECKED),
				() -> assertEquals(json("null"), only(studentNew).get("marks")),
				() -> assertFalse(only(studentNew).get("itemChanged").asBoolean()),
				() -> assertNoContent(newPut));
	}

	@Test
	@DisplayName("[item-test/R5-S10] Switching the flag off keeps an unchecked answer open for a verdict")
	void switchingTheFlagOffKeepsAnUncheckedAnswerOpenForAVerdict() {
		// given an unchecked test item with the options "да" and "нет", answered [[0]] by a student
		Open open = openTest("ru", null,
				unchecked(payload(question("Вы любите чай?", option("да", false), option("нет", false)))));
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");
		submitSelection(student, open, "[[0]]").then().statusCode(200);
		String firstSubmittedAt = submittedAtOf(open.student(), open.item());

		// when teacher A makes it checked with "да" correct, both read, the list is read and wrong is set
		Response edit = edit(teacher, open, withUnchecked(
				payload(question("Вы любите чай?", option("да", true), option("нет", false))), false));
		Response studentOld = studentAnswers(student, open);
		Response teacherOld = teacherAnswers(teacher, open);
		Response list = waiting(teacher, open);
		Response oldPut = verdict(teacher, open, "wrong", firstSubmittedAt);
		// and the student submits [[0]] again and teacher A sends a verdict
		testClock().advance(Duration.ofMinutes(1));
		Response resubmit = submitSelection(student, open, "[[0]]");
		Response studentNew = studentAnswers(student, open);
		Response newPut = verdict(teacher, open, "wrong", submittedAtOf(open.student(), open.item()));

		// then the old entry is unchecked with null marks and itemChanged, is in the list and takes the verdict
		assertEquals(200, edit.statusCode(), edit.asString());
		assertAll(
				() -> assertChecking("student, old", only(studentOld), "unchecked", "null", "null", true),
				() -> assertChecking("teacher, old", only(teacherOld), "unchecked", "null", "null", true),
				() -> assertEquals(open.item().toString(), okEntries(list, 1).get(0).get("itemId").asString()),
				() -> assertNoContent(oldPut),
				// and the resubmit is correct with marks, and the new verdict is refused
				() -> assertResult(resubmit, open, "correct", completeUnits(1)),
				() -> assertEquals(json("[\"correct\"]"), only(studentNew).get("marks")),
				() -> assertConflict(newPut, "ANSWER_AUTO_CHECKED"));
	}
}
