package com.teachdash.notifications.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.function.Function;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import io.restassured.response.Response;

import com.teachdash.media.support.LogCapture;
import com.teachdash.notifications.support.NotificationApiTest.NotificationRow;
import com.teachdash.notifications.support.NotificationApiTest.Stored;
import com.teachdash.notifications.support.StudentEventNotificationApiTest;
import com.teachdash.support.Parallel;
import com.teachdash.support.TestClient;

/** notifications R5: refused, failed, parallel and waiting teacher calls. */
class HomeworkStudentNotificationFailureTest extends StudentEventNotificationApiTest {

	private static final String TITLE = "Секретное задание";

	private static final String COMMENT = "секретный комментарий";

	@Test
	@DisplayName("[notifications/R5-S8] A refused call notifies nobody")
	void aRefusedCallNotifiesNobody() {
		// given teacher A with a student, a new homework, an answer of a type not checked automatically and one of an
		// auto-checked type, and teacher B with a student
		Fixture a = english(1);
		Fixture b = russian(2);
		UUID taken = gapFill(a, "Taken");
		UUID fresh = createHomework(a.teacher(), a.course(), a.student(), taken);
		UUID essay = answeredFreeText(a);
		UUID gapAnswer = answeredGapFill(a);
		String essayAt = submittedAtOf(a.student(), essay);
		String gapAt = submittedAtOf(a.student(), gapAnswer);
		String oldAt = Instant.parse(essayAt).minusSeconds(60).toString();
		List<Function<TestClient, Response>> foreign = new ArrayList<>();
		for (Call call : Call.values()) {
			foreign.add(prepare(b, call, "Week 1", "Fine"));
		}
		TestClient teacher = a.teacherClient();
		String verdict = answerReviewPath(a, a.lesson(), essay, "verdict");
		String autoVerdict = answerReviewPath(a, a.lesson(), gapAnswer, "verdict");
		String comment = answerReviewPath(a, a.lesson(), essay, "comment");

		// when teacher A makes every refused call
		List<Response> responses = new ArrayList<>();
		responses.add(create(teacher, a, createBody(null, null, null, UUID.randomUUID())));
		responses.add(create(teacher, a, createBody(null, null, null)));
		responses.add(create(teacher, a, createBody(null, null, null, taken)));
		responses.add(teacher.post(returnPath(a.course(), a.student(), fresh), VALID_COMMENT));
		responses.add(teacher.post(completePath(a.course(), a.student(), fresh), VALID_COMMENT));
		responses.add(teacher.put(verdict, verdictBody("wrong", oldAt)));
		responses.add(teacher.put(autoVerdict, verdictBody("wrong", gapAt)));
		responses.add(teacher.put(verdict, verdictBody("maybe", essayAt)));
		responses.add(teacher.put(comment, textBody("   ", essayAt)));
		responses.add(teacher.put(comment, textBody("Fine", oldAt)));
		for (Function<TestClient, Response> call : foreign) {
			responses.add(call.apply(teacher));
		}
		long afterRefusals = countNotifications();

		// then the statuses and codes are as listed and no notification is stored
		List<String> expected = List.of(
				"404 NOT_FOUND", "400 VALIDATION_FAILED", "409 ITEM_IN_HOMEWORK",
				"409 HOMEWORK_NOT_ON_REVIEW", "409 HOMEWORK_NOT_ON_REVIEW",
				"409 ANSWER_CHANGED", "409 ANSWER_AUTO_CHECKED", "400 VALIDATION_FAILED",
				"400 VALIDATION_FAILED", "409 ANSWER_CHANGED",
				"404 NOT_FOUND", "404 NOT_FOUND", "404 NOT_FOUND", "404 NOT_FOUND", "404 NOT_FOUND");
		assertEquals(expected, responses.stream().map(HomeworkStudentNotificationFailureTest::outcome).toList());
		assertEquals(0, afterRefusals, "notifications after the refused calls");

		// when teacher A then makes a valid create
		Response created = create(teacher, a, createBody(null, null, null, gapFill(a, "Free")));

		// then the response is 201 and exactly one notification is stored in total
		assertEquals(201, created.statusCode(), created.asString());
		List<NotificationRow> rows = readNotifications();
		assertEquals(1, rows.size(), "stored notifications: " + rows);
		assertEquals(HOMEWORK_ASSIGNED, rows.get(0).type());
		assertEquals(a.student(), rows.get(0).recipientId());
	}

	@Test
	@DisplayName("[notifications/R5-S9] A failed notification undoes the call")
	void aFailedNotificationUndoesTheCall() {
		// given a teacher with two students, fresh data for each of the five calls, and a trigger that fails the
		// insert into notifications for the first student only
		Fixture olga = russian(1);
		UUID second = assignedStudent(olga.teacher(), olga.course(), "Борис Орлов", "boris@example.com");
		createAccess(olga.course(), second, olga.lesson());
		UUID shared = gapFill(olga, "Shared");
		String sameCreate = createBody(TITLE, null, null, shared);
		List<Function<TestClient, Response>> calls = new ArrayList<>();
		for (Call call : Call.values()) {
			calls.add(call == Call.CREATE ? client -> create(client, olga, sameCreate)
					: prepare(olga, call, TITLE, COMMENT));
		}
		refuseNotificationsOf(olga.student());

		// when the teacher makes each of the five calls for the first student
		List<Executable> checks = new ArrayList<>();
		for (Call call : Call.values()) {
			Rows before = rows();
			Response response;
			String logged;
			try (LogCapture log = new LogCapture()) {
				response = calls.get(call.ordinal()).apply(olga.teacherClient());
				logged = log.text();
			}
			Rows after = rows();
			long stored = countNotifications();

			// then the response is 500, nothing changed, nothing is stored and nothing secret is told
			checks.add(() -> assertAll(call.name(),
					() -> assertEquals(500, response.statusCode(), response.asString()),
					() -> assertEquals(before, after),
					() -> assertEquals(0, stored),
					() -> assertTrue(logged.contains("this notification is refused"),
							"the failure is in the captured log"),
					() -> {
						for (String secret : List.of(TITLE, COMMENT, "Ольга Петрова")) {
							assertFalse(response.asString().contains(secret), response.asString());
							assertFalse(logged.contains(secret), "the log holds " + secret);
						}
					}));
		}
		assertAll(checks);

		// and the same create for the second student is 201 and stores one notification
		Response created = olga.teacherClient().post(homeworkPath(olga.course(), second), sameCreate);
		assertEquals(201, created.statusCode(), created.asString());
		List<NotificationRow> rows = readNotifications();
		assertEquals(1, rows.size(), "stored notifications: " + rows);
		assertEquals(HOMEWORK_ASSIGNED, rows.get(0).type());
		assertEquals(second, rows.get(0).recipientId());
	}

	@Test
	@DisplayName("[notifications/R5-S10] Two parallel identical calls notify once")
	void twoParallelIdenticalCallsNotifyOnce() throws Exception {
		// given fresh data for each of the five calls of a teacher for a student
		Fixture maria = english(1);
		List<Function<TestClient, Response>> calls = new ArrayList<>();
		for (Call call : Call.values()) {
			calls.add(prepare(maria, call, "Week 1", "Fine"));
		}

		// when two identical calls run at the same moment, for each of the five in turn
		List<List<String>> outcomes = new ArrayList<>();
		List<List<Stored>> added = new ArrayList<>();
		for (Call which : Call.values()) {
			Function<TestClient, Response> call = calls.get(which.ordinal());
			List<NotificationRow> before = readNotifications();
			TestClient first = maria.teacherClient().snapshot();
			TestClient other = maria.teacherClient().snapshot();
			List<Callable<Response>> pair = List.of(() -> call.apply(first), () -> call.apply(other));
			// a verdict or comment pair is queued behind the teacher's row, so both are under way before either writes
			List<Response> responses = which == Call.VERDICT || which == Call.COMMENT
					? queuedBehindTeacherRow(maria.teacher(), pair.get(0), pair.get(1))
					: Parallel.run(pair);
			outcomes.add(responses.stream().map(HomeworkStudentNotificationFailureTest::outcome).sorted().toList());
			added.add(readNotifications().stream()
					.filter(row -> !before.contains(row))
					.map(NotificationRow::stored)
					.toList());
		}

		// then the responses are as listed
		assertEquals(List.of(
				List.of("201", "409 ITEM_IN_HOMEWORK"),
				List.of("204", "409 HOMEWORK_NOT_ON_REVIEW"),
				List.of("204", "409 HOMEWORK_NOT_ON_REVIEW"),
				List.of("204", "204"),
				List.of("204", "204")), outcomes);
		// and each pair of calls stores exactly one notification
		List<Executable> checks = new ArrayList<>();
		for (Call call : Call.values()) {
			List<Stored> rows = added.get(call.ordinal());
			checks.add(() -> {
				assertEquals(1, rows.size(), call + " stored " + rows);
				assertEquals(call.type(), rows.get(0).type());
				assertEquals(maria.student(), rows.get(0).recipientId());
			});
		}
		assertAll(checks);
		assertEquals(5, countNotifications());
	}

	@Test
	@DisplayName("[notifications/R5-S11] A call waiting behind a removal or a deactivation notifies nobody")
	void aCallWaitingBehindARemovalOrADeactivationNotifiesNobody() throws Exception {
		// given a student of a teacher and fresh data for each of the five calls, once for each run
		List<Executable> checks = new ArrayList<>();
		Fixture stays = null;
		int number = 0;
		for (Call call : Call.values()) {
			for (boolean deactivated : new boolean[] { false, true }) {
				Fixture f = english(++number);
				Function<TestClient, Response> request = prepare(f, call, "Week 1", "Fine");

				// when the teacher makes the call and it waits for a transaction that holds the teacher's row and
				// removes the student, or deactivates the teacher and ends the assignments
				Behind run = behindTeacherRow(f.teacher(), f.course(), f.student(),
						() -> request.apply(f.teacherClient()),
						deactivated ? deactivation(f.teacher()) : removal(f.teacher(), f.student()));

				// then it waited for the teacher's row, holding no assignment row, and is refused
				String name = call + (deactivated ? " behind a deactivation" : " behind a removal");
				checks.add(() -> assertAll(name,
						() -> assertNull(run.notSeenWaiting(), "the call must wait for the teacher's row"),
						() -> assertTrue(run.assignmentFree(),
								"the call must take the teacher's row before the assignment"),
						() -> assertEquals(deactivated ? "401 UNAUTHENTICATED" : "404 NOT_FOUND",
								outcome(run.response()))));
				if (!deactivated) {
					stays = f;
				}
			}
		}
		assertAll(checks);
		// and no notification is stored
		assertEquals(0, countNotifications());

		// and the same create for another student of an active teacher, with no held transaction, is 201
		UUID another = assignedStudent(stays.teacher(), stays.course(), "Борис Орлов", "boris@example.com");
		createAccess(stays.course(), another, stays.lesson());
		Response created = stays.teacherClient().post(homeworkPath(stays.course(), another),
				createBody("Week 1", null, null, gapFill(stays, "Free")));
		assertEquals(201, created.statusCode(), created.asString());
		// and stores one notification
		List<NotificationRow> rows = readNotifications();
		assertEquals(1, rows.size(), "stored notifications: " + rows);
		assertEquals(HOMEWORK_ASSIGNED, rows.get(0).type());
		assertEquals(another, rows.get(0).recipientId());
	}

	/** The status, followed by the code of an error. */
	private static String outcome(Response response) {
		return response.statusCode() < 300 ? String.valueOf(response.statusCode())
				: response.statusCode() + " " + response.jsonPath().getString("code");
	}
}
