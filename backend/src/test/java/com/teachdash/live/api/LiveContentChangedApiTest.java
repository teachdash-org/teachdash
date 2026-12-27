package com.teachdash.live.api;

import static com.teachdash.items.support.MoveRequests.targetBody;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.support.TransactionTemplate;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

import com.teachdash.common.TokenGenerator;
import com.teachdash.items.domain.ItemService;
import com.teachdash.items.domain.theory.TheoryItemType;
import com.teachdash.items.support.GapFillPayloads;
import com.teachdash.live.support.LiveAnswerChangeApiTest;
import com.teachdash.live.support.SseStream;
import com.teachdash.live.support.SseStream.Event;
import com.teachdash.live.support.SseStream.Item;
import com.teachdash.support.TestClient;

/** live-lesson R19: a committed change of a lesson's content is announced to the streams of its active session. */
class LiveContentChangedApiTest extends LiveAnswerChangeApiTest {

	private static final String CHANGED = "content-changed";

	@Autowired
	private TransactionTemplate transactions;

	@Autowired
	private ItemService items;

	@Autowired
	private TheoryItemType theory;

	private static String coursePath(Teaching teaching) {
		return "/api/teacher/courses/" + teaching.course();
	}

	private static String lessonPath(Teaching teaching, UUID lesson) {
		return coursePath(teaching) + "/lessons/" + lesson;
	}

	private static String partPath(Teaching teaching, UUID lesson, UUID part) {
		return lessonPath(teaching, lesson) + "/parts/" + part;
	}

	private static String itemPath(Teaching teaching, UUID lesson, UUID part, Object item) {
		return partPath(teaching, lesson, part) + "/items/" + item;
	}

	private static String title(String title) {
		return "{\"title\": \"" + title + "\"}";
	}

	private UUID theoryItem(UUID teacher, UUID part, String text, int position) {
		return createItem(teacher, part, "theory", "{\"text\": \"" + text + "\"}", position);
	}

	private SseStream open(TestClient client, String path) {
		SseStream stream = stream(client, path);
		stream.awaitEvent("state");
		return stream;
	}

	private static void status(Response response, int status) {
		assertEquals(status, response.statusCode(), response.asString());
	}

	private static List<String> described(List<Item> seen) {
		return eventsOf(seen).stream().map(event -> event.name() + " " + event.data()).toList();
	}

	/** Each stream holds exactly this many content-changed with data {} and no other event, and stays open. */
	private void assertContentChanged(int count, SseStream... streams) {
		for (SseStream stream : streams) {
			List<Item> seen = readQuiet(stream);
			assertEquals(Collections.nCopies(count, CHANGED + " {}"), described(seen));
			assertFalse(stream.isClosed(), "the stream was closed");
		}
	}

	private static void awaitContentChanged(SseStream stream) {
		Event event = stream.awaitEvent(CHANGED);
		assertEquals("{}", event.data());
	}

	/** After the write, each stream gets exactly one content-changed and nothing else. */
	private void assertAnnounced(SseStream... streams) {
		for (SseStream stream : streams) {
			awaitContentChanged(stream);
		}
		assertContentChanged(0, streams);
	}

	private JsonNode studentLesson(TestClient student, Teaching teaching) {
		Response response = student.get("/api/student/courses/" + teaching.course() + "/lessons/" + teaching.lesson());
		status(response, 200);
		return json(response);
	}

	private static List<String> partTitles(JsonNode lesson) {
		List<String> titles = new ArrayList<>();
		for (JsonNode part : lesson.get("parts")) {
			titles.add(part.get("title").asString());
		}
		return titles;
	}

	@Test
	@DisplayName("[live-lesson/R19-S1] Lesson and part writes reach every stream of the session")
	void lessonAndPartWritesReachEveryStreamOfTheSession() {
		// given an active session of "Мария Петрова" on "Падежи и склонения" with "Анна Иванова", two teacher streams and one student stream
		UUID teacherA = teacher("Мария Петрова", "maria@example.com");
		Teaching russian = teaching(teacherA, "Русский язык", "Падежи и склонения");
		UUID anna = openStudent(russian, "Анна Иванова", "anna@example.com");
		createPart(teacherA, russian.lesson(), "Именительный падеж", 1);
		UUID session = activeSession(russian, anna);
		TestClient teacher = loggedInAs("maria@example.com");
		TestClient student = loggedInAs("anna@example.com");
		SseStream first = open(teacher, teacherEvents(session));
		SseStream second = open(teacher, teacherEvents(session));
		SseStream annaStream = open(student, STUDENT_EVENTS);

		// when the teacher renames the lesson
		status(teacher.patch(lessonPath(russian, russian.lesson()), title("Падежи")), 200);
		// then each stream receives one content-changed and the student read shows the change
		awaitContentChanged(annaStream);
		assertEquals("Падежи", studentLesson(student, russian).get("title").asString());
		assertAnnounced(first, second);
		assertContentChanged(0, annaStream);

		// when the teacher creates a part
		Response created = teacher.post(lessonPath(russian, russian.lesson()) + "/parts", title("Дательный падеж"));
		status(created, 201);
		UUID dative = UUID.fromString(created.path("id"));
		// then the same
		awaitContentChanged(annaStream);
		assertEquals(List.of("Именительный падеж", "Дательный падеж"), partTitles(studentLesson(student, russian)));
		assertAnnounced(first, second);
		assertContentChanged(0, annaStream);

		// when the teacher renames the part
		status(teacher.patch(partPath(russian, russian.lesson(), dative), title("Винительный падеж")), 200);
		// then the same
		awaitContentChanged(annaStream);
		assertEquals(List.of("Именительный падеж", "Винительный падеж"), partTitles(studentLesson(student, russian)));
		assertAnnounced(first, second);
		assertContentChanged(0, annaStream);

		// when the teacher moves the part to position 1
		status(teacher.patch(partPath(russian, russian.lesson(), dative) + "/position", "{\"position\": 1}"), 200);
		// then the same
		awaitContentChanged(annaStream);
		assertEquals(List.of("Винительный падеж", "Именительный падеж"), partTitles(studentLesson(student, russian)));
		assertAnnounced(first, second);
		assertContentChanged(0, annaStream);

		// when the teacher deletes the part
		status(teacher.delete(partPath(russian, russian.lesson(), dative)), 204);
		// then the same
		awaitContentChanged(annaStream);
		assertEquals(List.of("Именительный падеж"), partTitles(studentLesson(student, russian)));
		assertAnnounced(first, second);
		assertContentChanged(0, annaStream);
	}

	@Test
	@DisplayName("[live-lesson/R19-S2] Item writes reach every stream of the session")
	void itemWritesReachEveryStreamOfTheSession() {
		// given an active session on "Past simple" with "Anna", the parts "Reading" and "Writing", both streams, no item followed and no draft
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID reading = createPart(teacherA, english.lesson(), "Reading", 1);
		UUID writing = createPart(teacherA, english.lesson(), "Writing", 2);
		theoryItem(teacherA, reading, "First", 1);
		UUID session = activeSession(english, anna);
		TestClient teacher = loggedInAs("a@example.com");
		SseStream owner = open(teacher, teacherEvents(session));
		SseStream annaStream = open(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		UUID lesson = english.lesson();

		// when the teacher adds an item to "Reading"
		Response added = teacher.post(partPath(english, lesson, reading) + "/items",
				"{\"type\": \"theory\", \"payload\": {\"text\": \"Second\"}}");
		status(added, 201);
		UUID item = UUID.fromString(added.path("id"));
		// then each stream receives one content-changed and no other event
		assertAnnounced(owner, annaStream);

		// when the teacher edits it
		status(teacher.patch(itemPath(english, lesson, reading, item),
				"{\"version\": 1, \"payload\": {\"text\": \"Second edited\"}}"), 200);
		assertAnnounced(owner, annaStream);

		// when the teacher sets its hint
		status(teacher.put(itemPath(english, lesson, reading, item) + "/hint", "{\"text\": \"Think.\"}"), 200);
		assertAnnounced(owner, annaStream);

		// when the teacher clears the hint
		status(teacher.delete(itemPath(english, lesson, reading, item) + "/hint"), 200);
		assertAnnounced(owner, annaStream);

		// when the teacher moves it to another position
		status(teacher.patch(itemPath(english, lesson, reading, item) + "/position", "{\"position\": 1}"), 200);
		assertAnnounced(owner, annaStream);

		// when the teacher moves it to "Writing"
		status(teacher.post(itemPath(english, lesson, reading, item) + "/move",
				targetBody(english.course(), lesson, writing)), 200);
		assertAnnounced(owner, annaStream);

		// when the teacher deletes it
		status(teacher.delete(itemPath(english, lesson, writing, item)), 204);
		assertAnnounced(owner, annaStream);
	}

	@Test
	@DisplayName("[live-lesson/R19-S3] A change of a hidden item is announced to the students too")
	void aChangeOfAHiddenItemIsAnnouncedToTheStudentsToo() {
		// given an active session of "Мария Петрова" with "Анна Иванова", both streams, and the visible item "Задание 1", not followed
		UUID teacherA = teacher("Мария Петрова", "maria@example.com");
		Teaching russian = teaching(teacherA, "Русский язык", "Падежи и склонения");
		UUID anna = openStudent(russian, "Анна Иванова", "anna@example.com");
		UUID part = createPart(teacherA, russian.lesson(), "Именительный падеж", 1);
		UUID item = createItem(teacherA, part, "theory", "{\"text\": \"Кто? Что?\"}", 1, "Задание 1");
		UUID session = activeSession(russian, anna);
		TestClient teacher = loggedInAs("maria@example.com");
		SseStream owner = open(teacher, teacherEvents(session));
		SseStream annaStream = open(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		String path = itemPath(russian, russian.lesson(), part, item);

		// when the teacher sets the teacher-only flag
		status(teacher.put(path + "/teacher-only"), 200);
		// then both streams receive one content-changed
		assertAnnounced(owner, annaStream);

		// when the teacher edits the hidden item
		status(teacher.patch(path, "{\"version\": 1, \"title\": \"Задание 1\", \"payload\": {\"text\": \"Кого?\"}}"),
				200);
		assertAnnounced(owner, annaStream);

		// when the teacher clears the flag
		status(teacher.delete(path + "/teacher-only"), 200);
		assertAnnounced(owner, annaStream);

		// then the student's stream holds neither the title nor the item id
		String text = textOf(annaStream);
		assertTrue(text.contains(CHANGED), text);
		assertFalse(text.contains("Задание 1"), text);
		assertFalse(text.contains(item.toString()), text);
	}

	@Test
	@DisplayName("[live-lesson/R19-S4] A move to another lesson reaches the session of the source and of the target")
	void aMoveToAnotherLessonReachesTheSessionOfTheSourceAndOfTheTarget() {
		// given "Past simple" and "Present perfect", each with a part and an item, and an active session with "Anna" on "Past simple"
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID perfect = anotherLesson(english, "Present perfect");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID pastPart = createPart(teacherA, english.lesson(), "Reading", 1);
		UUID perfectPart = createPart(teacherA, perfect, "Grammar", 1);
		UUID pastItem = theoryItem(teacherA, pastPart, "Past", 1);
		UUID perfectItem = theoryItem(teacherA, perfectPart, "Perfect", 1);
		UUID session = activeSession(english, anna);
		TestClient teacher = loggedInAs("a@example.com");
		SseStream owner = open(teacher, teacherEvents(session));
		SseStream annaStream = open(loggedInAs("anna@example.com"), STUDENT_EVENTS);

		// when the teacher moves the item of "Past simple" to "Present perfect"
		status(teacher.post(itemPath(english, english.lesson(), pastPart, pastItem) + "/move",
				targetBody(english.course(), perfect, perfectPart)), 200);
		// then each stream receives one content-changed, as the session of the source lesson
		assertAnnounced(owner, annaStream);

		// when the teacher moves the item of "Present perfect" into "Past simple"
		status(teacher.post(itemPath(english, perfect, perfectPart, perfectItem) + "/move",
				targetBody(english.course(), english.lesson(), pastPart)), 200);
		// then each stream receives one content-changed, as the session of the target lesson
		assertAnnounced(owner, annaStream);
	}

	private static String sha256Hex(String value) {
		try {
			return HexFormat.of()
					.formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
		}
		catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException(e);
		}
	}

	/** Stores a share link of the lesson directly and returns its token. */
	private String lessonLink(UUID teacher, UUID lesson) {
		String token = TokenGenerator.generate();
		jdbc.sql("""
				insert into share_links (id, teacher_id, course_id, lesson_id, token_hash, created_at)
				values (:id, :teacher, null, :lesson, :hash, :now)
				""")
				.param("id", UUID.randomUUID())
				.param("teacher", teacher)
				.param("lesson", lesson)
				.param("hash", sha256Hex(token))
				.param("now", Timestamp.from(Instant.now(clock)))
				.update();
		return token;
	}

	@Test
	@DisplayName("[live-lesson/R19-S6] Writes that do not change the lesson send nothing")
	void writesThatDoNotChangeTheLessonSendNothing() {
		// given "Past simple" with "Anna", both streams, a gap-fill and a theory item, no part hidden, and teacher B with a link
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID part = createPart(teacherA, english.lesson(), "Reading", 1);
		UUID item = createItem(teacherA, part, "gap-fill", GapFillPayloads.json(GapFillPayloads.payload(
				GapFillPayloads.text("I "), GapFillPayloads.gap("went"))), 1);
		UUID teacherB = teacher("Teacher B", "b@example.com");
		Teaching other = teaching(teacherB, "English B2", "Other");
		UUID writing = createPart(teacherA, english.lesson(), "Writing", 2);
		UUID theoryItem = theoryItem(teacherA, writing, "Read this.", 1);
		setAnswersSuggested(item, true);
		String token = lessonLink(teacherA, english.lesson());
		UUID session = activeSession(english, anna);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient copier = loggedInAs("b@example.com");
		SseStream owner = open(teacher, teacherEvents(session));
		SseStream annaStream = open(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		UUID lesson = english.lesson();
		String itemPath = itemPath(english, lesson, part, item);

		// when refused writes, a rolled-back create and writes outside the lesson's content are made, then a rename
		status(teacher.patch(partPath(english, lesson, part), title("   ")), 400);
		status(teacher.patch(itemPath, "{\"version\": 99, \"payload\": " + GapFillPayloads.json(GapFillPayloads.payload(
				GapFillPayloads.text("We "), GapFillPayloads.gap("sang"))) + "}"), 409);
		status(teacher.delete(itemPath(english, lesson, part, UUID.randomUUID())), 404);
		transactions.executeWithoutResult(tx -> {
			items.create(teacherA, english.course(), lesson, part, theory, null, "{\"text\": \"Rolled back\"}",
					List.of());
			tx.setRollbackOnly();
		});
		Response created = teacher.post(coursePath(english) + "/lessons", title("Another"));
		status(created, 201);
		UUID another = UUID.fromString(created.path("id"));
		status(teacher.patch(lessonPath(english, another) + "/position", "{\"position\": 1}"), 200);
		status(teacher.delete(lessonPath(english, another)), 204);
		status(teacher.post(coursePath(english) + "/lessons/copy", "{\"sourceLessonId\": \"" + lesson + "\"}"), 201);
		status(teacher.patch(coursePath(english), title("English B1 renamed")), 200);
		String theoryPath = itemPath(english, lesson, writing, theoryItem);
		status(teacher.delete(theoryPath + "/attempts"), 200);
		status(teacher.put(theoryPath + "/attempts", "{\"maxAttempts\": 3}"), 400);
		status(teacher.post(lessonPath(english, lesson) + "/parts/show-all"), 200);
		status(teacher.delete(itemPath + "/answers-suggested"), 200);
		status(copier.post("/api/teacher/share/copy", Map.of("token", token, "lessonId", lesson.toString(),
				"targetCourseId", other.course().toString())), 201);
		status(teacher.patch(lessonPath(english, lesson), title("Past simple, part two")), 200);

		// then each stream receives exactly one content-changed, that of the last rename, and no other event
		assertContentChanged(1, owner, annaStream);
		// and the rolled-back create left no item
		assertEquals(1, jdbc.sql("select count(*) from items where part_id = :part")
				.param("part", part)
				.query(Long.class)
				.single());
	}

	@Test
	@DisplayName("[live-lesson/R19-S7] Only the active session of the lesson is told")
	void onlyTheActiveSessionOfTheLessonIsTold() {
		// given teacher A with an active session on "Past simple" with "Anna", a second lesson, and teacher B with an active session
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID second = anotherLesson(english, "Present perfect");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID session = activeSession(english, anna);
		UUID teacherB = teacher("Teacher B", "b@example.com");
		Teaching german = teaching(teacherB, "German A1", "Akkusativ");
		UUID sessionB = activeSession(german, openStudent(german, "Борис", "boris@example.com"));
		TestClient teacher = loggedInAs("a@example.com");
		TestClient otherTeacher = loggedInAs("b@example.com");
		SseStream owner = open(teacher, teacherEvents(session));
		SseStream annaStream = open(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		SseStream other = open(otherTeacher, teacherEvents(sessionB));

		// when teacher A renames the second lesson, teacher B renames theirs, and at T plus 3 h 59 min teacher A renames "Past simple"
		status(teacher.patch(lessonPath(english, second), title("Perfect")), 200);
		status(otherTeacher.patch(lessonPath(german, german.lesson()), title("Dativ")), 200);
		// then teacher A's streams receive nothing for them, and teacher B's one, for their own rename
		assertContentChanged(0, owner, annaStream);
		assertContentChanged(1, other);
		testClock().advance(Duration.ofHours(3).plusMinutes(59));
		status(teacher.patch(lessonPath(english, english.lesson()), title("Past")), 200);

		// then teacher A's streams receive exactly one content-changed, and teacher B's no further one
		assertContentChanged(1, owner, annaStream);
		assertContentChanged(0, other);
	}

	@Test
	@DisplayName("[live-lesson/R19-S8] A successful write that changes nothing visible is still announced")
	void aSuccessfulWriteThatChangesNothingVisibleIsStillAnnounced() {
		// given an active session with "Anna", both streams, the lesson "Past simple" and its only part "Reading"
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID part = createPart(teacherA, english.lesson(), "Reading", 1);
		UUID session = activeSession(english, anna);
		TestClient teacher = loggedInAs("a@example.com");
		SseStream owner = open(teacher, teacherEvents(session));
		SseStream annaStream = open(loggedInAs("anna@example.com"), STUDENT_EVENTS);

		// when the teacher renames the lesson to the same title
		status(teacher.patch(lessonPath(english, english.lesson()), title("Past simple")), 200);
		// then each stream receives one content-changed
		assertAnnounced(owner, annaStream);

		// when the teacher moves "Reading" to position 1
		status(teacher.patch(partPath(english, english.lesson(), part) + "/position", "{\"position\": 1}"), 200);
		// then each stream receives one content-changed
		assertAnnounced(owner, annaStream);
	}

	private static void assertStateThenContent(UUID part, SseStream... streams) {
		for (SseStream stream : streams) {
			Event state = stream.awaitEvent("state-changed");
			assertEquals(part.toString(), state.json().get("partId").asString(), state.data());
			assertTrue(state.json().get("itemId").isNull(), state.data());
			awaitContentChanged(stream);
		}
	}

	@Test
	@DisplayName("[live-lesson/R19-S9] A delete or hide of the followed item sends state-changed first")
	void aDeleteOrHideOfTheFollowedItemSendsStateChangedFirst() {
		// given an active session with "Anna" following "Reading" and "Exercise 2", both streams with nothing queued
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID reading = createPart(teacherA, english.lesson(), "Reading", 1);
		UUID item = theoryItem(teacherA, reading, "Exercise 2", 1);
		UUID session = activeSession(english, anna);
		storeState(session, reading, item, Instant.now(clock));
		TestClient teacher = loggedInAs("a@example.com");
		SseStream owner = open(teacher, teacherEvents(session));
		SseStream annaStream = open(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		String path = itemPath(english, english.lesson(), reading, item);

		// when the teacher hides "Exercise 2"
		status(teacher.put(path + "/teacher-only"), 200);
		// then each stream receives state-changed and after it one content-changed, and no other event
		assertStateThenContent(reading, owner, annaStream);
		assertContentChanged(0, owner, annaStream);

		// given the item followed again
		status(teacher.delete(path + "/teacher-only"), 200);
		assertAnnounced(owner, annaStream);
		status(teacher.put(sessionPath(session) + "/state",
				"{\"partId\": \"" + reading + "\", \"itemId\": \"" + item + "\"}"), 204);
		owner.awaitEvent("state-changed");
		annaStream.awaitEvent("state-changed");

		// when the teacher deletes it
		status(teacher.delete(path), 204);
		// then each stream receives state-changed and after it one content-changed, and no other event
		assertStateThenContent(reading, owner, annaStream);
		assertContentChanged(0, owner, annaStream);
	}

	/** After the write, each stream gets one content-changed; the returned read is made after it. */
	private JsonNode readAfterAnnounced(TestClient student, Teaching teaching, SseStream... streams) {
		for (SseStream stream : streams) {
			awaitContentChanged(stream);
		}
		JsonNode lesson = studentLesson(student, teaching);
		assertContentChanged(0, streams);
		return lesson;
	}

	@Test
	@DisplayName("[live-lesson/R19-S12] Hide and show of a part are announced")
	void hideAndShowOfAPartAreAnnounced() {
		// given an active session on the English "Past simple" with "Anna", following "Reading", and both streams
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID reading = createPart(teacherA, english.lesson(), "Reading", 1);
		createPart(teacherA, english.lesson(), "Writing", 2);
		UUID session = activeSession(english, anna);
		storeState(session, reading, null, Instant.now(clock));
		TestClient teacher = loggedInAs("a@example.com");
		TestClient student = loggedInAs("anna@example.com");
		SseStream owner = open(teacher, teacherEvents(session));
		SseStream annaStream = open(student, STUDENT_EVENTS);
		String hidden = partPath(english, english.lesson(), reading) + "/hidden";

		// when the teacher hides "Reading"
		status(teacher.put(hidden), 200);
		// then each stream receives state-changed with both ids null, then one content-changed, and the read lacks the part
		for (SseStream stream : List.of(owner, annaStream)) {
			Event state = stream.awaitEvent("state-changed");
			assertTrue(state.json().get("partId").isNull(), state.data());
			assertTrue(state.json().get("itemId").isNull(), state.data());
		}
		assertEquals(List.of("Writing"), partTitles(readAfterAnnounced(student, english, owner, annaStream)));

		// when the teacher shows it
		status(teacher.delete(hidden), 200);
		// then each stream receives one content-changed and no other event, and the read has the part
		assertEquals(List.of("Reading", "Writing"),
				partTitles(readAfterAnnounced(student, english, owner, annaStream)));

		// when the teacher shows it again
		status(teacher.delete(hidden), 200);
		// then the same
		assertEquals(List.of("Reading", "Writing"),
				partTitles(readAfterAnnounced(student, english, owner, annaStream)));
	}

	@Test
	@DisplayName("[live-lesson/R19-S13] Show-all announces once, and nothing when no part is hidden")
	void showAllAnnouncesOnceAndNothingWhenNoPartIsHidden() {
		// given an active session of "Мария Петрова" with "Анна Иванова", two hidden parts and both streams
		UUID teacherA = teacher("Мария Петрова", "maria@example.com");
		Teaching russian = teaching(teacherA, "Русский язык", "Падежи и склонения");
		UUID anna = openStudent(russian, "Анна Иванова", "anna@example.com");
		hidePart(createPart(teacherA, russian.lesson(), "Именительный падеж", 1));
		hidePart(createPart(teacherA, russian.lesson(), "Дательный падеж", 2));
		UUID session = activeSession(russian, anna);
		TestClient teacher = loggedInAs("maria@example.com");
		TestClient student = loggedInAs("anna@example.com");
		SseStream owner = open(teacher, teacherEvents(session));
		SseStream annaStream = open(student, STUDENT_EVENTS);
		String showAll = lessonPath(russian, russian.lesson()) + "/parts/show-all";

		// when the teacher shows all parts
		status(teacher.post(showAll), 200);
		// then each stream receives exactly one content-changed and the read has both parts
		assertEquals(List.of("Именительный падеж", "Дательный падеж"),
				partTitles(readAfterAnnounced(student, russian, owner, annaStream)));

		// when the teacher shows all parts again
		status(teacher.post(showAll), 200);
		// then each stream receives only keepalive comments
		assertOnlyKeepalives(owner);
		assertOnlyKeepalives(annaStream);

		// when the teacher then renames the lesson
		status(teacher.patch(lessonPath(russian, russian.lesson()), title("Падежи")), 200);
		// then each stream receives exactly one content-changed
		assertAnnounced(owner, annaStream);
	}

	private static void assertMaxAttempts(Integer expected, JsonNode lesson, UUID item) {
		for (JsonNode part : lesson.get("parts")) {
			for (JsonNode node : part.get("items")) {
				if (item.toString().equals(node.get("id").asString())) {
					assertTrue(node.has("maxAttempts"), lesson.toString());
					assertEquals(expected, node.get("maxAttempts").isNull() ? null : node.get("maxAttempts").asInt(),
							lesson.toString());
					return;
				}
			}
		}
		fail("the item is not in the lesson " + lesson);
	}

	@Test
	@DisplayName("[live-lesson/R19-S14] A change of an attempt limit is announced")
	void aChangeOfAnAttemptLimitIsAnnounced() {
		// given an active session with "Anna", both streams and a gap-fill item of the lesson
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID part = createPart(teacherA, english.lesson(), "Reading", 1);
		UUID item = createItem(teacherA, part, "gap-fill", GapFillPayloads.json(GapFillPayloads.payload(
				GapFillPayloads.text("I "), GapFillPayloads.gap("went"))), 1);
		UUID session = activeSession(english, anna);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient student = loggedInAs("anna@example.com");
		SseStream owner = open(teacher, teacherEvents(session));
		SseStream annaStream = open(student, STUDENT_EVENTS);
		String attempts = itemPath(english, english.lesson(), part, item) + "/attempts";

		// when the teacher sets a limit
		status(teacher.put(attempts, "{\"maxAttempts\": 3}"), 200);
		// then each stream receives exactly one content-changed and the read shows the limit
		assertMaxAttempts(3, readAfterAnnounced(student, english, owner, annaStream), item);

		// when the teacher sets the same value again
		status(teacher.put(attempts, "{\"maxAttempts\": 3}"), 200);
		// then the same
		assertMaxAttempts(3, readAfterAnnounced(student, english, owner, annaStream), item);

		// when the teacher clears the limit
		status(teacher.delete(attempts), 200);
		// then the same, with no limit
		assertMaxAttempts(null, readAfterAnnounced(student, english, owner, annaStream), item);
	}
}
