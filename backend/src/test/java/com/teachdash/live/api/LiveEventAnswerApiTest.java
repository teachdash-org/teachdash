package com.teachdash.live.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mock.web.MockServletContext;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import org.springframework.transaction.support.TransactionTemplate;

import com.teachdash.answers.domain.AnswerService;
import com.teachdash.common.RequestBodyText;

import com.teachdash.live.support.LiveEventApiTest;
import com.teachdash.live.support.SseStream;
import com.teachdash.live.support.SseStream.Comment;
import com.teachdash.live.support.SseStream.Event;
import com.teachdash.live.support.SseStream.Item;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

class LiveEventAnswerApiTest extends LiveEventApiTest {

	@Autowired
	private AnswerService answers;

	@Autowired
	private TransactionTemplate transactions;

	private static final Set<String> SAVED_KEYS = Set.of("studentId", "itemId");

	private static String teacherAnswersPath(UUID course, UUID student, UUID lesson) {
		return "/api/teacher/courses/" + course + "/students/" + student + "/lessons/" + lesson + "/answers";
	}

	private static List<Event> eventsOf(List<Item> items) {
		return items.stream().filter(Event.class::isInstance).map(Event.class::cast).toList();
	}

	private static void assertSaved(Event event, UUID student, UUID item) {
		assertEquals("answer-saved", event.name());
		JsonNode data = event.json();
		assertEquals(SAVED_KEYS, keys(data));
		assertEquals(student.toString(), data.get("studentId").asString());
		assertEquals(item.toString(), data.get("itemId").asString());
	}

	@Test
	@DisplayName("[live-lesson/R5-S1] A participant's saved answer reaches the teacher after commit")
	void aParticipantsSavedAnswerReachesTheTeacherAfterCommit() {
		// given an active session of teacher A on the lesson "Past simple" with "Anna" and "Boris", open streams of teacher A, "Anna" and "Boris", and a gap-fill item
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID boris = openStudent(english, "Boris", "boris@example.com");
		UUID item = gapFillItem(teacherA, english.lesson(), 1);
		UUID session = activeSession(english, anna, boris);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient annaClient = loggedInAs("anna@example.com");
		SseStream teacherStream = stream(teacher, teacherEvents(session));
		SseStream annaStream = stream(annaClient, STUDENT_EVENTS);
		SseStream borisStream = stream(loggedInAs("boris@example.com"), STUDENT_EVENTS);

		// when "Anna" submits the answer "went" to the item
		Response submitted = submitAnswer(annaClient, english.course(), english.lesson(), item, gapAnswer("went"));

		// then the teacher's stream receives answer-saved with exactly the ids of "Anna" and the item
		submitted.then().statusCode(200);
		teacherStream.awaitEvent("state");
		assertSaved(teacherStream.awaitEvent(), anna, item);
		// and when it arrives the stored answer is already readable by teacher A through answers R9
		Response read = teacher.get(teacherAnswersPath(english.course(), anna, english.lesson()));
		read.then().statusCode(200);
		JsonNode entries = json(read);
		assertEquals(1, entries.size());
		assertEquals(item.toString(), entries.get(0).get("itemId").asString());
		// and the streams of "Anna" receive one answer-updated with exactly the item id and no answer-saved
		annaStream.awaitEvent("state");
		borisStream.awaitEvent("state");
		Event updated = annaStream.awaitEvent();
		assertEquals("answer-updated", updated.name());
		assertEquals(Set.of("itemId"), keys(updated.json()));
		assertEquals(item.toString(), updated.json().get("itemId").asString());
		assertOpenAndQuiet(annaStream);
		// and the stream of "Boris" receives nothing
		assertOpenAndQuiet(borisStream);
	}

	@Test
	@DisplayName("[live-lesson/R5-S2] Every tab of the owning teacher gets it and no other teacher does")
	void everyTabOfTheOwningTeacherGetsItAndNoOtherTeacherDoes() {
		// given an active session of teacher A with "Anna" and two open teacher streams of A, and teacher B with an active session on another course with an open stream
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID item = gapFillItem(teacherA, english.lesson(), 1);
		UUID session = activeSession(english, anna);
		UUID teacherB = teacher("Teacher B", "b@example.com");
		Teaching german = teaching(teacherB, "German A1", "Akkusativ");
		UUID sessionB = activeSession(german, openStudent(german, "Борис", "boris@example.com"));
		TestClient teacher = loggedInAs("a@example.com");
		SseStream tabOne = stream(teacher, teacherEvents(session));
		SseStream tabTwo = stream(teacher, teacherEvents(session));
		SseStream otherTeacher = stream(loggedInAs("b@example.com"), teacherEvents(sessionB));

		// when "Anna" submits an answer to an item of the lesson
		Response submitted = submitAnswer(loggedInAs("anna@example.com"), english.course(), english.lesson(), item,
				gapAnswer("went"));

		// then both streams of teacher A receive one answer-saved with the ids of "Anna" and the item
		submitted.then().statusCode(200);
		for (SseStream tab : List.of(tabOne, tabTwo)) {
			tab.awaitEvent("state");
			assertSaved(tab.awaitEvent(), anna, item);
			assertOpenAndQuiet(tab);
		}
		// and teacher B's stream receives nothing
		otherTeacher.awaitEvent("state");
		assertOpenAndQuiet(otherTeacher);
	}

	@Test
	@DisplayName("[live-lesson/R5-S3] A rejected submit sends nothing")
	void aRejectedSubmitSendsNothing() {
		// given an active session of teacher A with "Анна", an open teacher stream, a free-text item in a Russian course, an item locked by homework and an unknown item id
		UUID teacherA = teacher("Teacher A", "a@example.com");
		UUID course = createCourse(teacherA, "Литература 9 класс", "ru", null);
		UUID lesson = createLesson(teacherA, course, "Падежи и склонения", 1);
		UUID anna = openStudent(teacherA, course, lesson, "Анна", "anna@example.com");
		UUID textItem = freeTextItem(teacherA, lesson, 1, "Опишите лес.");
		UUID lockedItem = gapFillItem(teacherA, lesson, 2);
		lockByHomework(teacherA, course, anna, lockedItem);
		UUID session = createSession(teacherA, course, lesson, Instant.now(clock), null, anna);
		TestClient annaClient = loggedInAs("anna@example.com");
		SseStream teacherStream = stream(loggedInAs("a@example.com"), teacherEvents(session));

		// when "Анна" submits an invalid body to the text item, an answer to the locked item and an answer to the unknown item
		Response invalid = submitAnswer(annaClient, course, lesson, textItem, "{}");
		Response locked = submitAnswer(annaClient, course, lesson, lockedItem, gapAnswer("went"));
		Response unknown = submitAnswer(annaClient, course, lesson, UUID.randomUUID(), gapAnswer("went"));

		// then the responses are 400 VALIDATION_FAILED, 409 HOMEWORK_LOCKED and 404 NOT_FOUND
		invalid.then().statusCode(400);
		assertEquals("VALIDATION_FAILED", invalid.jsonPath().getString("code"));
		assertEquals(409, locked.statusCode());
		assertEquals("HOMEWORK_LOCKED", locked.jsonPath().getString("code"));
		assertEquals(404, unknown.statusCode());
		assertEquals("NOT_FOUND", unknown.jsonPath().getString("code"));
		// and the teacher's stream receives no answer-saved for any of them, only keepalive comments
		teacherStream.awaitEvent("state");
		List<Item> items = readQuiet(teacherStream);
		assertTrue(eventsOf(items).isEmpty(), items.toString());
		assertTrue(items.stream().allMatch(Comment.class::isInstance), items.toString());
		assertFalse(items.isEmpty(), "keepalive comments came");
	}

	@Test
	@DisplayName("[live-lesson/R5-S4] Only a participant of an active session on that lesson is announced")
	void onlyAParticipantOfAnActiveSessionOnThatLessonIsAnnounced() {
		// given teacher A with "Anna" in the active session, "Вера" not in it and "Boris" in it with a second lesson open for him, and an open teacher stream
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID second = anotherLesson(english, "Present perfect");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		openStudent(english, "Вера", "vera@example.com");
		UUID boris = openStudent(english, "Boris", "boris@example.com");
		createAccess(english.course(), boris, second);
		UUID firstItem = gapFillItem(teacherA, english.lesson(), 1);
		UUID secondItem = gapFillItem(teacherA, second, 1);
		UUID session = activeSession(english, anna, boris);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient annaClient = loggedInAs("anna@example.com");
		SseStream firstStream = stream(teacher, teacherEvents(session));

		// when "Вера" submits to an item of the session's lesson, "Boris" submits to an item of the second lesson
		Response veraSubmit = submitAnswer(loggedInAs("vera@example.com"), english.course(), english.lesson(),
				firstItem, gapAnswer("went"));
		Response borisSubmit = submitAnswer(loggedInAs("boris@example.com"), english.course(), second, secondItem,
				gapAnswer("went"));
		// and the session is ended and "Anna" submits an answer
		teacher.post(endPath(session)).then().statusCode(204);
		Response afterEnd = submitAnswer(annaClient, english.course(), english.lesson(), firstItem,
				gapAnswer("went"));

		// then the three submits are 200 and stored
		for (Response response : List.of(veraSubmit, borisSubmit, afterEnd)) {
			response.then().statusCode(200);
		}
		assertEquals(3, countRows("answers"));
		// and the teacher's stream receives no answer-saved for them
		firstStream.awaitEvent("state");
		List<Item> seen = readQuiet(firstStream);
		assertTrue(eventsOf(seen).stream().noneMatch(event -> "answer-saved".equals(event.name())), seen.toString());
	}

	@Test
	@DisplayName("[live-lesson/R5-S6] A new session after an ended one is announced")
	void aNewSessionOfTheSameStudentAfterAnEndedOneIsAnnouncedOnce() {
		// given teacher A with "Anna", a gap-fill item, a session of "Anna" on the lesson that teacher A has ended, and a new session with "Anna" on the same lesson
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID item = gapFillItem(teacherA, english.lesson(), 1);
		UUID ended = activeSession(english, anna);
		TestClient teacher = loggedInAs("a@example.com");
		teacher.post(endPath(ended)).then().statusCode(204);
		UUID next = activeSession(english, anna);
		SseStream nextStream = stream(teacher, teacherEvents(next));

		// when "Anna" submits an answer
		Response submitted = submitAnswer(loggedInAs("anna@example.com"), english.course(), english.lesson(), item,
				gapAnswer("went"));

		// then the new session's stream receives exactly one answer-saved
		submitted.then().statusCode(200);
		nextStream.awaitEvent("state");
		assertSaved(nextStream.awaitEvent(), anna, item);
		List<Item> after = readQuiet(nextStream);
		assertTrue(eventsOf(after).isEmpty(), after.toString());
	}

	@Test
	@DisplayName("[live-lesson/R5-S5] The event of a Russian answer holds ids only")
	void theEventOfARussianAnswerHoldsIdsOnly() {
		// given an active session of teacher "Мария Петрова" on the lesson "Падежи и склонения" with "Анна Иванова" and an open teacher stream
		UUID teacher = teacher("Мария Петрова", "maria@example.com");
		UUID course = createCourse(teacher, "Литература 9 класс", "ru", null);
		UUID lesson = createLesson(teacher, course, "Падежи и склонения", 1);
		UUID anna = openStudent(teacher, course, lesson, "Анна Иванова", "anna@example.com");
		UUID item = freeTextItem(teacher, lesson, 1, "Назовите падеж.");
		UUID session = createSession(teacher, course, lesson, Instant.now(clock), null, anna);
		SseStream stream = stream(loggedInAs("maria@example.com"), teacherEvents(session));

		// when "Анна Иванова" submits the answer "родительный" to a text item
		Response submitted = submitAnswer(loggedInAs("anna@example.com"), course, lesson, item,
				textAnswer("родительный"));

		// then the stream receives answer-saved with exactly studentId and itemId
		submitted.then().statusCode(200);
		stream.awaitEvent("state");
		Event saved = stream.awaitEvent();
		assertSaved(saved, anna, item);
		// and the whole event text contains neither "Анна Иванова" nor "родительный"
		String text = String.join("\n", stream.rawLines());
		assertFalse(text.contains("Анна Иванова"), text);
		assertFalse(text.contains("родительный"), text);
	}

	@Test
	@DisplayName("[live-lesson/R5-S7] A submit that is rolled back sends nothing")
	void aSubmitThatIsRolledBackSendsNothing() {
		// given an active session of teacher A with "Anna", an open teacher stream and two gap-fill items
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID rolledBack = gapFillItem(teacherA, english.lesson(), 1);
		UUID committed = gapFillItem(teacherA, english.lesson(), 2);
		UUID session = activeSession(english, anna);
		SseStream teacherStream = stream(loggedInAs("a@example.com"), teacherEvents(session));
		teacherStream.awaitEvent("state");

		// when "Anna" submits to the first item inside a transaction that is rolled back, then submits to the second item through the endpoint
		transactions.executeWithoutResult(status -> {
			answers.submit(anna, english.course(), english.lesson(), rolledBack,
					RequestBodyText.read(MockMvcRequestBuilders.put("/").content(gapAnswer("went"))
							.buildRequest(new MockServletContext())));
			status.setRollbackOnly();
		});
		Response submitted = submitAnswer(loggedInAs("anna@example.com"), english.course(), english.lesson(),
				committed, gapAnswer("went"));

		// then the rolled-back answer is not stored and the second submit is 200 and stored
		submitted.then().statusCode(200);
		assertEquals(1, countRows("answers"));
		assertEquals(0, jdbc.sql("select count(*) from answers where item_id = :item")
				.param("item", rolledBack)
				.query(Long.class)
				.single());
		// and the teacher's stream receives exactly one answer-saved, for the committed item
		assertSaved(teacherStream.awaitEvent(), anna, committed);
		List<Item> after = readQuiet(teacherStream);
		assertTrue(eventsOf(after).isEmpty(), after.toString());
	}

	/** A homework on review that holds the item and an answer of the student to it, so the item is locked. */
	private void lockByHomework(UUID teacher, UUID course, UUID student, UUID item) {
		UUID homework = UUID.randomUUID();
		jdbc.sql("""
				insert into answers (student_id, item_id, course_id, item_type, result, answer, item_version,
				                     item_snapshot, submitted_at)
				select :student, i.id, :course, i.type, 'unchecked', cast('["went"]' as jsonb), i.version,
				       jsonb_build_object('type', i.type, 'title', i.title, 'payload', i.payload), :now
				from items i where i.id = :item
				""")
				.param("student", student)
				.param("course", course)
				.param("item", item)
				.param("now", Timestamp.from(Instant.now(clock)))
				.update();
		jdbc.sql("""
				insert into homework (id, teacher_id, course_id, student_id, status, created_at, updated_at)
				values (:id, :teacher, :course, :student, 'on review', :now, :now)
				""")
				.param("id", homework)
				.param("teacher", teacher)
				.param("course", course)
				.param("student", student)
				.param("now", Timestamp.from(Instant.now(clock)))
				.update();
		jdbc.sql("insert into homework_items (homework_id, item_id, position, state) values (:h, :item, 1, 'todo')")
				.param("h", homework)
				.param("item", item)
				.update();
	}

	@Test
	@DisplayName("[live-lesson/R5-S8] A repeated submit is announced to nobody")
	void aRepeatedSubmitIsAnnouncedToNobody() {
		// given an active session of teacher A with "Anna", who has answered a gap-fill item wrongly, and open streams
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID item = gapFillItem(teacherA, english.lesson(), 1);
		UUID session = activeSession(english, anna);
		TestClient annaClient = loggedInAs("anna@example.com");
		submitAnswer(annaClient, english.course(), english.lesson(), item, gapAnswer("goes")).then().statusCode(200);
		SseStream teacherStream = stream(loggedInAs("a@example.com"), teacherEvents(session));
		SseStream annaStream = stream(annaClient, STUDENT_EVENTS);
		teacherStream.awaitEvent("state");
		annaStream.awaitEvent("state");

		// when "Anna" submits the stored answer again
		Response repeat = submitAnswer(annaClient, english.course(), english.lesson(), item, gapAnswer("goes"));

		// then it is 200 and no stream receives an event
		repeat.then().statusCode(200);
		assertOpenAndQuiet(teacherStream);
		assertOpenAndQuiet(annaStream);

		// when she submits a different answer
		Response different = submitAnswer(annaClient, english.course(), english.lesson(), item, gapAnswer("go"));

		// then it is 200 and each stream receives exactly one event for the item
		different.then().statusCode(200);
		assertSaved(teacherStream.awaitEvent(), anna, item);
		Event updated = annaStream.awaitEvent();
		assertEquals("answer-updated", updated.name());
		assertEquals(Set.of("itemId"), keys(updated.json()));
		assertEquals(item.toString(), updated.json().get("itemId").asString());
		assertOpenAndQuiet(teacherStream);
		assertOpenAndQuiet(annaStream);
	}
}
