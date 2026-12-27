package com.teachdash.homework.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.time.Duration;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import javax.sql.DataSource;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.teachdash.answers.support.HeldLock;
import com.teachdash.homework.support.StudentHomeworkApiTest;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/**
 * homework R5-S5: a send racing a submit, an item restart, a lesson restart or another send. The test holds the
 * student's assignment row FOR UPDATE in its own transaction, starts the two requests one after the other, waits until
 * each is seen waiting behind that lock (no sleep) and then releases it.
 */
class StudentHomeworkSendRaceApiTest extends StudentHomeworkApiTest {

	private static final Duration REQUEST_LIMIT = Duration.ofSeconds(30);

	private static final String LOCK_ASSIGNMENT = """
			select 1 from course_assignments where course_id = ? and student_id = ? for update
			""";

	@Autowired
	private DataSource dataSource;

	/** The items of one round: "One" and "Two" in one lesson, "Three" in another, and a fourth homework item. */
	private record Round(
			UUID lessonOneTwo,
			UUID lessonThree,
			UUID one,
			UUID two,
			UUID three,
			UUID four,
			UUID homeworkOne,
			UUID homeworkTwo,
			UUID homeworkThree,
			UUID homeworkFour) {
	}

	private record Fixture(
			UUID teacher,
			UUID course,
			UUID student,
			TestClient client) {
	}

	private Round round(Fixture fixture, int base) {
		UUID teacher = fixture.teacher();
		UUID lessonOneTwo = createLesson(teacher, fixture.course(), "Lesson " + base, base);
		UUID lessonThree = createLesson(teacher, fixture.course(), "Lesson " + (base + 1), base + 1);
		createAccess(fixture.course(), fixture.student(), lessonOneTwo);
		createAccess(fixture.course(), fixture.student(), lessonThree);
		UUID part = createPart(teacher, lessonOneTwo, "Part", 1);
		UUID one = createGapFillItem(teacher, part, "One", 1, 1, gap("cat"));
		UUID two = createGapFillItem(teacher, part, "Two", 2, 1, gap("cat"));
		UUID four = createGapFillItem(teacher, part, "Four", 3, 1, gap("cat"));
		UUID three = createGapFillItem(teacher, createPart(teacher, lessonThree, "Part", 1), "Three", 1, 1,
				gap("cat"));
		createAnswer(fixture.student(), one, "wrong", "[\"cow\"]");
		createAnswer(fixture.student(), two, "correct", "[\"cat\"]");
		createAnswer(fixture.student(), three, "correct", "[\"cat\"]");
		Instant now = Instant.now(clock);
		return new Round(lessonOneTwo, lessonThree, one, two, three, four,
				createHomework(teacher, fixture.course(), fixture.student(), null, null, null, "new", now, one),
				createHomework(teacher, fixture.course(), fixture.student(), null, null, null, "new", now, two),
				createHomework(teacher, fixture.course(), fixture.student(), null, null, null, "new", now, three),
				createHomework(teacher, fixture.course(), fixture.student(), null, null, null, "new", now, four));
	}

	private List<Response> race(
			Fixture fixture,
			String firstName,
			Callable<Response> first,
			String secondName,
			Callable<Response> second) throws Exception {
		try (HeldLock lock = new HeldLock(dataSource, LOCK_ASSIGNMENT, fixture.course(), fixture.student())) {
			ExecutorService pool = Executors.newFixedThreadPool(2);
			try {
				Set<Integer> waiting = new HashSet<>();
				Future<Response> firstRequest = pool.submit(first);
				lock.awaitNewWaiter(jdbc, waiting, firstName, firstRequest);
				Future<Response> secondRequest = pool.submit(second);
				lock.awaitNewWaiter(jdbc, waiting, secondName, secondRequest);
				lock.release();
				return List.of(firstRequest.get(REQUEST_LIMIT.toSeconds(), TimeUnit.SECONDS),
						secondRequest.get(REQUEST_LIMIT.toSeconds(), TimeUnit.SECONDS));
			}
			finally {
				lock.release();
				pool.shutdownNow();
				if (!pool.awaitTermination(REQUEST_LIMIT.toSeconds(), TimeUnit.SECONDS)) {
					throw new AssertionError("a request did not end within " + REQUEST_LIMIT + " after the race");
				}
			}
		}
	}

	private static String described(String name, Response response) {
		return name + " answered " + response.statusCode() + " " + response.asString();
	}

	private static void assertStatus(String name, Response response, int status) {
		assertEquals(status, response.statusCode(), described(name, response));
	}

	private static void assertLockedBody(String name, Response response) {
		assertStatus(name, response, 409);
		assertEquals("HOMEWORK_LOCKED", response.jsonPath().getString("code"), described(name, response));
	}

	@Test
	@DisplayName("[homework/R5-S5] A send racing a submit, a restart or another send ends in one order and never gives a 500")
	void aSendRacingASubmitARestartOrAnotherSendEndsInOneOrder() throws Exception {
		// given a logged-in student "Anna Smith" assigned to a course of teacher A, lessons open for her
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID anna = assignedStudent(teacher, course, "Anna Smith", "anna@example.com");
		Fixture fixture = new Fixture(teacher, course, anna, loggedInAs("anna@example.com"));
		TestClient client = fixture.client();
		// and four homework of hers with the status new, in two rounds: the first holds "One", the second "Two", the third "Three", the fourth no answered item
		Round submitFirst = round(fixture, 1);
		Round sendFirst = round(fixture, 3);
		AnswerRow oneBefore = readAnswer(anna, sendFirst.one());
		AnswerRow twoBefore = readAnswer(anna, sendFirst.two());
		AnswerRow threeBefore = readAnswer(anna, sendFirst.three());

		// when a submit to "One" and the send of the first homework are issued together, the submit released first
		List<Response> submitThenSend = race(fixture,
				"the submit", () -> submit(client, course, submitFirst.lessonOneTwo(), submitFirst.one(), "dog"),
				"the send", () -> sendHomework(client, submitFirst.homeworkOne()));
		// and the item restart of "Two" and the send of the second homework, the restart released first
		List<Response> restartThenSend = race(fixture,
				"the restart", () -> client.delete(answerPath(course, submitFirst.lessonOneTwo(), submitFirst.two())),
				"the send", () -> sendHomework(client, submitFirst.homeworkTwo()));
		// and the lesson restart of the lesson holding "Three" and the send of the third homework, the restart released first
		List<Response> lessonThenSend = race(fixture,
				"the lesson restart", () -> client.delete(studentAnswersPath(course, submitFirst.lessonThree())),
				"the send", () -> sendHomework(client, submitFirst.homeworkThree()));
		// and the same three pairs with the send released first
		List<Response> sendThenSubmit = race(fixture,
				"the send", () -> sendHomework(client, sendFirst.homeworkOne()),
				"the submit", () -> submit(client, course, sendFirst.lessonOneTwo(), sendFirst.one(), "dog"));
		List<Response> sendThenRestart = race(fixture,
				"the send", () -> sendHomework(client, sendFirst.homeworkTwo()),
				"the restart", () -> client.delete(answerPath(course, sendFirst.lessonOneTwo(), sendFirst.two())));
		List<Response> sendThenLesson = race(fixture,
				"the send", () -> sendHomework(client, sendFirst.homeworkThree()),
				"the lesson restart", () -> client.delete(studentAnswersPath(course, sendFirst.lessonThree())));
		// and two sends of the fourth homework issued together
		List<Response> twoSends = race(fixture,
				"the first send", () -> sendHomework(client, submitFirst.homeworkFour()),
				"the second send", () -> sendHomework(client, submitFirst.homeworkFour()));

		// then with the submit or the restart first, it is applied and the send is 204
		assertAll(
				() -> assertStatus("the submit", submitThenSend.get(0), 200),
				() -> assertStatus("the send", submitThenSend.get(1), 204),
				() -> assertEquals("[\"dog\"]", readAnswer(anna, submitFirst.one()).answer().replace(" ", "")),
				() -> assertStatus("the restart", restartThenSend.get(0), 204),
				() -> assertStatus("the send", restartThenSend.get(1), 204),
				() -> assertNull(readAnswer(anna, submitFirst.two())),
				() -> assertStatus("the lesson restart", lessonThenSend.get(0), 204),
				() -> assertStatus("the send", lessonThenSend.get(1), 204),
				() -> assertNull(readAnswer(anna, submitFirst.three())),
				() -> assertEquals("on review", readHomework(submitFirst.homeworkOne()).status()),
				() -> assertEquals("on review", readHomework(submitFirst.homeworkTwo()).status()),
				() -> assertEquals("on review", readHomework(submitFirst.homeworkThree()).status()));
		// and with the send first, the send is 204 and the submit or the item restart is 409 HOMEWORK_LOCKED with the answer row unchanged
		assertAll(
				() -> assertStatus("the send", sendThenSubmit.get(0), 204),
				() -> assertLockedBody("the submit", sendThenSubmit.get(1)),
				() -> assertEquals(oneBefore, readAnswer(anna, sendFirst.one())),
				() -> assertStatus("the send", sendThenRestart.get(0), 204),
				() -> assertLockedBody("the restart", sendThenRestart.get(1)),
				() -> assertEquals(twoBefore, readAnswer(anna, sendFirst.two())));
		// and the lesson restart after the send keeps the row of "Three"
		assertAll(
				() -> assertStatus("the send", sendThenLesson.get(0), 204),
				() -> assertStatus("the lesson restart", sendThenLesson.get(1), 204),
				() -> assertEquals(threeBefore, readAnswer(anna, sendFirst.three())));
		// and of the two sends one is 204 and the other 409 HOMEWORK_NOT_SENDABLE
		assertEquals(List.of(204, 409), twoSends.stream().map(Response::statusCode).sorted().toList());
		assertNotSendable(twoSends.stream().filter(response -> response.statusCode() == 409).findFirst().orElseThrow());
	}
}
