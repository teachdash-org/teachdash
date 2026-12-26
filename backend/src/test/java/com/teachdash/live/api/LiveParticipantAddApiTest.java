package com.teachdash.live.api;

import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;

import com.teachdash.live.support.LiveEventApiTest;
import com.teachdash.live.support.SseStream;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** Adding students to a running session (live-lesson R16), on the short heartbeat of the test profile. */
class LiveParticipantAddApiTest extends LiveEventApiTest {

	@Value("${teachdash.live.max-duration}")
	private Duration maxDuration;

	/** The next events are one participant-added for each of the students, in any order. */
	private void assertAdded(SseStream stream, UUID... students) {
		List<UUID> added = new ArrayList<>();
		for (int i = 0; i < students.length; i++) {
			added.add(studentOf(stream.awaitEvent(heartbeats(2)), "participant-added"));
		}
		assertEquals(List.of(students).stream().sorted().toList(), added.stream().sorted().toList());
	}

	private SseStream openedStream(TestClient client, String path) {
		SseStream stream = stream(client, path);
		stream.awaitEvent("state");
		return stream;
	}

	private static void assertMalformed(Response response) {
		assertProblem(response, 400, "MALFORMED_REQUEST");
	}

	private static void assertProblem(Response response, int status, String code) {
		response.then().statusCode(status).body("code", equalTo(code));
		assertFalse(json(response).has("errors"), response.asString());
	}

	@Test
	@DisplayName("[live-lesson/R16-S1] Added students join a Russian session and the teacher's streams are told")
	void addedStudentsJoinARussianSessionAndTheTeachersStreamsAreTold() {
		// given "Мария Петрова" with an active session with "Анна Иванова", "Яна Орлова" and "Ёлка" with the lesson open, two teacher streams, a stream of "Анна Иванова", and a teacher B with an active session and a stream
		UUID maria = teacher("Мария Петрова", "maria@example.com");
		UUID course = createCourse(maria, "Литература 9 класс", "ru", null);
		UUID lesson = createLesson(maria, course, "Падежи и склонения", 1);
		UUID anna = openStudent(maria, course, lesson, "Анна Иванова", "anna@example.com");
		UUID yana = openStudent(maria, course, lesson, "Яна Орлова", "yana@example.com");
		UUID yolka = openStudent(maria, course, lesson, "Ёлка", "yolka@example.com");
		Instant startedAt = Instant.now(clock);
		UUID session = createSession(maria, course, lesson, startedAt, null, anna);
		UUID teacherB = teacher("Teacher B", "b@example.com");
		Teaching german = teaching(teacherB, "German A1", "Akkusativ");
		UUID sessionB = activeSession(german, openStudent(german, "Vera", "vera@example.com"));
		TestClient teacher = loggedInAs("maria@example.com");
		SseStream first = openedStream(teacher, teacherEvents(session));
		SseStream second = openedStream(teacher, teacherEvents(session));
		SseStream annaStream = openedStream(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		SseStream streamB = openedStream(loggedInAs("b@example.com"), teacherEvents(sessionB));
		testClock().advance(Duration.ofMinutes(1));

		// when the teacher adds "Яна Орлова" and "Ёлка", and then "Ёлка" reads the student session
		Response added = addParticipants(teacher, session, yana, yolka);
		Response read = loggedInAs("yolka@example.com").get(STUDENT_SESSION);

		// then the add is 200 with the session and the three participants in order
		added.then().statusCode(200);
		assertSession(added, course, lesson, startedAt, null, "Анна Иванова", "Ёлка", "Яна Орлова");
		// and each teacher stream receives one participant-added per added student with exactly studentId
		assertAdded(first, yana, yolka);
		assertAdded(second, yana, yolka);
		// and no stream receives another event
		for (SseStream stream : List.of(first, second, annaStream, streamB)) {
			assertOpenAndQuiet(stream);
		}
		// and the read of "Ёлка" is that session
		read.then().statusCode(200).body("id", equalTo(session.toString()));
	}

	@Test
	@DisplayName("[live-lesson/R16-S2] Ids already in the session are ignored")
	void idsAlreadyInTheSessionAreIgnored() {
		// given an active session of teacher A with "Anna" and "Boris", "Vera" with the lesson open, and a teacher stream
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID boris = openStudent(english, "Boris", "boris@example.com");
		UUID vera = openStudent(english, "Vera", "vera@example.com");
		Instant startedAt = Instant.now(clock);
		UUID session = createSession(teacherA, english.course(), english.lesson(), startedAt, null, anna, boris);
		TestClient teacher = loggedInAs("a@example.com");
		SseStream stream = openedStream(teacher, teacherEvents(session));

		// when teacher A adds "Anna" and "Boris", and then adds "Anna" and "Vera"
		Response known = addParticipants(teacher, session, anna, boris);
		Response mixed = addParticipants(teacher, session, anna, vera);

		// then both calls are 200 with the participants
		known.then().statusCode(200);
		assertSession(known, english.course(), english.lesson(), startedAt, null, "Anna", "Boris");
		mixed.then().statusCode(200);
		assertSession(mixed, english.course(), english.lesson(), startedAt, null, "Anna", "Boris", "Vera");
		// and the stream receives exactly one participant-added, for "Vera"
		assertAdded(stream, vera);
		assertOpenAndQuiet(stream);
	}

	@Test
	@DisplayName("[live-lesson/R16-S3] Only an active teacher adds, and the write needs the CSRF token")
	void onlyAnActiveTeacherAddsAndTheWriteNeedsTheCsrfToken() {
		// given an active session of teacher A with "Anna", "Boris" with the lesson open, a teacher stream, an admin, "Anna", a deactivated teacher C, a client with no session and teacher A
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID boris = openStudent(english, "Boris", "boris@example.com");
		UUID session = activeSession(english, anna);
		TestClient teacher = loggedInAs("a@example.com");
		SseStream stream = openedStream(teacher, teacherEvents(session));
		TestClient admin = loggedInAdmin();
		TestClient annaClient = loggedInAs("anna@example.com");
		UUID teacherC = teacher("Teacher C", "c@example.com");
		TestClient deactivated = loggedInAs("c@example.com");
		deactivate(teacherC);
		TestClient anonymous = newClient();
		TestClient noCsrf = loggedInAs("a@example.com").withoutCsrfHeader();

		// when each of them adds, and then teacher A adds with the CSRF token
		Response adminResponse = addParticipants(admin, "not-a-uuid", boris);
		Response studentResponse = addParticipants(annaClient, "not-a-uuid", boris);
		Response deactivatedResponse = addParticipants(deactivated, session, boris);
		Response anonymousResponse = addParticipants(anonymous, session, boris);
		Response csrfResponse = addParticipants(noCsrf, session, boris);
		Set<UUID> afterRefused = participantsOf(session);
		Response allowed = addParticipants(teacher, session, boris);

		// then the five are refused and add nobody
		assertForbidden(adminResponse);
		assertForbidden(studentResponse);
		assertUnauthenticated(deactivatedResponse);
		assertUnauthenticated(anonymousResponse);
		assertCsrf(csrfResponse);
		assertEquals(Set.of(anna), afterRefused);
		// and the last call is 200 and the stream receives only its participant-added
		allowed.then().statusCode(200);
		assertAdded(stream, boris);
		assertOpenAndQuiet(stream);
	}

	@Test
	@DisplayName("[live-lesson/R16-S4] Checks run in a fixed order")
	void checksRunInAFixedOrder() {
		// given teacher A with an active session with "Anna" and an ended session, "Boris" with the lesson closed, 30 students with the lesson open, "Vera" of teacher B, and teacher B
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID ended = createSession(teacherA, english.course(), english.lesson(),
				Instant.now(clock).minusSeconds(600), Instant.now(clock).minusSeconds(60), anna);
		UUID session = activeSession(english, anna);
		UUID boris = assignedStudent(teacherA, english.course(), "Boris", "boris@example.com");
		List<Object> students = new ArrayList<>();
		for (int i = 0; i < 30; i++) {
			students.add(openStudent(english, "Student " + i, "s" + i + "@example.com"));
		}
		UUID teacherB = teacher("Teacher B", "b@example.com");
		Teaching maths = teaching(teacherB, "Maths", "Algebra");
		UUID vera = openStudent(maths, "Vera", "vera@example.com");
		TestClient a = loggedInAs("a@example.com");
		TestClient b = loggedInAs("b@example.com");
		List<Object> thirtyOne = new ArrayList<>(students);
		thirtyOne.add(0, vera);
		List<Object> borisAnd29 = new ArrayList<>(students.subList(0, 29));
		borisAnd29.add(0, boris);

		// when the six calls of the scenario are sent in order
		Response foreign = b.post(participantsPath(session), "{}");
		Response onEnded = a.post(participantsPath(ended), "{}");
		Response empty = a.post(participantsPath(session), "{}");
		Response tooManyInBody = addParticipants(a, session, thirtyOne.toArray());
		Response foreignStudent = addParticipants(a, session, boris, vera);
		Response closed = addParticipants(a, session, borisAnd29.toArray());

		// then the responses are those of the fixed order
		assertAll(
				() -> assertNotFound(foreign),
				() -> assertConflict(onEnded, "LIVE_SESSION_ENDED"),
				() -> assertFieldError(empty, "studentIds", "REQUIRED"),
				() -> assertFieldError(tooManyInBody, "studentIds", "TOO_LONG"),
				() -> assertNotFound(foreignStudent),
				() -> assertConflict(closed, "LESSON_NOT_OPEN"));
		// and nobody is added
		assertEquals(Set.of(anna), participantsOf(session));
		assertEquals(Set.of(anna), participantsOf(ended));
	}

	@Test
	@DisplayName("[live-lesson/R16-S5] Another teacher's, unknown, ended and expired sessions are refused")
	void anotherTeachersUnknownEndedAndExpiredSessionsAreRefused() {
		// given teacher A with an ended session, teacher E with only an expired unmarked session, teacher B with an active session, and a student of each with the lesson open
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID ended = createSession(teacherA, english.course(), english.lesson(),
				Instant.now(clock).minusSeconds(600), Instant.now(clock).minusSeconds(60));
		UUID teacherE = teacher("Teacher E", "e@example.com");
		Teaching french = teaching(teacherE, "French A1", "Articles");
		UUID emma = openStudent(french, "Emma", "emma@example.com");
		UUID expired = createSession(teacherE, french.course(), french.lesson(),
				Instant.now(clock).minus(maxDuration).minusSeconds(60), null);
		UUID teacherB = teacher("Teacher B", "b@example.com");
		Teaching maths = teaching(teacherB, "Maths", "Algebra");
		UUID vera = openStudent(maths, "Vera", "vera@example.com");
		UUID sessionB = activeSession(maths, vera);
		TestClient a = loggedInAs("a@example.com");
		TestClient e = loggedInAs("e@example.com");
		SseStream streamB = openedStream(loggedInAs("b@example.com"), teacherEvents(sessionB));

		// when the six calls of the scenario are sent
		Response foreign = addParticipants(a, sessionB, anna);
		Response unknown = addParticipants(a, UUID.randomUUID(), anna);
		Response malformedId = addParticipants(a, "not-a-uuid", anna);
		Response onEnded = addParticipants(a, ended, anna);
		Response onExpired = addParticipants(e, expired, emma);
		Response brokenJson = a.post(participantsPath(ended), "{\"studentIds\":");

		// then the first three are 404, the next two 409 and the last is 400
		assertAll(
				() -> assertNotFound(foreign),
				() -> assertNotFound(unknown),
				() -> assertNotFound(malformedId),
				() -> assertConflict(onEnded, "LIVE_SESSION_ENDED"),
				() -> assertConflict(onExpired, "LIVE_SESSION_ENDED"),
				() -> assertMalformed(brokenJson));
		// and no participant is added and no event is sent
		assertEquals(Set.of(vera), participantsOf(sessionB));
		assertEquals(1, countParticipants());
		assertOpenAndQuiet(streamB);
	}

	@Test
	@DisplayName("[live-lesson/R16-S6] A malformed body is rejected as at the start")
	void aMalformedBodyIsRejectedAsAtTheStart() {
		// given an active session of teacher A with "Anna", "Борис" with the lesson open, and a teacher stream
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID boris = openStudent(english, "Борис", "boris@example.com");
		UUID session = activeSession(english, anna);
		TestClient teacher = loggedInAs("a@example.com");
		SseStream stream = openedStream(teacher, teacherEvents(session));
		String path = participantsPath(session);
		String b = "\"" + boris + "\"";
		String upper = "\"" + boris.toString().toUpperCase() + "\"";
		StringBuilder unknown = new StringBuilder("\"" + UUID.randomUUID() + "\"");
		for (int i = 1; i < 31; i++) {
			unknown.append(",\"").append(UUID.randomUUID()).append('"');
		}

		// when teacher A sends each of the bodies of the scenario
		Response noBody = teacher.post(path);
		Response nullBody = teacher.post(path, "null");
		Response noKey = teacher.post(path, "{}");
		Response nullIds = teacher.post(path, "{\"studentIds\":null}");
		Response emptyIds = teacher.post(path, "{\"studentIds\":[]}");
		Response stringIds = teacher.post(path, "{\"studentIds\":" + b + "}");
		Response twice = teacher.post(path, "{\"studentIds\":[" + b + "," + upper + "]}");
		Response nullElement = teacher.post(path, "{\"studentIds\":[" + b + ",null]}");
		Response objectElement = teacher.post(path, "{\"studentIds\":[" + b + ",{}]}");
		Response tooMany = teacher.post(path, "{\"studentIds\":[" + unknown + "]}");
		Response topArray = teacher.post(path, "[]");
		Response topString = teacher.post(path, "\"x\"");
		Response topNumber = teacher.post(path, "5");

		// then each is 400 with the error of the scenario
		assertAll(
				() -> assertFieldError(noBody, "studentIds", "REQUIRED"),
				() -> assertFieldError(nullBody, "studentIds", "REQUIRED"),
				() -> assertFieldError(noKey, "studentIds", "REQUIRED"),
				() -> assertFieldError(nullIds, "studentIds", "REQUIRED"),
				() -> assertFieldError(emptyIds, "studentIds", "REQUIRED"),
				() -> assertFieldError(stringIds, "studentIds", "INVALID_TYPE"),
				() -> assertFieldError(twice, "studentIds", "INVALID_FORMAT"),
				() -> assertFieldError(nullElement, "studentIds", "INVALID_FORMAT"),
				() -> assertFieldError(objectElement, "studentIds[1]", "INVALID_TYPE"),
				() -> assertFieldError(tooMany, "studentIds", "TOO_LONG"),
				() -> assertMalformed(topArray),
				() -> assertMalformed(topString),
				() -> assertMalformed(topNumber));
		// and nobody is added and no event is sent
		assertEquals(Set.of(anna), participantsOf(session));
		assertOpenAndQuiet(stream);
	}

	@Test
	@DisplayName("[live-lesson/R16-S7] A foreign or unknown student gives one identical 404")
	void aForeignOrUnknownStudentGivesOneIdentical404() {
		// given an active session of teacher A with "Anna", "Вера" with the lesson open, "Борис" of teacher B, a student with no teacher, an unassigned student of A, an admin and a teacher stream
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID vera = openStudent(english, "Вера", "vera@example.com");
		UUID teacherB = teacher("Teacher B", "b@example.com");
		Teaching maths = teaching(teacherB, "Maths", "Алгебра");
		UUID boris = openStudent(maths, "Борис", "boris@example.com");
		UUID noTeacher = createUser("STUDENT", "Глеб", "gleb@example.com", null, true);
		UUID unassigned = teacherStudent(teacherA, "Dina", "dina@example.com");
		UUID admin = createAdmin("admin@example.com", "admin-password-1");
		UUID session = activeSession(english, anna);
		TestClient teacher = loggedInAs("a@example.com");
		SseStream stream = openedStream(teacher, teacherEvents(session));

		// when teacher A adds "Вера" together with each of the six other ids
		List<Response> responses = new ArrayList<>();
		for (Object other : List.of(boris, noTeacher, unassigned, admin, UUID.randomUUID(), "not-a-uuid")) {
			responses.add(addParticipants(teacher, session, vera, other));
		}

		// then all six are the same 404 with no errors, naming nobody
		for (Response response : responses) {
			assertNotFound(response);
			assertEquals(responses.get(0).asString(), response.asString());
			assertFalse(response.asString().contains("Борис"), response.asString());
		}
		// and "Вера" is not added and no event is sent
		assertEquals(Set.of(anna), participantsOf(session));
		assertOpenAndQuiet(stream);
	}

	@Test
	@DisplayName("[live-lesson/R16-S8] A closed lesson refuses the whole call")
	void aClosedLessonRefusesTheWholeCall() {
		// given an active session of teacher A with "Anna", "Boris" with the lesson open, "Вера" assigned with the lesson closed, and a teacher stream
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID boris = openStudent(english, "Boris", "boris@example.com");
		UUID vera = assignedStudent(teacherA, english.course(), "Вера", "vera@example.com");
		Instant startedAt = Instant.now(clock);
		UUID session = createSession(teacherA, english.course(), english.lesson(), startedAt, null, anna);
		TestClient teacher = loggedInAs("a@example.com");
		SseStream stream = openedStream(teacher, teacherEvents(session));

		// when teacher A adds "Boris" and "Вера", then opens the lesson for "Вера" and sends the same call
		Response refused = addParticipants(teacher, session, boris, vera);
		Set<UUID> afterRefused = participantsOf(session);
		open(teacher, english.course(), vera, english.lesson()).then().statusCode(204);
		Response allowed = addParticipants(teacher, session, boris, vera);

		// then the first is 409 LESSON_NOT_OPEN with nobody added
		assertConflict(refused, "LESSON_NOT_OPEN");
		assertEquals(Set.of(anna), afterRefused);
		// and the second is 200 with all three
		allowed.then().statusCode(200);
		assertSession(allowed, english.course(), english.lesson(), startedAt, null, "Anna", "Boris", "Вера");
		// and the stream holds one participant-added for each of the two and nothing from the refused call
		assertAdded(stream, boris, vera);
		assertOpenAndQuiet(stream);
	}

	@Test
	@DisplayName("[live-lesson/R16-S9] A session holds at most 30 students")
	void aSessionHoldsAtMost30Students() {
		// given an active session of teacher A with 29 students, X and Y with the lesson open, and a teacher stream
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID[] current = new UUID[29];
		for (int i = 0; i < current.length; i++) {
			current[i] = openStudent(english, "Student " + i, "s" + i + "@example.com");
		}
		UUID x = openStudent(english, "X", "x@example.com");
		UUID y = openStudent(english, "Y", "y@example.com");
		UUID session = activeSession(english, current);
		TestClient teacher = loggedInAs("a@example.com");
		SseStream stream = openedStream(teacher, teacherEvents(session));
		List<Object> currentAndX = new ArrayList<>(List.of(current));
		currentAndX.add(x);

		// when teacher A adds X and Y, then the 29 current students with X, then Y
		Response both = addParticipants(teacher, session, x, y);
		int afterBoth = participantsOf(session).size();
		Response withCurrent = addParticipants(teacher, session, currentAndX.toArray());
		Response one = addParticipants(teacher, session, y);

		// then the first is 400 TOO_LONG with nobody added
		assertFieldError(both, "studentIds", "TOO_LONG");
		assertEquals(29, afterBoth);
		// and the second is 200 with 30 participants
		withCurrent.then().statusCode(200);
		assertEquals(30, json(withCurrent).get("participants").size());
		// and the third is 400 TOO_LONG with 30 participants still stored
		assertFieldError(one, "studentIds", "TOO_LONG");
		assertEquals(30, participantsOf(session).size());
		// and the stream holds only the participant-added of X
		assertAdded(stream, x);
		assertOpenAndQuiet(stream);
	}
}
