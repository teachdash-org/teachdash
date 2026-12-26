package com.teachdash.live.api;

import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.Instant;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.items.support.FreeTextPayloads;
import com.teachdash.live.support.LiveEventApiTest;
import com.teachdash.live.support.SseStream;
import com.teachdash.live.support.SseStream.Event;
import com.teachdash.live.support.SseStream.Item;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

class LiveStateApiTest extends LiveEventApiTest {

	private static final Set<String> CHANGED_KEYS = Set.of("partId", "itemId");

	private static final JsonMapper MAPPER = JsonMapper.builder().build();

	/** The stored state of a session. */
	private record Stored(
			UUID partId,
			UUID itemId,
			Instant updatedAt) {
	}

	private static String statePath(Object sessionId) {
		return START + "/" + sessionId + "/state";
	}

	private static String partPath(Teaching teaching, UUID part) {
		return "/api/teacher/courses/" + teaching.course() + "/lessons/" + teaching.lesson() + "/parts/" + part;
	}

	private static String itemPath(Teaching teaching, UUID part, UUID item) {
		return partPath(teaching, part) + "/items/" + item;
	}

	private static String stateBody(Object partId, Object itemId) {
		Map<String, Object> body = new LinkedHashMap<>();
		body.put("partId", partId == null ? null : partId.toString());
		body.put("itemId", itemId == null ? null : itemId.toString());
		return MAPPER.writeValueAsString(body);
	}

	private static Response putState(TestClient client, Object sessionId, Object partId, Object itemId) {
		return client.put(statePath(sessionId), stateBody(partId, itemId));
	}

	private UUID freeText(UUID teacher, UUID part, String prompt, int position) {
		return createItem(teacher, part, "free-text", FreeTextPayloads.json(FreeTextPayloads.payload(prompt)),
				position);
	}

	private Stored stored(UUID session) {
		return jdbc.sql("select follow_part_id, focus_item_id, state_updated_at from live_sessions where id = :id")
				.param("id", session)
				.query((rs, i) -> new Stored(
						rs.getObject("follow_part_id", UUID.class),
						rs.getObject("focus_item_id", UUID.class),
						rs.getTimestamp("state_updated_at") == null ? null
								: rs.getTimestamp("state_updated_at").toInstant()))
				.single();
	}

	private void assertStored(UUID session, UUID part, UUID item, Instant updatedAt) {
		Stored stored = stored(session);
		assertEquals(part, stored.partId());
		assertEquals(item, stored.itemId());
		assertEquals(updatedAt, stored.updatedAt());
	}

	/** Opens a stream and reads its first state event. */
	private SseStream open(TestClient client, String path) {
		SseStream stream = stream(client, path);
		stream.awaitEvent("state");
		return stream;
	}

	/** The next event is state-changed with exactly partId and itemId. */
	private static void assertChanged(SseStream stream, UUID part, UUID item) {
		Event event = stream.awaitEvent("state-changed");
		JsonNode data = event.json();
		assertEquals(CHANGED_KEYS, keys(data));
		assertId(part, data.get("partId"));
		assertId(item, data.get("itemId"));
	}

	private static void assertId(UUID expected, JsonNode actual) {
		if (expected == null) {
			assertTrue(actual.isNull(), "null expected but " + actual);
		}
		else {
			assertEquals(expected.toString(), actual.asString());
		}
	}

	/** Reads until the second keepalive; no event came in the meantime. */
	private void assertNoStateChanged(SseStream... streams) {
		for (SseStream stream : streams) {
			List<Item> items = stream.awaitComments(2, heartbeats(2));
			assertTrue(items.stream().noneMatch(Event.class::isInstance), items.toString());
		}
	}

	/** Until the second keepalive and for a second, the stream gets one content-changed and no other event. */
	private void assertOnlyContentChanged(SseStream stream) {
		List<String> events = readQuiet(stream).stream()
				.filter(Event.class::isInstance)
				.map(item -> ((Event) item).name() + " " + ((Event) item).data())
				.toList();
		assertEquals(List.of("content-changed {}"), events);
	}

	/** 400 VALIDATION_FAILED with an errors entry on exactly these fields. */
	private static void assertInvalid(Response response, String... fields) {
		response.then().statusCode(400).body("code", equalTo("VALIDATION_FAILED"));
		assertEquals(Set.of(fields), new HashSet<>(response.jsonPath().getList("errors.field", String.class)),
				response.asString());
	}

	@Test
	@DisplayName("[live-lesson/R7-S1] The teacher sets a part and an item and every stream of the session is told")
	void theTeacherSetsAPartAndAnItemAndEveryStreamOfTheSessionIsTold() {
		// given teacher A with "English B1", "Past simple", the part "Reading", the item "Exercise 2", an active session with "Anna", two teacher streams of A and one stream of "Anna", and teacher B with a session and a stream
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID session = activeSession(english, openStudent(english, "Anna", "anna@example.com"));
		UUID reading = createPart(teacherA, english.lesson(), "Reading", 1);
		UUID exercise2 = freeText(teacherA, reading, "Exercise 2", 1);
		UUID teacherB = teacher("Teacher B", "b@example.com");
		Teaching german = teaching(teacherB, "German A1", "Akkusativ");
		UUID sessionB = activeSession(german, openStudent(german, "Борис", "boris@example.com"));
		TestClient teacher = loggedInAs("a@example.com");
		SseStream tabOne = open(teacher, teacherEvents(session));
		SseStream tabTwo = open(teacher, teacherEvents(session));
		SseStream anna = open(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		SseStream other = open(loggedInAs("b@example.com"), teacherEvents(sessionB));

		// when teacher A sends PUT state with "Reading" and "Exercise 2"
		Response response = putState(teacher, session, reading, exercise2);

		// then the response is 204 with no body, each of the three streams receives state-changed, and the stored state is set at the clock value
		assertEmpty(response, 204);
		for (SseStream stream : List.of(tabOne, tabTwo, anna)) {
			assertChanged(stream, reading, exercise2);
		}
		// and teacher B's stream holds no state-changed
		assertNoStateChanged(other);
		assertStored(session, reading, exercise2, Instant.now(clock));
	}

	@Test
	@DisplayName("[live-lesson/R7-S2] The teacher sets a part without an item, replaces it and clears it, with Cyrillic data")
	void theTeacherSetsAPartWithoutAnItemReplacesItAndClearsItWithCyrillicData() {
		// given "Мария Петрова" with "Литература 9 класс", "Падежи и склонения", two parts, "Задание 1" in the second, a session with "Анна Иванова" and her open stream
		UUID teacher = teacher("Мария Петрова", "maria@example.com");
		UUID course = createCourse(teacher, "Литература 9 класс", "ru", null);
		UUID lesson = createLesson(teacher, course, "Падежи и склонения", 1);
		UUID anna = openStudent(teacher, course, lesson, "Анна Иванова", "anna@example.com");
		UUID first = createPart(teacher, lesson, "Именительный падеж", 1);
		UUID second = createPart(teacher, lesson, "Родительный падеж", 2);
		UUID task = freeText(teacher, second, "Задание 1", 1);
		UUID session = createSession(teacher, course, lesson, Instant.now(clock), null, anna);
		TestClient client = loggedInAs("maria@example.com");
		SseStream stream = open(loggedInAs("anna@example.com"), STUDENT_EVENTS);

		// when the teacher sends the first part with a null item, then the second part with "Задание 1", then both null, each after the previous state-changed
		Response setPart = putState(client, session, first, null);
		assertEmpty(setPart, 204);
		Event firstEvent = stream.awaitEvent("state-changed");
		Response replace = putState(client, session, second, task);
		assertEmpty(replace, 204);
		Event secondEvent = stream.awaitEvent("state-changed");
		Response clear = putState(client, session, null, null);
		assertEmpty(clear, 204);
		Event third = stream.awaitEvent("state-changed");

		// then the three state-changed events come in that order with exactly partId and itemId
		assertEquals(CHANGED_KEYS, keys(firstEvent.json()));
		assertEquals(first.toString(), firstEvent.json().get("partId").asString());
		assertTrue(firstEvent.json().get("itemId").isNull());
		assertEquals(second.toString(), secondEvent.json().get("partId").asString());
		assertEquals(task.toString(), secondEvent.json().get("itemId").asString());
		assertEquals(CHANGED_KEYS, keys(third.json()));
		assertTrue(third.json().get("partId").isNull());
		assertTrue(third.json().get("itemId").isNull());
		// and none contains a name or a title, and the stored state is empty
		for (Event event : List.of(firstEvent, secondEvent, third)) {
			assertFalse(event.data().contains("падеж") || event.data().contains("Задание")
					|| event.data().contains("Анна"), event.data());
		}
		assertStored(session, null, null, Instant.now(clock));
	}

	@Test
	@DisplayName("[live-lesson/R7-S3] An item without a part, or in another part, is a 400 on itemId")
	void anItemWithoutAPartOrInAnotherPartIsA400OnItemId() {
		// given an active session on "Past simple" with "Reading" and "Writing", "Exercise 2" in "Reading", an open teacher stream and the state already "Writing" with no item
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID session = activeSession(english, openStudent(english, "Anna", "anna@example.com"));
		UUID reading = createPart(teacherA, english.lesson(), "Reading", 1);
		UUID writing = createPart(teacherA, english.lesson(), "Writing", 2);
		UUID exercise2 = freeText(teacherA, reading, "Exercise 2", 1);
		Instant before = Instant.now(clock).minusSeconds(60);
		storeState(session, writing, null, before);
		TestClient teacher = loggedInAs("a@example.com");
		SseStream stream = open(teacher, teacherEvents(session));

		// when teacher A sends a null part with "Exercise 2", and then "Writing" with "Exercise 2"
		Response withoutPart = putState(teacher, session, null, exercise2);
		Response otherPart = putState(teacher, session, writing, exercise2);

		// then both are 400 VALIDATION_FAILED on itemId, the stored state is unchanged, and the stream holds no state-changed
		assertInvalid(withoutPart, "itemId");
		assertInvalid(otherPart, "itemId");
		assertStored(session, writing, null, before);
		assertNoStateChanged(stream);
	}

	@Test
	@DisplayName("[live-lesson/R7-S4] A part or item outside the lesson, other teachers' and unknown ids are not found")
	void aPartOrItemOutsideTheLessonOtherTeachersAndUnknownIdsAreNotFound() {
		// given teacher A with a session on "Past simple", the lesson "Present perfect" with "Grammar" and "Quiz 1", teacher B's course with "Склонение" and "Тест", the part "Reading", and an open teacher stream
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID session = activeSession(english, openStudent(english, "Anna", "anna@example.com"));
		UUID reading = createPart(teacherA, english.lesson(), "Reading", 1);
		UUID perfect = anotherLesson(english, "Present perfect");
		UUID grammar = createPart(teacherA, perfect, "Grammar", 1);
		UUID quiz = freeText(teacherA, grammar, "Quiz 1", 1);
		UUID teacherB = teacher("Teacher B", "b@example.com");
		Teaching german = teaching(teacherB, "Грамматика", "Падежи");
		UUID sessionB = activeSession(german, openStudent(german, "Борис", "boris@example.com"));
		UUID declension = createPart(teacherB, german.lesson(), "Склонение", 1);
		UUID test = freeText(teacherB, declension, "Тест", 1);
		TestClient teacher = loggedInAs("a@example.com");
		SseStream stream = open(teacher, teacherEvents(session));

		// when teacher A sends the ten requests
		List<Response> responses = List.of(
				putState(teacher, session, grammar, null),
				putState(teacher, session, declension, null),
				putState(teacher, session, UUID.randomUUID(), null),
				teacher.put(statePath(session), "{\"partId\":\"not-a-uuid\",\"itemId\":null}"),
				putState(teacher, session, reading, quiz),
				putState(teacher, session, reading, test),
				putState(teacher, session, reading, UUID.randomUUID()),
				putState(teacher, sessionB, reading, null),
				putState(teacher, UUID.randomUUID(), reading, null),
				putState(teacher, "not-a-uuid", reading, null));

		// then all ten are 404 NOT_FOUND with no errors property and none names a title
		for (Response response : responses) {
			assertNotFound(response);
			for (String title : List.of("Grammar", "Quiz 1", "Склонение", "Тест")) {
				assertFalse(response.asString().contains(title), response.asString());
			}
		}
		// and the stored states are unchanged, and the stream holds no state-changed
		assertStored(session, null, null, null);
		assertStored(sessionB, null, null, null);
		assertNoStateChanged(stream);
	}

	@Test
	@DisplayName("[live-lesson/R7-S5] Setting the same state again is a 204 with no event and the same updatedAt")
	void settingTheSameStateAgainIsA204WithNoEventAndTheSameUpdatedAt() {
		// given an active session with a stored state at a known time, a teacher stream and a stream of "Anna", and the clock advanced by one minute
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID session = activeSession(english, openStudent(english, "Anna", "anna@example.com"));
		UUID reading = createPart(teacherA, english.lesson(), "Reading", 1);
		UUID exercise2 = freeText(teacherA, reading, "Exercise 2", 1);
		Instant storedAt = Instant.now(clock);
		storeState(session, reading, exercise2, storedAt);
		TestClient teacher = loggedInAs("a@example.com");
		SseStream owner = open(teacher, teacherEvents(session));
		SseStream anna = open(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		testClock().advance(Duration.ofMinutes(1));

		// when teacher A sends the same state, then clears it, then clears it again
		Response same = putState(teacher, session, reading, exercise2);
		assertEmpty(same, 204);
		assertNoStateChanged(owner, anna);
		Instant clearedAt = Instant.now(clock);
		Response clear = putState(teacher, session, null, null);
		assertEmpty(clear, 204);
		assertChanged(owner, null, null);
		assertChanged(anna, null, null);
		testClock().advance(Duration.ofMinutes(1));
		Response clearAgain = putState(teacher, session, null, null);

		// then every response is 204, the repeated ones send no event, and updatedAt is the time of the first clearing
		assertEmpty(clearAgain, 204);
		assertNoStateChanged(owner, anna);
		assertStored(session, null, null, clearedAt);
	}

	@Test
	@DisplayName("[live-lesson/R7-S6] An ended session and an expired one refuse a write with 409")
	void anEndedSessionAndAnExpiredOneRefuseAWriteWith409() {
		// given teacher A with an ended session, a second session with "Anna" started and left unmarked, a state stored on each, the clock advanced past the maximum duration
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID reading = createPart(teacherA, english.lesson(), "Reading", 1);
		Instant now = Instant.now(clock);
		UUID ended = createSession(teacherA, english.course(), english.lesson(), now.minusSeconds(7200),
				now.minusSeconds(3600));
		UUID expired = activeSession(english, anna);
		storeState(ended, reading, null, now.minusSeconds(4000));
		storeState(expired, reading, null, now.minusSeconds(100));
		TestClient teacher = loggedInAs("a@example.com");
		SseStream stream = open(teacher, teacherEvents(expired));
		testClock().advance(Duration.ofHours(12).plusMinutes(1));

		// when teacher A sends a valid part to the ended session and to the expired one
		Response toEnded = putState(teacher, ended, reading, null);
		Response toExpired = putState(teacher, expired, reading, null);

		// then both are 409 LIVE_SESSION_ENDED, the stored states are unchanged and no state-changed is sent
		assertConflict(toEnded, "LIVE_SESSION_ENDED");
		assertConflict(toExpired, "LIVE_SESSION_ENDED");
		assertStored(ended, reading, null, now.minusSeconds(4000));
		assertStored(expired, reading, null, now.minusSeconds(100));
		List<Item> items = stream.awaitClosed(heartbeats(2));
		assertTrue(
				items.stream().noneMatch(item -> item instanceof Event event && event.name().equals("state-changed")),
				items.toString());
	}

	@Test
	@DisplayName("[live-lesson/R7-S7] A write racing the end gives 204 before it or 409 after it")
	void aWriteRacingTheEndGives204BeforeItOr409AfterIt() throws Exception {
		// given teacher A with a valid part, and many rounds each with a fresh active session and an open teacher stream
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID reading = createPart(teacherA, english.lesson(), "Reading", 1);
		TestClient writer = loggedInAs("a@example.com");
		TestClient ender = loggedInAs("a@example.com");
		ExecutorService threads = Executors.newFixedThreadPool(2);
		try {
			for (int round = 0; round < 25; round++) {
				UUID session = activeSession(english);
				SseStream stream = open(writer, teacherEvents(session));
				CountDownLatch go = new CountDownLatch(1);

				// when the PUT and the end are sent at the same time from two threads
				Future<Response> put = threads.submit(() -> {
					go.await();
					return putState(writer, session, reading, null);
				});
				Future<Response> end = threads.submit(() -> {
					go.await();
					return ender.post(endPath(session));
				});
				go.countDown();
				Response putResponse = put.get();
				end.get().then().statusCode(204);

				// then the PUT is 204 or 409
				int status = putResponse.statusCode();
				assertTrue(status == 204 || status == 409, "round " + round + ": " + status);
				List<Item> items = stream.awaitClosed(heartbeats(2));
				List<String> names = items.stream()
						.filter(Event.class::isInstance)
						.map(item -> ((Event) item).name())
						.toList();
				if (status == 204) {
					// on 204 the state is stored, and a state-changed comes before ended
					assertEquals(reading, stored(session).partId(), "round " + round);
					assertTrue(
							!names.contains("state-changed") || names.indexOf("state-changed") < names.indexOf("ended"),
							names.toString());
				}
				else {
					// on 409 the code is LIVE_SESSION_ENDED, nothing is sent and the state is unchanged
					assertConflict(putResponse, "LIVE_SESSION_ENDED");
					assertFalse(names.contains("state-changed"), names.toString());
					assertNull(stored(session).partId(), "round " + round);
				}
				stream.close();
			}
		}
		finally {
			threads.shutdownNow();
		}
	}

	@Test
	@DisplayName("[live-lesson/D24] A write racing a part delete gives 204 or 404 and never a 500")
	void aWriteRacingAPartDeleteGives204Or404AndNeverA500() throws Exception {
		// given teacher A, and many rounds each with a fresh active session on a part with an item, stored as that part
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		TestClient writer = loggedInAs("a@example.com");
		TestClient deleter = loggedInAs("a@example.com");
		ExecutorService threads = Executors.newFixedThreadPool(2);
		try {
			for (int round = 0; round < 25; round++) {
				UUID part = createPart(teacherA, english.lesson(), "Reading " + round, round + 1);
				UUID item = freeText(teacherA, part, "Exercise " + round, 1);
				jdbc.sql("update live_sessions set ended_at = now() where teacher_id = :teacher and ended_at is null")
						.param("teacher", teacherA)
						.update();
				UUID session = activeSession(english);
				storeState(session, part, null, Instant.now(clock));
				CountDownLatch go = new CountDownLatch(1);

				// when the PUT naming the part and the item and the delete of the part are sent at the same time
				Future<Response> put = threads.submit(() -> {
					go.await();
					return putState(writer, session, part, item);
				});
				Future<Response> delete = threads.submit(() -> {
					go.await();
					return deleter.delete(partPath(english, part));
				});
				go.countDown();
				Response putResponse = put.get();
				Response deleteResponse = delete.get();

				// then the delete is 204 and the PUT is 204 or 404, and the stored state never points at the part
				deleteResponse.then().statusCode(204);
				int status = putResponse.statusCode();
				assertTrue(status == 204 || status == 404, "round " + round + ": " + status);
				assertNull(stored(session).partId(), "round " + round);
				assertNull(stored(session).itemId(), "round " + round);
			}
		}
		finally {
			threads.shutdownNow();
		}
	}

	@Test
	@DisplayName("[live-lesson/D26] A write naming a later part racing the delete of the followed part gives 204 or 404 and never a 500")
	void aWriteNamingALaterPartRacingTheDeleteOfTheFollowedPartGives204Or404AndNeverA500() throws Exception {
		// given teacher A, and many rounds each with a fresh active session on three parts, stored as the first part
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		TestClient writer = loggedInAs("a@example.com");
		TestClient deleter = loggedInAs("a@example.com");
		ExecutorService threads = Executors.newFixedThreadPool(2);
		try {
			for (int round = 0; round < 25; round++) {
				jdbc.sql("update live_sessions set ended_at = now() where teacher_id = :teacher and ended_at is null")
						.param("teacher", teacherA)
						.update();
				jdbc.sql("delete from parts where lesson_id = :lesson").param("lesson", english.lesson()).update();
				UUID followed = createPart(teacherA, english.lesson(), "Reading " + round, 1);
				UUID later = createPart(teacherA, english.lesson(), "Writing " + round, 2);
				createPart(teacherA, english.lesson(), "Speaking " + round, 3);
				UUID laterItem = freeText(teacherA, later, "Exercise " + round, 1);
				UUID session = activeSession(english);
				storeState(session, followed, null, Instant.now(clock));
				CountDownLatch go = new CountDownLatch(1);

				// when the PUT naming the later part and its item and the delete of the followed part are sent at the same time
				Future<Response> put = threads.submit(() -> {
					go.await();
					return putState(writer, session, later, laterItem);
				});
				Future<Response> delete = threads.submit(() -> {
					go.await();
					return deleter.delete(partPath(english, followed));
				});
				go.countDown();
				Response putResponse = put.get();
				Response deleteResponse = delete.get();

				// then the delete is 204, the PUT is 204 or 404, and the stored state never points at the deleted part
				deleteResponse.then().statusCode(204);
				int status = putResponse.statusCode();
				assertTrue(status == 204 || status == 404, "round " + round + ": " + status);
				assertNotEquals(followed, stored(session).partId(), "round " + round);
			}
		}
		finally {
			threads.shutdownNow();
		}
	}

	@Test
	@DisplayName("[live-lesson/R7-S8] Only active teachers write, a student is refused and a write needs the CSRF token")
	void onlyActiveTeachersWriteAStudentIsRefusedAndAWriteNeedsTheCsrfToken() {
		// given a session of teacher A with "Anna" and her stream, an admin, a teacher C then deactivated, a client with no session, and teacher A without a CSRF token
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID session = activeSession(english, openStudent(english, "Anna", "anna@example.com"));
		UUID reading = createPart(teacherA, english.lesson(), "Reading", 1);
		createAdmin("admin@example.com", "admin-password-1");
		UUID gone = teacher("Teacher C", "c@example.com");
		TestClient student = loggedInAs("anna@example.com");
		TestClient admin = loggedInAs("admin@example.com");
		TestClient deactivated = loggedInAs("c@example.com");
		deactivate(gone);
		TestClient anonymous = newClient();
		TestClient noCsrf = loggedInAs("a@example.com").withoutCsrfHeader();
		SseStream stream = open(student, STUDENT_EVENTS);

		// when each sends PUT state to the session
		Response fromStudent = putState(student, session, reading, null);
		Response fromAdmin = putState(admin, session, reading, null);
		Response fromDeactivated = putState(deactivated, session, reading, null);
		Response fromAnonymous = putState(anonymous, session, reading, null);
		Response withoutCsrf = putState(noCsrf, session, reading, null);

		// then the student and the admin get 403 FORBIDDEN, C and the client 401 UNAUTHENTICATED, teacher A 403 CSRF_INVALID
		assertForbidden(fromStudent);
		assertForbidden(fromAdmin);
		assertUnauthenticated(fromDeactivated);
		assertUnauthenticated(fromAnonymous);
		assertCsrf(withoutCsrf);
		// and the stored state is unchanged and "Anna"'s stream holds no state-changed
		assertStored(session, null, null, null);
		assertNoStateChanged(stream);
	}

	@Test
	@DisplayName("[live-lesson/R7-S9] Checks run in a fixed order")
	void checksRunInAFixedOrder() {
		// given an admin, a deactivated teacher C, teacher A with an active session on "Reading" and "Writing" with "Exercise 2" in "Writing", an ended session of A, and teacher B
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID reading = createPart(teacherA, english.lesson(), "Reading", 1);
		UUID writing = createPart(teacherA, english.lesson(), "Writing", 2);
		UUID exercise2 = freeText(teacherA, writing, "Exercise 2", 1);
		Instant now = Instant.now(clock);
		UUID ended = createSession(teacherA, english.course(), english.lesson(), now.minusSeconds(7200),
				now.minusSeconds(3600));
		UUID active = activeSession(english, anna);
		createAdmin("admin@example.com", "admin-password-1");
		UUID gone = teacher("Teacher C", "c@example.com");
		teacher("Teacher B", "b@example.com");
		TestClient admin = loggedInAs("admin@example.com");
		TestClient deactivated = loggedInAs("c@example.com");
		deactivate(gone);
		TestClient teacherB = loggedInAs("b@example.com");
		TestClient teacher = loggedInAs("a@example.com");

		// when the requests are sent in the order of the scenario
		Response fromAdmin = putState(admin, "not-a-uuid", null, exercise2);
		Response fromDeactivated = putState(deactivated, "not-a-uuid", null, exercise2);
		Response fromB = putState(teacherB, active, null, exercise2);
		Response toEnded = teacher.put(statePath(ended), "{}");
		Response empty = teacher.put(statePath(active), "{}");
		Response itemOnly = putState(teacher, active, null, exercise2);
		Response unknownPart = putState(teacher, active, UUID.randomUUID(), exercise2);
		Response unknownItem = putState(teacher, active, reading, UUID.randomUUID());
		Response wrongPart = putState(teacher, active, reading, exercise2);

		// then the answers are 403, 401, 404, 409, then 400 on both fields, 400 on itemId, 404, 404 and 400 on itemId
		assertForbidden(fromAdmin);
		assertUnauthenticated(fromDeactivated);
		assertNotFound(fromB);
		assertConflict(toEnded, "LIVE_SESSION_ENDED");
		assertInvalid(empty, "partId", "itemId");
		assertInvalid(itemOnly, "itemId");
		assertNotFound(unknownPart);
		assertNotFound(unknownItem);
		assertInvalid(wrongPart, "itemId");
	}

	@Test
	@DisplayName("[live-lesson/R7-S10] Deleting the focused item clears the item and tells the streams")
	void deletingTheFocusedItemClearsTheItemAndTellsTheStreams() {
		// given an active session on "Past simple" with the stored state "Reading" and "Exercise 2", a teacher stream and a stream of "Anna", and teacher B with a session and a stream
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID session = activeSession(english, openStudent(english, "Anna", "anna@example.com"));
		UUID reading = createPart(teacherA, english.lesson(), "Reading", 1);
		UUID exercise2 = freeText(teacherA, reading, "Exercise 2", 1);
		Instant storedAt = Instant.now(clock);
		storeState(session, reading, exercise2, storedAt);
		UUID teacherB = teacher("Teacher B", "b@example.com");
		Teaching german = teaching(teacherB, "German A1", "Akkusativ");
		UUID sessionB = activeSession(german, openStudent(german, "Борис", "boris@example.com"));
		TestClient teacher = loggedInAs("a@example.com");
		SseStream owner = open(teacher, teacherEvents(session));
		SseStream anna = open(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		SseStream other = open(loggedInAs("b@example.com"), teacherEvents(sessionB));
		testClock().advance(Duration.ofMinutes(5));

		// when teacher A deletes "Exercise 2"
		Response delete = teacher.delete(itemPath(english, reading, exercise2));

		// then the delete is 204, the streams of A and "Anna" receive state-changed with "Reading" and no item, B's holds none, and the state is "Reading" with the same updatedAt
		assertEmpty(delete, 204);
		assertChanged(owner, reading, null);
		assertChanged(anna, reading, null);
		assertNoStateChanged(other);
		assertStored(session, reading, null, storedAt);
	}

	@Test
	@DisplayName("[live-lesson/R7-S11] Deleting the followed part clears the part and the item, with Cyrillic data")
	void deletingTheFollowedPartClearsThePartAndTheItemWithCyrillicData() {
		// given "Мария Петрова" with a session whose state is "Родительный падеж" and "Задание 1", a teacher stream and a stream of "Анна Иванова", and a second part
		UUID teacher = teacher("Мария Петрова", "maria@example.com");
		UUID course = createCourse(teacher, "Литература 9 класс", "ru", null);
		UUID lesson = createLesson(teacher, course, "Падежи и склонения", 1);
		Teaching teaching = new Teaching(teacher, course, lesson);
		UUID anna = openStudent(teacher, course, lesson, "Анна Иванова", "anna@example.com");
		createPart(teacher, lesson, "Именительный падеж", 1);
		UUID genitive = createPart(teacher, lesson, "Родительный падеж", 2);
		UUID task = freeText(teacher, genitive, "Задание 1", 1);
		UUID session = createSession(teacher, course, lesson, Instant.now(clock), null, anna);
		storeState(session, genitive, task, Instant.now(clock));
		TestClient client = loggedInAs("maria@example.com");
		SseStream owner = open(client, teacherEvents(session));
		SseStream student = open(loggedInAs("anna@example.com"), STUDENT_EVENTS);

		// when the teacher deletes "Родительный падеж"
		Response delete = client.delete(partPath(teaching, genitive));

		// then the delete succeeds, both streams receive state-changed with both ids null and no title, and the stored state is empty
		delete.then().statusCode(204);
		for (SseStream stream : List.of(owner, student)) {
			Event event = stream.awaitEvent("state-changed");
			assertEquals(CHANGED_KEYS, keys(event.json()));
			assertTrue(event.json().get("partId").isNull());
			assertTrue(event.json().get("itemId").isNull());
			assertFalse(event.data().contains("падеж") || event.data().contains("Задание"), event.data());
		}
		Stored after = stored(session);
		assertNull(after.partId());
		assertNull(after.itemId());
	}

	@Test
	@DisplayName("[live-lesson/R7-S12] Deleting another item or part sends nothing")
	void deletingAnotherItemOrPartSendsNothing() {
		// given a session whose state is "Reading" and "Exercise 2", "Exercise 3" in "Reading", the part "Writing", two open streams, and a lesson with "Quiz 1" and no session
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID session = activeSession(english, openStudent(english, "Anna", "anna@example.com"));
		UUID reading = createPart(teacherA, english.lesson(), "Reading", 1);
		UUID exercise2 = freeText(teacherA, reading, "Exercise 2", 1);
		UUID exercise3 = freeText(teacherA, reading, "Exercise 3", 2);
		UUID writing = createPart(teacherA, english.lesson(), "Writing", 2);
		UUID perfect = anotherLesson(english, "Present perfect");
		UUID grammar = createPart(teacherA, perfect, "Grammar", 1);
		UUID quiz = freeText(teacherA, grammar, "Quiz 1", 1);
		Instant storedAt = Instant.now(clock);
		storeState(session, reading, exercise2, storedAt);
		TestClient teacher = loggedInAs("a@example.com");
		SseStream owner = open(teacher, teacherEvents(session));
		SseStream anna = open(loggedInAs("anna@example.com"), STUDENT_EVENTS);

		// when teacher A deletes "Exercise 3", then "Writing", then "Quiz 1"
		Response item = teacher.delete(itemPath(english, reading, exercise3));
		// then each delete in the session's lesson sends content-changed only, read before the next one
		item.then().statusCode(204);
		assertOnlyContentChanged(owner);
		assertOnlyContentChanged(anna);
		Response part = teacher.delete(partPath(english, writing));
		part.then().statusCode(204);
		assertOnlyContentChanged(owner);
		assertOnlyContentChanged(anna);
		Response quizDelete = teacher.delete("/api/teacher/courses/" + english.course() + "/lessons/" + perfect
				+ "/parts/" + grammar + "/items/" + quiz);

		// and the last delete succeeds, no stream holds an event of it, and the state is still "Reading" and "Exercise 2"
		quizDelete.then().statusCode(204);
		assertOpenAndQuiet(owner);
		assertOpenAndQuiet(anna);
		assertStored(session, reading, exercise2, storedAt);
	}

	@Test
	@DisplayName("[live-lesson/R7-S13] A body without both keys or with a wrong type is a 400")
	void aBodyWithoutBothKeysOrWithAWrongTypeIsA400() {
		// given an active session on "Past simple" with "Reading", an open teacher stream and the stored state "Reading" with no item
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID session = activeSession(english, openStudent(english, "Anna", "anna@example.com"));
		UUID reading = createPart(teacherA, english.lesson(), "Reading", 1);
		Instant storedAt = Instant.now(clock).minusSeconds(60);
		storeState(session, reading, null, storedAt);
		TestClient teacher = loggedInAs("a@example.com");
		SseStream stream = open(teacher, teacherEvents(session));

		// when teacher A sends no body, {}, only partId, only a null itemId, a numeric partId, and an object itemId
		Response noBody = teacher.put(statePath(session));
		Response empty = teacher.put(statePath(session), "{}");
		Response onlyPart = teacher.put(statePath(session), "{\"partId\":\"" + reading + "\"}");
		Response onlyItem = teacher.put(statePath(session), "{\"itemId\":null}");
		Response numberPart = teacher.put(statePath(session), "{\"partId\":5,\"itemId\":null}");
		Response objectItem = teacher.put(statePath(session), "{\"partId\":\"" + reading + "\",\"itemId\":{}}");

		// then all six are 400 VALIDATION_FAILED, the last five with an errors entry on each missing or mistyped field
		noBody.then().statusCode(400).body("code", equalTo("VALIDATION_FAILED"));
		assertInvalid(empty, "partId", "itemId");
		assertInvalid(onlyPart, "itemId");
		assertInvalid(onlyItem, "partId");
		assertInvalid(numberPart, "partId");
		assertInvalid(objectItem, "itemId");
		// and the stored state is unchanged and the stream holds no state-changed
		assertStored(session, reading, null, storedAt);
		assertNoStateChanged(stream);
	}
}
