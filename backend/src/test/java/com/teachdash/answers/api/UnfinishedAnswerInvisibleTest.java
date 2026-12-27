package com.teachdash.answers.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

import com.teachdash.answers.support.AnswerUnitApiTest;
import com.teachdash.answers.support.UnfinishedAnswers;
import com.teachdash.answers.support.UnfinishedAnswers.Row;
import com.teachdash.items.support.ChoicePayloads;
import com.teachdash.support.TestClient;

/** answers R25: an unfinished answer is no answer for the reads, counts, verdicts and comments. */
class UnfinishedAnswerInvisibleTest extends AnswerUnitApiTest {

	private static final String FREE_TEXT_PAYLOAD = "{\"prompt\":\"Write about your day\"}";

	private UnfinishedAnswers unfinished() {
		return new UnfinishedAnswers(jdbc, clock);
	}

	private UUID item(Open open, String type, String payloadJson, int position) {
		return createItem(open.teacher(), open.part(), type, "Item " + position, payloadJson, position, 1);
	}

	/** The body of each read, without the unfinished values that the homework reads return on purpose. */
	private static Map<String, JsonNode> read(Map<String, Response> responses) {
		Map<String, JsonNode> bodies = new LinkedHashMap<>();
		responses.forEach((name, response) -> {
			assertEquals(200, response.statusCode(), name + ": " + response.asString());
			JsonNode body = tree(response);
			withoutUnfinished(body);
			bodies.put(name, body);
		});
		return bodies;
	}

	private static void withoutUnfinished(JsonNode node) {
		if (node instanceof ObjectNode object) {
			object.remove("unfinished");
		}
		node.forEach(UnfinishedAnswerInvisibleTest::withoutUnfinished);
	}

	@Test
	@DisplayName("[answers/R25-S21] An unfinished answer is in no answer read, list or count")
	void anUnfinishedAnswerIsInNoAnswerReadListOrCount() {
		// given a student with unfinished rows and no answers for a gap-fill item, a free-text item and a test item of an open lesson, the gap-fill one in a homework
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID freeText = item(open, "free-text", FREE_TEXT_PAYLOAD, 2);
		UUID test = item(open, "test", ChoicePayloads.json(ChoicePayloads.payload(
				ChoicePayloads.question("One?", ChoicePayloads.optionsOf("a", "b")))), 3);
		// an answered item, so that the counts are not all zero
		UUID answered = createGapFillItem(open.teacher(), open.part(), "Answered", 4, 1, gap("cat"));
		createAnswer(open.student(), answered, "correct", "[\"cat\"]");
		UUID homework = createHomework(open.teacher(), open.course(), open.student(), null, null, null, "new",
				Instant.now(clock), open.item(), answered);
		UUID group = insertGroup(open.teacher(), "Morning");
		insertGroupMember(group, open.student());
		TestClient anna = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");
		String teacherStudent = "/api/teacher/courses/" + open.course() + "/students/" + open.student();
		String groupLesson = "/api/teacher/groups/" + group + "/lessons/" + open.lesson();
		java.util.function.Supplier<Map<String, Response>> reads = () -> {
			Map<String, Response> all = new LinkedHashMap<>();
			all.put("student results",
					anna.get("/api/student/courses/" + open.course() + "/lessons/" + open.lesson() + "/answers"));
			all.put("student progress", anna.get("/api/student/courses/" + open.course() + "/progress"));
			all.put("student homework list", anna.get("/api/student/homework"));
			all.put("student homework", anna.get("/api/student/homework/" + homework));
			all.put("teacher results", teacher.get(teacherStudent + "/lessons/" + open.lesson() + "/answers"));
			all.put("unchecked", teacher.get(teacherStudent + "/answers/unchecked"));
			all.put("teacher progress", teacher.get(teacherStudent + "/progress"));
			all.put("teacher homework list", teacher.get(teacherStudent + "/homework"));
			all.put("teacher homework", teacher.get(teacherStudent + "/homework/" + homework));
			all.put("group results", teacher.get(groupLesson + "/results"));
			all.put("group members", teacher.get(groupLesson + "/members"));
			return all;
		};
		Map<String, JsonNode> without = read(reads.get());
		unfinished().insert(open.student(), open.item(), "[\"ca\"]");
		unfinished().insert(open.student(), freeText, "\"A ho\"");
		unfinished().insert(open.student(), test, "[[0]]");

		// when the student reads the lesson results, progress and homework list, and teacher A reads the student's results, unchecked list, progress and homework, the group's lesson results and members
		Map<String, JsonNode> with = read(reads.get());

		// then no read shows an answer entry for those items, the unchecked list is empty, and every count is as with no row
		List<Executable> checks = new ArrayList<>();
		for (String name : List.of("student results", "teacher results")) {
			checks.add(() -> {
				assertEquals(1, with.get(name).size(), name);
				assertEquals(answered.toString(), with.get(name).get(0).get("itemId").asString(), name);
			});
		}
		checks.add(() -> assertEquals(json("[]"), with.get("unchecked")));
		without.forEach((name, body) -> checks.add(() -> assertEquals(body, with.get(name), name)));
		assertAll(checks);
	}

	@Test
	@DisplayName("[answers/R25-S22] A verdict and a comment do not reach an unfinished answer")
	void aVerdictAndACommentDoNotReachAnUnfinishedAnswer() {
		// given an unfinished row and no answer for a free-text item
		Open open = openItem("free-text", "Day", FREE_TEXT_PAYLOAD);
		UUID without = item(open, "free-text", FREE_TEXT_PAYLOAD, 2);
		unfinished().insert(open.student(), open.item(), "\"A ho\"");
		// and an answered item, which shows that the paths below reach an answer
		UUID answered = item(open, "free-text", FREE_TEXT_PAYLOAD, 3);
		createAnswer(open.student(), answered, "unchecked", "\"A house\"");
		List<Row> rows = unfinished().all();
		TestClient teacher = loggedInAs("a@example.com");
		String verdictBody = "{\"result\": \"correct\", \"submittedAt\": \"2026-01-01T00:00:00Z\"}";
		String commentBody = "{\"text\": \"Good\", \"submittedAt\": \"2026-01-01T00:00:00Z\"}";

		// when teacher A sends PUT and DELETE of the verdict and of the comment for it
		List<Response> responses = verdictAndComment(teacher, open, open.item(), verdictBody, commentBody);
		List<Response> noAnswer = verdictAndComment(teacher, open, without, verdictBody, commentBody);

		List<Response> withAnswer = verdictAndComment(teacher, open, answered, verdictBody, commentBody);

		// then each is 404 NOT_FOUND as with no answer and the row is unchanged
		for (int i = 0; i < responses.size(); i++) {
			assertNotFoundResponse(responses.get(i));
			assertEquals(bodyOf(noAnswer.get(i)), bodyOf(responses.get(i)));
		}
		assertEquals(409, withAnswer.get(0).statusCode(), withAnswer.get(0).asString());
		assertEquals(rows, unfinished().all());
		assertNull(readAnswer(open.student(), open.item()));
	}

	private static List<Response> verdictAndComment(TestClient teacher, Open open, UUID item, String verdictBody,
			String commentBody) {
		String path = "/api/teacher/courses/" + open.course() + "/students/" + open.student() + "/lessons/"
				+ open.lesson() + "/items/" + item + "/answer";
		return List.of(
				teacher.put(path + "/verdict", verdictBody),
				teacher.delete(path + "/verdict"),
				teacher.put(path + "/comment", commentBody),
				teacher.delete(path + "/comment"));
	}
}
