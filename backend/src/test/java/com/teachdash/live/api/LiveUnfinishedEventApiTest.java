package com.teachdash.live.api;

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

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.test.context.TestPropertySource;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

import com.teachdash.answers.support.UnfinishedAnswers;
import com.teachdash.answers.support.UnfinishedAnswers.Row;
import com.teachdash.live.support.LiveAnswerChangeApiTest;
import com.teachdash.live.support.SseStream;
import com.teachdash.live.support.SseStream.Event;
import com.teachdash.support.TestClient;

/**
 * live-lesson R5: the events of an unfinished answer. The heartbeat is far longer than any wait here, so no tick closes
 * the stream of an expired session before an event could reach it.
 */
@TestPropertySource(properties = "teachdash.live.heartbeat=1h")
class LiveUnfinishedEventApiTest extends LiveAnswerChangeApiTest {

	private static final Duration QUIET = Duration.ofSeconds(1);

	private UnfinishedAnswers unfinished() {
		return new UnfinishedAnswers(jdbc, clock);
	}

	private SseStream opened(TestClient client, String path) {
		SseStream stream = stream(client, path);
		stream.awaitEvent("state");
		return stream;
	}

	private static List<Event> received(SseStream stream) {
		return eventsOf(stream.readFor(QUIET));
	}

	private static Response save(TestClient client, UUID course, UUID lesson, UUID item, String body) {
		return client.put(UnfinishedAnswers.itemPath(course, lesson, item), body);
	}

	private static Response discard(TestClient client, UUID course, UUID lesson, UUID item) {
		return client.delete(UnfinishedAnswers.itemPath(course, lesson, item));
	}

	private static Executable status(Response response, int status) {
		return () -> assertEquals(status, response.statusCode(), response.asString());
	}

	/** An event as its name and ids; its data holds nothing but the ids. */
	private static String described(Event event) {
		JsonNode data = event.json();
		boolean saved = !"answer-updated".equals(event.name());
		assertEquals(saved ? Set.of("studentId", "itemId") : Set.of("itemId"), keys(data), event.data());
		return event.name() + (saved ? " " + data.get("studentId").asString() : "") + " "
				+ data.get("itemId").asString();
	}

	private static List<String> sortedEvents(List<Event> events) {
		return events.stream().map(LiveUnfinishedEventApiTest::described).sorted().toList();
	}

	private static List<String> sorted(String... values) {
		return java.util.Arrays.stream(values).sorted().toList();
	}

	@Test
	@DisplayName("[live-lesson/R5-S9] A save and a delete tell the teacher that the unfinished answer changed")
	void aSaveAndADeleteTellTheTeacherThatTheUnfinishedAnswerChanged() {
		// given an active session of teacher A with "Анна", two teacher streams and a student stream, and teacher B with a stream of another session
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching russian = teaching(teacherA, "Русский язык", "Падежи");
		UUID anna = openStudent(russian, "Анна", "anna@example.com");
		UUID item = freeTextItem(teacherA, russian.lesson(), 1, "Назовите падеж.");
		UUID session = activeSession(russian, anna);
		UUID teacherB = teacher("Teacher B", "b@example.com");
		Teaching other = teaching(teacherB, "Грамматика", "Глагол");
		UUID vera = openStudent(other, "Вера", "vera@example.com");
		UUID otherSession = activeSession(other, vera);
		TestClient annaClient = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");
		SseStream studentStream = opened(annaClient, STUDENT_EVENTS);
		SseStream firstStream = opened(teacher, teacherEvents(session));
		SseStream secondStream = opened(teacher.snapshot(), teacherEvents(session));
		SseStream strangerStream = opened(loggedInAs("b@example.com"), teacherEvents(otherSession));
		List<SseStream> teacherStreams = List.of(firstStream, secondStream);
		List<Integer> linesBefore = teacherStreams.stream().map(stream -> stream.rawLines().size()).toList();

		// when "Анна" saves "родительный" to the text item
		Response saved = save(annaClient, russian.course(), russian.lesson(), item,
				"{\"answer\": \"родительный\"}");

		// then each teacher A stream gets unfinished-changed with exactly the ids, and the value is readable then
		assertEquals(204, saved.statusCode(), saved.asString());
		List<Event> onSave = teacherStreams.stream().map(SseStream::awaitEvent).toList();
		Response read = teacher.get(UnfinishedAnswers.teacherReadPath(russian.course(), anna, russian.lesson()));
		// and when she then deletes it
		Response deleted = discard(annaClient, russian.course(), russian.lesson(), item);
		List<List<Event>> later = teacherStreams.stream().map(LiveUnfinishedEventApiTest::received).toList();
		String expected = "unfinished-changed " + anna + " " + item;
		assertAll(
				status(deleted, 204),
				() -> assertEquals(200, read.statusCode(), read.asString()),
				() -> assertEquals("родительный", json(read).get(0).get("answer").asString()),
				() -> assertEquals(List.of(expected, expected), sortedEvents(onSave)),
				() -> assertEquals(List.of(expected), sortedEvents(later.get(0))),
				() -> assertEquals(List.of(expected), sortedEvents(later.get(1))),
				// and no event text holds the typed value or the name
				() -> {
					for (int i = 0; i < teacherStreams.size(); i++) {
						List<String> lines = teacherStreams.get(i).rawLines();
						String text = String.join("\n", lines.subList(linesBefore.get(i), lines.size()));
						assertFalse(text.contains("родительный") || text.contains("Анна"), text);
					}
				},
				// and the student stream and teacher B get nothing
				() -> assertEquals(List.of(), received(studentStream)),
				() -> assertEquals(List.of(), received(strangerStream)));
	}

	@Test
	@DisplayName("[live-lesson/R5-S10] A save or delete that changes nothing sends nothing")
	void aSaveOrDeleteThatChangesNothingSendsNothing() {
		// given an active session with a student and a teacher stream, items with no unfinished row, one of them locked by homework and one used up
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID fresh = gapFillItem(teacherA, english.lesson(), 1);
		UUID answered = gapFillItem(teacherA, english.lesson(), 2);
		UUID locked = gapFillItem(teacherA, english.lesson(), 3);
		UUID usedUp = gapFillItem(teacherA, english.lesson(), 4);
		storeGapAnswer(anna, answered);
		storeGapAnswer(anna, locked);
		lockByHomework(teacherA, english.course(), anna, locked);
		setMaxAttempts(usedUp, 1);
		storeAnswer(anna, usedUp, "wrong", "[\"go\"]");
		jdbc.sql("""
				update answers set unit_attempts = '{"0": {"n": 1, "ok": false}}', attempts = 1
				where student_id = :student and item_id = :item
				""")
				.param("student", anna)
				.param("item", usedUp)
				.update();
		UUID session = activeSession(english, anna);
		TestClient annaClient = loggedInAs("anna@example.com");
		SseStream studentStream = opened(annaClient, STUDENT_EVENTS);
		SseStream teacherStream = opened(loggedInAs("a@example.com"), teacherEvents(session));
		UUID course = english.course();
		UUID lesson = english.lesson();

		// when the student saves nothing filled, saves the stored answer, deletes with no row and is refused three times
		Response nothingFilled = save(annaClient, course, lesson, fresh, "{\"answer\": [\"\"]}");
		Response stored = save(annaClient, course, lesson, answered, "{\"answer\": [\"went\"]}");
		Response noRow = discard(annaClient, course, lesson, fresh);
		Response invalid = save(annaClient, course, lesson, fresh, "{\"answer\": null}");
		Response homework = save(annaClient, course, lesson, locked, "{\"answer\": [\"goes\"]}");
		Response noAttempts = save(annaClient, course, lesson, usedUp, "{\"answer\": [\"goes\"]}");

		// then no stream receives anything but ping
		assertAll(
				status(nothingFilled, 204),
				status(stored, 204),
				status(noRow, 204),
				status(invalid, 400),
				() -> assertConflict(homework, "HOMEWORK_LOCKED"),
				() -> assertConflict(noAttempts, "NO_ATTEMPTS_LEFT"),
				() -> assertEquals(List.of(), received(teacherStream)),
				() -> assertEquals(List.of(), received(studentStream)));
	}

	@Test
	@DisplayName("[live-lesson/R5-S11] A submit that writes no answer but changes the unfinished one tells the teacher")
	void aSubmitThatWritesNoAnswerButChangesTheUnfinishedOneTellsTheTeacher() {
		// given a participant with a teacher stream and a student stream, a stored answer to an item and an unfinished row, and another item with a row
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID stored = gapFillItem(teacherA, english.lesson(), 1);
		UUID fresh = gapFillItem(teacherA, english.lesson(), 2);
		storeAnswer(anna, stored, "wrong", "[\"go\"]");
		jdbc.sql("""
				update answers set unit_attempts = '{"0": {"n": 1, "ok": false}}', attempts = 1
				where student_id = :student and item_id = :item
				""")
				.param("student", anna)
				.param("item", stored)
				.update();
		unfinished().insert(anna, stored, "[\"go\"]");
		unfinished().insert(anna, fresh, "[\"wen\"]");
		Instant submittedBefore = submittedAtOf(anna, stored);
		UUID session = activeSession(english, anna);
		TestClient annaClient = loggedInAs("anna@example.com");
		SseStream studentStream = opened(annaClient, STUDENT_EVENTS);
		SseStream teacherStream = opened(loggedInAs("a@example.com"), teacherEvents(session));
		testClock().advance(Duration.ofMinutes(1));

		// when the student submits the stored value to the first and a new value to the second
		Response same = submitAnswer(annaClient, english.course(), english.lesson(), stored, gapAnswer("go"));
		List<Event> onSame = received(teacherStream);
		List<Event> studentOnSame = received(studentStream);
		Response changed = submitAnswer(annaClient, english.course(), english.lesson(), fresh, gapAnswer("went"));
		List<Event> onChanged = received(teacherStream);
		List<Event> studentOnChanged = received(studentStream);

		// then for the first the teacher gets unfinished-changed only, for the second answer-saved only; the student nothing for the first and one answer-updated for the second
		assertAll(
				status(same, 200),
				status(changed, 200),
				() -> assertEquals(submittedBefore, submittedAtOf(anna, stored), "no answer write"),
				() -> assertEquals(List.of(), unfinished().all()),
				() -> assertEquals(List.of("unfinished-changed " + anna + " " + stored), sortedEvents(onSame)),
				() -> assertEquals(List.of("answer-saved " + anna + " " + fresh), sortedEvents(onChanged)),
				() -> assertEquals(List.of(), sortedEvents(studentOnSame)),
				() -> assertEquals(List.of("answer-updated " + fresh), sortedEvents(studentOnChanged)));
	}

	@Test
	@DisplayName("[live-lesson/R5-S12] A restart or reset that removes only an unfinished answer tells teacher and student")
	void aRestartOrResetThatRemovesOnlyAnUnfinishedAnswerTellsTeacherAndStudent() {
		// given a participant with a teacher stream and a student stream, items with a row and no answer, one teacher-only
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID restarted = gapFillItem(teacherA, english.lesson(), 1);
		UUID reset = gapFillItem(teacherA, english.lesson(), 2);
		UUID teacherOnly = gapFillItem(teacherA, english.lesson(), 3);
		List<UUID> items = List.of(restarted, reset, teacherOnly);
		putRows(anna, items);
		hideItem(teacherOnly);
		UUID session = activeSession(english, anna);
		TestClient annaClient = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");
		SseStream studentStream = opened(annaClient, STUDENT_EVENTS);
		SseStream teacherStream = opened(teacher, teacherEvents(session));
		UUID course = english.course();
		UUID lesson = english.lesson();

		// when the student restarts one item, teacher A resets another and the teacher-only one
		Response restart = annaClient.delete(studentItemPath(course, lesson, restarted));
		Response resetOne = teacher.delete(teacherItemPath(course, anna, lesson, reset));
		Response resetHidden = teacher.delete(teacherItemPath(course, anna, lesson, teacherOnly));
		List<Event> teacherOnItems = received(teacherStream);
		List<Event> studentOnItems = received(studentStream);
		List<Row> rowsAfterItems = unfinished().all();
		// and then, with a row on each of the three again, the student restarts the lesson
		putRows(anna, items);
		Row hiddenRow = unfinished().row(anna, teacherOnly);
		Response lessonRestart = annaClient.delete(studentLessonPath(course, lesson));
		List<Event> teacherOnLessonRestart = received(teacherStream);
		List<Event> studentOnLessonRestart = received(studentStream);
		List<Row> rowsAfterLessonRestart = unfinished().all();
		// and then, with a row on each again, teacher A resets the lesson
		putRows(anna, items);
		Response lessonReset = teacher.delete(teacherLessonPath(course, anna, lesson));
		List<Event> teacherOnLessonReset = received(teacherStream);
		List<Event> studentOnLessonReset = received(studentStream);
		List<Row> rowsAfterLessonReset = unfinished().all();

		// then each time the teacher gets one unfinished-changed for each removed row and no answer-saved, and the student one answer-updated for each but the teacher-only one's
		List<String> changedAll = sorted(
				"unfinished-changed " + anna + " " + restarted,
				"unfinished-changed " + anna + " " + reset,
				"unfinished-changed " + anna + " " + teacherOnly);
		List<String> changedVisible = sorted(
				"unfinished-changed " + anna + " " + restarted,
				"unfinished-changed " + anna + " " + reset);
		List<String> updated = sorted("answer-updated " + restarted, "answer-updated " + reset);
		assertAll(
				status(restart, 204),
				status(resetOne, 204),
				status(resetHidden, 204),
				() -> assertEquals(List.of(), rowsAfterItems, "rows after the item restart and resets"),
				() -> assertEquals(changedAll, sortedEvents(teacherOnItems), "item forms, teacher"),
				() -> assertEquals(updated, sortedEvents(studentOnItems), "item forms, student"),
				status(lessonRestart, 204),
				() -> assertEquals(List.of(hiddenRow), rowsAfterLessonRestart, "rows after the lesson restart"),
				() -> assertEquals(changedVisible, sortedEvents(teacherOnLessonRestart), "lesson restart, teacher"),
				() -> assertEquals(updated, sortedEvents(studentOnLessonRestart), "lesson restart, student"),
				status(lessonReset, 204),
				() -> assertEquals(List.of(), rowsAfterLessonReset, "rows after the lesson reset"),
				() -> assertEquals(changedAll, sortedEvents(teacherOnLessonReset), "lesson reset, teacher"),
				() -> assertEquals(updated, sortedEvents(studentOnLessonReset), "lesson reset, student"));
	}

	/** Leaves exactly one unfinished row of the student on each of the items. */
	private void putRows(UUID student, List<UUID> items) {
		jdbc.sql("delete from unfinished_answers").update();
		items.forEach(item -> unfinished().insert(student, item, "[\"wen\"]"));
	}

	@Test
	@DisplayName("[live-lesson/R5-S13] A restart or reset that removes an answer sends today's events only")
	void aRestartOrResetThatRemovesAnAnswerSendsTodaysEventsOnly() {
		// given a participant with an item that has an answer and a row
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID item = gapFillItem(teacherA, english.lesson(), 1);
		storeGapAnswer(anna, item);
		unfinished().insert(anna, item, "[\"wen\"]");
		UUID session = activeSession(english, anna);
		TestClient annaClient = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");
		SseStream studentStream = opened(annaClient, STUDENT_EVENTS);
		SseStream teacherStream = opened(teacher, teacherEvents(session));

		// when teacher A resets it
		Response reset = teacher.delete(teacherItemPath(english.course(), anna, english.lesson(), item));
		List<Event> teacherOnReset = received(teacherStream);
		List<Event> studentOnReset = received(studentStream);
		int rowsAfterReset = unfinished().all().size();
		// and after the student has answered and saved again the student restarts it
		jdbc.sql("delete from unfinished_answers").update();
		storeGapAnswer(anna, item);
		unfinished().insert(anna, item, "[\"wen\"]");
		Response restart = annaClient.delete(studentItemPath(english.course(), english.lesson(), item));
		List<Event> teacherOnRestart = received(teacherStream);
		List<Event> studentOnRestart = received(studentStream);

		// then each time the teacher gets one answer-saved and no unfinished-changed, and the student one answer-updated
		List<String> saved = List.of("answer-saved " + anna + " " + item);
		List<String> updated = List.of("answer-updated " + item);
		assertAll(
				status(reset, 204),
				status(restart, 204),
				() -> assertEquals(0, rowsAfterReset, "rows after the reset"),
				() -> assertEquals(List.of(), unfinished().all(), "rows after the restart"),
				() -> assertEquals(0, countAnswers(anna, item)),
				() -> assertEquals(saved, sortedEvents(teacherOnReset)),
				() -> assertEquals(updated, sortedEvents(studentOnReset)),
				() -> assertEquals(saved, sortedEvents(teacherOnRestart)),
				() -> assertEquals(updated, sortedEvents(studentOnRestart)));
	}

	@Test
	@DisplayName("[live-lesson/R5-S14] Only a participant of an active session on the lesson is announced")
	void onlyAParticipantOfAnActiveSessionOnTheLessonIsAnnounced() {
		// given "Вера" not in the session, "Boris" in it with a second lesson open for him, and "Anna" in it, and an open teacher stream
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID second = anotherLesson(english, "Present perfect");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		openStudent(english, "Вера", "vera@example.com");
		UUID boris = openStudent(english, "Boris", "boris@example.com");
		createAccess(english.course(), boris, second);
		UUID item = gapFillItem(teacherA, english.lesson(), 1);
		UUID secondItem = gapFillItem(teacherA, second, 1);
		UUID session = activeSession(english, anna, boris);
		TestClient teacher = loggedInAs("a@example.com");
		SseStream firstStream = opened(teacher, teacherEvents(session));
		UUID course = english.course();
		List<Executable> checks = new ArrayList<>();

		// when "Вера" saves and deletes, "Boris" does so in the second lesson and "Anna" after the session has ended
		savedAndDeleted(checks, "not in the session", loggedInAs("vera@example.com"), course, english.lesson(), item);
		savedAndDeleted(checks, "another lesson", loggedInAs("boris@example.com"), course, second, secondItem);
		teacher.post(endPath(session)).then().statusCode(204);
		savedAndDeleted(checks, "ended session", loggedInAs("anna@example.com"), course, english.lesson(), item);
		// and in a new session past the maximum duration
		UUID next = activeSession(english, anna);
		SseStream nextStream = opened(teacher, teacherEvents(next));
		testClock().advance(Duration.ofHours(12).plusMinutes(1));
		savedAndDeleted(checks, "past the maximum duration", loggedInAs("anna@example.com"), course,
				english.lesson(), item);

		// then no teacher stream receives unfinished-changed
		for (SseStream stream : List.of(firstStream, nextStream)) {
			List<Event> seen = received(stream);
			checks.add(() -> assertTrue(seen.stream().noneMatch(event -> "unfinished-changed".equals(event.name())),
					seen.toString()));
		}
		assertAll(checks);
	}

	@Test
	@DisplayName("[live-lesson/R5-S15] A lesson restart or reset that removes an answer sends today's events only")
	void aLessonRestartOrResetThatRemovesAnAnswerSendsTodaysEventsOnly() {
		// given a participant with a teacher stream and a student stream and an item that has an answer and a row
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID item = gapFillItem(teacherA, english.lesson(), 1);
		storeGapAnswer(anna, item);
		unfinished().insert(anna, item, "[\"wen\"]");
		UUID session = activeSession(english, anna);
		TestClient annaClient = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");
		SseStream studentStream = opened(annaClient, STUDENT_EVENTS);
		SseStream teacherStream = opened(teacher, teacherEvents(session));

		// when teacher A resets the lesson
		Response reset = teacher.delete(teacherLessonPath(english.course(), anna, english.lesson()));
		List<Event> teacherOnReset = received(teacherStream);
		List<Event> studentOnReset = received(studentStream);
		long answersAfterReset = countAnswers(anna, item);
		List<Row> rowsAfterReset = unfinished().all();
		// and with an answer and a row there again the student restarts the lesson
		storeGapAnswer(anna, item);
		unfinished().insert(anna, item, "[\"wen\"]");
		Response restart = annaClient.delete(studentLessonPath(english.course(), english.lesson()));
		List<Event> teacherOnRestart = received(teacherStream);
		List<Event> studentOnRestart = received(studentStream);

		// then each time the answer and the row are gone, the teacher gets one answer-saved and no unfinished-changed, and the student one answer-updated
		List<String> saved = List.of("answer-saved " + anna + " " + item);
		List<String> updated = List.of("answer-updated " + item);
		assertAll(
				status(reset, 204),
				status(restart, 204),
				() -> assertEquals(0, answersAfterReset, "answers after the reset"),
				() -> assertEquals(List.of(), rowsAfterReset, "rows after the reset"),
				() -> assertEquals(0, countAnswers(anna, item)),
				() -> assertEquals(List.of(), unfinished().all(), "rows after the restart"),
				() -> assertEquals(saved, sortedEvents(teacherOnReset)),
				() -> assertEquals(updated, sortedEvents(studentOnReset)),
				() -> assertEquals(saved, sortedEvents(teacherOnRestart)),
				() -> assertEquals(updated, sortedEvents(studentOnRestart)));
	}

	@Test
	@DisplayName("[live-lesson/R5-S16] A send that writes no answer but removes the unfinished one tells the teacher only")
	void aSendThatWritesNoAnswerButRemovesTheUnfinishedOneTellsTheTeacherOnly() {
		// given a participant with a teacher stream and a student stream and a new homework with one item with no attempt limit, a stored wrong answer ["x"] and an unfinished row ["x"]
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Past simple");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID item = gapFillItem(teacherA, english.lesson(), 1);
		setMaxAttempts(item, null);
		TestClient annaClient = loggedInAs("anna@example.com");
		submitAnswer(annaClient, english.course(), english.lesson(), item, gapAnswer("x")).then().statusCode(200);
		unfinished().insert(anna, item, "[\"x\"]");
		UUID homework = newHomework(teacherA, english.course(), anna, item);
		List<String> answers = wholeAnswerRows();
		UUID session = activeSession(english, anna);
		SseStream studentStream = opened(annaClient, STUDENT_EVENTS);
		SseStream teacherStream = opened(loggedInAs("a@example.com"), teacherEvents(session));
		testClock().advance(Duration.ofMinutes(1));

		// when the student sends the homework
		Response send = annaClient.post("/api/student/homework/" + homework + "/send");
		List<Event> teacherOnSend = received(teacherStream);
		List<Event> studentOnSend = received(studentStream);

		// then it is 204, the answer is unchanged and the row is gone, the teacher gets one unfinished-changed and no answer-saved, and the student no answer-updated
		assertAll(
				status(send, 204),
				() -> assertEquals(1, answers.size()),
				() -> assertEquals(answers, wholeAnswerRows()),
				() -> assertEquals(List.of(), unfinished().all()),
				() -> assertEquals(List.of("unfinished-changed " + anna + " " + item),
						sortedEvents(teacherOnSend.stream()
								.filter(event -> event.name().startsWith("answer-")
										|| event.name().startsWith("unfinished-"))
								.toList())),
				() -> assertTrue(studentOnSend.stream().noneMatch(event -> "answer-updated".equals(event.name())),
						studentOnSend.toString()));
	}

	/** A homework that the student has not sent, holding the item. */
	private UUID newHomework(UUID teacher, UUID course, UUID student, UUID item) {
		UUID homework = UUID.randomUUID();
		jdbc.sql("""
				insert into homework (id, teacher_id, course_id, student_id, status, created_at, updated_at)
				values (:id, :teacher, :course, :student, 'new', :now, :now)
				""")
				.param("id", homework)
				.param("teacher", teacher)
				.param("course", course)
				.param("student", student)
				.param("now", java.sql.Timestamp.from(Instant.now(clock)))
				.update();
		jdbc.sql("insert into homework_items (homework_id, item_id, position, state) values (:h, :item, 1, 'todo')")
				.param("h", homework)
				.param("item", item)
				.update();
		return homework;
	}

	/** Saves a value and deletes it, keeping for later the checks that both acted. */
	private void savedAndDeleted(List<Executable> checks, String name, TestClient client, UUID course, UUID lesson,
			UUID item) {
		Response saved = save(client, course, lesson, item, "{\"answer\": [\"wen\"]}");
		int rows = unfinished().all().size();
		Response deleted = discard(client, course, lesson, item);
		int left = unfinished().all().size();
		checks.add(() -> assertAll(name,
				status(saved, 204),
				() -> assertEquals(1, rows, "the save stored a row"),
				status(deleted, 204),
				() -> assertEquals(0, left, "the delete removed it")));
	}
}
