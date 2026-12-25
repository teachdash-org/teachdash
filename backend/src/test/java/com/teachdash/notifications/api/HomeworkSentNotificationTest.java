package com.teachdash.notifications.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

import com.teachdash.media.support.LogCapture;
import com.teachdash.notifications.support.HomeworkNotificationApiTest;
import com.teachdash.notifications.support.NotificationApiTest.NotificationRow;
import com.teachdash.notifications.support.NotificationApiTest.Stored;
import com.teachdash.support.Parallel;
import com.teachdash.support.TestClient;

/** notifications R4: the teacher is notified of a homework sent to review. */
class HomeworkSentNotificationTest extends HomeworkNotificationApiTest {

	/** A teacher with one student who is logged in, a course with a lesson and part, and the items of the homework. */
	private record Fixture(
			UUID teacher,
			String teacherEmail,
			UUID course,
			UUID student,
			UUID item,
			TestClient client) {
	}

	@Test
	@DisplayName("[notifications/R4-S1] A send notifies the teacher, in en and ru")
	void aSendNotifiesTheTeacherInEnAndRu() {
		// given the clock fixed, teacher A with "Anna Smith" in "English B1" and teacher B with "Анна Иванова"
		Fixture english = fixture("a@example.com", "English B1", "en", "en", "Anna Smith", "anna@example.com");
		Fixture russian = fixture("b@example.com", "Литература 9 класс", "ru", null, "Анна Иванова",
				"ivanova@example.com");
		// and each student has one new homework, the Russian one titled, with items of two lessons
		Instant now = Instant.now(clock);
		UUID englishHomework = createHomework(english.teacher(), english.course(), english.student(), null, null, null,
				"new", now, english.item(), secondLessonItem(english));
		UUID russianHomework = createHomework(russian.teacher(), russian.course(), russian.student(), "Неделя 1", null,
				null, "new", now, russian.item(), secondLessonItem(russian));
		// and both teachers logged in
		TestClient teacherA = loggedInAs("a@example.com");
		TestClient teacherB = loggedInAs("b@example.com");

		// when each student sends their homework
		Response englishSend = sendHomework(english.client(), englishHomework);
		Response russianSend = sendHomework(russian.client(), russianHomework);

		// then both responses are 204
		assertNoContentBody(englishSend);
		assertNoContentBody(russianSend);
		// and exactly two notifications are stored, one per send, with the exact values
		List<NotificationRow> rows = readNotifications();
		assertEquals(2, rows.size(), "stored notifications: " + rows);
		assertEquals(Set.of(
				new Stored(english.teacher(), HOMEWORK_SENT,
						sentParams(englishHomework, english, "Anna Smith"), english.teacher(), english.student(), now,
						null),
				new Stored(russian.teacher(), HOMEWORK_SENT,
						sentParams(russianHomework, russian, "Анна Иванова"), russian.teacher(), russian.student(),
						now, null)),
				Set.copyOf(rows.stream().map(NotificationRow::stored).toList()));
		// and each teacher lists exactly their own one, and the students' lists are empty
		assertListsOnly(listNotifications(teacherA), readNotificationsOf(english.teacher()).get(0));
		assertListsOnly(listNotifications(teacherB), readNotificationsOf(russian.teacher()).get(0));
		assertInbox(listNotifications(english.client()));
		assertInbox(listNotifications(russian.client()));
	}

	@Test
	@DisplayName("[notifications/R4-S2] Sending again after a return notifies again")
	void sendingAgainAfterAReturnNotifiesAgain() {
		// given a student whose new homework was sent, with the notification of that send, already read
		Fixture anna = fixture("a@example.com", "English B1", "en", "en", "Anna Smith", "anna@example.com");
		UUID homework = createHomework(anna.teacher(), anna.course(), anna.student(), anna.item());
		assertNoContentBody(sendHomework(anna.client(), homework));
		jdbc.sql("update notifications set read_at = created_at").update();
		List<NotificationRow> before = readNotificationsOf(anna.teacher());
		TestClient teacher = loggedInAs("a@example.com");
		testClock().advance(Duration.ofHours(1));
		Instant later = Instant.now(clock);

		// when the teacher returns the homework, the student is renamed, and the student sends it again
		Response returned = teacher.post(returnPath(anna.course(), anna.student(), homework), VALID_COMMENT);
		jdbc.sql("update users set name = 'Anna Brown' where id = :id").param("id", anna.student()).update();
		Response again = sendHomework(anna.client(), homework);

		// then the send is 204
		assertEquals(204, returned.statusCode(), returned.asString());
		assertNoContentBody(again);
		// and the teacher has two HOMEWORK_SENT: the first unchanged, the second with the new name
		assertEquals(1, before.size(), "the first send gave one notification");
		NotificationRow first = before.get(0);
		assertEquals(HOMEWORK_SENT, first.type());
		assertEquals(sentParams(homework, anna, "Anna Smith"), first.params());
		assertNotNull(first.readAt());
		List<NotificationRow> after = readNotificationsOf(anna.teacher());
		assertEquals(2, after.size(), "the teacher's notifications: " + after);
		assertEquals(first, after.get(0));
		assertNotEquals(first.id(), after.get(1).id());
		assertEquals(new Stored(anna.teacher(), HOMEWORK_SENT, sentParams(homework, anna, "Anna Brown"),
				anna.teacher(), anna.student(), later, null), after.get(1).stored());
		assertEquals(2, readNotifications().stream().filter(row -> row.type().equals(HOMEWORK_SENT)).count());
	}

	@Test
	@DisplayName("[notifications/R4-S3] A refused send notifies nobody")
	void aRefusedSendNotifiesNobody() {
		// given a logged-in student with a homework on review, one completed and one new
		Fixture anna = fixture("a@example.com", "English B1", "en", "en", "Anna Smith", "anna@example.com");
		UUID onReview = homeworkOf(anna.teacher(), anna.course(), anna.student(), "on review", anna.item());
		UUID completed = homeworkOf(anna.teacher(), anna.course(), anna.student(), "completed",
				secondLessonItem(anna));
		UUID fresh = homeworkOf(anna.teacher(), anna.course(), anna.student(), "new", thirdLessonItem(anna));
		// and another student with a homework
		UUID other = assignedStudent(anna.teacher(), anna.course(), "Борис Орлов", "boris@example.com");
		UUID others = createHomework(anna.teacher(), anna.course(), other, anna.item());

		// when the student sends the on review one, the completed one, the other student's, an unknown and a malformed id
		List<Response> refused = List.of(
				sendHomework(anna.client(), onReview),
				sendHomework(anna.client(), completed),
				sendHomework(anna.client(), others),
				sendHomework(anna.client(), UUID.randomUUID()),
				sendHomework(anna.client(), "abc"));
		long afterRefusals = countNotifications();

		// then the responses are 409, 409, 404, 404 and 404, and no notification is stored
		assertEquals(List.of(409, 409, 404, 404, 404), refused.stream().map(Response::statusCode).toList());
		assertEquals(0, afterRefusals);

		// when the student then sends the new one
		Response sent = sendHomework(anna.client(), fresh);

		// then the response is 204 and exactly one notification is stored in total
		assertNoContentBody(sent);
		List<NotificationRow> rows = readNotifications();
		assertEquals(1, rows.size(), "stored notifications: " + rows);
		assertEquals(anna.teacher(), rows.get(0).recipientId());
		assertEquals(HOMEWORK_SENT, rows.get(0).type());
		assertEquals(sentParams(fresh, anna, "Anna Smith"), rows.get(0).params());
	}

	@Test
	@DisplayName("[notifications/R4-S4] A failed notification undoes the send")
	void aFailedNotificationUndoesTheSend() {
		// given teachers A and B, each with a logged-in student with a titled new homework
		Fixture anna = fixture("a@example.com", "Литература 9 класс", "ru", null, "Анна Иванова", "anna@example.com");
		Fixture boris = fixture("b@example.com", "English B1", "en", "en", "Boris Orlov", "boris@example.com");
		Instant now = Instant.now(clock);
		UUID annas = createHomework(anna.teacher(), anna.course(), anna.student(), "Секретное задание", null, null,
				"new", now, anna.item());
		UUID boriss = createHomework(boris.teacher(), boris.course(), boris.student(), "Week 1", null, null, "new",
				now, boris.item());
		// and a database trigger that fails the insert into notifications with teacher A as recipient only
		refuseNotificationsOf(anna.teacher());

		// when the student of teacher A sends the homework
		Response response;
		String logged;
		try (LogCapture log = new LogCapture()) {
			response = sendHomework(anna.client(), annas);
			logged = log.text();
		}

		// then the response is 500, the homework is still new with sent_at null and no notification is stored
		assertEquals(500, response.statusCode(), response.asString());
		assertEquals("new", readHomework(annas).status());
		assertNull(readHomework(annas).sentAt());
		assertEquals(0, countNotifications());
		// and neither the response body nor the log contains the student's name or the homework title
		assertTrue(logged.contains("this notification is refused"), "the failure is in the captured log");
		for (String secret : List.of("Анна Иванова", "Секретное задание")) {
			assertFalse(response.asString().contains(secret), response.asString());
			assertFalse(logged.contains(secret), "the log holds " + secret);
		}

		// and the send of teacher B's student is 204 and stores one notification
		assertNoContentBody(sendHomework(boris.client(), boriss));
		List<NotificationRow> rows = readNotifications();
		assertEquals(1, rows.size(), "stored notifications: " + rows);
		assertEquals(boris.teacher(), rows.get(0).recipientId());
		assertEquals(HOMEWORK_SENT, rows.get(0).type());
	}

	@Test
	@DisplayName("[notifications/R4-S5] Two parallel sends of one homework notify once")
	void twoParallelSendsOfOneHomeworkNotifyOnce() throws Exception {
		// given a logged-in student with a new homework
		Fixture anna = fixture("a@example.com", "English B1", "en", "en", "Anna Smith", "anna@example.com");
		UUID homework = createHomework(anna.teacher(), anna.course(), anna.student(), anna.item());
		TestClient first = anna.client().snapshot();
		TestClient second = anna.client().snapshot();
		Instant now = Instant.now(clock);

		// when two sends of it run at the same moment
		List<Response> responses = Parallel.run(List.of(
				() -> sendHomework(first, homework),
				() -> sendHomework(second, homework)));

		// then one response is 204 and the other 409 HOMEWORK_NOT_SENDABLE
		assertEquals(List.of(204, 409), responses.stream().map(Response::statusCode).sorted().toList());
		assertNotSendable(responses.stream().filter(response -> response.statusCode() == 409).findFirst()
				.orElseThrow());
		// and exactly one notification is stored
		assertEquals(List.of(new Stored(anna.teacher(), HOMEWORK_SENT, sentParams(homework, anna, "Anna Smith"),
				anna.teacher(), anna.student(), now, null)),
				readNotifications().stream().map(NotificationRow::stored).toList());
	}

	@Test
	@DisplayName("[notifications/R4-S6] A send waiting behind a removal or a deactivation notifies nobody")
	void aSendWaitingBehindARemovalOrADeactivationNotifiesNobody() throws Exception {
		// given a logged-in student of teacher A with a new homework, one for each run
		Fixture removed = fixture("a@example.com", "English B1", "en", "en", "Anna Smith", "anna@example.com");
		UUID removedHomework = createHomework(removed.teacher(), removed.course(), removed.student(), removed.item());
		Fixture deactivated = fixture("b@example.com", "Литература 9 класс", "ru", null, "Анна Иванова",
				"ivanova@example.com");
		UUID deactivatedHomework = createHomework(deactivated.teacher(), deactivated.course(), deactivated.student(),
				deactivated.item());

		// when the student sends the homework while a transaction holds teacher A's row and then removes the student
		Behind removal = behindTeacherRow(removed.teacher(), removed.course(), removed.student(),
				() -> sendHomework(removed.client(), removedHomework),
				removal(removed.teacher(), removed.student()));
		// and, in a second run, deactivates teacher A and ends the assignments
		Behind deactivation = behindTeacherRow(deactivated.teacher(), deactivated.course(), deactivated.student(),
				() -> sendHomework(deactivated.client(), deactivatedHomework),
				deactivation(deactivated.teacher()));

		// then in both runs the call waited for teacher A's row, holding no assignment row
		for (Behind run : List.of(removal, deactivation)) {
			assertNull(run.notSeenWaiting(), "the send must wait for the teacher's row");
			assertTrue(run.assignmentFree(), "the send must take the teacher's row before the assignment");
		}
		// and the response is 404 NOT_FOUND in both runs, with no notification stored
		assertNotFoundResponse(removal.response());
		assertNotFoundResponse(deactivation.response());
		assertEquals(0, countNotifications());
	}

	private Fixture fixture(String teacherEmail, String courseTitle, String instruction, String target,
			String studentName, String studentEmail) {
		UUID teacher = createTeacher(teacherEmail, TEACHER_PASSWORD);
		UUID course = createCourse(teacher, courseTitle, instruction, target);
		UUID student = assignedStudent(teacher, course, studentName, studentEmail);
		UUID item = lessonItem(teacher, course, 1);
		return new Fixture(teacher, teacherEmail, course, student, item, loggedInAs(studentEmail));
	}

	/** A gap-fill item in a new lesson of the course at the given position. */
	private UUID lessonItem(UUID teacher, UUID course, int position) {
		UUID lesson = createLesson(teacher, course, "Lesson " + position, position);
		return createGapFillItem(teacher, createPart(teacher, lesson, "Part", 1), "Item " + position, 1, 1, gap("cat"));
	}

	private UUID secondLessonItem(Fixture fixture) {
		return lessonItem(fixture.teacher(), fixture.course(), 2);
	}

	private UUID thirdLessonItem(Fixture fixture) {
		return lessonItem(fixture.teacher(), fixture.course(), 3);
	}

	private static JsonNode sentParams(UUID homework, Fixture fixture, String studentName) {
		return json("homeworkId", homework, "studentId", fixture.student(), "studentName", studentName, "courseId",
				fixture.course());
	}

	/** The list holds exactly this stored notification, unread, with its type and params. */
	private static void assertListsOnly(Response response, NotificationRow row) {
		assertInbox(response, row.id());
		JsonNode item = tree(response).get("items").get(0);
		assertEquals(row.type(), item.get("type").asString());
		assertEquals(row.params(), item.get("params"));
		assertFalse(item.get("read").asBoolean());
	}
}
