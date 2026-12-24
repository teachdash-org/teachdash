package com.teachdash.homework.api;

import static com.teachdash.support.OverLimitBodies.NOT_FOUND;
import static com.teachdash.support.OverLimitBodies.over;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.time.Duration;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.homework.support.HomeworkReviewApiTest;
import com.teachdash.support.HeldBodyRequest;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** api-errors R4: a body that is still arriving holds no lock. */
class OverLimitSlowBodyApiTest extends HomeworkReviewApiTest {

	private static final Duration WRITE_LIMIT = Duration.ofSeconds(10);

	private static final String HOMEWORK_CONTROLLER = "com.teachdash.homework.api.HomeworkController";

	private static final String COMMENT_CONTROLLER = "com.teachdash.answers.api.AnswerCommentController";

	private static final String ANSWER_CONTROLLER = "com.teachdash.answers.api.AnswerController";

	private static final String PATCH_BODY = "{\"title\": \"T\", \"instruction\": null, \"dueDate\": null}";

	/**
	 * Holds the request after the first part of its body, runs the competing write, which must answer 204 while the
	 * rest is unsent, then sends the rest and returns the outcome of the held request.
	 */
	private String heldWhile(TestClient sender, String method, String path, String body, String controller,
			String writeName, Callable<Response> write) throws Exception {
		ExecutorService pool = Executors.newSingleThreadExecutor();
		try (HeldBodyRequest held = new HeldBodyRequest(port, sender, method, path, over(body), controller)) {
			held.awaitServerReading();
			Future<Response> competing = pool.submit(write);
			Response response;
			try {
				response = competing.get(WRITE_LIMIT.toSeconds(), TimeUnit.SECONDS);
			}
			catch (TimeoutException e) {
				throw new AssertionError(writeName + " did not answer within " + WRITE_LIMIT
						+ " while the body of the held request was unsent", e);
			}
			assertEquals(204, response.statusCode(), writeName + " while the body is unsent: " + response.asString());
			return held.finish().outcome();
		}
		finally {
			// the socket is closed by now, so a write still blocked behind the held request can end
			pool.shutdown();
			if (!pool.awaitTermination(WRITE_LIMIT.toSeconds(), TimeUnit.SECONDS)) {
				pool.shutdownNow();
			}
		}
	}

	@Test
	@DisplayName("[api-errors/R4-S4] A body that is still arriving holds no lock: homework PATCH against a delete")
	void aHeldPatchDoesNotBlockTheDeleteOfTheHomework() throws Exception {
		// given teacher A with a student assigned to a course and a new homework of the student
		Setup setup = englishSetup();
		UUID homework = homeworkWithItem(setup, "new", "todo");
		TestClient teacher = loggedInAs("a@example.com");
		TestClient deleting = loggedInAs("a@example.com");
		String path = homeworkPath(setup.course(), setup.student(), homework);

		// when teacher A sends a part of a 65537-byte PATCH, deletes the homework and then sends the rest
		String outcome = heldWhile(teacher, "PATCH", path, PATCH_BODY, HOMEWORK_CONTROLLER, "the delete",
				() -> deleting.delete(path));

		// then the held request is 404 NOT_FOUND with no errors
		assertEquals(NOT_FOUND, outcome);
	}

	@Test
	@DisplayName("[api-errors/R4-S4] A body that is still arriving holds no lock: comment PUT against an unassign")
	void aHeldCommentDoesNotBlockTheUnassignOfTheStudent() throws Exception {
		// given teacher A with a student assigned to a course and an answer of the student to a voice-recording item
		Setup setup = englishSetup();
		UUID item = createItem(setup.teacher(), setup.part(), "voice-recording", VOICE_NO_TEXT, 1, "Say hello");
		createAnswer(setup.student(), item, "unchecked", "{\"mediaId\": \"" + UUID.randomUUID() + "\"}");
		String body = "{\"text\": \"Good\", \"submittedAt\": \""
				+ readAnswer(setup.student(), item).submittedAt() + "\"}";
		TestClient teacher = loggedInAs("a@example.com");
		TestClient unassigning = loggedInAs("a@example.com");
		String path = "/api/teacher/courses/" + setup.course() + "/students/" + setup.student() + "/lessons/"
				+ setup.lesson() + "/items/" + item + "/answer/comment";

		// when teacher A sends a part of a 65537-byte comment PUT, unassigns the student and then sends the rest
		String outcome = heldWhile(teacher, "PUT", path, body, COMMENT_CONTROLLER, "the unassign",
				() -> unassigning.delete(
						"/api/teacher/courses/" + setup.course() + "/students/" + setup.student()));

		// then the held request is 404 NOT_FOUND with no errors
		assertEquals(NOT_FOUND, outcome);
	}

	@Test
	@DisplayName("[api-errors/R4-S4] A body that is still arriving holds no lock: submit against a lesson close")
	void aHeldSubmitDoesNotBlockTheCloseOfTheLesson() throws Exception {
		// given teacher A with a second student assigned to a course and a lesson open for them holding a gap-fill item
		Setup setup = englishSetup();
		UUID second = assignedStudent(setup.teacher(), setup.course(), "Vera", "vera@example.com");
		createAccess(setup.course(), second, setup.lesson());
		UUID item = item(setup, "Cats");
		TestClient student = loggedInAs("vera@example.com");
		TestClient teacher = loggedInAs("a@example.com");

		// when the student sends a part of a 65537-byte submit, teacher A closes the lesson and the rest is sent
		String outcome = heldWhile(student, "PUT", answerPath(setup.course(), setup.lesson(), item),
				"{\"answer\": [\"cat\"]}", ANSWER_CONTROLLER, "the close",
				() -> close(teacher, setup.course(), second, setup.lesson()));

		// then the held request is 404 NOT_FOUND with no errors
		assertEquals(NOT_FOUND, outcome);
	}

	@Test
	@DisplayName("[api-errors/R4-S4] A body that is still arriving holds no lock: homework PATCH against the deactivation of its teacher")
	void aHeldPatchDoesNotBlockTheDeactivationOfItsTeacher() throws Exception {
		// given teacher B with a student assigned to a course and a new homework of that student, and a logged-in admin
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacherB, "Грамматика", "ru", null);
		UUID student = assignedStudent(teacherB, course, "Борис", "boris@example.com");
		UUID lesson = createLesson(teacherB, course, "Глагол", 1);
		createAccess(course, student, lesson);
		UUID item = createGapFillItem(teacherB, createPart(teacherB, lesson, "Part", 1), "Бег", 1, 1, gap("бег"));
		UUID homework = homeworkOf(teacherB, course, student, "new", item);
		createAdmin("admin@example.com", "admin-pass-1");
		TestClient admin = newClient();
		admin.login("admin@example.com", "admin-pass-1").then().statusCode(200);
		TestClient teacher = loggedInAs("b@example.com");

		// when teacher B sends a part of a 65537-byte PATCH, the admin deactivates teacher B and the rest is sent
		String outcome = heldWhile(teacher, "PATCH", homeworkPath(course, student, homework), PATCH_BODY,
				HOMEWORK_CONTROLLER, "the deactivation",
				() -> admin.post("/api/admin/teachers/" + teacherB + "/deactivate"));

		// then the held request is 401 UNAUTHENTICATED and the homework is gone with the assignment
		assertEquals("401 UNAUTHENTICATED", outcome);
		assertNull(readHomework(homework));
	}
}
