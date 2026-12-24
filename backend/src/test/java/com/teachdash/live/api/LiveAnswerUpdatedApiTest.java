package com.teachdash.live.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mock.web.MockServletContext;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import org.springframework.transaction.support.TransactionTemplate;

import com.teachdash.answers.domain.AnswerCommentService;
import com.teachdash.common.RequestBodyText;
import com.teachdash.live.support.LiveAnswerChangeApiTest;
import com.teachdash.live.support.SseStream;
import com.teachdash.live.support.SseStream.Event;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

class LiveAnswerUpdatedApiTest extends LiveAnswerChangeApiTest {

	@Autowired
	private AnswerCommentService comments;

	@Autowired
	private TransactionTemplate transactions;

	private static void awaitStates(SseStream... streams) {
		for (SseStream stream : streams) {
			stream.awaitEvent("state");
		}
	}

	@Test
	@DisplayName("[live-lesson/R12-S1] A verdict set reaches the student and the teacher's streams")
	void aVerdictSetReachesTheStudentAndTheTeachersStreams() {
		// given an active session of teacher A with "Anna" and "Boris", streams of teacher A (two tabs), "Anna" (two tabs) and "Boris", and an item both answered
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Greetings");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID boris = openStudent(english, "Boris", "boris@example.com");
		UUID item = freeTextItem(teacherA, english.lesson(), 1, "Say hello.");
		storeTextAnswer(anna, item, "Hello");
		storeTextAnswer(boris, item, "Hi");
		UUID session = activeSession(english, anna, boris);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient annaClient = loggedInAs("anna@example.com");
		SseStream teacherOne = stream(teacher, teacherEvents(session));
		SseStream teacherTwo = stream(teacher, teacherEvents(session));
		SseStream annaOne = stream(annaClient, STUDENT_EVENTS);
		SseStream annaTwo = stream(annaClient, STUDENT_EVENTS);
		SseStream borisStream = stream(loggedInAs("boris@example.com"), STUDENT_EVENTS);
		awaitStates(teacherOne, teacherTwo, annaOne, annaTwo, borisStream);

		// when teacher A sets the verdict correct on the answer of "Anna"
		Response set = teacher.put(verdictPath(english.course(), anna, english.lesson(), item),
				verdictBody("correct", submittedAtOf(anna, item)));

		// then both streams of "Anna" receive one answer-updated with exactly the item id
		set.then().statusCode(204);
		for (SseStream stream : List.of(annaOne, annaTwo)) {
			assertUpdated(stream.awaitEvent(), item);
			// and when it arrives the verdict is already readable by "Anna"
			JsonNode entries = json(annaClient.get(studentLessonPath(english.course(), english.lesson())));
			assertEquals("correct", entries.get(0).get("result").asString());
			assertNoMoreEvents(stream);
		}
		// and both streams of teacher A receive one answer-saved with the ids of "Anna" and the item
		for (SseStream stream : List.of(teacherOne, teacherTwo)) {
			assertSaved(stream.awaitEvent(), anna, item);
			assertNoMoreEvents(stream);
		}
		// and the stream of "Boris" receives nothing
		assertNoMoreEvents(borisStream);
	}

	@Test
	@DisplayName("[live-lesson/R12-S2] A verdict taken back is announced, with Cyrillic data")
	void aVerdictTakenBackIsAnnounced() {
		// given an active session of "Мария Петрова" with "Анна Иванова", open streams of both and an item whose answer has the verdict wrong
		UUID teacher = teacher("Мария Петрова", "maria@example.com");
		UUID course = createCourse(teacher, "Литература 9 класс", "ru", null);
		UUID lesson = createLesson(teacher, course, "Падежи и склонения", 1);
		UUID anna = openStudent(teacher, course, lesson, "Анна Иванова", "anna@example.com");
		UUID item = freeTextItem(teacher, lesson, 1, "Назовите падеж.");
		storeTextAnswer(anna, item, "родительный");
		storeVerdict(anna, item, "wrong");
		UUID session = createSession(teacher, course, lesson, Instant.now(clock), null, anna);
		SseStream teacherStream = stream(loggedInAs("maria@example.com"), teacherEvents(session));
		SseStream annaStream = stream(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		awaitStates(teacherStream, annaStream);

		// when the teacher takes the verdict back
		Response cleared = loggedInAs("maria@example.com").delete(verdictPath(course, anna, lesson, item));

		// then the student's stream receives one answer-updated with exactly the item id and the teacher's stream one answer-saved
		cleared.then().statusCode(204);
		assertUpdated(annaStream.awaitEvent(), item);
		assertSaved(teacherStream.awaitEvent(), anna, item);
		assertNoMoreEvents(annaStream);
		assertNoMoreEvents(teacherStream);
		// and the whole text of both events contains neither "Анна Иванова" nor "wrong"
		String text = textOf(annaStream, teacherStream);
		assertFalse(text.contains("Анна Иванова"), text);
		assertFalse(text.contains("wrong"), text);
	}

	@Test
	@DisplayName("[live-lesson/R12-S3] A comment set is announced")
	void aCommentSetIsAnnounced() {
		// given an active session of teacher A with "Anna", open streams of both and an answered item
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Greetings");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID item = freeTextItem(teacherA, english.lesson(), 1, "Say hello.");
		storeTextAnswer(anna, item, "Hello");
		UUID session = activeSession(english, anna);
		TestClient teacher = loggedInAs("a@example.com");
		SseStream teacherStream = stream(teacher, teacherEvents(session));
		SseStream annaStream = stream(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		awaitStates(teacherStream, annaStream);

		// when teacher A sets the comment "Хорошо, but check the verb" on the answer
		Response set = teacher.put(commentPath(english.course(), anna, english.lesson(), item),
				commentBody("Хорошо, but check the verb", submittedAtOf(anna, item)));

		// then the student's stream receives one answer-updated with exactly the item id and the teacher's stream one answer-saved
		set.then().statusCode(204);
		assertUpdated(annaStream.awaitEvent(), item);
		assertSaved(teacherStream.awaitEvent(), anna, item);
		assertNoMoreEvents(annaStream);
		assertNoMoreEvents(teacherStream);
		// and the whole text of both events does not contain the comment
		String text = textOf(annaStream, teacherStream);
		assertFalse(text.contains("Хорошо"), text);
		assertFalse(text.contains("check the verb"), text);
	}

	@Test
	@DisplayName("[live-lesson/R12-S4] A comment removed is announced")
	void aCommentRemovedIsAnnounced() {
		// given the session and streams of R12-S3 and an answer that has the comment "Good"
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Greetings");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID item = freeTextItem(teacherA, english.lesson(), 1, "Say hello.");
		storeTextAnswer(anna, item, "Hello");
		storeComment(anna, item, "Good");
		UUID session = activeSession(english, anna);
		TestClient teacher = loggedInAs("a@example.com");
		SseStream teacherStream = stream(teacher, teacherEvents(session));
		SseStream annaStream = stream(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		awaitStates(teacherStream, annaStream);

		// when teacher A removes the comment
		Response removed = teacher.delete(commentPath(english.course(), anna, english.lesson(), item));

		// then the student's stream receives one answer-updated and the teacher's stream one answer-saved, with the ids of the item and of "Anna"
		removed.then().statusCode(204);
		assertUpdated(annaStream.awaitEvent(), item);
		assertNoMoreEvents(annaStream);
		assertSaved(teacherStream.awaitEvent(), anna, item);
		assertNoMoreEvents(teacherStream);
	}

	@Test
	@DisplayName("[live-lesson/R12-S5] A teacher's reset is announced to the student per deleted answer")
	void aTeachersResetIsAnnouncedToTheStudentPerDeletedAnswer() {
		// given an active session of teacher A with "Anna" who answered three items, the third locked by homework, open streams of teacher A and "Anna"
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Greetings");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID first = freeTextItem(teacherA, english.lesson(), 1, "Say hello.");
		UUID second = freeTextItem(teacherA, english.lesson(), 2, "Say goodbye.");
		storeTextAnswer(anna, first, "Hello");
		storeTextAnswer(anna, second, "Bye");
		UUID third = freeTextItem(teacherA, english.lesson(), 3, "Say thanks.");
		storeTextAnswer(anna, third, "Thanks");
		lockByHomework(teacherA, english.course(), anna, third);
		UUID session = activeSession(english, anna);
		TestClient teacher = loggedInAs("a@example.com");
		SseStream teacherStream = stream(teacher, teacherEvents(session));
		SseStream annaStream = stream(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		awaitStates(teacherStream, annaStream);

		// when teacher A resets the answer of the first item and then resets the lesson
		Response itemReset = teacher.delete(teacherItemPath(english.course(), anna, english.lesson(), first));
		Response lessonReset = teacher.delete(teacherLessonPath(english.course(), anna, english.lesson()));

		// then the student's stream receives one answer-updated for each of the three items, the locked one included, and never an answer-saved
		itemReset.then().statusCode(204);
		lessonReset.then().statusCode(204);
		List<Event> studentEvents = awaitEvents(annaStream, 3);
		assertUpdatedSet(studentEvents, first, second, third);
		assertNoMoreEvents(annaStream);
		// and the teacher's stream gets its answer-saved as R11-S3 says
		assertSavedSet(awaitEvents(teacherStream, 3), anna, first, second, third);
		assertNoMoreEvents(teacherStream);
	}

	@Test
	@DisplayName("[live-lesson/R12-S7] Another teacher's student gets nothing")
	void anotherTeachersStudentGetsNothing() {
		// given teacher A with "Anna" in an active session, teacher B with "Boris" in an active session of B, and open streams of both teachers and both students
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Greetings");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID teacherB = teacher("Teacher B", "b@example.com");
		Teaching german = teaching(teacherB, "German A1", "Akkusativ");
		UUID boris = openStudent(german, "Boris", "boris@example.com");
		UUID item = freeTextItem(teacherB, german.lesson(), 1, "Sag hallo.");
		storeTextAnswer(boris, item, "Hallo");
		UUID sessionA = activeSession(english, anna);
		UUID sessionB = activeSession(german, boris);
		TestClient teacher = loggedInAs("a@example.com");
		List<SseStream> streams = List.of(
				stream(teacher, teacherEvents(sessionA)),
				stream(loggedInAs("b@example.com"), teacherEvents(sessionB)),
				stream(loggedInAs("anna@example.com"), STUDENT_EVENTS),
				stream(loggedInAs("boris@example.com"), STUDENT_EVENTS));
		awaitStates(streams.toArray(SseStream[]::new));

		// when teacher A sets a verdict on the answer of "Boris"
		Response set = teacher.put(verdictPath(german.course(), boris, german.lesson(), item),
				verdictBody("correct", submittedAtOf(boris, item)));

		// then the response is 404 NOT_FOUND and no stream receives an event
		assertEquals(404, set.statusCode());
		assertEquals("NOT_FOUND", set.jsonPath().getString("code"));
		for (SseStream stream : streams) {
			assertNoMoreEvents(stream);
		}
	}

	@Test
	@DisplayName("[live-lesson/R12-S8] A refused or rolled-back change sends nothing")
	void aRefusedOrRolledBackChangeSendsNothing() {
		// given an active session of teacher A with "Anna", open streams of both, an answered item and a gap-fill item whose answer the system checked
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Greetings");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID textItem = freeTextItem(teacherA, english.lesson(), 1, "Say hello.");
		UUID gapItem = gapFillItem(teacherA, english.lesson(), 2);
		storeTextAnswer(anna, textItem, "Hello");
		storeGapAnswer(anna, gapItem);
		UUID session = activeSession(english, anna);
		TestClient teacher = loggedInAs("a@example.com");
		SseStream teacherStream = stream(teacher, teacherEvents(session));
		SseStream annaStream = stream(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		awaitStates(teacherStream, annaStream);

		// when teacher A sets a verdict on the auto-checked answer, sends a verdict with an old submittedAt, and the comment runs inside a transaction that is rolled back
		Response autoChecked = teacher.put(verdictPath(english.course(), anna, english.lesson(), gapItem),
				verdictBody("wrong", submittedAtOf(anna, gapItem)));
		Response changed = teacher.put(verdictPath(english.course(), anna, english.lesson(), textItem),
				verdictBody("correct", submittedAtOf(anna, textItem).minusSeconds(3600)));
		transactions.executeWithoutResult(status -> {
			comments.set(teacherA, english.course(), anna, english.lesson(), textItem,
					RequestBodyText.read(
							MockMvcRequestBuilders.put("/").content(commentBody("Nice", submittedAtOf(anna, textItem)))
									.buildRequest(new MockServletContext())));
			status.setRollbackOnly();
		});

		// then the responses are 409 ANSWER_AUTO_CHECKED and 409 ANSWER_CHANGED, and the rolled-back comment is not stored
		assertEquals(409, autoChecked.statusCode());
		assertEquals("ANSWER_AUTO_CHECKED", autoChecked.jsonPath().getString("code"));
		assertEquals(409, changed.statusCode());
		assertEquals("ANSWER_CHANGED", changed.jsonPath().getString("code"));
		assertNull(commentOf(anna, textItem));
		// and neither stream receives an event, only keepalive comments
		assertOnlyKeepalives(teacherStream);
		assertOnlyKeepalives(annaStream);
	}

	@Test
	@DisplayName("[live-lesson/R12-S9] A verdict clear and a comment clear with nothing set are still announced")
	void aClearWithNothingSetIsStillAnnounced() {
		// given an active session of teacher A with "Anna", open streams of both and an answer with no verdict and no comment
		UUID teacherA = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherA, "English B1", "Greetings");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID item = freeTextItem(teacherA, english.lesson(), 1, "Say hello.");
		storeTextAnswer(anna, item, "Hello");
		UUID session = activeSession(english, anna);
		TestClient teacher = loggedInAs("a@example.com");
		SseStream teacherStream = stream(teacher, teacherEvents(session));
		SseStream annaStream = stream(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		awaitStates(teacherStream, annaStream);

		// when teacher A takes the verdict back and removes the comment
		Response verdict = teacher.delete(verdictPath(english.course(), anna, english.lesson(), item));
		Response comment = teacher.delete(commentPath(english.course(), anna, english.lesson(), item));

		// then both calls answer 204, the student's stream receives two answer-updated and the teacher's stream two answer-saved
		assertEquals(204, verdict.statusCode(), verdict.asString());
		assertEquals(204, comment.statusCode(), comment.asString());
		for (Event event : awaitEvents(annaStream, 2)) {
			assertUpdated(event, item);
		}
		assertNoMoreEvents(annaStream);
		for (Event event : awaitEvents(teacherStream, 2)) {
			assertSaved(event, anna, item);
		}
		assertNoMoreEvents(teacherStream);
	}
}
