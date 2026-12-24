package com.teachdash.notifications.api;

import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import javax.sql.DataSource;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import io.restassured.response.Response;

import com.teachdash.answers.support.HeldLock;
import com.teachdash.notifications.support.NotificationApiTest;
import com.teachdash.support.TestClient;

/** notifications R3: marking one and all. */
class NotificationMarkTest extends NotificationApiTest {

	@Autowired
	private DataSource dataSource;

	@Test
	@DisplayName("[notifications/R3-S1] Marking one notification")
	void markingOneNotification() {
		// given the clock fixed and a logged-in student with three unread notifications
		UUID anna = createStudent("anna@example.com", PASSWORD);
		UUID boris = createStudent("boris@example.com", PASSWORD);
		Instant now = now();
		UUID oldest = unread(anna, null, null, now.minus(Duration.ofHours(3)));
		UUID marked = unread(anna, null, null, now.minus(Duration.ofHours(2)));
		UUID newest = unread(anna, null, null, now.minus(Duration.ofHours(1)));
		UUID ofBoris = unread(boris, null, null, now);
		TestClient student = loggedInAs("anna@example.com");
		Instant firstMark = Instant.now(clock);

		// when the student marks one read, the clock advances, and the student marks the same one again
		Response first = markRead(student, marked);
		testClock().advance(Duration.ofHours(1));
		Response second = markRead(student, marked);

		// then both responses are 204 with an empty body
		assertNoContent(first);
		assertNoContent(second);
		// and the list shows that item read and the others unread, and the count is 2
		Response list = listNotifications(student);
		assertInbox(list, newest, marked, oldest);
		assertEquals(List.of(false, true, false),
				bodyOf(list).get("items").valueStream().map(item -> item.get("read").booleanValue()).toList());
		assertUnreadCount(unreadCount(student), 2);
		// and the stored read_at is the first clock value, nothing else was marked
		assertEquals(firstMark, readAtOf(marked));
		assertNull(readAtOf(oldest));
		assertNull(readAtOf(newest));
		assertNull(readAtOf(ofBoris));
	}

	@Test
	@DisplayName("[notifications/R3-S2] An id that is not the caller's is not found")
	void anIdThatIsNotTheCallersIsNotFound() {
		// given teacher A with "Anna Smith" and "Борис Орлов", and one unread notification of "Борис Орлов" of A's pair
		UUID teacherA = createUser("TEACHER", "Maria Jones", "a@example.com", PASSWORD, true);
		UUID anna = teacherStudent(teacherA, "Anna Smith", "anna@example.com");
		UUID boris = teacherStudent(teacherA, "Борис Орлов", "boris@example.com");
		UUID ofBoris = unread(boris, teacherA, boris, now());
		UUID ofAnna = unread(anna, teacherA, anna, now());
		TestClient annaClient = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");

		// when "Anna Smith" calls the read endpoint with four ids that are not hers, and teacher A with that of Boris
		List<Response> responses = List.of(
				markRead(annaClient, ofBoris),
				markRead(annaClient, UUID.randomUUID()),
				markRead(annaClient, "not-a-uuid"),
				annaClient.postWithoutUrlEncoding("/api/notifications/%20/read", Map.of()),
				markRead(teacher, ofBoris));

		// then every response is 404 NOT_FOUND without errors
		for (Response response : responses) {
			assertNotFound(response);
		}
		// and the notification of "Борис Орлов" is still unread, as is that of "Anna Smith"
		assertNull(readAtOf(ofBoris));
		assertNull(readAtOf(ofAnna));
	}

	@Test
	@DisplayName("[notifications/R3-S3] Read all marks only the caller's unread notifications")
	void readAllMarksOnlyTheCallersUnreadNotifications() {
		// given teacher A, the student with two unread and one read notification of A's pair, another and a student with none
		UUID teacherA = createUser("TEACHER", "Maria Jones", "a@example.com", PASSWORD, true);
		UUID anna = teacherStudent(teacherA, "Anna Smith", "anna@example.com");
		UUID boris = teacherStudent(teacherA, "Борис Орлов", "boris@example.com");
		teacherStudent(teacherA, "Вера", "vera@example.com");
		Instant now = now();
		Instant readBefore = now.minus(Duration.ofDays(1));
		UUID one = unread(anna, teacherA, anna, now.minus(Duration.ofHours(1)));
		UUID two = unread(anna, teacherA, anna, now);
		UUID old = insertNotification(UUID.randomUUID(), anna, LESSON_OPENED, someParams(), teacherA, anna,
				now.minus(Duration.ofDays(2)), readBefore);
		UUID ofBoris = unread(boris, teacherA, boris, now);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient student = loggedInAs("anna@example.com");
		TestClient withNone = loggedInAs("vera@example.com");
		Instant firstMark = Instant.now(clock);

		// when teacher A calls read-all
		Response byTeacher = readAll(teacher);

		// then it is 204 and leaves the student's notifications unread
		assertNoContent(byTeacher);
		assertNull(readAtOf(one));
		assertNull(readAtOf(two));
		assertNull(readAtOf(ofBoris));

		// when a notification of the pair then arrives for teacher A, the student finds a count of 2 and calls
		// read-all, the clock advances and they call it again, and the student with none calls it
		UUID ofTeacher = unread(teacherA, teacherA, anna, now);
		Response countBefore = unreadCount(student);
		Response first = readAll(student);
		testClock().advance(Duration.ofHours(1));
		Response again = readAll(student);
		Response none = readAll(withNone);

		// then every response is 204 with an empty body and the student's count went from 2 to 0
		assertUnreadCount(countBefore, 2);
		assertNoContent(first);
		assertNoContent(again);
		assertNoContent(none);
		assertUnreadCount(unreadCount(student), 0);
		// and the two have the first clock value, the one read before keeps its own
		assertEquals(firstMark, readAtOf(one));
		assertEquals(firstMark, readAtOf(two));
		assertEquals(readBefore, readAtOf(old));
		// and the notifications of the other student and of teacher A are still unread
		assertNull(readAtOf(ofBoris));
		assertNull(readAtOf(ofTeacher));
	}

	@Test
	@DisplayName("[notifications/R3-S4] Read all does not wait for a notification being added")
	void readAllDoesNotWaitForANotificationBeingAdded() throws Exception {
		// given a logged-in student with one unread notification, and an uncommitted insert of a second one
		UUID teacher = createUser("TEACHER", "Maria Jones", "a@example.com", PASSWORD, true);
		UUID anna = teacherStudent(teacher, "Anna Smith", "anna@example.com");
		UUID first = unread(anna, teacher, anna, now());
		UUID second = UUID.randomUUID();
		TestClient student = loggedInAs("anna@example.com");
		Instant firstMark = Instant.now(clock);

		// the lock is closed before the executor, so a waiting call always ends
		try (ExecutorService executor = Executors.newSingleThreadExecutor();
				HeldLock adding = new HeldLock(dataSource, "select 1")) {
			adding.execute("""
					insert into notifications (id, recipient_id, type, params, teacher_id, student_id, created_at)
					values (?, ?, 'LESSON_OPENED', '{}', ?, ?, now())
					""", second, anna, teacher, anna);

			// when the student calls read-all while the transaction is open, which commits after the response
			Future<Response> response = executor.submit(() -> readAll(student));

			// then the response is 204 before the commit
			assertNoContent(response.get(20, TimeUnit.SECONDS));
			adding.commit();
		}
		// and the first notification is read, the second is unread and the count is 1
		assertEquals(firstMark, readAtOf(first));
		assertNull(readAtOf(second));
		assertUnreadCount(unreadCount(student), 1);
	}

	@Test
	@DisplayName("[notifications/R3-S5] Refused marking changes nothing")
	void refusedMarkingChangesNothing() {
		// given a student and a teacher with one unread notification each
		TestClient admin = loggedInAdmin();
		UUID teacher = createUser("TEACHER", "Maria Jones", "a@example.com", PASSWORD, true);
		UUID anna = createStudent("anna@example.com", PASSWORD);
		UUID ofAnna = unread(anna, null, null, now());
		UUID ofTeacher = unread(teacher, null, null, now());
		TestClient withoutToken = loggedInAs("anna@example.com").withoutCsrfHeader();
		TestClient anonymous = newClient();
		TestClient deactivated = loggedInAs("a@example.com");
		deactivateTeacher(admin, teacher).then().statusCode(204);

		// when both read endpoints are called without a token, without a session and by the deactivated teacher
		List<Response> noToken = List.of(markRead(withoutToken, ofAnna), readAll(withoutToken));
		List<Response> noSession = List.of(markRead(anonymous, ofAnna), readAll(anonymous));
		List<Response> gone = List.of(markRead(deactivated, ofTeacher), readAll(deactivated));

		// then they are refused with 403 CSRF_INVALID, 401 and 401, and both notifications are still unread
		for (Response response : noToken) {
			response.then().statusCode(403).body("code", equalTo("CSRF_INVALID"));
		}
		for (Response response : noSession) {
			response.then().statusCode(401).body("code", equalTo("UNAUTHENTICATED"));
		}
		for (Response response : gone) {
			response.then().statusCode(401).body("code", equalTo("UNAUTHENTICATED"));
		}
		assertNull(readAtOf(ofAnna));
		assertNull(readAtOf(ofTeacher));
		// and with a session and a token the student's mark is 204 and the notification is read
		assertNoContent(markRead(loggedInAs("anna@example.com"), ofAnna));
		assertNotNull(readAtOf(ofAnna));
		assertNull(readAtOf(ofTeacher));
	}

	private Instant now() {
		return Instant.now(clock).truncatedTo(ChronoUnit.MILLIS);
	}
}
