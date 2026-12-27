package com.teachdash.answers.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

import com.teachdash.answers.support.AnswersApiTest;
import com.teachdash.items.support.GapFillPayloads;
import com.teachdash.items.support.TrueFalsePayloads;
import com.teachdash.live.support.LiveAnswerChangeApiTest;
import com.teachdash.live.support.SseStream;
import com.teachdash.live.support.SseStream.Event;
import com.teachdash.support.TestClient;

/** answers R19 and R20: what the streams and the other responses of the student see of a limited item. */
class AnswerAttemptsLiveTest extends LiveAnswerChangeApiTest {

	private UUID russianGapFill(UUID teacher, UUID lesson, String accepted) {
		UUID part = createPart(teacher, lesson, "Часть", 1);
		return createItem(teacher, part, "gap-fill", GapFillPayloads.json(GapFillPayloads.payload(
				GapFillPayloads.text("Это "), GapFillPayloads.gap(accepted))), 1);
	}

	private void newHomework(Teaching teaching, UUID student, UUID item) {
		UUID id = UUID.randomUUID();
		jdbc.sql("""
				insert into homework (id, teacher_id, course_id, student_id, status, created_at, updated_at)
				values (:id, :teacher, :course, :student, 'new', :now, :now)
				""")
				.param("id", id)
				.param("teacher", teaching.teacher())
				.param("course", teaching.course())
				.param("student", student)
				.param("now", Timestamp.from(Instant.now(clock)))
				.update();
		jdbc.sql("insert into homework_items (homework_id, item_id, position, state) values (:h, :item, 1, 'todo')")
				.param("h", id)
				.param("item", item)
				.update();
	}

	private Response submitAnswer(TestClient client, Teaching teaching, UUID item, String body) {
		return client.put(studentItemPath(teaching.course(), teaching.lesson(), item), body);
	}

	@Test
	@DisplayName("[answers/R19-S2] A submit after the last attempt is refused and changes nothing")
	void aSubmitAfterTheLastAttemptChangesNothing() {
		// given a Russian item with a limit of 2, answered wrong twice with a comment and a kept review, and open streams
		UUID teacherId = teacher("Teacher A", "a@example.com");
		UUID course = createCourse(teacherId, "Русский язык", "ru", null);
		Teaching russian = new Teaching(teacherId, course, createLesson(teacherId, course, "Падежи", 1));
		UUID anna = openStudent(russian, "Анна", "anna@example.com");
		UUID item = russianGapFill(teacherId, russian.lesson(), "кот");
		setMaxAttempts(item, 2);
		storeAnswer(anna, item, "wrong", "[\"пёс\"]");
		setAttempts(anna, item, 2);
		storeComment(anna, item, "Ещё раз");
		jdbc.sql("""
				update answers set unit_attempts = '{"0": {"n": 2, "ok": false}}', previous_result = 'wrong', previous_checked_at = submitted_at,
				    previous_comment = 'Подумай', previous_commented_at = submitted_at,
				    previous_submitted_at = submitted_at
				""").update();
		UUID session = activeSession(russian, anna);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient student = loggedInAs("anna@example.com");
		SseStream teacherStream = stream(teacher, teacherEvents(session));
		SseStream annaStream = stream(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		teacherStream.awaitEvent("state");
		annaStream.awaitEvent("state");
		List<String> rows = wholeAnswerRows();
		Instant submittedAt = submittedAtOf(anna, item);

		// when the student submits ["кот"], and then ["кит"]
		List<Response> responses = List.of(
				submitAnswer(student, russian, item, "{\"answer\": [\"кот\"]}"),
				submitAnswer(student, russian, item, "{\"answer\": [\"кит\"]}"));

		// then both are 200 wrong with the stored time, the row is unchanged and no stream receives an event
		List<Executable> checks = new ArrayList<>();
		for (Response response : responses) {
			checks.add(() -> {
				assertEquals(200, response.statusCode(), response.asString());
				assertEquals("wrong", json(response).get("result").asString(), response.asString());
				assertEquals(submittedAt,
						OffsetDateTime.parse(json(response).get("submittedAt").asString()).toInstant()
								.truncatedTo(ChronoUnit.MILLIS),
						response.asString());
			});
		}
		checks.add(() -> assertEquals(rows, wholeAnswerRows()));
		checks.add(() -> assertNoMoreEvents(teacherStream));
		checks.add(() -> assertNoMoreEvents(annaStream));
		assertAll(checks);
	}

	@Test
	@DisplayName("[answers/R20-S1] While attempts are left no response or event of the student carries the accepted answers or marks")
	void whileAttemptsAreLeftNothingCarriesTheAnswers() {
		// given an English true / false item and a Russian gap-fill item, both limited to 3, each in a new homework
		UUID teacherId = teacher("Teacher A", "a@example.com");
		Teaching english = teaching(teacherId, "English B1", "Greetings");
		UUID anna = openStudent(english, "Anna", "anna@example.com");
		UUID course = createCourse(teacherId, "Русский язык", "ru", null);
		Teaching russian = new Teaching(teacherId, course, createLesson(teacherId, course, "Лес", 1));
		assignCourse(course, anna);
		createAccess(course, anna, russian.lesson());
		UUID facts = createItem(teacherId, createPart(teacherId, english.lesson(), "Facts", 1), "true-false",
				TrueFalsePayloads.json(TrueFalsePayloads.payloadWith(true,
						TrueFalsePayloads.statement("Cats live on the Moon.", "not-stated"))),
				1);
		UUID tree = russianGapFill(teacherId, russian.lesson(), "ёлка");
		setMaxAttempts(facts, 3);
		setMaxAttempts(tree, 3);
		newHomework(english, anna, facts);
		newHomework(russian, anna, tree);
		UUID session = activeSession(english, anna);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient student = loggedInAs("anna@example.com");
		SseStream annaStream = stream(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		annaStream.awaitEvent("state");

		// when the student submits a wrong answer to each and reads everything, and teacher A comments each answer
		List<Response> submits = List.of(
				submitAnswer(student, english, facts, "{\"answer\": [\"false\"]}"),
				submitAnswer(student, russian, tree, "{\"answer\": [\"пень\"]}"));
		List<Response> entryReads = new ArrayList<>();
		List<Response> otherEnglish = new ArrayList<>();
		List<Response> otherRussian = new ArrayList<>();
		List<Response> homeworkReads = new ArrayList<>();
		for (Teaching teaching : List.of(english, russian)) {
			List<Response> others = teaching == english ? otherEnglish : otherRussian;
			entryReads.add(student.get(studentLessonPath(teaching.course(), teaching.lesson())));
			others.add(student.get("/api/student/courses/" + teaching.course() + "/lessons/" + teaching.lesson()));
			others.add(student.get("/api/student/courses/" + teaching.course() + "/progress"));
			UUID homework = jdbc.sql("select id from homework where course_id = :course")
					.param("course", teaching.course())
					.query(UUID.class)
					.single();
			Response read = student.get("/api/student/homework/" + homework);
			homeworkReads.add(read);
			others.add(read);
		}
		otherRussian.add(student.get("/api/student/homework"));
		for (var commented : List.of(List.of(english, facts), List.of(russian, tree))) {
			Teaching teaching = (Teaching) commented.get(0);
			UUID item = (UUID) commented.get(1);
			teacher.put(commentPath(teaching.course(), anna, teaching.lesson(), item),
					commentBody("Again", submittedAtOf(anna, item))).then().statusCode(204);
		}
		List<Event> events = new ArrayList<>(List.of(annaStream.awaitEvent()));
		events.addAll(eventsOf(readQuiet(annaStream)));

		// then the submit responses have exactly the five properties, with no accepted answer anywhere
		List<Executable> checks = new ArrayList<>();
		List<Integer> limits = List.of(2, 3);
		List<String> secrets = List.of("not-stated", "ёлка");
		for (int i = 0; i < submits.size(); i++) {
			Response response = submits.get(i);
			int attemptsMax = limits.get(i);
			String secret = secrets.get(i);
			checks.add(() -> {
				assertEquals(200, response.statusCode(), response.asString());
				assertEquals(Set.of("itemId", "result", "submittedAt", "complete", "units"), keys(json(response)));
			});
			checks.add(() -> AnswersApiTest.assertUnit(json(response), "0", "wrong", 1, attemptsMax, false, null));
			checks.add(() -> assertFalse(json(response).toString().contains(secret), response.asString()));
		}
		// and every entry and homework answer hides both and carries the count and the limit
		for (Response response : entryReads) {
			checks.add(() -> {
				assertEquals(200, response.statusCode(), response.asString());
				assertEquals(1, json(response).size(), response.asString());
				assertHidden(json(response).get(0), response == entryReads.get(0) ? 2 : 3);
			});
		}
		for (Response response : homeworkReads) {
			checks.add(() -> {
				assertEquals(200, response.statusCode(), response.asString());
				assertEquals(1, json(response).get("items").size(), response.asString());
				assertHidden(json(response).get("items").get(0).get("answer"),
						response == homeworkReads.get(0) ? 2 : 3);
			});
		}
		// and no lesson, homework or progress response has a value of either, the Russian ones not the accepted word
		for (Response response : concat(otherEnglish, otherRussian)) {
			checks.add(() -> {
				assertEquals(200, response.statusCode(), response.asString());
				for (String property : List.of("acceptedAnswers", "marks")) {
					assertTrue(json(response).findValues(property).stream().allMatch(JsonNode::isNull),
							response.asString());
				}
			});
		}
		for (Response response : concat(otherRussian, List.of(entryReads.get(1)))) {
			checks.add(() -> assertFalse(json(response).toString().contains("ёлка"), response.asString()));
		}
		// and every answer-updated event holds only the item id
		checks.add(() -> assertTrue(events.stream().anyMatch(e -> e.name().equals("answer-updated")),
				events.toString()));
		for (Event event : events) {
			if (event.name().equals("answer-updated")) {
				checks.add(() -> assertEquals(Set.of("itemId"), keys(event.json())));
			}
		}
		assertAll(checks);
	}

	private static List<Response> concat(List<Response> first, List<Response> second) {
		List<Response> both = new ArrayList<>(first);
		both.addAll(second);
		return both;
	}

	private static void assertHidden(JsonNode entry, int attemptsMax) {
		AnswersApiTest.assertUnit(entry, "0", "wrong", 1, attemptsMax, false, null);
		assertTrue(entry.has("acceptedAnswers") && entry.get("acceptedAnswers").isNull(), entry.toString());
		assertTrue(entry.has("marks") && entry.get("marks").isNull(), entry.toString());
		assertTrue(entry.has("attempts"), entry.toString());
		assertEquals(1, entry.get("attempts").asInt(), entry.toString());
		assertTrue(entry.has("maxAttempts"), entry.toString());
		assertEquals(3, entry.get("maxAttempts").asInt(), entry.toString());
	}
}
