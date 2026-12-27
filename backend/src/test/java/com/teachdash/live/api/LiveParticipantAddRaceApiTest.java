package com.teachdash.live.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.UUID;

import javax.sql.DataSource;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.teachdash.answers.support.HeldRace;
import com.teachdash.answers.support.HeldRace.Held;
import com.teachdash.live.support.LiveEventApiTest;
import com.teachdash.live.support.SseStream;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** Adds that race another add, the end of the session or a close of the lesson (live-lesson R16). */
class LiveParticipantAddRaceApiTest extends LiveEventApiTest {

	private static final String LOCK_TEACHER = "select 1 from users where id = ? for update";

	private static final String LOCK_SESSION = "select 1 from live_sessions where id = ? for update";

	@Autowired
	private DataSource dataSource;

	/** A teacher with a running session with one student and one more student with the lesson open. */
	private record Running(
			Teaching teaching,
			UUID session,
			UUID further,
			TestClient client) {
	}

	private Running running(String key, String furtherName) {
		UUID teacher = teacher("Teacher " + key, key + "@example.com");
		Teaching teaching = teaching(teacher, "English " + key, "Past simple");
		UUID session = activeSession(teaching, openStudent(teaching, "Anna", key + "-anna@example.com"));
		UUID further = openStudent(teaching, furtherName, key + "-further@example.com");
		return new Running(teaching, session, further, loggedInAs(key + "@example.com"));
	}

	@Test
	@DisplayName("[live-lesson/R16-S10] Parallel adds cannot pass the limit or add a student twice")
	void parallelAddsCannotPassTheLimitOrAddAStudentTwice() throws Exception {
		// given teacher A with a session of 29 students and X and Y with the lesson open, teacher B with a session of 1 student and Z with the lesson open, and a teacher stream of each
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID[] current = new UUID[29];
		for (int i = 0; i < current.length; i++) {
			current[i] = openStudent(english, "Student " + i, "s" + i + "@example.com");
		}
		UUID x = openStudent(english, "X", "x@example.com");
		UUID y = openStudent(english, "Y", "y@example.com");
		UUID sessionA = activeSession(english, current);
		TestClient a = loggedInAs("a@example.com");
		Running b = running("b", "Z");
		stream(a, teacherEvents(sessionA)).awaitEvent("state");
		SseStream streamB = stream(b.client(), teacherEvents(b.session()));
		streamB.awaitEvent("state");
		TestClient aAgain = a.snapshot();
		TestClient bAgain = b.client().snapshot();

		// when teacher A sends an add of X and an add of Y at the same time, and teacher B two adds of Z
		Held ofA = HeldRace.behind(dataSource, jdbc, "adds of X and Y", LOCK_TEACHER, teacherA,
				() -> addParticipants(a, sessionA, x), () -> addParticipants(aAgain, sessionA, y));
		Held ofB = HeldRace.behind(dataSource, jdbc, "two adds of Z", LOCK_TEACHER, b.teaching().teacher(),
				() -> addParticipants(b.client(), b.session(), b.further()),
				() -> addParticipants(bAgain, b.session(), b.further()));

		// then one call of teacher A is 200 and the other 400 TOO_LONG, with 30 participants stored
		List<Response> responsesA = List.of(ofA.first(), ofA.second());
		assertEquals(List.of(200, 400), responsesA.stream().map(Response::statusCode).sorted().toList());
		assertFieldError(responsesA.stream().filter(response -> response.statusCode() == 400).findFirst()
				.orElseThrow(), "studentIds", "TOO_LONG");
		assertEquals(30, participantsOf(sessionA).size());
		// and both calls of teacher B are 200 with Z stored once
		assertEquals(200, ofB.first().statusCode(), ofB.first().asString());
		assertEquals(200, ofB.second().statusCode(), ofB.second().asString());
		assertEquals(1, countParticipantsOf(b.further()));
		// and every call waited its turn and none is a 500
		ofA.assertQueued();
		ofB.assertQueued();
		// and the stream of teacher B receives exactly one participant-added
		assertEquals(b.further(), studentOf(streamB.awaitEvent(heartbeats(2)), "participant-added"));
		assertOpenAndQuiet(streamB);
	}

	@Test
	@DisplayName("[live-lesson/R16-S11] An add racing the end of the session is never a 500")
	void anAddRacingTheEndOfTheSessionIsNeverA500() throws Exception {
		// given two active sessions of two teachers, each with a further student with the lesson open
		Running first = running("a", "Boris");
		Running second = running("b", "Vera");
		TestClient firstAgain = first.client().snapshot();
		TestClient secondAgain = second.client().snapshot();

		// when on the first the add is queued before the end, and on the second the end before the add
		Held addFirst = HeldRace.behind(dataSource, jdbc, "add before end", LOCK_SESSION, first.session(),
				() -> addParticipants(first.client(), first.session(), first.further()),
				() -> firstAgain.post(endPath(first.session())));
		Held endFirst = HeldRace.behind(dataSource, jdbc, "end before add", LOCK_SESSION, second.session(),
				() -> second.client().post(endPath(second.session())),
				() -> addParticipants(secondAgain, second.session(), second.further()));

		// then both ends are 204
		assertEmpty(addFirst.second(), 204);
		assertEmpty(endFirst.first(), 204);
		// and on the first the add is 200 and the student is stored in the ended session
		assertEquals(200, addFirst.first().statusCode(), addFirst.first().asString());
		assertTrue(participantsOf(first.session()).contains(first.further()));
		assertFalse(isRunning(first.session()));
		// and on the second the add is 409 and the student is not stored
		assertConflict(endFirst.second(), "LIVE_SESSION_ENDED");
		assertEquals(0, countParticipantsOf(second.further()));
		// and both orders were held and no response is a 500
		addFirst.assertQueued();
		endFirst.assertQueued();
	}

	@Test
	@DisplayName("[live-lesson/R16-S12] An add racing a close of the lesson leaves nobody without access")
	void anAddRacingACloseOfTheLessonLeavesNobodyWithoutAccess() throws Exception {
		// given two active sessions of two teachers, each with a further student "Борис" with the lesson open
		Running first = running("a", "Борис");
		Running second = running("b", "Борис");
		TestClient firstAgain = first.client().snapshot();
		TestClient secondAgain = second.client().snapshot();

		// when on the first the add is queued before the close of the lesson, and on the second the close before the add
		Held addFirst = HeldRace.behind(dataSource, jdbc, "add before close", LOCK_TEACHER, first.teaching().teacher(),
				() -> addParticipants(first.client(), first.session(), first.further()),
				() -> close(firstAgain, first.teaching().course(), first.further(), first.teaching().lesson()));
		Held closeFirst = HeldRace.behind(dataSource, jdbc, "close before add", LOCK_TEACHER,
				second.teaching().teacher(),
				() -> close(second.client(), second.teaching().course(), second.further(), second.teaching().lesson()),
				() -> addParticipants(secondAgain, second.session(), second.further()));

		// then both closes are 204
		assertEmpty(addFirst.second(), 204);
		assertEmpty(closeFirst.first(), 204);
		// and the first add is 200 and the second 409 LESSON_NOT_OPEN
		assertEquals(200, addFirst.first().statusCode(), addFirst.first().asString());
		assertConflict(closeFirst.second(), "LESSON_NOT_OPEN");
		// and neither session stores "Борис"
		assertEquals(0, countParticipantsOf(first.further()));
		assertEquals(0, countParticipantsOf(second.further()));
		// and both orders were held and no response is a 500
		addFirst.assertQueued();
		closeFirst.assertQueued();
	}
}
