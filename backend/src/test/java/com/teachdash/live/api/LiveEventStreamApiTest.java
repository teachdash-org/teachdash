package com.teachdash.live.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.items.support.FreeTextPayloads;
import com.teachdash.items.support.GapFillPayloads;
import com.teachdash.live.support.LiveEventApiTest;
import com.teachdash.live.support.SseStream;
import com.teachdash.live.support.SseStream.Comment;
import com.teachdash.live.support.SseStream.Event;
import com.teachdash.live.support.SseStream.Item;
import com.teachdash.support.TestClient;

import tools.jackson.databind.JsonNode;

class LiveEventStreamApiTest extends LiveEventApiTest {

	private static final Set<String> STATE_KEYS = Set.of("sessionId", "lessonId", "endedAt", "partId", "itemId");

	private static final Set<String> STATE_KEYS_WITH_PRESENCE = Set.of("sessionId", "lessonId", "endedAt", "partId",
			"itemId", "presence");

	private static final Set<String> PRESENCE_ENTRY_KEYS = Set.of("studentId", "connected");

	private static final Set<String> ENDED_KEYS = Set.of("sessionId", "endedAt");

	@Test
	@DisplayName("[live-lesson/R4-S1] The teacher opens the stream and gets the state first")
	void theTeacherOpensTheStreamAndGetsTheStateFirst() {
		// given a logged-in teacher A with the course "English B1", its lesson "Past simple" and an active session with "Anna" and "Boris"
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID boris = openStudent(english, "Boris", "boris@example.com");
		UUID session = activeSession(english, anna, boris);
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A opens the stream with Accept: text/event-stream
		SseStream stream = stream(teacher, teacherEvents(session));

		// then the response is 200 text/event-stream with no-store
		assertEquals(200, stream.status());
		assertTrue(stream.contentType().startsWith("text/event-stream"), stream.contentType());
		assertTrue(stream.header("Cache-Control").contains("no-store"), stream.header("Cache-Control"));
		// and the first event is state with exactly the five properties, partId and itemId null
		Event state = stream.awaitEvent();
		assertState(state, session, english.lesson());
		// and presence, with teacherConnected true and the participants "Anna" and "Boris", each connected false
		assertEquals(STATE_KEYS_WITH_PRESENCE, keys(state.json()));
		JsonNode presence = state.json().get("presence");
		assertEquals(Set.of("teacherConnected", "participants"), keys(presence));
		assertTrue(presence.get("teacherConnected").asBoolean());
		assertEquals(Map.of(anna.toString(), false, boris.toString(), false), presenceFlags(presence));
	}

	@Test
	@DisplayName("[live-lesson/R4-S2] A participant opens the student stream, with a Cyrillic session")
	void aParticipantOpensTheStudentStreamWithACyrillicSession() {
		// given the teacher "Мария Петрова" with the course "Литература 9 класс", the lesson "Падежи и склонения", an active session with "Анна Иванова" and "Ёлка", and the student "Вера" not in the session
		UUID teacher = teacher("Мария Петрова", "maria@example.com");
		UUID course = createCourse(teacher, "Литература 9 класс", "ru", null);
		UUID lesson = createLesson(teacher, course, "Падежи и склонения", 1);
		UUID anna = openStudent(teacher, course, lesson, "Анна Иванова", "anna@example.com");
		UUID elka = openStudent(teacher, course, lesson, "Ёлка", "elka@example.com");
		assignedStudent(teacher, course, "Вера", "vera@example.com");
		UUID session = createSession(teacher, course, lesson, Instant.now(clock), null, anna, elka);
		TestClient annaClient = loggedInAs("anna@example.com");
		TestClient veraClient = loggedInAs("vera@example.com");

		// when "Анна Иванова" opens the student stream, then "Вера" does
		SseStream annaStream = stream(annaClient, STUDENT_EVENTS);
		SseStream veraStream = stream(veraClient, STUDENT_EVENTS);

		// then "Анна Иванова"'s response is 200 text/event-stream with no-store and a first state event with no name
		assertEquals(200, annaStream.status());
		assertTrue(annaStream.contentType().startsWith("text/event-stream"), annaStream.contentType());
		assertTrue(annaStream.header("Cache-Control").contains("no-store"));
		Event state = annaStream.awaitEvent();
		assertState(state, session, lesson);
		assertFalse(state.data().contains("Анна") || state.data().contains("Ёлка"), state.data());
		// and "Вера"'s response is 404 with code NOT_FOUND
		assertProblem(veraStream, 404, "NOT_FOUND");
	}

	@Test
	@DisplayName("[live-lesson/R4-S3] A ping event follows each heartbeat")
	void aPingEventFollowsEachHeartbeat() {
		// given a stream of an active session opened by its teacher, and the heartbeat of the test profile
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID session = activeSession(english, openStudent(english, "Anna", "anna@example.com"));
		SseStream stream = stream(loggedInAs("a@example.com"), teacherEvents(session));

		// when the stream is read for three heartbeats without any other event
		Event state = stream.awaitEvent("state");
		List<Item> items = stream.awaitComments(3, heartbeats(3));

		// then after the state event the stream holds ping at least three times, each as event:ping, data:{} and an
		// empty line, with no id: line, no comment line and no other event
		assertEquals(session.toString(), state.json().get("sessionId").asString());
		assertTrue(items.stream().allMatch(Comment.class::isInstance), "no other event: " + items);
		assertOnlyPingsAfterState(stream.rawLines(), 3);
	}

	/** The lines without the one presence-changed event, which must be there. */
	private static List<String> withoutPresenceBlock(List<String> lines) {
		int from = lines.indexOf("event:presence-changed");
		assertTrue(from >= 0, lines.toString());
		List<String> rest = new ArrayList<>(lines);
		rest.subList(from, from + 3).clear();
		return rest;
	}

	/**
	 * After the block of the first state event, the lines are only whole ping events (the last may still be arriving),
	 * at least the given number of them; so no id: line, no comment line and no other event.
	 */
	private static void assertOnlyPingsAfterState(List<String> lines, int atLeast) {
		assertEquals("event:state", lines.get(0), lines.toString());
		List<String> after = lines.subList(lines.indexOf("") + 1, lines.size());
		List<String> ping = List.of("event:ping", "data:{}", "");
		for (int i = 0; i < after.size(); i++) {
			assertEquals(ping.get(i % ping.size()), after.get(i), "line " + i + " after state: " + lines);
		}
		assertTrue(after.size() / ping.size() >= atLeast, lines.toString());
	}

	@Test
	@DisplayName("[live-lesson/R4-S4] Ending the session sends ended to every stream and closes them")
	void endingTheSessionSendsEndedToEveryStreamAndClosesThem() {
		// given an active session of teacher A with "Anna", two teacher streams of A and one stream of "Anna", and teacher B with an active session and an open stream
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID session = activeSession(english, anna);
		UUID teacherB = teacher("Teacher B", "b@example.com");
		Teaching german = teaching(teacherB, "German A1", "Akkusativ");
		UUID sessionB = activeSession(german, openStudent(german, "Борис", "boris@example.com"));
		TestClient teacher = loggedInAs("a@example.com");
		SseStream tabOne = stream(teacher, teacherEvents(session));
		SseStream tabTwo = stream(teacher, teacherEvents(session));
		SseStream annaStream = stream(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		SseStream otherTeacher = stream(loggedInAs("b@example.com"), teacherEvents(sessionB));

		// when teacher A ends the session
		client(teacher).post(endPath(session)).then().statusCode(204);

		// then each of the three streams receives ended with exactly sessionId and endedAt, and is closed by the server
		Instant endedAt = readSession(session).endedAt();
		for (SseStream stream : List.of(tabOne, tabTwo, annaStream)) {
			stream.awaitEvent("state");
			Event ended = stream.awaitEvent("ended");
			JsonNode data = ended.json();
			assertEquals(ENDED_KEYS, keys(data));
			assertEquals(session.toString(), data.get("sessionId").asString());
			assertEquals(endedAt, Instant.parse(data.get("endedAt").asString()));
			assertTrue(stream.awaitClosed().stream().noneMatch(Event.class::isInstance));
		}
		// and teacher B's stream receives no ended and stays open
		otherTeacher.awaitEvent("state");
		List<Item> other = readQuiet(otherTeacher);
		assertTrue(other.stream().noneMatch(Event.class::isInstance), other.toString());
		assertFalse(other.stream().anyMatch(SseStream.Closed.class::isInstance));
	}

	@Test
	@DisplayName("[live-lesson/R4-S5] Last-Event-ID is ignored")
	void lastEventIdIsIgnored() {
		// given an active session of teacher A with "Boris" who has saved an answer, and a logged-in teacher A
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID boris = openStudent(english, "Boris", "boris@example.com");
		UUID session = activeSession(english, boris);
		UUID part = createPart(teacherA, english.lesson(), "Practice", 1);
		UUID item = createItem(teacherA, part, "gap-fill", GapFillPayloads.json(GapFillPayloads.payload(
				GapFillPayloads.text("I "), GapFillPayloads.gap("went"))), 1);
		storeAnswer(boris, item);
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A opens the stream with Last-Event-ID 41 and with Last-Event-ID not-a-number
		SseStream numeric = stream(teacher, teacherEvents(session), Map.of("Last-Event-ID", "41"));
		SseStream text = stream(teacher, teacherEvents(session), Map.of("Last-Event-ID", "not-a-number"));

		// then both responses are 200 and each stream starts with exactly one state event and nothing replayed
		for (SseStream stream : List.of(numeric, text)) {
			assertEquals(200, stream.status());
			assertState(stream.awaitEvent(), session, english.lesson());
			List<Item> after = readQuiet(stream);
			assertTrue(after.stream().noneMatch(Event.class::isInstance), after.toString());
		}
	}

	@Test
	@DisplayName("[live-lesson/R4-S6] Other sessions, unknown, ended and malformed ids give the same 404")
	void otherSessionsUnknownEndedAndMalformedIdsGiveTheSame404() {
		// given teacher A with an active session and "Anna", teacher B with an active session and "Борис", an ended session of A, "Вера" of A in no session and "Глеб" of A whose session was ended
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		openStudent(english, "Вера", "vera@example.com");
		UUID gleb = openStudent(english, "Глеб", "gleb@example.com");
		Instant now = Instant.now(clock);
		UUID ended = createSession(teacherA, english.course(), english.lesson(), now.minus(Duration.ofHours(2)),
				now.minus(Duration.ofHours(1)), gleb);
		UUID own = activeSession(english, anna);
		UUID teacherB = teacher("Teacher B", "b@example.com");
		Teaching german = teaching(teacherB, "German A1", "Akkusativ");
		UUID foreign = activeSession(german, openStudent(german, "Борис", "boris@example.com"));
		TestClient teacher = loggedInAs("a@example.com");
		SseStream open = stream(teacher, teacherEvents(own));

		// when teacher A opens the stream of B's session, of an unknown id, of the ended session and of "not-a-uuid", and "Вера" and "Глеб" open the student stream
		List<SseStream> responses = List.of(
				stream(teacher, teacherEvents(foreign)),
				stream(teacher, teacherEvents(UUID.randomUUID())),
				stream(teacher, teacherEvents(ended)),
				stream(teacher, teacherEvents("not-a-uuid")),
				stream(loggedInAs("vera@example.com"), STUDENT_EVENTS),
				stream(loggedInAs("gleb@example.com"), STUDENT_EVENTS));

		// then the six responses are 404 problem+json with code NOT_FOUND and no errors property, none contains "Борис", and no stream is opened
		for (SseStream response : responses) {
			JsonNode problem = assertProblem(response, 404, "NOT_FOUND");
			assertFalse(problem.has("errors"));
			assertFalse(response.bodyText().contains("Борис"));
			assertFalse(response.isEventStream());
		}
		// and teacher A's open stream is unaffected
		open.awaitEvent("state");
		open.awaitComments(1, heartbeats(1));
	}

	@Test
	@DisplayName("[live-lesson/R4-S7] Roles and sessions are checked before the id, as in course-assignment R1")
	void rolesAndSessionsAreCheckedBeforeTheId() {
		// given a live session of teacher A, a logged-in admin, student, teacher, a deactivated teacher, a client with no session, and an open stream of teacher A
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID session = activeSession(english, openStudent(english, "Anna", "anna@example.com"));
		createAdmin("admin@example.com", "admin-password-1");
		UUID gone = teacher("Gone", "gone@example.com");
		TestClient teacher = loggedInAs("a@example.com");
		TestClient admin = loggedInAs("admin@example.com");
		TestClient student = loggedInAs("anna@example.com");
		TestClient deactivated = loggedInAs("gone@example.com");
		deactivate(gone);
		TestClient anonymous = newClient();
		SseStream open = stream(teacher, teacherEvents(session));

		// when the admin and the student open the teacher stream, the teacher and the admin the student stream, the deactivated teacher and the client both, and the admin and the student the stream of "not-a-uuid"
		List<SseStream> forbidden = List.of(
				stream(admin, teacherEvents(session)),
				stream(student, teacherEvents(session)),
				stream(teacher, STUDENT_EVENTS),
				stream(admin, STUDENT_EVENTS),
				stream(admin, teacherEvents("not-a-uuid")),
				stream(student, teacherEvents("not-a-uuid")));
		List<SseStream> unauthenticated = List.of(
				stream(deactivated, teacherEvents(session)),
				stream(deactivated, STUDENT_EVENTS),
				stream(anonymous, teacherEvents(session)),
				stream(anonymous, STUDENT_EVENTS));

		// then the 403 and 401 responses are JSON problems with their codes, none is a 404, and no stream is opened
		for (SseStream response : forbidden) {
			assertProblem(response, 403, "FORBIDDEN");
			assertFalse(response.isEventStream());
		}
		for (SseStream response : unauthenticated) {
			assertProblem(response, 401, "UNAUTHENTICATED");
			assertFalse(response.isEventStream());
		}
		// and teacher A's open stream stays open and still receives its next ping
		open.awaitEvent("state");
		open.awaitComments(1, heartbeats(1));
	}

	@Test
	@DisplayName("[live-lesson/R4-S8] A stream opened after the teacher set a part and an item starts with them")
	void aStreamOpenedAfterTheTeacherSetAPartAndAnItemStartsWithThem() {
		// given an active session of "Мария Петрова" on "Падежи и склонения" with "Анна Иванова", whose part and item are stored as the state with state_updated_at at a known time
		UUID teacher = teacher("Мария Петрова", "maria@example.com");
		UUID course = createCourse(teacher, "Литература 9 класс", "ru", null);
		UUID lesson = createLesson(teacher, course, "Падежи и склонения", 1);
		UUID anna = openStudent(teacher, course, lesson, "Анна Иванова", "anna@example.com");
		UUID part = createPart(teacher, lesson, "Именительный падеж", 1);
		UUID item = createItem(teacher, part, "free-text", FreeTextPayloads.json(FreeTextPayloads.payload("Задание 2")),
				1);
		UUID session = createSession(teacher, course, lesson, Instant.now(clock), null, anna);
		storeState(session, part, item, Instant.now(clock));

		// when the teacher opens her stream and then "Анна Иванова" opens the student stream
		SseStream teacherStream = stream(loggedInAs("maria@example.com"), teacherEvents(session));
		SseStream annaStream = stream(loggedInAs("anna@example.com"), STUDENT_EVENTS);

		// then on each stream the first event is state with exactly the five properties, the part and the item, and no name
		for (SseStream stream : List.of(teacherStream, annaStream)) {
			Event state = stream.awaitEvent();
			assertEquals("state", state.name());
			JsonNode data = state.json();
			assertEquals(STATE_KEYS_WITH_PRESENCE, keys(data));
			assertTrue(data.get("presence").get("teacherConnected").asBoolean());
			assertEquals(session.toString(), data.get("sessionId").asString());
			assertEquals(lesson.toString(), data.get("lessonId").asString());
			assertTrue(data.get("endedAt").isNull());
			assertEquals(part.toString(), data.get("partId").asString());
			assertEquals(item.toString(), data.get("itemId").asString());
			assertFalse(state.data().contains("Анна") || state.data().contains("Мария"), state.data());
			// and it is read until the second ping and holds exactly one state and no state-changed
			List<Item> after = stream.awaitComments(2, heartbeats(2));
			assertTrue(after.stream().noneMatch(Event.class::isInstance), after.toString());
		}
	}

	@Test
	@DisplayName("[live-lesson/R4-S9] The first state carries the presence of the caller's role")
	void theFirstStateCarriesThePresenceOfTheCallersRole() {
		// given an active session of teacher A with "Anna", "Boris" and "Вера", "Anna" and the teacher with no open stream, "Boris" with one open stream, and "Вера" with none
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID boris = openStudent(english, "Boris", "boris@example.com");
		UUID vera = openStudent(english, "Вера", "vera@example.com");
		UUID session = activeSession(english, anna, boris, vera);
		stream(loggedInAs("boris@example.com"), STUDENT_EVENTS).awaitEvent("state");

		// when "Вера" opens the student stream, then teacher A opens the teacher stream
		SseStream veraStream = stream(loggedInAs("vera@example.com"), STUDENT_EVENTS);
		Event veraState = veraStream.awaitEvent();
		SseStream teacherStream = stream(loggedInAs("a@example.com"), teacherEvents(session));
		Event teacherState = teacherStream.awaitEvent();

		// then the first event of "Вера"'s stream is state whose presence is exactly teacherConnected false, with no student id, participants or name
		assertEquals("state", veraState.name());
		JsonNode veraPresence = veraState.json().get("presence");
		assertEquals(Set.of("teacherConnected"), keys(veraPresence));
		assertFalse(veraPresence.get("teacherConnected").asBoolean());
		assertFalse(veraState.data().contains("Anna") || veraState.data().contains("Boris")
				|| veraState.data().contains("Вера"), veraState.data());
		// and the first event of teacher A's stream is state whose presence has teacherConnected true and "Anna" false, "Boris" true and "Вера" true
		assertEquals("state", teacherState.name());
		JsonNode teacherPresence = teacherState.json().get("presence");
		assertEquals(Set.of("teacherConnected", "participants"), keys(teacherPresence));
		assertTrue(teacherPresence.get("teacherConnected").asBoolean());
		assertEquals(Map.of(anna.toString(), false, boris.toString(), true, vera.toString(), true),
				presenceFlags(teacherPresence));
	}

	private static void assertState(Event event, UUID session, UUID lesson) {
		assertEquals("state", event.name());
		JsonNode data = event.json();
		assertEquals(STATE_KEYS, keysWithoutPresence(data));
		assertEquals(session.toString(), data.get("sessionId").asString());
		assertEquals(lesson.toString(), data.get("lessonId").asString());
		assertTrue(data.get("endedAt").isNull());
		assertTrue(data.get("partId").isNull());
		assertTrue(data.get("itemId").isNull());
	}

	/** The keys of a state event without presence, which R4-S1, R4-S8 and R4-S9 check. */
	private static Set<String> keysWithoutPresence(JsonNode data) {
		Set<String> keys = new java.util.HashSet<>(keys(data));
		keys.remove("presence");
		return keys;
	}

	/** Each participant of the presence with exactly studentId and connected; returns the flags by student id. */
	private static Map<String, Boolean> presenceFlags(JsonNode presence) {
		Map<String, Boolean> flags = new java.util.HashMap<>();
		for (JsonNode participant : presence.get("participants")) {
			assertEquals(PRESENCE_ENTRY_KEYS, keys(participant));
			flags.put(participant.get("studentId").asString(), participant.get("connected").asBoolean());
		}
		return flags;
	}

	/** The response has the status, a problem+json content type and the code; returns the parsed body. */
	private static JsonNode assertProblem(SseStream response, int status, String code) {
		assertEquals(status, response.status());
		assertTrue(response.contentType().startsWith("application/problem+json"), response.contentType());
		JsonNode problem = response.problem();
		assertEquals(code, problem.get("code").asString());
		return problem;
	}

	private void storeAnswer(UUID student, UUID item) {
		jdbc.sql("""
				insert into answers (student_id, item_id, course_id, item_type, result, answer, item_version,
				                     item_snapshot, submitted_at)
				select :student, i.id, l.course_id, i.type, 'unchecked', cast('["went"]' as jsonb), i.version,
				       jsonb_build_object('type', i.type, 'title', i.title, 'payload', i.payload), :now
				from items i
				join parts p on p.id = i.part_id
				join lessons l on l.id = p.lesson_id
				where i.id = :item
				""")
				.param("student", student)
				.param("item", item)
				.param("now", Timestamp.from(Instant.now(clock)))
				.update();
	}

	private static TestClient client(TestClient client) {
		return client;
	}

	@Test
	@DisplayName("[live-lesson/R18-S1] A teacher stream and a student stream get ping as a named event")
	void aTeacherStreamAndAStudentStreamGetPingAsANamedEvent() {
		// given an active session of "Мария Петрова" on "Падежи и склонения" with "Анна Иванова", her open stream and
		// the teacher's, and the heartbeat of the test profile
		UUID maria = teacher("Мария Петрова", "maria@example.com");
		UUID course = createCourse(maria, "Литература 9 класс", "ru", null);
		UUID lesson = createLesson(maria, course, "Падежи и склонения", 1);
		UUID anna = openStudent(maria, course, lesson, "Анна Иванова", "anna@example.com");
		UUID session = createSession(maria, course, lesson, Instant.now(clock), null, anna);
		SseStream annaStream = stream(loggedInAs("anna@example.com"), STUDENT_EVENTS).showPresence();
		annaStream.awaitEvent("state");
		SseStream teacherStream = stream(loggedInAs("maria@example.com"), teacherEvents(session));
		teacherStream.awaitEvent("state");
		// the teacher's connect is announced to Anna's stream: part of the setup, read here and left out below
		annaStream.awaitEvent("presence-changed");

		for (SseStream stream : List.of(teacherStream, annaStream)) {
			// when both streams are read for three heartbeats with no other change
			List<Item> items = stream.awaitComments(3, heartbeats(3));

			// then after its state each stream holds ping at least three times, and no id: line, no line starting with
			// ":" and no other event
			assertTrue(items.stream().allMatch(Comment.class::isInstance), "no other event: " + items);
			assertOnlyPingsAfterState(stream == annaStream ? withoutPresenceBlock(stream.rawLines())
					: stream.rawLines(), 3);
		}
	}

	@Test
	@DisplayName("[live-lesson/R18-S2] Ping stops with the stream")
	void pingStopsWithTheStream() {
		// given an active session of teacher A with "Anna" and the open streams of both, each past a heartbeat after
		// its state
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID session = activeSession(english, openStudent(english, "Anna", "anna@example.com"));
		TestClient teacher = loggedInAs("a@example.com");
		SseStream annaStream = stream(loggedInAs("anna@example.com"), STUDENT_EVENTS).showPresence();
		annaStream.awaitEvent("state");
		SseStream teacherStream = stream(teacher, teacherEvents(session));
		teacherStream.awaitEvent("state");
		// the teacher's connect is announced to Anna's stream: part of the setup, read here and left out below
		annaStream.awaitEvent("presence-changed");
		for (SseStream stream : List.of(teacherStream, annaStream)) {
			stream.awaitComments(1, heartbeats(1));
		}

		// when teacher A ends the session
		teacher.post(endPath(session)).then().statusCode(204);

		// then on each stream state came before the first ping, ended follows, nothing comes after ended, and the
		// server closes the stream
		for (SseStream stream : List.of(teacherStream, annaStream)) {
			stream.awaitClosed(heartbeats(2));
			List<String> lines = stream == annaStream ? withoutPresenceBlock(stream.rawLines()) : stream.rawLines();
			List<String> blocks = List.of(String.join("\n", lines).split("\n\n"));
			assertTrue(blocks.get(0).startsWith("event:state\n"), lines.toString());
			List<String> between = blocks.subList(1, blocks.size() - 1);
			assertFalse(between.isEmpty(), "a ping before ended: " + lines);
			assertTrue(between.stream().allMatch("event:ping\ndata:{}"::equals), lines.toString());
			assertTrue(blocks.get(blocks.size() - 1).startsWith("event:ended\n"), lines.toString());
			assertEquals("", lines.get(lines.size() - 1), "ended is complete: " + lines);
		}
	}
}
