package com.teachdash.answers.support;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** Base of the tests of the choice-type answers (dropdown, test, true-false): fixtures and exact entry checks. */
public abstract class ChoiceAnswersApiTest extends AnswersReadApiTest {

	protected static final Set<String> STUDENT_CHOICE_ENTRY = Set.of("itemId", "result", "answer", "submittedAt",
			"itemChanged", "acceptedAnswers", "marks", "checkedAt", "comment", "commentedAt", "previous", "locked",
			"attempts", "maxAttempts", "complete", "units");

	protected static final Set<String> TEACHER_CHOICE_ENTRY = Set.of("itemId", "result", "answer", "submittedAt",
			"itemChanged", "acceptedAnswers", "marks", "checkedAt", "comment", "commentedAt", "previous", "item",
			"teacherOnly", "attempts", "maxAttempts", "complete", "units");

	/** The fixture of the access scenarios: teacher A's student with an open and a closed lesson, and teacher B's. */
	public record Access(
			Open a,
			UUID foodLesson,
			UUID foodItem,
			Open b) {
	}

	/** Teacher A (a@example.com), the course "English B1" (en, en), the lesson "Greetings" with one item. */
	protected Open openItem(String type, String itemTitle, String payloadJson) {
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		return openItemFor(teacher, "English B1", "en", "en", "Anna Smith", "anna@example.com", type, itemTitle,
				payloadJson);
	}

	/** A course of the teacher with a lesson open for a new student, holding one item of the given type. */
	protected Open openItemFor(
			UUID teacher,
			String courseTitle,
			String instruction,
			String target,
			String studentName,
			String studentEmail,
			String type,
			String itemTitle,
			String payloadJson) {
		UUID course = createCourse(teacher, courseTitle, instruction, target);
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		UUID part = createPart(teacher, lesson, "Hello", 1);
		UUID item = createItem(teacher, part, type, itemTitle, payloadJson, 1, 1);
		UUID student = assignedStudent(teacher, course, studentName, studentEmail);
		createAccess(course, student, lesson);
		return new Open(teacher, course, lesson, part, item, student);
	}

	/** Teacher A with Anna ("Greetings" open, "Food" closed, an item each) and teacher B with "Борис". */
	protected Access accessFixture(String type, String payloadJson) {
		Open a = openItem(type, "Greeting", payloadJson);
		UUID food = createLesson(a.teacher(), a.course(), "Food", 2);
		UUID foodItem = createItem(a.teacher(), createPart(a.teacher(), food, "Fruit", 1), type, "Pear", payloadJson,
				1, 1);
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		Open b = openItemFor(teacherB, "Грамматика", "ru", null, "Борис", "boris@example.com", type, "Глагол",
				payloadJson);
		return new Access(a, food, foodItem, b);
	}

	/** The access checks: the first two and the fourth are one 404, the third 200, the fifth 403, one row. */
	protected void assertAccess(
			Access access,
			Response closedLesson,
			Response otherTeachers,
			Response own,
			Response otherStudent,
			Response teacher) {
		assertNotFoundResponse(closedLesson);
		assertNotFoundResponse(otherTeachers);
		assertNotFoundResponse(otherStudent);
		assertEquals(bodyOf(closedLesson), bodyOf(otherTeachers));
		assertEquals(bodyOf(closedLesson), bodyOf(otherStudent));
		own.then().statusCode(200);
		teacher.then().statusCode(403).body("code", org.hamcrest.Matchers.equalTo("FORBIDDEN"));
		assertEquals(Set.of(answerKey(access.a().student(), access.a().item())), answerKeys());
	}

	protected static String body(String answerJson) {
		return "{\"answer\": " + answerJson + "}";
	}

	/** Submits each body in order to the item. */
	protected static List<Response> submitAll(TestClient client, Open open, UUID item, String... bodies) {
		List<Response> responses = new ArrayList<>();
		for (String body : bodies) {
			responses.add(submitRaw(client, open.course(), open.lesson(), item, body));
		}
		return responses;
	}

	/** Submits each answer (a JSON value) in order to the item of the fixture. */
	protected static List<Response> submitAnswers(TestClient client, Open open, String... answers) {
		List<Response> responses = new ArrayList<>();
		for (String answer : answers) {
			responses.add(submitRaw(client, open.course(), open.lesson(), open.item(), body(answer)));
		}
		return responses;
	}

	/** The errors as field and code pairs: errors("answer[0]", "INVALID_FORMAT", "answer", "TOO_LONG"). */
	protected static List<Map<String, String>> errors(String... fieldsAndCodes) {
		List<Map<String, String>> errors = new ArrayList<>();
		for (int i = 0; i < fieldsAndCodes.length; i += 2) {
			errors.add(error(fieldsAndCodes[i], fieldsAndCodes[i + 1]));
		}
		return errors;
	}

	/** A 200 with exactly the submit properties, the given result, and complete and units that go with it. */
	protected static void assertSubmitted(Response response, UUID item, String result, Completion expected) {
		response.then().statusCode(200);
		assertEquals(SUBMIT_PROPERTIES, response.jsonPath().getMap("$").keySet());
		assertEquals(item.toString(), response.jsonPath().getString("itemId"));
		assertEquals(result, response.jsonPath().getString("result"));
		assertCompleteAndUnits(tree(response), expected);
	}

	/** The responses are 200 with the results, completeness and units in order. */
	protected static void assertResults(
			List<Response> responses,
			UUID item,
			List<Completion> expected,
			String... results) {
		assertEquals(results.length, responses.size());
		assertEquals(results.length, expected.size());
		for (int i = 0; i < results.length; i++) {
			assertSubmitted(responses.get(i), item, results[i], expected.get(i));
		}
	}

	/** The first responses are 400 with the errors in order; the absent texts are not echoed. */
	protected static void assertRejected(
			List<Response> responses,
			List<List<Map<String, String>>> expected,
			String... absent) {
		for (int i = 0; i < expected.size(); i++) {
			assertErrors(responses.get(i), expected.get(i), absent);
		}
	}

	/** The properties and values of a student entry with marks; the JSON texts are compared as trees. */
	protected static void assertStudentChoiceEntry(
			JsonNode entry,
			UUID item,
			String result,
			String answerJson,
			boolean itemChanged,
			String acceptedAnswersJson,
			String marksJson,
			Completion expected) {
		assertEquals(STUDENT_CHOICE_ENTRY, names(entry));
		assertEquals(item.toString(), entry.get("itemId").asString());
		assertEquals(result, entry.get("result").asString());
		assertEquals(json(answerJson), entry.get("answer"));
		assertEquals(itemChanged, entry.get("itemChanged").asBoolean());
		assertEquals(json(acceptedAnswersJson), entry.get("acceptedAnswers"));
		assertEquals(json(marksJson), entry.get("marks"));
		assertCompleteAndUnits(entry, expected);
	}

	/** The properties and values of a teacher entry with marks, and of its item. */
	protected static void assertTeacherChoiceEntry(
			JsonNode entry,
			UUID item,
			String result,
			String answerJson,
			boolean itemChanged,
			String acceptedAnswersJson,
			String marksJson,
			String type,
			String title,
			JsonNode payload,
			Completion expected) {
		assertEquals(TEACHER_CHOICE_ENTRY, names(entry));
		assertEquals(item.toString(), entry.get("itemId").asString());
		assertEquals(result, entry.get("result").asString());
		assertEquals(json(answerJson), entry.get("answer"));
		assertEquals(itemChanged, entry.get("itemChanged").asBoolean());
		assertEquals(json(acceptedAnswersJson), entry.get("acceptedAnswers"));
		assertEquals(json(marksJson), entry.get("marks"));
		assertCompleteAndUnits(entry, expected);
		JsonNode stored = entry.get("item");
		assertEquals(Set.of("type", "title", "payload"), names(stored));
		assertEquals(type, stored.get("type").asString());
		assertEquals(title, stored.get("title").asString());
		assertEquals(payload, stored.get("payload"));
	}
}
