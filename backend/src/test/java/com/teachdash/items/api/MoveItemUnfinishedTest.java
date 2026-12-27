package com.teachdash.items.api;

import static com.teachdash.items.support.MoveRequests.path;
import static com.teachdash.items.support.MoveRequests.targetBody;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;

import com.teachdash.answers.support.AnswersApiTest;
import com.teachdash.answers.support.UnfinishedAnswers;
import com.teachdash.answers.support.UnfinishedAnswers.Row;
import com.teachdash.support.TestClient;

/** items R11: what a move does to the unfinished answers of the item. */
class MoveItemUnfinishedTest extends AnswersApiTest {

	private UnfinishedAnswers unfinished() {
		return new UnfinishedAnswers(jdbc, clock);
	}

	@Test
	@DisplayName("[items/R11-S10] A move to another lesson deletes the unfinished answers, also of students with no answer")
	void aMoveToAnotherLessonDeletesTheUnfinishedAnswers() {
		// given an item with an answer of "Anna", an unfinished row of "Борис" who has no answer, and a row of "Anna" for another item
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID boris = anotherOpenStudent(open, "Борис", "boris@example.com");
		UUID second = createGapFillItem(open.teacher(), open.part(), "Second", 2, 1, gap("cat"));
		UUID other = createGapFillItem(open.teacher(), open.part(), "Other", 3, 1, gap("cat"));
		for (UUID item : List.of(open.item(), second)) {
			createAnswer(open.student(), item, "wrong", "[\"dog\"]");
			unfinished().insert(open.student(), item, "[\"ca\"]");
			unfinished().insert(boris, item, "[\"do\"]");
		}
		unfinished().insert(open.student(), other, "[\"co\"]");
		Row kept = unfinished().row(open.student(), other);
		UUID lesson = createLesson(open.teacher(), open.course(), "Nouns", 2);
		UUID part = createPart(open.teacher(), lesson, "New", 1);
		UUID course = createCourse(open.teacher(), "English B2", "en", "en");
		UUID courseLesson = createLesson(open.teacher(), course, "Verbs", 1);
		UUID coursePart = createPart(open.teacher(), courseLesson, "Old", 1);
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A moves the first item to another lesson of the same course, and in a second run of another course
		Response sameCourse = teacher.post(path(open.course(), open.lesson(), open.part(), open.item()),
				targetBody(open.course(), lesson, part, 1));
		Response otherCourse = teacher.post(path(open.course(), open.lesson(), open.part(), second),
				targetBody(course, courseLesson, coursePart, 1));

		// then it is 200, both students' rows of the moved item are gone and the other row stays
		assertAll(
				() -> assertEquals(200, sameCourse.statusCode(), sameCourse.asString()),
				() -> assertEquals(200, otherCourse.statusCode(), otherCourse.asString()),
				() -> assertNull(readAnswer(open.student(), open.item())),
				() -> assertNull(readAnswer(open.student(), second)),
				() -> assertEquals(List.of(kept), unfinished().all()));
	}

	@Test
	@DisplayName("[items/R11-S11] A move inside one lesson keeps the unfinished answers")
	void aMoveInsideOneLessonKeepsTheUnfinishedAnswers() {
		// given an item with an unfinished row
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		unfinished().insert(open.student(), open.item(), "[\"ca\"]");
		List<Row> rows = unfinished().all();
		UUID part = createPart(open.teacher(), open.lesson(), "Reading", 2);
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A moves it to another part of the same lesson
		Response moved = teacher.post(path(open.course(), open.lesson(), open.part(), open.item()),
				targetBody(open.course(), open.lesson(), part, 1));

		// then the row stays unchanged
		assertEquals(200, moved.statusCode(), moved.asString());
		assertEquals(part, readItem(open.item()).partId());
		assertEquals(rows, unfinished().all());
	}
}
