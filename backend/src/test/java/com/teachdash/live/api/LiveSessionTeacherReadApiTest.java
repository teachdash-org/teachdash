package com.teachdash.live.api;

import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasKey;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.live.support.LiveSessionApiTest;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

class LiveSessionTeacherReadApiTest extends LiveSessionApiTest {

	private static void assertNotFoundWithoutErrors(Response response) {
		response.then().statusCode(404)
				.body("code", equalTo("NOT_FOUND"))
				.body("$", not(hasKey("errors")));
	}

	@Test
	@DisplayName("[live-lesson/R2-S1] The current session is returned, or 204")
	void theCurrentSessionIsReturnedOr204() {
		// given a logged-in teacher A with no session, a logged-in teacher B with an active session, and the clock fixed
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID teacherB = teacher("Teacher B", "b@example.com");
		Teaching maths = teaching(teacherB, "Maths", "Algebra");
		UUID glen = openStudent(maths, "Glen", "glen@example.com");
		UUID sessionB = activeSession(maths, glen);
		TestClient client = loggedInAs("a@example.com");
		Instant now = Instant.now(clock);

		// when teacher A reads the current session, starts a session, reads again, ends it and reads a third time
		Response first = client.get(CURRENT);
		Response started = start(client, english.course(), english.lesson(), anna);
		Response second = client.get(CURRENT);
		String id = started.statusCode() == 201 ? json(started).get("id").asString() : UUID.randomUUID().toString();
		client.post(endPath(id));
		Response third = client.get(CURRENT);

		// then the reads are 204 with an empty body, 200 with the started session and endedAt null, and 204
		assertEmpty(first, 204);
		second.then().statusCode(200);
		assertSession(second, english.course(), english.lesson(), now, null, "Anna");
		assertEquals(id, json(second).get("id").asString());
		assertFalse(second.asString().contains(sessionB.toString()), "teacher B's session is not returned");
		assertEmpty(third, 204);
		// and the three reads carry no-store
		assertNoStore(first);
		assertNoStore(second);
		assertNoStore(third);
	}

	@Test
	@DisplayName("[live-lesson/R2-S2] A session is read by id, also after it ended")
	void aSessionIsReadByIdAlsoAfterItEnded() {
		// given teacher A with an ended and an active session with participants, and teacher B with a session and the student "Борис"
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID carl = openStudent(english, "Carl", "carl@example.com");
		Instant now = Instant.now(clock);
		Instant endedStart = now.minus(Duration.ofHours(2));
		Instant endedAt = now.minus(Duration.ofHours(1));
		UUID ended = createSession(teacherA, english.course(), english.lesson(), endedStart, endedAt, anna);
		UUID active = createSession(teacherA, english.course(), english.lesson(), now, null, carl);
		UUID teacherB = teacher("Teacher B", "b@example.com");
		Teaching maths = teaching(teacherB, "Maths", "Algebra");
		UUID boris = openStudent(maths, "Борис", "boris@example.com");
		UUID sessionB = activeSession(maths, boris);
		TestClient client = loggedInAs("a@example.com");

		// when teacher A reads both sessions, teacher B's, an unknown id and "not-a-uuid"
		Response endedRead = client.get(sessionPath(ended));
		Response activeRead = client.get(sessionPath(active));
		Response foreign = client.get(sessionPath(sessionB));
		Response unknown = client.get(sessionPath(UUID.randomUUID()));
		Response malformed = client.get(sessionPath("not-a-uuid"));

		// then the own reads are 200 with the full shape and no-store, the ended one with its endedAt
		endedRead.then().statusCode(200);
		assertSession(endedRead, english.course(), english.lesson(), endedStart, endedAt, "Anna");
		activeRead.then().statusCode(200);
		assertSession(activeRead, english.course(), english.lesson(), now, null, "Carl");
		assertNoStore(endedRead);
		assertNoStore(activeRead);
		// and the last three are 404 NOT_FOUND with no errors, none containing "Борис"
		for (Response response : List.of(foreign, unknown, malformed)) {
			assertNotFoundWithoutErrors(response);
			assertFalse(response.asString().contains("Борис"));
		}
	}

	@Test
	@DisplayName("[live-lesson/R2-S3] Ending a session is idempotent and frees the teacher to start another")
	void endingASessionIsIdempotentAndFreesTheTeacher() {
		// given teacher A with an active session, teacher B with an active session, and the clock fixed at T
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID sessionA = activeSession(english, anna);
		UUID teacherB = teacher("Teacher B", "b@example.com");
		Teaching maths = teaching(teacherB, "Maths", "Algebra");
		UUID glen = openStudent(maths, "Glen", "glen@example.com");
		UUID sessionB = activeSession(maths, glen);
		TestClient client = loggedInAs("a@example.com");
		Instant t = Instant.now(clock);

		// when teacher A ends the session, the clock advances an hour, teacher A ends it again, ends B's, an unknown id and "not-a-uuid", and starts a new session
		Response firstEnd = client.post(endPath(sessionA));
		Instant endedAfterFirst = readSession(sessionA).endedAt();
		testClock().advance(Duration.ofHours(1));
		Response secondEnd = client.post(endPath(sessionA));
		Response foreign = client.post(endPath(sessionB));
		Response unknown = client.post(endPath(UUID.randomUUID()));
		Response malformed = client.post(endPath("not-a-uuid"));
		Response restart = start(client, english.course(), english.lesson(), anna);

		// then the first two ends are 204 with an empty body and endedAt is T after both
		assertEmpty(firstEnd, 204);
		assertEmpty(secondEnd, 204);
		assertEquals(t, endedAfterFirst);
		assertEquals(t, readSession(sessionA).endedAt());
		// and the next three are 404 NOT_FOUND and teacher B's session is still active
		assertNotFoundWithoutErrors(foreign);
		assertNotFoundWithoutErrors(unknown);
		assertNotFoundWithoutErrors(malformed);
		assertEquals(null, readSession(sessionB).endedAt());
		// and the new start is 201
		restart.then().statusCode(201);
	}

	@Test
	@DisplayName("[live-lesson/R2-S4] A session expires after the maximum duration without a job")
	void aSessionExpiresAfterTheMaximumDurationWithoutAJob() {
		// given teacher A with an active session started at T with a student who takes part, max-duration 4 hours and a clock that advances
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		Instant t = Instant.now(clock);
		UUID session = activeSession(english, anna);
		TestClient client = loggedInAs("a@example.com");
		TestClient student = loggedInAs("anna@example.com");

		// when the clock is at T plus 3 hours 59 minutes and teacher A reads the current session
		testClock().advance(Duration.ofHours(3).plusMinutes(59));
		Response before = client.get(CURRENT);
		// and at T plus 4 hours teacher A reads the current session and the session by id, the student reads, and teacher A starts a new session
		testClock().advance(Duration.ofMinutes(1));
		Response current = client.get(CURRENT);
		Response byId = client.get(sessionPath(session));
		Response studentRead = student.get(STUDENT_SESSION);
		Response restart = start(client, english.course(), english.lesson(), anna);

		// then the first read is 200 with endedAt null
		before.then().statusCode(200);
		assertSession(before, english.course(), english.lesson(), t, null, "Anna");
		// and the later reads are 204 and 200 with endedAt T plus 4 hours, the student's read is 204
		assertEmpty(current, 204);
		byId.then().statusCode(200);
		assertSession(byId, english.course(), english.lesson(), t, t.plus(Duration.ofHours(4)), "Anna");
		assertEmpty(studentRead, 204);
		// and the new start is 201 with the earlier session stored as ended at T plus 4 hours
		restart.then().statusCode(201);
		assertEquals(t.plus(Duration.ofHours(4)), readSession(session).endedAt());
	}

	@Test
	@DisplayName("[live-lesson/R2-S5] Only active teachers read and end, and checks run in a fixed order")
	void onlyActiveTeachersReadAndEndAndChecksRunInAFixedOrder() {
		// given a session of teacher A, a logged-in admin, student, teacher A who is then deactivated, a client with no session and teacher B
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID session = activeSession(english, anna);
		createAdmin("admin@example.com", "admin-password-1");
		teacher("Teacher B", "b@example.com");
		TestClient admin = loggedInAs("admin@example.com");
		TestClient student = loggedInAs("anna@example.com");
		TestClient deactivated = loggedInAs("a@example.com");
		deactivate(teacherA);
		TestClient anonymous = newClient();
		TestClient noCsrf = loggedInAs("b@example.com").withoutCsrfHeader();

		// when each of them reads the current session and the session by id, and ends it, and teacher B ends it without a CSRF token
		List<TestClient> clients = List.of(admin, student, deactivated, anonymous);
		List<List<Response>> responses = clients.stream()
				.map(c -> List.of(c.get(CURRENT), c.get(sessionPath(session)), c.post(endPath(session))))
				.toList();
		Response csrf = noCsrf.post(endPath(session));
		// and the admin and teacher A read and end "not-a-uuid"
		List<Response> adminMalformed = List.of(admin.get(sessionPath("not-a-uuid")),
				admin.post(endPath("not-a-uuid")));
		List<Response> teacherMalformed = List.of(deactivated.get(sessionPath("not-a-uuid")),
				deactivated.post(endPath("not-a-uuid")));

		// then the admin's and the student's are 403 FORBIDDEN, the deactivated teacher's and the client's 401, B's end 403 CSRF_INVALID
		responses.get(0).forEach(LiveSessionApiTest::assertForbidden);
		responses.get(1).forEach(LiveSessionApiTest::assertForbidden);
		responses.get(2).forEach(LiveSessionApiTest::assertUnauthenticated);
		responses.get(3).forEach(LiveSessionApiTest::assertUnauthenticated);
		assertCsrf(csrf);
		// and for "not-a-uuid" the admin's are 403 and teacher A's 401, and the session is still active
		adminMalformed.forEach(LiveSessionApiTest::assertForbidden);
		teacherMalformed.forEach(LiveSessionApiTest::assertUnauthenticated);
		assertEquals(null, readSession(session).endedAt());
	}

	@Test
	@DisplayName("[live-lesson/R2-S6] Ending an expired session keeps the computed end")
	void endingAnExpiredSessionKeepsTheComputedEnd() {
		// given teacher A with an active session started at T, max-duration 4 hours and a clock at T plus 5 hours
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		Instant t = Instant.now(clock);
		UUID session = activeSession(english, anna);
		TestClient client = loggedInAs("a@example.com");
		testClock().advance(Duration.ofHours(5));

		// when teacher A ends the session and then reads it by id
		Response end = client.post(endPath(session));
		Response read = client.get(sessionPath(session));

		// then the end is 204 with an empty body and the read is 200 with endedAt T plus 4 hours
		assertEmpty(end, 204);
		read.then().statusCode(200);
		assertAll(
				() -> assertSession(read, english.course(), english.lesson(), t, t.plus(Duration.ofHours(4)), "Anna"));
	}
}
