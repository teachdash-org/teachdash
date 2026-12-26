package com.teachdash.answers.api;

import static com.teachdash.items.support.UncheckedTestPayloads.freeDayEnglish;
import static com.teachdash.items.support.UncheckedTestPayloads.unchecked;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.homework.support.HomeworkReviewApiTest;
import com.teachdash.items.support.ChoicePayloads;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** item-test R5: homework, progress and group results with an answer to an unchecked test item. */
class UncheckedTestHomeworkTest extends HomeworkReviewApiTest {

	private static final String ANSWER = "{\"answer\": [[0, 2, 4]]}";

	private static void assertUncheckedSubmit(String name, Response response) {
		assertAll(name,
				() -> assertEquals(200, response.statusCode(), response.asString()),
				() -> assertEquals("unchecked", response.jsonPath().getString("result")));
	}

	/** The unchecked, correct and wrong counts of a totals or results node. */
	private static void assertCountedUnchecked(String name, JsonNode node) {
		assertAll(name,
				() -> assertEquals(1, node.get("unchecked").asInt(), "unchecked of " + node),
				() -> assertEquals(0, node.get("correct").asInt(), "correct of " + node),
				() -> assertEquals(0, node.get("wrong").asInt(), "wrong of " + node));
	}

	@Test
	@DisplayName("[item-test/R5-S15] Homework, progress and group results treat the answer as unchecked")
	void homeworkProgressAndGroupResultsTreatTheAnswerAsUnchecked() {
		// given a student in a group of teacher A, with an open lesson holding an unchecked item in the student's new homework
		Setup setup = englishSetup();
		UUID item = createItem(setup.teacher(), setup.part(), "test", "Quiz",
				ChoicePayloads.json(unchecked(freeDayEnglish())), 1, 1);
		UUID group = insertGroup(setup.teacher(), "Morning");
		insertGroupCourse(group, setup.course());
		insertGroupLesson(group, setup.lesson());
		insertGroupMember(group, setup.student());
		UUID homework = homeworkOf(setup.teacher(), setup.course(), setup.student(), "new", item);
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");

		// when the student submits, sends the homework and submits again, and teacher A and the student read
		Response first = submitRaw(student, setup.course(), setup.lesson(), item, ANSWER);
		Response sent = sendHomework(student, homework);
		Response second = submitRaw(student, setup.course(), setup.lesson(), item, ANSWER);
		Response read = teacher.get(homeworkPath(setup.course(), setup.student(), homework));
		Response teacherProgress = teacher
				.get("/api/teacher/courses/" + setup.course() + "/students/" + setup.student() + "/progress");
		Response studentProgress = student.get("/api/student/courses/" + setup.course() + "/progress");
		Response results = teacher.get("/api/teacher/groups/" + group + "/lessons/" + setup.lesson() + "/results");
		// and teacher A marks the item redo and returns the homework, and the student submits
		Response redo = putState(teacher, statePath(setup.course(), setup.student(), homework, item),
				"{\"state\": \"redo\"}");
		Response returned = teacher.post(returnPath(setup.course(), setup.student(), homework), VALID_COMMENT);
		Response afterReturn = submitRaw(student, setup.course(), setup.lesson(), item, ANSWER);

		// then the first submit is unchecked, the second locked, and the homework's answer is unchecked without marks
		assertNoContentBody(sent);
		assertNoContentBody(redo);
		assertNoContentBody(returned);
		assertAll(
				() -> assertUncheckedSubmit("the first submit", first),
				() -> assertPlainError(second, 409, "HOMEWORK_LOCKED"),
				() -> {
					read.then().statusCode(200);
					JsonNode answer = tree(read).get("items").get(0).get("answer");
					assertAll("the homework's answer",
							() -> assertEquals("unchecked", answer.get("result").asString()),
							() -> assertEquals(json("null"), answer.get("marks")));
				},
				// and both progress totals and the group results count it as unchecked
				() -> assertCountedUnchecked("teacher progress", tree(teacherProgress).get("total")),
				() -> assertCountedUnchecked("student progress", tree(studentProgress).get("total")),
				() -> {
					results.then().statusCode(200);
					JsonNode counted = tree(results).get("items").get(0);
					assertAll(
							() -> assertEquals(item.toString(), counted.get("itemId").asString()),
							() -> assertCountedUnchecked("group results", counted),
							() -> assertEquals(0, counted.get("notAnswered").asInt()));
				},
				// and the submit after the return is unchecked
				() -> assertUncheckedSubmit("after the return", afterReturn));
	}
}
