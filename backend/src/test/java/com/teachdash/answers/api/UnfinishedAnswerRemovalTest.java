package com.teachdash.answers.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

import com.teachdash.answers.support.AnswerUnitApiTest;
import com.teachdash.answers.support.UnfinishedAnswers;
import com.teachdash.answers.support.UnfinishedAnswers.Row;
import com.teachdash.items.support.MoveRequests;
import com.teachdash.support.TestClient;

/** answers R15, R16 and R25: what removes and what keeps an unfinished answer. */
class UnfinishedAnswerRemovalTest extends AnswerUnitApiTest {

	private UnfinishedAnswers unfinished() {
		return new UnfinishedAnswers(jdbc, clock);
	}

	private UUID gapItem(Open open, UUID part, int position) {
		return createGapFillItem(open.teacher(), part, "Item " + position, position, 1, gap("cat"));
	}

	private static String lessonAnswersPath(UUID course, UUID lesson) {
		return "/api/student/courses/" + course + "/lessons/" + lesson + "/answers";
	}

	private Set<String> unfinishedKeys() {
		return unfinished().all().stream()
				.map(row -> answerKey(row.studentId(), row.itemId()))
				.collect(Collectors.toSet());
	}

	private List<Row> rowsOf(UUID student) {
		return unfinished().all().stream()
				.filter(row -> row.studentId().equals(student))
				.toList();
	}

	private void seed(UUID student, UUID... items) {
		for (UUID item : items) {
			unfinished().insert(student, item, "[\"ca\"]");
		}
	}

	private static Executable status(Response response, int status) {
		return () -> assertEquals(status, response.statusCode(), response.asString());
	}

	private static Executable refused(Response response, String code) {
		return () -> {
			assertEquals(409, response.statusCode(), response.asString());
			assertEquals(code, tree(response).get("code").asString(), response.asString());
		};
	}

	@Test
	@DisplayName("[answers/R15-S15] An item restart deletes the unfinished answer with or without an answer")
	void anItemRestartDeletesTheUnfinishedAnswerWithOrWithoutAnAnswer() {
		// given a student with two items with no attempt limit, one with an answer and an unfinished row and one with a row only, and an item with maxAttempts 3 with a row only
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID rowOnly = gapItem(open, open.part(), 2);
		UUID limited = gapItem(open, open.part(), 3);
		setMaxAttempts(limited, 3);
		List<UUID> items = List.of(open.item(), rowOnly, limited);
		createAnswer(open.student(), open.item(), "wrong", "[\"dog\"]");
		// and another student with other values in unfinished rows of the same items
		UUID boris = anotherOpenStudent(open, "Boris", "boris@example.com");
		items.forEach(item -> unfinished().insert(boris, item, "[\"co\"]"));
		List<Row> borisRows = unfinished().all();
		items.forEach(item -> seed(open.student(), item));
		TestClient anna = loggedInAs("anna@example.com");

		// when the student sends the item DELETE for each, and again
		List<Response> responses = new ArrayList<>();
		for (int i = 0; i < 2; i++) {
			items.forEach(item -> responses.add(anna.delete(answerPath(open.course(), open.lesson(), item))));
		}

		// then all are 204 and no item has an answer or a row of the student
		List<Executable> checks = new ArrayList<>();
		responses.forEach(response -> checks.add(status(response, 204)));
		items.forEach(item -> checks.add(() -> assertNull(readAnswer(open.student(), item))));
		checks.add(() -> assertEquals(borisRows, unfinished().all(), "only the other student's rows, unchanged"));
		assertAll(checks);
	}

	@Test
	@DisplayName("[answers/R15-S16] A lesson restart removes the unfinished answers it may")
	void aLessonRestartRemovesTheUnfinishedAnswersItMay() {
		// given unfinished rows of a student for: a plain item with no answer, a limited item with no answer, a limited item with an answer, a locked item, a teacher-only item, an item of a hidden part, and a plain item of another open lesson
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID limited = gapItem(open, open.part(), 2);
		UUID answered = gapItem(open, open.part(), 3);
		UUID locked = gapItem(open, open.part(), 4);
		UUID teacherOnly = gapItem(open, open.part(), 5);
		UUID hiddenPart = createPart(open.teacher(), open.lesson(), "Hidden", 2);
		UUID hidden = gapItem(open, hiddenPart, 1);
		setMaxAttempts(limited, 3);
		setMaxAttempts(answered, 3);
		used(open.student(), answered, 1);
		createHomework(open.teacher(), open.course(), open.student(), null, null, null, "on review",
				Instant.now(clock), locked);
		hideItem(teacherOnly);
		hidePart(hiddenPart);
		UUID otherLesson = createLesson(open.teacher(), open.course(), "Other", 2);
		createAccess(open.course(), open.student(), otherLesson);
		UUID elsewhere = gapItem(open, createPart(open.teacher(), otherLesson, "Other part", 1), 1);
		seed(open.student(), open.item(), limited, answered, locked, teacherOnly, hidden, elsewhere);
		// and another student with other values in unfinished rows of the two items whose row goes
		UUID boris = anotherOpenStudent(open, "Boris", "boris@example.com");
		unfinished().insert(boris, open.item(), "[\"co\"]");
		unfinished().insert(boris, limited, "[\"co\"]");
		List<Row> borisRows = rowsOf(boris);
		TestClient anna = loggedInAs("anna@example.com");

		// when the student sends the lesson DELETE of the lesson that holds the first six
		Response restarted = anna.delete(lessonAnswersPath(open.course(), open.lesson()));

		// then it is 204, the first two rows are gone, the other five stay and the other student's rows are unchanged
		assertAll(
				status(restarted, 204),
				() -> assertEquals(Set.of(
						answerKey(open.student(), answered),
						answerKey(open.student(), locked),
						answerKey(open.student(), teacherOnly),
						answerKey(open.student(), hidden),
						answerKey(open.student(), elsewhere),
						answerKey(boris, open.item()),
						answerKey(boris, limited)), unfinishedKeys()),
				() -> assertEquals(borisRows, rowsOf(boris)));
	}

	@Test
	@DisplayName("[answers/R15-S17] A refused restart keeps the unfinished answer")
	void aRefusedRestartKeepsTheUnfinishedAnswer() {
		// given a locked item and a limited item with a stored answer, each with an unfinished row
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID limited = gapItem(open, open.part(), 2);
		createHomework(open.teacher(), open.course(), open.student(), null, null, null, "on review",
				Instant.now(clock), open.item());
		setMaxAttempts(limited, 3);
		used(open.student(), limited, 1);
		seed(open.student(), open.item(), limited);
		List<Row> rows = unfinished().all();
		TestClient anna = loggedInAs("anna@example.com");

		// when the student sends the item DELETE for each
		Response locked = anna.delete(answerPath(open.course(), open.lesson(), open.item()));
		Response notAllowed = anna.delete(answerPath(open.course(), open.lesson(), limited));

		// then the responses are 409 HOMEWORK_LOCKED and 409 RESTART_NOT_ALLOWED and both rows stay
		assertAll(
				refused(locked, "HOMEWORK_LOCKED"),
				refused(notAllowed, "RESTART_NOT_ALLOWED"),
				() -> assertEquals(rows, unfinished().all()));
	}

	@Test
	@DisplayName("[answers/R16-S11] A reset removes an unfinished answer that has no answer, locked and teacher-only included")
	void aResetRemovesAnUnfinishedAnswerThatHasNoAnswer() {
		// given a student with unfinished rows and no answers for a plain item, a locked item and a teacher-only item of one lesson and for an item of another lesson, and a row of another student
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID locked = gapItem(open, open.part(), 2);
		UUID teacherOnly = gapItem(open, open.part(), 3);
		Placed other = openLesson(open, "Second", 2);
		UUID boris = anotherOpenStudent(open, "Борис", "boris@example.com");
		createHomework(open.teacher(), open.course(), open.student(), null, null, null, "on review",
				Instant.now(clock), locked);
		hideItem(teacherOnly);
		seed(open.student(), open.item(), locked, teacherOnly, other.item());
		seed(boris, open.item());
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A resets the plain item twice and then the lesson
		Response first = teacher.delete(resetItemPath(open, open.lesson(), open.item()));
		Response second = teacher.delete(resetItemPath(open, open.lesson(), open.item()));
		Set<String> afterItemResets = unfinishedKeys();
		Response lesson = teacher.delete(resetLessonPath(open, open.lesson()));

		// then all are 204, the three rows of the first lesson are gone and the other two stay
		assertAll(
				status(first, 204),
				status(second, 204),
				status(lesson, 204),
				() -> assertEquals(Set.of(
						answerKey(open.student(), locked),
						answerKey(open.student(), teacherOnly),
						answerKey(open.student(), other.item()),
						answerKey(boris, open.item())), afterItemResets),
				() -> assertEquals(Set.of(
						answerKey(open.student(), other.item()),
						answerKey(boris, open.item())), unfinishedKeys()));
	}

	@Test
	@DisplayName("[answers/R25-S19] Unfinished answers go with their data")
	void unfinishedAnswersGoWithTheirData() {
		// given unfinished rows of students for items that are then removed by an item delete, a part delete, a lesson delete, a course delete, an unassign, a student removal and a teacher deactivation
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID keptItem = gapItem(open, open.part(), 2);
		UUID goingPart = createPart(open.teacher(), open.lesson(), "Going part", 2);
		UUID inPart = gapItem(open, goingPart, 1);
		Placed lesson = openLesson(open, "Going lesson", 2);
		Open course = openGapFillFor(open.teacher(), "Going course", "en", "en", "Carl", "carl@example.com",
				"Course item", gap("cat"));
		Open unassigned = openGapFillFor(open.teacher(), "Unassigned from", "en", "en", "Dora", "dora@example.com",
				"Unassign item", gap("cat"));
		UUID removed = anotherOpenStudent(open, "Erik", "erik@example.com");
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		Open deactivated = openGapFillFor(teacherB, "Grammar B", "en", "en", "Fred", "fred@example.com", "B item",
				gap("cat"));
		seed(open.student(), open.item(), keptItem, inPart, lesson.item());
		seed(course.student(), course.item());
		seed(unassigned.student(), unassigned.item());
		seed(removed, keptItem);
		seed(deactivated.student(), deactivated.item());
		TestClient teacher = loggedInAs("a@example.com");
		TestClient admin = loggedInAdmin();
		List<String> expected = new ArrayList<>(List.of(
				answerKey(open.student(), open.item()),
				answerKey(open.student(), keptItem),
				answerKey(open.student(), inPart),
				answerKey(open.student(), lesson.item()),
				answerKey(course.student(), course.item()),
				answerKey(unassigned.student(), unassigned.item()),
				answerKey(removed, keptItem),
				answerKey(deactivated.student(), deactivated.item())));
		assertEquals(Set.copyOf(expected), unfinishedKeys());
		String lessons = "/api/teacher/courses/" + open.course() + "/lessons/";

		// when each removal is done
		// then every row of the removed item or assignment is gone, rows of other items and students stay, and no removal is a 500
		assertRemoves(teacher.delete(itemUrl(open.course(), open.lesson(), open.part(), open.item())),
				expected, answerKey(open.student(), open.item()));
		assertRemoves(teacher.delete(lessons + open.lesson() + "/parts/" + goingPart),
				expected, answerKey(open.student(), inPart));
		assertRemoves(teacher.delete(lessons + lesson.lesson()),
				expected, answerKey(open.student(), lesson.item()));
		assertRemoves(teacher.delete("/api/teacher/courses/" + course.course()),
				expected, answerKey(course.student(), course.item()));
		assertRemoves(
				teacher.delete("/api/teacher/courses/" + unassigned.course() + "/students/" + unassigned.student()),
				expected, answerKey(unassigned.student(), unassigned.item()));
		assertRemoves(teacher.delete("/api/teacher/students/" + removed),
				expected, answerKey(removed, keptItem));
		assertRemoves(admin.post("/api/admin/teachers/" + teacherB + "/deactivate"),
				expected, answerKey(deactivated.student(), deactivated.item()));
	}

	private void assertRemoves(Response removal, List<String> expected, String gone) {
		assertEquals(204, removal.statusCode(), removal.asString());
		expected.remove(gone);
		assertEquals(Set.copyOf(expected), unfinishedKeys(), "after removing " + gone);
	}

	@Test
	@DisplayName("[answers/R25-S20] A closed lesson, a hidden item and a move inside the lesson keep the row")
	void aClosedLessonAHiddenItemAndAMoveInsideTheLessonKeepTheRow() {
		// given an unfinished row of a student for each of three items of a lesson
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID secondPart = createPart(open.teacher(), open.lesson(), "Second", 2);
		UUID thirdPart = createPart(open.teacher(), open.lesson(), "Third", 3);
		UUID fourthPart = createPart(open.teacher(), open.lesson(), "Fourth", 4);
		UUID inHiddenPart = gapItem(open, secondPart, 1);
		UUID moved = gapItem(open, thirdPart, 1);
		unfinished().insert(open.student(), open.item(), "[\"one\"]");
		unfinished().insert(open.student(), inHiddenPart, "[\"two\"]");
		unfinished().insert(open.student(), moved, "[\"three\"]");
		List<Row> rows = unfinished().all();
		TestClient teacher = loggedInAs("a@example.com");
		TestClient anna = loggedInAs("anna@example.com");
		String teacherOnly = itemUrl(open.course(), open.lesson(), open.part(), open.item()) + "/teacher-only";
		String hidden = "/api/teacher/courses/" + open.course() + "/lessons/" + open.lesson() + "/parts/" + secondPart
				+ "/hidden";

		// when teacher A closes the lesson, marks one item teacher-only, hides the part of another and moves the third to another part of the same lesson
		teacher.delete("/api/teacher/courses/" + open.course() + "/students/" + open.student() + "/lessons/"
				+ open.lesson() + "/access").then().statusCode(204);
		teacher.put(teacherOnly, "{}").then().statusCode(200);
		teacher.put(hidden, "{}").then().statusCode(200);
		teacher.post(MoveRequests.path(open.course(), open.lesson(), thirdPart, moved),
				MoveRequests.targetBody(open.course(), open.lesson(), fourthPart, 1)).then().statusCode(200);
		List<Row> kept = unfinished().all();
		createAccess(open.course(), open.student(), open.lesson());
		teacher.delete(teacherOnly).then().statusCode(200);
		teacher.delete(hidden).then().statusCode(200);
		Response read = anna.get(UnfinishedAnswers.studentReadPath(open.course(), open.lesson()));

		// then all three rows stay, and after the lesson is opened and the items are shown again the student reads them
		assertEquals(rows, kept);
		assertEquals(200, read.statusCode(), read.asString());
		List<String> entries = new ArrayList<>();
		for (JsonNode entry : tree(read)) {
			entries.add(entry.get("itemId").asString() + " " + entry.get("answer"));
		}
		assertEquals(List.of(
				open.item() + " [\"one\"]",
				inHiddenPart + " [\"two\"]",
				moved + " [\"three\"]"), entries);
	}
}
