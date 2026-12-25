package com.teachdash.notifications.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

import com.teachdash.media.support.LogCapture;
import com.teachdash.notifications.support.NotificationApiTest.NotificationRow;
import com.teachdash.notifications.support.NotificationApiTest.Stored;
import com.teachdash.notifications.support.StudentEventNotificationApiTest;

/** notifications R5: the student is notified of homework and answer events. */
class HomeworkStudentNotificationTest extends StudentEventNotificationApiTest {

	@Test
	@DisplayName("[notifications/R5-S1] A created homework notifies the student, with nulls when not given")
	void aCreatedHomeworkNotifiesTheStudentWithNullsWhenNotGiven() {
		// given the clock fixed, "Maria Jones" with "Anna Smith" and "Ольга Петрова" with "Анна Иванова", with
		// answerable items in open lessons
		Fixture maria = english(1);
		Fixture olga = russian(2);
		Instant now = Instant.now(clock);
		UUID lessonTwo = createLesson(maria.teacher(), maria.course(), "Food", 2);
		createAccess(maria.course(), maria.student(), lessonTwo);
		UUID partTwo = createPart(maria.teacher(), lessonTwo, "Part", 1);
		UUID first = gapFill(maria, "One");
		UUID second = freeText(maria, partTwo, "Two");
		UUID titledItem = gapFill(olga, "Первое");
		UUID bareItem = gapFill(olga, "Второе");

		// when "Maria Jones" creates a homework with everything and "Ольга Петрова" one with a title and one bare
		Response full = create(maria.teacherClient(), maria,
				createBody("  Week 1  ", "Read it twice", "2027-01-15", first, second));
		Response titled = create(olga.teacherClient(), olga, createBody("Неделя 1", null, null, titledItem));
		Response bare = create(olga.teacherClient(), olga, createBody(null, null, null, bareItem));

		// then all three responses are 201
		assertEquals(List.of(201, 201, 201), List.of(full.statusCode(), titled.statusCode(), bare.statusCode()),
				full.asString() + titled.asString() + bare.asString());
		// and exactly three notifications are stored, with the exact values and the nulls present
		List<NotificationRow> rows = readNotifications();
		assertEquals(3, rows.size(), "stored notifications: " + rows);
		assertEquals(Set.of(
				assigned(maria, idOf(full), "Week 1", "2027-01-15", now),
				assigned(olga, idOf(titled), "Неделя 1", null, now),
				assigned(olga, idOf(bare), null, null, now)),
				rows.stream().map(NotificationRow::stored).collect(Collectors.toSet()));
		for (NotificationRow row : rows) {
			assertTrue(row.params().has("title") && row.params().has("dueDate"), row.params().toString());
		}
		// and each student lists their own, with the nulls, and the teachers' lists are empty
		assertLists(listNotifications(maria.studentClient()), readNotificationsOf(maria.student()), 1);
		assertLists(listNotifications(olga.studentClient()), readNotificationsOf(olga.student()), 2);
		assertInbox(listNotifications(maria.teacherClient()));
		assertInbox(listNotifications(olga.teacherClient()));
	}

	@Test
	@DisplayName("[notifications/R5-S2] A return and a completion notify the student")
	void aReturnAndACompletionNotifyTheStudent() {
		// given a student with two homework on review, one with an item not done and one with every item done
		Fixture olga = russian(1);
		Instant now = Instant.now(clock);
		UUID open = gapFill(olga, "Open");
		UUID kept = gapFill(olga, "Kept");
		UUID done = gapFill(olga, "Done");
		UUID returned = createHomework(olga.teacher(), olga.course(), olga.student(), null, null, null, "on review",
				now, open, kept);
		setItemState(returned, open, "todo");
		setItemState(returned, kept, "todo");
		UUID completed = createHomework(olga.teacher(), olga.course(), olga.student(), null, null, null, "on review",
				now, done);
		setItemState(completed, done, "done");

		// when the teacher sends a state PUT to an item of each, returns the first and completes the second
		Response redo = olga.teacherClient().put(statePath(olga.course(), olga.student(), returned, open),
				"{\"state\": \"redo\"}");
		Response stillDone = olga.teacherClient().put(statePath(olga.course(), olga.student(), completed, done),
				STATE_DONE);
		long afterStates = countNotifications();
		Response back = olga.teacherClient().post(returnPath(olga.course(), olga.student(), returned),
				commentBody("Перепиши ещё раз"));
		Response finished = olga.teacherClient().post(completePath(olga.course(), olga.student(), completed), "{}");

		// then every response is 204 and the state PUTs add no notification
		assertEquals(List.of(204, 204, 204, 204), List.of(redo.statusCode(), stillDone.statusCode(),
				back.statusCode(), finished.statusCode()));
		assertEquals(0, afterStates, "notifications after the state PUTs");
		// and the student has exactly one HOMEWORK_RETURNED and one HOMEWORK_COMPLETED, with no comment
		List<NotificationRow> rows = readNotifications();
		assertEquals(2, rows.size(), "stored notifications: " + rows);
		assertEquals(Set.of(
				stored(olga, HOMEWORK_RETURNED, json("homeworkId", returned, "teacherName", "Ольга Петрова"), now),
				stored(olga, HOMEWORK_COMPLETED, json("homeworkId", completed, "teacherName", "Ольга Петрова"),
						now)),
				rows.stream().map(NotificationRow::stored).collect(Collectors.toSet()));
	}

	@Test
	@DisplayName("[notifications/R5-S3] A verdict notifies when set or changed")
	void aVerdictNotifiesWhenSetOrChanged() {
		// given a student's answer of a type not checked automatically, with no verdict
		Fixture maria = english(1);
		Instant now = Instant.now(clock);
		UUID item = answeredFreeText(maria);
		String submittedAt = submittedAtOf(maria.student(), item);
		String path = answerReviewPath(maria, maria.lesson(), item, "verdict");

		// when the teacher sends PUT correct, correct, wrong, DELETE, DELETE and PUT wrong
		List<Integer> statuses = new ArrayList<>();
		List<Integer> counts = new ArrayList<>();
		for (String step : new String[] { "correct", "correct", "wrong", null, null, "wrong" }) {
			Response response = step == null ? maria.teacherClient().delete(path)
					: maria.teacherClient().put(path, verdictBody(step, submittedAt));
			statuses.add(response.statusCode());
			counts.add(readNotificationsOfType(ANSWER_CHECKED).size());
		}

		// then every response is 204 and the number after each step is 1, 1, 2, 2, 2 and 3
		assertEquals(List.of(204, 204, 204, 204, 204, 204), statuses);
		assertEquals(List.of(1, 1, 2, 2, 2, 3), counts);
		// and all have the pair and equal params, with no verdict
		assertEquals(3, countNotifications());
		Stored expected = stored(maria, ANSWER_CHECKED,
				answerParams(maria, maria.lesson(), item, "Maria Jones"), now);
		assertEquals(List.of(expected, expected, expected),
				readNotifications().stream().map(NotificationRow::stored).toList());
	}

	@Test
	@DisplayName("[notifications/R5-S4] A comment notifies when set or changed, also on an auto-checked answer")
	void aCommentNotifiesWhenSetOrChangedAlsoOnAnAutoCheckedAnswer() {
		// given a student's answer to a gap-fill item, with no comment, and the log output being captured
		Fixture olga = russian(1);
		Instant now = Instant.now(clock);
		UUID item = answeredGapFill(olga);
		String submittedAt = submittedAtOf(olga.student(), item);
		String path = answerReviewPath(olga, olga.lesson(), item, "comment");
		List<Integer> statuses = new ArrayList<>();
		List<Integer> counts = new ArrayList<>();
		String logged;
		try (LogCapture log = new LogCapture()) {
			// when the teacher sends PUT "Хорошо", the same, "Хорошо!", DELETE and PUT "Хорошо!"
			for (String step : new String[] { "Хорошо", "Хорошо", "Хорошо!", null, "Хорошо!" }) {
				Response response = step == null ? olga.teacherClient().delete(path)
						: olga.teacherClient().put(path, textBody(step, submittedAt));
				statuses.add(response.statusCode());
				counts.add(readNotificationsOfType(ANSWER_COMMENTED).size());
			}
			LoggerFactory.getLogger(getClass()).warn("the capture is on");
			logged = log.text();
		}

		// then every response is 204 and the number after each step is 1, 1, 2, 2 and 3
		assertEquals(List.of(204, 204, 204, 204, 204), statuses);
		assertEquals(List.of(1, 1, 2, 2, 3), counts);
		// and each has exactly the four params, the pair and the student as recipient
		assertEquals(3, countNotifications());
		Stored expected = stored(olga, ANSWER_COMMENTED,
				answerParams(olga, olga.lesson(), item, "Ольга Петрова"), now);
		assertEquals(List.of(expected, expected, expected),
				readNotifications().stream().map(NotificationRow::stored).toList());
		// and neither the params nor the log contains the comment
		for (NotificationRow row : readNotifications()) {
			assertFalse(row.params().toString().contains("Хорошо"), row.params().toString());
		}
		assertTrue(logged.contains("the capture is on"), "the log is captured");
		assertFalse(logged.contains("Хорошо"), "the log holds the comment");
	}

	@Test
	@DisplayName("[notifications/R5-S5] The same verdict and comment on a new submission notify again")
	void theSameVerdictAndCommentOnANewSubmissionNotifyAgain() {
		// given an answer of a type not checked automatically with the verdict wrong and a comment, each with its
		// notification
		Fixture maria = english(1);
		UUID item = answeredFreeText(maria);
		String verdictPath = answerReviewPath(maria, maria.lesson(), item, "verdict");
		String commentPath = answerReviewPath(maria, maria.lesson(), item, "comment");
		String before = submittedAtOf(maria.student(), item);
		List<Integer> statuses = new ArrayList<>();
		statuses.add(maria.teacherClient().put(verdictPath, verdictBody("wrong", before)).statusCode());
		statuses.add(maria.teacherClient().put(commentPath, textBody("Try again", before)).statusCode());
		int checkedBefore = readNotificationsOfType(ANSWER_CHECKED).size();
		int commentedBefore = readNotificationsOfType(ANSWER_COMMENTED).size();
		testClock().advance(Duration.ofMinutes(1));

		// when the student submits the item again and the teacher sets the same verdict and comment on it
		statuses.add(submitRaw(maria.studentClient(), maria.course(), maria.lesson(), item,
				"{\"answer\": \"I get up at 8.\"}").statusCode());
		String after = submittedAtOf(maria.student(), item);
		statuses.add(maria.teacherClient().put(verdictPath, verdictBody("wrong", after)).statusCode());
		statuses.add(maria.teacherClient().put(commentPath, textBody("Try again", after)).statusCode());

		// then every response succeeds
		assertEquals(List.of(204, 204, 200, 204, 204), statuses);
		assertFalse(before.equals(after), "the second submission is a new one");
		// and each notification was there before, and the student has two of each
		assertEquals(1, checkedBefore, "ANSWER_CHECKED of the first verdict");
		assertEquals(1, commentedBefore, "ANSWER_COMMENTED of the first comment");
		assertEquals(2, readNotificationsOfType(ANSWER_CHECKED).size());
		assertEquals(2, readNotificationsOfType(ANSWER_COMMENTED).size());
		assertEquals(4, readNotificationsOf(maria.student()).size());
		assertEquals(4, countNotifications());
	}

	@Test
	@DisplayName("[notifications/R5-S6] A closed lesson and a hidden item still notify, with ids only")
	void aClosedLessonAndAHiddenItemStillNotifyWithIdsOnly() {
		// given answers of types not checked automatically, one in a lesson closed since and one whose item was made
		// teacher-only since, with Russian lesson and item titles
		Fixture olga = russian(1);
		UUID closedLesson = createLesson(olga.teacher(), olga.course(), "Басни Крылова", 2);
		createAccess(olga.course(), olga.student(), closedLesson);
		UUID closedItem = freeText(olga, createPart(olga.teacher(), closedLesson, "Часть", 1), "Сочинение о басне");
		createAnswer(olga.student(), closedItem, "unchecked", "\"Ворона.\"");
		UUID hiddenItem = freeText(olga, olga.part(), "Скрытое сочинение");
		createAnswer(olga.student(), hiddenItem, "unchecked", "\"Лиса.\"");
		closeLesson(olga.course(), olga.student(), closedLesson);
		hideItem(hiddenItem);

		// when the teacher sets a verdict and a comment on each
		List<Integer> statuses = new ArrayList<>();
		for (UUID[] target : new UUID[][] { { closedLesson, closedItem }, { olga.lesson(), hiddenItem } }) {
			String submittedAt = submittedAtOf(olga.student(), target[1]);
			statuses.add(olga.teacherClient().put(answerReviewPath(olga, target[0], target[1], "verdict"),
					verdictBody("correct", submittedAt)).statusCode());
			statuses.add(olga.teacherClient().put(answerReviewPath(olga, target[0], target[1], "comment"),
					textBody("Молодец", submittedAt)).statusCode());
		}

		// then all four responses are 204
		assertEquals(List.of(204, 204, 204, 204), statuses);
		// and the student has two of each, with ids and the teacher name only
		JsonNode closed = answerParams(olga, closedLesson, closedItem, "Ольга Петрова");
		JsonNode hidden = answerParams(olga, olga.lesson(), hiddenItem, "Ольга Петрова");
		assertEquals(4, countNotifications());
		assertEquals(4, readNotificationsOf(olga.student()).size());
		for (String type : List.of(ANSWER_CHECKED, ANSWER_COMMENTED)) {
			List<NotificationRow> rows = readNotificationsOfType(type);
			assertEquals(2, rows.size(), type);
			assertEquals(Set.of(closed, hidden),
					rows.stream().map(NotificationRow::params).collect(Collectors.toSet()), type);
		}
	}

	@Test
	@DisplayName("[notifications/R5-S7] Other changes of a homework notify nobody and leave the notification as it was")
	void otherChangesOfAHomeworkNotifyNobodyAndLeaveTheNotificationAsItWas() {
		// given a homework created by the teacher, with its one HOMEWORK_ASSIGNED
		Fixture maria = english(1);
		Instant now = Instant.now(clock);
		UUID first = gapFill(maria, "One");
		UUID second = gapFill(maria, "Two");
		Response created = create(maria.teacherClient(), maria, createBody("Week 1", null, "2027-01-15", first));
		assertEquals(201, created.statusCode(), created.asString());
		UUID homework = idOf(created);
		List<NotificationRow> before = readNotifications();
		testClock().advance(Duration.ofHours(1));

		// when the teacher changes title and due date, adds and removes an item, is renamed and deletes the homework
		Response patched = maria.teacherClient().patch(homeworkPath(maria.course(), maria.student(), homework),
				"{\"title\": \"Week 2\", \"instruction\": null, \"dueDate\": \"2027-02-01\"}");
		Response added = maria.teacherClient()
				.put(homeworkItemPath(maria.course(), maria.student(), homework, second));
		Response removed = maria.teacherClient()
				.delete(homeworkItemPath(maria.course(), maria.student(), homework, first));
		rename(maria.teacher(), "Maria Brown");
		Response deleted = maria.teacherClient().delete(homeworkPath(maria.course(), maria.student(), homework));

		// then every response succeeds
		assertEquals(List.of(200, 200, 200, 204), List.of(patched.statusCode(), added.statusCode(),
				removed.statusCode(), deleted.statusCode()));
		// and the student still has exactly that one notification, unchanged with the old title, date and name
		assertEquals(1, before.size(), "the create gave one notification: " + before);
		assertEquals(assigned(maria, homework, "Week 1", "2027-01-15", now), before.get(0).stored());
		assertEquals(before, readNotifications());
	}

	private static UUID idOf(Response response) {
		return UUID.fromString(response.jsonPath().getString("id"));
	}

	private static Stored stored(Fixture f, String type, JsonNode params, Instant createdAt) {
		return new Stored(f.student(), type, params, f.teacher(), f.student(), createdAt, null);
	}

	private static Stored assigned(Fixture f, UUID homework, String title, String dueDate, Instant createdAt) {
		return stored(f, HOMEWORK_ASSIGNED, json("homeworkId", homework, "courseId", f.course(), "title", title,
				"dueDate", dueDate, "teacherName", f.teacherName()), createdAt);
	}

	/** The list holds exactly these stored notifications, unread, with their type and params. */
	private static void assertLists(Response response, List<NotificationRow> rows, int total) {
		response.then().statusCode(200);
		assertEquals(total, rows.size(), "stored: " + rows);
		JsonNode body = tree(response);
		assertEquals(total, body.get("total").asInt());
		assertEquals(total, body.get("items").size());
		assertAll(rows.stream().map(row -> () -> {
			JsonNode item = body.get("items").valueStream()
					.filter(candidate -> candidate.get("id").asString().equals(row.id().toString()))
					.findFirst()
					.orElseThrow();
			assertEquals(row.type(), item.get("type").asString());
			assertEquals(row.params(), item.get("params"));
			assertFalse(item.get("read").asBoolean());
		}));
	}
}
