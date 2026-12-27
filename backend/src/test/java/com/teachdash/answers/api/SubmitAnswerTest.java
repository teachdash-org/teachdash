package com.teachdash.answers.api;

import static com.teachdash.support.EchoCheck.assertAbsent;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasKey;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.locks.LockSupport;

import javax.sql.DataSource;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

import com.teachdash.answers.support.AnswersApiTest;
import com.teachdash.support.EchoCheck;
import com.teachdash.support.TestClient;

/** answers R2: the submit endpoint. */
class SubmitAnswerTest extends AnswersApiTest {

	private static final String NUL = String.valueOf((char) 0);

	private static final String LONE_SURROGATE = String.valueOf((char) 0xD800);

	@Autowired
	private DataSource dataSource;

	/** Every response is 404 NOT_FOUND with no errors property and the bodies are equal to each other. */
	private static void assertAllTheSameNotFound(List<Response> responses, String... absent) {
		for (Response response : responses) {
			assertNotFoundResponse(response);
		}
		JsonNode first = bodyOf(responses.get(0));
		for (Response response : responses) {
			assertEquals(first, bodyOf(response));
			assertAbsent(response, absent);
		}
	}

	@Test
	@DisplayName("[answers/R2-S1] A correct submit returns only the item, the result and the time")
	void aCorrectSubmitReturnsOnlyTheItemTheResultAndTheTime() {
		// given a logged-in student "Анна Иванова" assigned to the course "Литература 9 класс" (instruction "ru", no target) of teacher A, with a lesson open for her holding a gap-fill item with the gaps ("кот") and ("сидит", "лежит"), and the injected clock fixed
		Open open = openGapFillFor(createTeacher("a@example.com", TEACHER_PASSWORD), "Литература 9 класс", "ru", null,
				"Анна Иванова", "anna@example.com", "Кот", gap("кот"), gap("сидит", "лежит"));
		TestClient student = loggedInAs("anna@example.com");

		// when "Анна Иванова" submits ["кот", "лежит"] to the item
		Response response = submit(student, open.course(), open.lesson(), open.item(), "кот", "лежит");

		// then the response is 200 with exactly the properties itemId, result, submittedAt, complete and units
		response.then().statusCode(200);
		assertEquals(SUBMIT_PROPERTIES, response.jsonPath().getMap("$").keySet());
		// and itemId is the item, result is "correct", submittedAt equals the fixed clock at millisecond precision
		assertEquals(open.item().toString(), response.jsonPath().getString("itemId"));
		assertEquals("correct", response.jsonPath().getString("result"));
		assertEquals(java.time.Instant.now(clock), timeOf(response));
		// and complete is true and the units give the accepted answers, with no limit
		JsonNode submitted = tree(response);
		assertCompleteAndUnits(submitted, completeUnits(2));
		assertEquals(json("true"), submitted.get("complete"));
		assertEquals(2, submitted.get("units").size());
		assertUnit(submitted, "0", "correct", 1, null, true, List.of("кот"));
		assertUnit(submitted, "1", "correct", 1, null, true, List.of("сидит", "лежит"));
		// and outside them the body contains none of "кот", "сидит", "лежит", answer, snapshot, version or courseId
		EchoCheck.assertAbsent(bodyOutsideUnits(response, "acceptedAnswers"), "кот", "сидит", "лежит", "answer",
				"snapshot", "version", "courseId");
	}

	@Test
	@DisplayName("[answers/R2-S2] A closed, unassigned or unknown lesson, course or item is one 404")
	void aClosedUnassignedOrUnknownLessonCourseOrItemIsOne404() {
		// given a logged-in student assigned to a course of teacher A with a lesson "Greetings" open for them and a lesson "Food" closed for them, each with a gap-fill item
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID foodLesson = createLesson(open.teacher(), open.course(), "Food", 2);
		UUID foodItem = createGapFillItem(open.teacher(), createPart(open.teacher(), foodLesson, "Fruit", 1), "Pears",
				1, 1,
				gap("pear"));
		// and a student "Вера" assigned to no course
		teacherStudent(open.teacher(), "Вера", "vera@example.com");
		// and an item in a course the student is not assigned to
		UUID otherCourse = createCourse(open.teacher(), "Maths", "en", null);
		UUID otherLesson = createLesson(open.teacher(), otherCourse, "Algebra", 1);
		UUID otherItem = createGapFillItem(open.teacher(), createPart(open.teacher(), otherLesson, "Sums", 1), "Sums",
				1, 1,
				gap("four"));
		TestClient anna = loggedInAs("anna@example.com");
		TestClient vera = loggedInAs("vera@example.com");
		UUID unknown = UUID.randomUUID();

		// when the student submits to the item of "Food", to the item of the course they are not assigned to, to an unknown item id, an unknown lesson id and an unknown course id
		List<Response> responses = new ArrayList<>();
		responses.add(submit(anna, open.course(), foodLesson, foodItem, "pear"));
		responses.add(submit(anna, otherCourse, otherLesson, otherItem, "four"));
		responses.add(submit(anna, open.course(), open.lesson(), unknown, "cat"));
		responses.add(submit(anna, open.course(), unknown, open.item(), "cat"));
		responses.add(submit(anna, unknown, open.lesson(), open.item(), "cat"));
		// and to the malformed ids "abc" and "123" in the item, lesson and course places
		for (String malformed : List.of("abc", "123")) {
			responses.add(submit(anna, open.course(), open.lesson(), malformed, "cat"));
			responses.add(submit(anna, open.course(), malformed, open.item(), "cat"));
			responses.add(submit(anna, malformed, open.lesson(), open.item(), "cat"));
		}
		// and "Вера" submits to the item of "Greetings"
		responses.add(submit(vera, open.course(), open.lesson(), open.item(), "cat"));

		// then every response is 404 NOT_FOUND with no errors property and bodies equal to each other, none contains a title
		assertEquals(12, responses.size());
		assertAllTheSameNotFound(responses, "Greetings", "Food", "Cats", "Pears", "Algebra", "Maths");
		// and answers has no row
		assertEquals(0, countAnswers());
	}

	@Test
	@DisplayName("[answers/R2-S3] An item of another lesson and an item that cannot be answered are the same 404")
	void anItemOfAnotherLessonAndAnItemThatCannotBeAnsweredAreTheSame404() {
		// given a logged-in student with the lessons "Greetings" and "Food" open for them, each with a gap-fill item
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID foodLesson = createLesson(open.teacher(), open.course(), "Food", 2);
		UUID foodItem = createGapFillItem(open.teacher(), createPart(open.teacher(), foodLesson, "Fruit", 1), "Pears",
				1, 1,
				gap("pear"));
		createAccess(open.course(), open.student(), foodLesson);
		// and "Greetings" also holding a theory item, an embed item and a link item
		Map<String, String> payloads = allTypePayloads();
		UUID theory = createItem(open.teacher(), open.part(), "theory", payloads.get("theory"), 2, "Rule");
		UUID embed = createItem(open.teacher(), open.part(), "embed", payloads.get("embed"), 3, "Clip");
		UUID link = createItem(open.teacher(), open.part(), "link", payloads.get("link"), 4, "Page");
		TestClient student = loggedInAs("anna@example.com");

		// when the student submits an answer to the gap-fill item of "Food" through the path of "Greetings", and submits ["cat"] to the theory item, the embed item, the link item and an unknown item id of "Greetings"
		List<Response> responses = List.of(
				submit(student, open.course(), open.lesson(), foodItem, "pear"),
				submit(student, open.course(), open.lesson(), theory, "cat"),
				submit(student, open.course(), open.lesson(), embed, "cat"),
				submit(student, open.course(), open.lesson(), link, "cat"),
				submit(student, open.course(), open.lesson(), UUID.randomUUID(), "cat"));

		// then all five responses are 404 NOT_FOUND with no errors property and equal bodies
		assertAllTheSameNotFound(responses);
		// and answers has no row
		assertEquals(0, countAnswers());
	}

	@Test
	@DisplayName("[answers/R2-S4] Another teacher's student, course, lesson and item are not found")
	void anotherTeachersStudentCourseLessonAndItemAreNotFound() {
		// given teacher A with the student "Anna" assigned to the course "English B1" with the lesson "Greetings" open and a gap-fill item
		Open a = openGapFill("Anna", "anna@example.com", gap("cat"));
		// and a second course "English B2" with an open lesson and a gap-fill item
		UUID course2 = createCourse(a.teacher(), "English B2", "en", "en");
		assignCourse(course2, a.student());
		UUID lesson2 = createLesson(a.teacher(), course2, "Food", 1);
		UUID item2 = createGapFillItem(a.teacher(), createPart(a.teacher(), lesson2, "Fruit", 1), "Pears", 1, 1,
				gap("pear"));
		createAccess(course2, a.student(), lesson2);
		// and teacher B with a student "Борис" assigned to the course "Грамматика" with the lesson "Глагол" open and a gap-fill item
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		Open b = openGapFillFor(teacherB, "Грамматика", "ru", null, "Борис", "boris@example.com", "Глагол",
				gap("идти"));
		TestClient anna = loggedInAs("anna@example.com");
		TestClient boris = loggedInAs("boris@example.com");

		// when "Anna" submits to B's item with B's course and lesson ids, with B's lesson and item ids in A's course, with A's lesson and B's course and item ids, with A's course and B's lesson and A's item, and with A's course and lesson ids and the item of A's other course (assigned to Anna, its lesson open)
		List<Response> responses = new ArrayList<>();
		responses.add(submit(anna, b.course(), b.lesson(), b.item(), "идти"));
		responses.add(submit(anna, a.course(), b.lesson(), b.item(), "идти"));
		responses.add(submit(anna, b.course(), a.lesson(), b.item(), "идти"));
		responses.add(submit(anna, a.course(), b.lesson(), a.item(), "cat"));
		responses.add(submit(anna, a.course(), a.lesson(), item2, "pear"));
		// and "Борис" submits to A's item with A's ids
		responses.add(submit(boris, a.course(), a.lesson(), a.item(), "cat"));
		// and "Anna" submits to A's item
		Response own = submit(anna, a.course(), a.lesson(), a.item(), "cat");

		// then the first six responses are 404 NOT_FOUND with no errors property
		for (Response response : responses) {
			assertNotFoundResponse(response);
		}
		// and answers has only Anna's row for A's item after the last request, and the last response is 200
		own.then().statusCode(200);
		assertEquals(Set.of(answerKey(a.student(), a.item())), answerKeys());
	}

	@Test
	@DisplayName("[answers/R2-S5] A teacher, an admin and a visitor are refused before the lookup")
	void aTeacherAnAdminAndAVisitorAreRefusedBeforeTheLookup() {
		// given teacher A with a student assigned to a course with an open lesson and a gap-fill item, an admin, and a client with no session
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		TestClient teacher = loggedInAs("a@example.com");
		TestClient admin = loggedInAdmin();
		TestClient visitor = newClient();

		// when teacher A, the admin and the client submit an answer to the item, and teacher A submits to an unknown item id
		Response teacherResponse = submit(teacher, open.course(), open.lesson(), open.item(), "cat");
		Response adminResponse = submit(admin, open.course(), open.lesson(), open.item(), "cat");
		Response visitorResponse = submit(visitor, open.course(), open.lesson(), open.item(), "cat");
		Response teacherUnknown = submit(teacher, open.course(), open.lesson(), UUID.randomUUID(), "cat");

		// then the responses of teacher A and the admin are 403 FORBIDDEN
		teacherResponse.then().statusCode(403).body("code", equalTo("FORBIDDEN"));
		adminResponse.then().statusCode(403).body("code", equalTo("FORBIDDEN"));
		teacherUnknown.then().statusCode(403).body("code", equalTo("FORBIDDEN"));
		// and the response of the client is 401 UNAUTHENTICATED
		visitorResponse.then().statusCode(401).body("code", equalTo("UNAUTHENTICATED"));
		// and answers has no row
		assertEquals(0, countAnswers());
	}

	@Test
	@DisplayName("[answers/R2-S6] A removed student and the student of a deactivated teacher are not found")
	void aRemovedStudentAndTheStudentOfADeactivatedTeacherAreNotFound() {
		// given the students "Anna" of teacher A and "Вера" of teacher B, each assigned to a course with a lesson open for them holding a gap-fill item
		Open anna = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		Open vera = openGapFillFor(teacherB, "Грамматика", "ru", null, "Вера", "vera@example.com", "Кот", gap("кот"));
		// and each with a valid session
		TestClient annaClient = loggedInAs("anna@example.com");
		TestClient veraClient = loggedInAs("vera@example.com");
		TestClient teacherA = loggedInAs("a@example.com");
		TestClient admin = loggedInAdmin();

		// when teacher A removes Anna from their students and the admin deactivates teacher B, and then each student submits ["cat"] to their item
		teacherA.delete("/api/teacher/students/" + anna.student()).then().statusCode(204);
		admin.post("/api/admin/teachers/" + teacherB + "/deactivate").then().statusCode(204);
		Response annaResponse = submit(annaClient, anna.course(), anna.lesson(), anna.item(), "cat");
		Response veraResponse = submit(veraClient, vera.course(), vera.lesson(), vera.item(), "cat");

		// then both responses are 404 NOT_FOUND with no errors property
		assertNotFoundResponse(annaResponse);
		assertNotFoundResponse(veraResponse);
		// and answers has no row
		assertEquals(0, countAnswers());
	}

	@Test
	@DisplayName("[answers/R2-S7] A wrong count, a null, a missing or a mistyped answer is a validation error")
	void aWrongCountANullAMissingOrAMistypedAnswerIsAValidationError() {
		// given a logged-in student with an open lesson holding a gap-fill item with two gaps
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"), gap("mat"));
		TestClient student = loggedInAs("anna@example.com");

		// when the student submits {"answer": ["a"]}, {"answer": ["a", "b", "c"]}, {"answer": []}, {"answer": ["a", null]}, {"answer": ["a", 5]}, {"answer": "ab"}, {"answer": null}, {}, an empty body and the JSON null
		List<String> bodies = List.of(
				"{\"answer\": [\"sentone\"]}",
				"{\"answer\": [\"senttwo\", \"sentthree\", \"sentfour\"]}",
				"{\"answer\": []}",
				"{\"answer\": [\"sentfive\", null]}",
				"{\"answer\": [\"sentsix\", 5731]}",
				"{\"answer\": \"sentseven\"}",
				"{\"answer\": null}",
				"{}",
				"",
				"null");
		List<Response> responses = new ArrayList<>();
		for (String body : bodies) {
			responses.add(submitRaw(student, open.course(), open.lesson(), open.item(), body));
		}

		// then every response is 400 VALIDATION_FAILED with the errors exactly as listed, and the bodies contain none of the sent values
		List<List<Map<String, String>>> expected = List.of(
				List.of(error("answer", "TOO_SHORT")),
				List.of(error("answer", "TOO_LONG")),
				List.of(error("answer", "TOO_SHORT")),
				List.of(error("answer[1]", "REQUIRED")),
				List.of(error("answer[1]", "INVALID_TYPE")),
				List.of(error("answer", "INVALID_TYPE")),
				List.of(error("answer", "REQUIRED")),
				List.of(error("answer", "REQUIRED")),
				List.of(error("answer", "REQUIRED")),
				List.of(error("answer", "REQUIRED")));
		List<List<String>> values = List.of(
				List.of("sentone"),
				List.of("senttwo", "sentthree", "sentfour"),
				List.of(),
				List.of("sentfive"),
				List.of("sentsix", "5731"),
				List.of("sentseven"),
				List.of(), List.of(), List.of(), List.of());
		for (int i = 0; i < expected.size(); i++) {
			assertErrors(responses.get(i), expected.get(i), values.get(i).toArray(new String[0]));
		}
		// and answers has no row
		assertEquals(0, countAnswers());
	}

	@Test
	@DisplayName("[answers/R2-S8] A string of 200 UTF-16 code units is accepted and 201 is refused, in English, Russian and emoji")
	void aStringOf200Utf16CodeUnitsIsAcceptedAnd201IsRefusedInEnglishRussianAndEmoji() {
		// given a logged-in student with an open lesson holding a gap-fill item with one gap
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		TestClient student = loggedInAs("anna@example.com");
		String emoji = "😀";

		// when the student submits one string of 200 Latin letters "a", one of 200 Cyrillic letters "я", one of 100 emoji (200 UTF-16 code units), one of 201 Latin letters, one of 201 Cyrillic letters, one of 100 emoji followed by "a" (201 code units), and then a blank string "   "
		List<Response> accepted = new ArrayList<>();
		for (String text : List.of("a".repeat(200), "я".repeat(200), emoji.repeat(100))) {
			accepted.add(submit(student, open.course(), open.lesson(), open.item(), text));
		}
		AnswerRow afterAccepted = readAnswer(open.student(), open.item());
		List<Response> refused = new ArrayList<>();
		for (String text : List.of("a".repeat(201), "я".repeat(201), emoji.repeat(100) + "a")) {
			refused.add(submit(student, open.course(), open.lesson(), open.item(), text));
		}
		AnswerRow afterRefused = readAnswer(open.student(), open.item());
		Response blank = submit(student, open.course(), open.lesson(), open.item(), "   ");

		// then the first three and the last responses are 200 with the result wrong
		for (Response response : accepted) {
			response.then().statusCode(200).body("result", equalTo("wrong"));
		}
		blank.then().statusCode(200).body("result", equalTo("wrong"));
		// and the fourth to sixth are 400 with errors exactly [{field: "answer[0]", code: "TOO_LONG"}] and no change to the row
		for (Response response : refused) {
			assertErrors(response, List.of(error("answer[0]", "TOO_LONG")));
		}
		assertNotNull(afterAccepted);
		assertEquals(afterAccepted, afterRefused);
		// and the stored answer stays the string of 100 emoji: a blank string is empty and replaces nothing
		AnswerRow afterBlank = readAnswer(open.student(), open.item());
		assertEquals(json("[\"" + emoji.repeat(100) + "\"]"), answerOf(afterBlank));
		assertEquals(afterAccepted, afterBlank);
	}

	@Test
	@DisplayName("[answers/R2-S9] A NUL or a lone surrogate is refused without echoing the value, and all errors come together")
	void aNulOrALoneSurrogateIsRefusedWithoutEchoingTheValueAndAllErrorsComeTogether() {
		// given a logged-in student with an open lesson holding a gap-fill item with two gaps
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"), gap("mat"));
		// and an item with twelve gaps
		String[][] twelve = new String[12][];
		for (int i = 0; i < twelve.length; i++) {
			twelve[i] = gap("x" + i);
		}
		UUID big = createGapFillItem(open.teacher(), open.part(), "Many", 2, 1, twelve);
		TestClient student = loggedInAs("anna@example.com");

		try (LogCapture log = new LogCapture()) {
			// when the student submits {"answer": ["a\u0000", "b"]}, {"answer": ["a", "b\ud800"]}, {"answer": ["a\u0000", "b\ud800"]} and {"answer": ["a\u0000", "b", "c"]}
			List<Response> responses = List.of(
					submitRaw(student, open.course(), open.lesson(), open.item(),
							"{\"answer\": [\"a\\u0000\", \"b\"]}"),
					submitRaw(student, open.course(), open.lesson(), open.item(),
							"{\"answer\": [\"a\", \"b\\ud800\"]}"),
					submitRaw(student, open.course(), open.lesson(), open.item(),
							"{\"answer\": [\"a\\u0000\", \"b\\ud800\"]}"),
					submitRaw(student, open.course(), open.lesson(), open.item(),
							"{\"answer\": [\"a\\u0000\", \"b\", \"c\"]}"));
			// and twelve bad entries to the item with twelve gaps
			String bad = "\"a\\u0000\"";
			Response many = submitRaw(student, open.course(), open.lesson(), big,
					"{\"answer\": [" + String.join(", ", java.util.Collections.nCopies(12, bad)) + "]}");

			// then the responses are 400 VALIDATION_FAILED with errors exactly as listed, sorted as strings by field
			List<List<Map<String, String>>> expected = List.of(
					List.of(error("answer[0]", "INVALID_FORMAT")),
					List.of(error("answer[1]", "INVALID_FORMAT")),
					List.of(error("answer[0]", "INVALID_FORMAT"), error("answer[1]", "INVALID_FORMAT")),
					List.of(error("answer", "TOO_LONG"), error("answer[0]", "INVALID_FORMAT")));
			for (int i = 0; i < expected.size(); i++) {
				assertErrors(responses.get(i), expected.get(i));
				responses.get(i).then().body(not(containsString(NUL))).body(not(containsString(LONE_SURROGATE)));
			}
			// and with 12 gaps and 12 bad entries answer[2] comes before answer[10]
			List<Map<String, String>> sorted = new ArrayList<>();
			for (String field : List.of("answer[0]", "answer[1]", "answer[2]", "answer[3]", "answer[4]",
					"answer[5]", "answer[6]", "answer[7]", "answer[8]", "answer[9]", "answer[10]", "answer[11]")) {
				sorted.add(error(field, "INVALID_FORMAT"));
			}
			assertErrors(many, sorted);
			// and the log has none of the sent characters
			assertFalse(log.text().contains(NUL));
			assertFalse(log.text().contains(LONE_SURROGATE));
		}
		// and answers has no row
		assertEquals(0, countAnswers());
	}

	@Test
	@DisplayName("[answers/R2-S10] The lookup comes before the body is parsed")
	void theLookupComesBeforeTheBodyIsParsed() {
		// given a logged-in student with a lesson "Open" open for them holding a theory item and a gap-fill item, and a lesson "Shut" closed for them holding a gap-fill item
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID theory = createItem(open.teacher(), open.part(), "theory", allTypePayloads().get("theory"), 2, "Rule");
		UUID shutLesson = createLesson(open.teacher(), open.course(), "Shut", 2);
		UUID shutItem = createGapFillItem(open.teacher(), createPart(open.teacher(), shutLesson, "Part", 1), "Dogs", 1,
				1,
				gap("dog"));
		TestClient student = loggedInAs("anna@example.com");
		UUID unknown = UUID.randomUUID();

		// when the student submits the valid body ["cat"], the body {"answer": 5}, {"answer": ["a\u0000"]}, an empty body, the JSON null, the broken JSON {"answer":, the JSON with trailing tokens {"answer":["a"]} xyz and the text "hello" with the content type text/plain, each to the theory item, to an unknown item id and to the item of "Shut"
		List<String[]> bodies = List.of(
				new String[] { "application/json", "{\"answer\": [\"cat\"]}" },
				new String[] { "application/json", "{\"answer\": 5}" },
				new String[] { "application/json", "{\"answer\": [\"a\\u0000\"]}" },
				new String[] { "application/json", "" },
				new String[] { "application/json", "null" },
				new String[] { "application/json", "{\"answer\":" },
				new String[] { "application/json", "{\"answer\":[\"a\"]} xyz" },
				new String[] { "text/plain", "hello" });
		List<Response> hidden = new ArrayList<>();
		for (String[] body : bodies) {
			hidden.add(submitRaw(student, open.course(), open.lesson(), theory, body[0], body[1]));
			hidden.add(submitRaw(student, open.course(), open.lesson(), unknown, body[0], body[1]));
			hidden.add(submitRaw(student, open.course(), shutLesson, shutItem, body[0], body[1]));
		}
		// and, to the gap-fill item of "Open", the broken JSON {"answer":, the JSON with trailing tokens {"answer":["cat"]} xyz and the text {"answer": ["cat"]} with the content type text/plain
		Response broken = submitRaw(student, open.course(), open.lesson(), open.item(), "{\"answer\":");
		Response trailing = submitRaw(student, open.course(), open.lesson(), open.item(),
				"{\"answer\":[\"cat\"]} xyz");
		Response plain = submitRaw(student, open.course(), open.lesson(), open.item(), "text/plain",
				"{\"answer\": [\"cat\"]}");

		// then the twenty-four responses to the theory item, the unknown id and "Shut" are 404 NOT_FOUND with no errors property and bodies equal to each other
		assertEquals(24, hidden.size());
		assertAllTheSameNotFound(hidden);
		// and the broken JSON and the JSON with trailing tokens to the gap-fill item of "Open" are 400 MALFORMED_REQUEST with no errors property
		for (Response response : List.of(broken, trailing)) {
			response.then().statusCode(400)
					.body("code", equalTo("MALFORMED_REQUEST"))
					.body("$", not(hasKey("errors")));
		}
		// and the text/plain body with valid JSON text is 200 (the content type is ignored)
		plain.then().statusCode(200);
		// and answers has only the row of the last submit
		assertEquals(Set.of(answerKey(open.student(), open.item())), answerKeys());
		assertEquals(json("[\"cat\"]"), answerOf(readAnswer(open.student(), open.item())));
	}

	@Test
	@DisplayName("[answers/R2-S11] After the lesson is closed the submit is not found")
	void afterTheLessonIsClosedTheSubmitIsNotFound() {
		// given a logged-in student with a lesson open for them holding a gap-fill item, a stored answer ["cat"], and the teacher's lesson-access endpoints
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		createAnswer(open.student(), open.item(), "correct", "[\"cat\"]");
		AnswerRow before = readAnswer(open.student(), open.item());
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");

		// when the teacher closes the lesson and the student submits ["dog"]
		close(teacher, open.course(), open.student(), open.lesson()).then().statusCode(204);
		Response response = submit(student, open.course(), open.lesson(), open.item(), "dog");

		// then the response is 404 NOT_FOUND with no errors property and the row is unchanged
		assertNotFoundResponse(response);
		assertEquals(before, readAnswer(open.student(), open.item()));
	}

	/** True when a backend other than this one is waiting for a lock; polls until the deadline, no fixed sleep. */
	private boolean awaitLockWait() {
		long deadline = System.nanoTime() + Duration.ofSeconds(3).toNanos();
		while (System.nanoTime() < deadline) {
			Long waiting = jdbc.sql("""
					select count(*)
					from pg_stat_activity a
					join pg_locks l on l.pid = a.pid and not l.granted
					where a.datname = current_database() and a.pid <> pg_backend_pid()
					  and a.query ilike '%lesson_access%' and a.query not ilike '%pg_locks%'
					""").query(Long.class).single();
			if (waiting > 0) {
				return true;
			}
			LockSupport.parkNanos(Duration.ofMillis(5).toNanos());
		}
		return false;
	}

	private static void execute(Connection connection, String sql, UUID student) throws SQLException {
		try (Statement statement = connection.createStatement()) {
			statement.execute(sql.replace("?", "'" + student + "'"));
		}
	}

	@Test
	@DisplayName("[answers/R2-S12] A close waits for a submit in progress, and a submit waits for a close in progress")
	void aCloseWaitsForASubmitInProgressAndASubmitWaitsForACloseInProgress() throws Exception {
		// given a logged-in student with a lesson open for them holding a gap-fill item
		Open first = openGapFill("Anna", "anna@example.com", gap("cat"));
		TestClient firstStudent = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");
		// and a second student with another lesson open for them holding a gap-fill item
		Open second = openGapFillFor(first.teacher(), "English B2", "en", "en", "Борис", "boris@example.com", "Dogs",
				gap("dog"));
		TestClient secondStudent = loggedInAs("boris@example.com");

		// when in the first case the test holds an uncommitted lock on the lesson_access row that conflicts with FOR SHARE, sends the submit, waits until a pg_locks query shows the submit waiting, then lets it go and sends the close
		boolean firstWaited;
		Response firstSubmit;
		try (Connection holder = dataSource.getConnection()) {
			holder.setAutoCommit(false);
			execute(holder, "select 1 from lesson_access where student_id = ? for update", first.student());
			CompletableFuture<Response> pending = CompletableFuture.supplyAsync(
					() -> submit(firstStudent, first.course(), first.lesson(), first.item(), "cat"));
			firstWaited = awaitLockWait();
			holder.rollback();
			firstSubmit = pending.get(15, TimeUnit.SECONDS);
		}
		Response firstClose = close(teacher, first.course(), first.student(), first.lesson());
		AnswerRow afterFirstClose = readAnswer(first.student(), first.item());
		// and in the second case the test holds an uncommitted DELETE of the second student's lesson_access row (the close), sends the submit, waits until the query shows the submit waiting, commits the delete, and waits for the submit to complete
		boolean secondWaited;
		Response secondSubmit;
		try (Connection holder = dataSource.getConnection()) {
			holder.setAutoCommit(false);
			execute(holder, "delete from lesson_access where student_id = ?", second.student());
			CompletableFuture<Response> pending = CompletableFuture.supplyAsync(
					() -> submit(secondStudent, second.course(), second.lesson(), second.item(), "dog"));
			secondWaited = awaitLockWait();
			holder.commit();
			secondSubmit = pending.get(15, TimeUnit.SECONDS);
		}

		// then in the first case the submit waited, is 200 and its row exists, also after the close
		assertTrue(firstWaited, "the submit did not wait for the lock held by the test");
		firstSubmit.then().statusCode(200);
		firstClose.then().statusCode(204);
		assertNotNull(afterFirstClose);
		// and in the second case the submit waited and, only after it has completed, it is 404 NOT_FOUND and no row exists for the closed lesson
		assertTrue(secondWaited, "the submit did not wait for the close in progress");
		assertNotFoundResponse(secondSubmit);
		assertEquals(null, readAnswer(second.student(), second.item()));
	}

	@Test
	@DisplayName("[answers/R2-S13] A body over 64 KiB is refused after the lookup")
	void aBodyOver64KibIsRefusedAfterTheLookup() {
		// given a logged-in student with a lesson "Open" open for them holding a gap-fill item and a theory item, and a lesson "Shut" closed for them holding a gap-fill item
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID theory = createItem(open.teacher(), open.part(), "theory", allTypePayloads().get("theory"), 2, "Rule");
		UUID shutLesson = createLesson(open.teacher(), open.course(), "Shut", 2);
		UUID shutItem = createGapFillItem(open.teacher(), createPart(open.teacher(), shutLesson, "Part", 1), "Dogs", 1,
				1,
				gap("dog"));
		TestClient student = loggedInAs("anna@example.com");
		String valid = "{\"answer\": [\"cat\"]}";

		// when the student submits a body of exactly 65536 bytes (the valid JSON padded with spaces) to the gap-fill item of "Open", and a body of 65537 bytes to that item, to the theory item, to an unknown item id and to the item of "Shut"
		String exact = valid + " ".repeat(65536 - valid.length());
		String over = valid + " ".repeat(65537 - valid.length());
		Response accepted = submitRaw(student, open.course(), open.lesson(), open.item(), exact);
		List<Response> missing = List.of(
				submitRaw(student, open.course(), open.lesson(), theory, over),
				submitRaw(student, open.course(), open.lesson(), UUID.randomUUID(), over),
				submitRaw(student, open.course(), shutLesson, shutItem, over));
		List<Response> refused = List.of(
				submitRaw(student, open.course(), open.lesson(), open.item(), over),
				submitRaw(student, open.course(), open.lesson(), open.item(), "application/x-www-form-urlencoded",
						over),
				submitRaw(student, open.course(), open.lesson(), open.item(), "multipart/form-data; boundary=zqbound",
						"--zqbound\r\nContent-Disposition: form-data; name=\"note\"\r\n\r\n"
								+ "x".repeat(65537 - 70) + "\r\n--zqbound--\r\n"));

		// then the first response is 200
		accepted.then().statusCode(200);
		// and the three to the item of "Open" (the last two with the content types application/x-www-form-urlencoded and multipart/form-data) are 413 FILE_TOO_LARGE with limitBytes 65536, no errors property and equal bodies
		for (Response response : refused) {
			response.then().statusCode(413)
					.body("code", equalTo("FILE_TOO_LARGE"))
					.body("limitBytes", equalTo(65536))
					.body("$", not(hasKey("errors")));
		}
		JsonNode first = bodyOf(refused.get(0));
		for (Response response : refused) {
			assertEquals(first, bodyOf(response));
		}
		// and the 65537 bytes to the theory item, the unknown id and the item of "Shut" are 404 with equal bodies
		assertAllTheSameNotFound(missing);
		// and answers has only the row of the first submit
		assertEquals(Set.of(answerKey(open.student(), open.item())), answerKeys());
	}

	@Test
	@DisplayName("[answers/R2-S14] No answer text reaches the log")
	void noAnswerTextReachesTheLog() {
		// given a logged-in student with an open lesson holding a gap-fill item
		Open open = openGapFillFor(createTeacher("a@example.com", TEACHER_PASSWORD), "English B1", "en", "en",
				"Anna", "anna@example.com", "zq-item-title", gap("zq-accepted-answer"));
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");

		try (LogCapture log = new LogCapture()) {
			// when the student submits the distinctive answer ["секретныйответ"], a string "badsecret" repeated 201 times, {"answer": 5}, the broken JSON {"answer": ["brokensecret" and, after the teacher closes the lesson, ["secretanswer3"]
			Response ok = submit(student, open.course(), open.lesson(), open.item(), "секретныйответ");
			Response tooLong = submit(student, open.course(), open.lesson(), open.item(), "badsecret".repeat(201));
			Response mistyped = submitRaw(student, open.course(), open.lesson(), open.item(), "{\"answer\": 5}");
			Response broken = submitRaw(student, open.course(), open.lesson(), open.item(),
					"{\"answer\": [\"brokensecret\"");
			close(teacher, open.course(), open.student(), open.lesson()).then().statusCode(204);
			Response closed = submit(student, open.course(), open.lesson(), open.item(), "secretanswer3");

			// then the responses are 200, 400, 400, 400 and 404
			ok.then().statusCode(200);
			tooLong.then().statusCode(400);
			mistyped.then().statusCode(400);
			broken.then().statusCode(400);
			closed.then().statusCode(404);
			// and the captured log output contains none of the answers and no item payload text
			String text = log.text();
			for (String secret : List.of("секретныйответ", "secretanswer3", "badsecret", "brokensecret",
					"zq-accepted-answer", "zq-item-title", "Fill: ")) {
				assertFalse(text.contains(secret), "the log contains " + secret);
			}
		}
	}

	@Test
	@DisplayName("[answers/R2-S15] A refused submit changes nothing, previous included")
	void aRefusedSubmitChangesNothingPreviousIncluded() {
		// given a logged-in student with a lesson open for them holding a gap-fill item with two gaps, answered and reviewed by the teacher with the comment "Check" and answered again, so the row has previous_* set, and a lesson "Shut" closed for them holding a gap-fill item with a row of the same kind
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"), gap("dog"));
		UUID shutLesson = createLesson(open.teacher(), open.course(), "Shut", 2);
		UUID shutItem = createGapFillItem(open.teacher(), createPart(open.teacher(), shutLesson, "Part", 1), "Dogs", 1,
				1, gap("cat"), gap("dog"));
		Instant checkedBefore = Instant.now(clock);
		for (UUID item : List.of(open.item(), shutItem)) {
			createAnswer(open.student(), item, "wrong", "[\"x\", \"y\"]");
			storePrevious(open.student(), item, null, null, "Check", checkedBefore, checkedBefore);
		}
		String openBefore = rowState(open.student(), open.item());
		String shutBefore = rowState(open.student(), shutItem);
		TestClient student = loggedInAs("anna@example.com");

		// when the student submits a body of 65537 bytes to the item, the answer ["a"] and the answer {"answer": 5} to it, and ["cat", "dog"] to the item of "Shut"
		String valid = "{\"answer\": [\"cat\", \"dog\"]}";
		String over = valid + " ".repeat(65537 - valid.length());
		Response tooLarge = submitRaw(student, open.course(), open.lesson(), open.item(), over);
		Response tooShort = submit(student, open.course(), open.lesson(), open.item(), "a");
		Response notAList = submitRaw(student, open.course(), open.lesson(), open.item(), "{\"answer\": 5}");
		Response closed = submit(student, open.course(), shutLesson, shutItem, "cat", "dog");

		// then the responses are 413 FILE_TOO_LARGE, 400 VALIDATION_FAILED, 400 VALIDATION_FAILED and 404 NOT_FOUND
		tooLarge.then().statusCode(413).body("code", equalTo("FILE_TOO_LARGE"));
		tooShort.then().statusCode(400).body("code", equalTo("VALIDATION_FAILED"));
		notAList.then().statusCode(400).body("code", equalTo("VALIDATION_FAILED"));
		assertNotFoundResponse(closed);
		// and both rows are unchanged, with the same answer, result, submitted_at and five previous_* columns
		assertEquals(openBefore, rowState(open.student(), open.item()));
		assertEquals(shutBefore, rowState(open.student(), shutItem));
	}

	@Test
	@DisplayName("[answers/R2-S16] A locked item is refused after the lookup and the validation, and an open item is answered")
	void aLockedItemIsRefusedAfterTheLookupAndTheValidationAndAnOpenItemIsAnswered() {
		// given a logged-in student "Anna Smith" assigned to the course "English B1" (instruction "en", target "en") and to the course "Литература 9 класс" (instruction "ru") of teacher A
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID anna = assignedStudent(teacher, course, "Anna Smith", "anna@example.com");
		UUID russian = createCourse(teacher, "Литература 9 класс", "ru", null);
		assignCourse(russian, anna);
		// and the lesson "Greetings" open for her holding the wrongly answered gap-fill items "One" to "Six", the unanswered "Eight", and the closed lesson "Shut" holding the answered "Seven"
		UUID greetings = createLesson(teacher, course, "Greetings", 1);
		createAccess(course, anna, greetings);
		UUID part = createPart(teacher, greetings, "Hello", 1);
		UUID one = answeredGapFill(teacher, part, anna, "One", 1, "cat");
		UUID two = answeredGapFill(teacher, part, anna, "Two", 2, "cat");
		UUID three = answeredGapFill(teacher, part, anna, "Three", 3, "cat");
		UUID four = answeredGapFill(teacher, part, anna, "Four", 4, "cat");
		UUID five = answeredGapFill(teacher, part, anna, "Five", 5, "cat");
		UUID six = answeredGapFill(teacher, part, anna, "Six", 6, "cat");
		UUID eight = createGapFillItem(teacher, part, "Eight", 7, 1, gap("cat"));
		UUID shut = createLesson(teacher, course, "Shut", 2);
		UUID seven = answeredGapFill(teacher, createPart(teacher, shut, "Part", 1), anna, "Seven", 1, "cat");
		// and in the Russian course a lesson open for her holding an answered gap-fill item "Лес"
		UUID forest = createLesson(teacher, russian, "Лес", 1);
		createAccess(russian, anna, forest);
		UUID forestItem = answeredGapFill(teacher, createPart(teacher, forest, "Часть", 1), anna, "Лес", 1, "кот");
		// and homework of Anna created directly with the statuses and states of the scenario, "Six" in no homework
		Instant now = Instant.now(clock);
		createHomework(teacher, course, anna, null, null, null, "on review", now, one);
		createHomework(teacher, russian, anna, null, null, null, "on review", now, forestItem);
		createHomework(teacher, course, anna, null, null, null, "completed", now, two);
		UUID returned = createHomework(teacher, course, anna, null, null, null, "returned", now, three, four);
		setItemState(returned, three, "done");
		setItemState(returned, four, "redo");
		createHomework(teacher, course, anna, null, null, null, "new", now, five);
		createHomework(teacher, course, anna, null, null, null, "on review", now, seven, eight);
		TestClient client = loggedInAs("anna@example.com");
		List<String> lockedBefore = List.of(rowState(anna, one), rowState(anna, two), rowState(anna, three),
				rowState(anna, forestItem), rowState(anna, seven));

		// when Anna submits a new valid answer to each of "One", "Two", "Three", "Лес", "Eight", "Four", "Five" and "Six", the body {"answer": 5} to "One", and a valid answer to "Seven"
		Response submitOne = submit(client, course, greetings, one, "dog");
		Response submitTwo = submit(client, course, greetings, two, "dog");
		Response submitThree = submit(client, course, greetings, three, "dog");
		Response submitForest = submit(client, russian, forest, forestItem, "пёс");
		Response submitEight = submit(client, course, greetings, eight, "dog");
		Response submitFour = submit(client, course, greetings, four, "dog");
		Response submitFive = submit(client, course, greetings, five, "dog");
		Response submitSix = submit(client, course, greetings, six, "dog");
		Response invalidOne = submitRaw(client, course, greetings, one, "{\"answer\": 5}");
		Response submitSeven = submit(client, course, shut, seven, "dog");

		// then the first five are 409 HOMEWORK_LOCKED with no errors property and "Eight" still has no row
		assertLocked(submitOne);
		assertLocked(submitTwo);
		assertLocked(submitThree);
		assertLocked(submitForest);
		assertLocked(submitEight);
		assertNull(readAnswer(anna, eight));
		// and "Four", "Five" and "Six" are 200 with their rows holding the new answer
		for (Response response : List.of(submitFour, submitFive, submitSix)) {
			assertEquals(200, response.statusCode(), response.asString());
		}
		for (UUID item : List.of(four, five, six)) {
			assertEquals(json("[\"dog\"]"), answerOf(readAnswer(anna, item)));
		}
		// and the invalid body to "One" is 400 VALIDATION_FAILED (the validation comes before the lock)
		invalidOne.then().statusCode(400).body("code", equalTo("VALIDATION_FAILED"));
		// and "Seven" is 404 NOT_FOUND (the lookup comes before the lock)
		assertNotFoundResponse(submitSeven);
		// and the rows of "One", "Two", "Three", "Лес" and "Seven" are unchanged
		assertEquals(lockedBefore, List.of(rowState(anna, one), rowState(anna, two), rowState(anna, three),
				rowState(anna, forestItem), rowState(anna, seven)));
	}

	private UUID answeredGapFill(UUID teacher, UUID part, UUID student, String title, int position, String accepted) {
		UUID item = createGapFillItem(teacher, part, title, position, 1, gap(accepted));
		createAnswer(student, item, "wrong", "[\"cow\"]");
		return item;
	}

	private String rowState(UUID student, UUID item) {
		return jdbc.sql("""
				select answer::text || '|' || result || '|' || submitted_at::text || '|'
				       || coalesce(previous_result, '-') || '|' || coalesce(previous_checked_at::text, '-') || '|'
				       || coalesce(previous_comment, '-') || '|' || coalesce(previous_commented_at::text, '-') || '|'
				       || coalesce(previous_submitted_at::text, '-')
				from answers where student_id = :student and item_id = :item
				""")
				.param("student", student)
				.param("item", item)
				.query(String.class)
				.single();
	}
}
