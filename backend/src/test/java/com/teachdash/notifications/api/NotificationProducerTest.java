package com.teachdash.notifications.api;

import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.function.Function;

import javax.sql.DataSource;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.IllegalTransactionStateException;

import io.restassured.response.Response;

import com.teachdash.answers.support.HeldLock;
import com.teachdash.media.support.LogCapture;
import com.teachdash.notifications.domain.NotificationPair;
import com.teachdash.notifications.domain.NotificationType;
import com.teachdash.notifications.domain.Notifications;
import com.teachdash.notifications.support.NotificationApiTest;
import com.teachdash.support.Parallel;
import com.teachdash.support.TestClient;

/** notifications R1: the producers. */
class NotificationProducerTest extends NotificationApiTest {

	@Autowired
	private Notifications notifications;

	@Autowired
	private DataSource dataSource;

	@AfterEach
	void dropTrigger() {
		jdbc.sql("drop trigger if exists refuse_one_notification on notifications").update();
		jdbc.sql("drop function if exists refuse_one_notification()").update();
	}

	@Test
	@DisplayName("[notifications/R1-S1] Opening one lesson notifies the student once")
	void openingOneLessonNotifiesTheStudentOnce() {
		// given the clock fixed, teacher "Maria Jones" with "English B1", its closed lesson "Greetings" and "Anna Smith"
		UUID maria = teacher("Maria Jones", "maria@example.com");
		UUID english = createCourse(maria, "English B1", "en", "en");
		UUID greetings = createLesson(maria, english, "Greetings", 1);
		UUID anna = teacherStudent(maria, "Anna Smith", "anna@example.com");
		assignCourse(english, anna);
		// and teacher "Ольга Петрова" with "Литература 9 класс", its closed lesson "Басни Крылова" and "Анна Иванова"
		UUID olga = teacher("Ольга Петрова", "olga@example.com");
		UUID literature = createCourse(olga, "Литература 9 класс", "ru", null);
		UUID fables = createLesson(olga, literature, "Басни Крылова", 1);
		UUID annaIvanova = teacherStudent(olga, "Анна Иванова", "ivanova@example.com");
		assignCourse(literature, annaIvanova);
		TestClient first = loggedInAs("maria@example.com");
		TestClient second = loggedInAs("olga@example.com");
		Instant now = Instant.now(clock);

		// when each teacher opens their lesson for their student, and then opens it a second time
		List<Response> responses = List.of(
				open(first, english, anna, greetings),
				open(second, literature, annaIvanova, fables),
				open(first, english, anna, greetings),
				open(second, literature, annaIvanova, fables));

		// then all responses are 204
		assertStatuses(204, responses);
		// and exactly two notifications are stored, one per student, with the exact values
		List<NotificationRow> rows = readNotifications();
		assertEquals(2, rows.size());
		assertEquals(Set.of(
				new Stored(anna, LESSON_OPENED,
						lessonOpenedParams(greetings, english, "Greetings", "Maria Jones"), maria, anna, now, null),
				new Stored(annaIvanova, LESSON_OPENED,
						lessonOpenedParams(fables, literature, "Басни Крылова", "Ольга Петрова"), olga,
						annaIvanova, now, null)),
				storedOf(rows));
	}

	@Test
	@DisplayName("[notifications/R1-S2] A lesson closed and opened again notifies again")
	void aLessonClosedAndOpenedAgainNotifiesAgain() {
		// given a student for whom teacher A opened a lesson
		UUID teacherA = teacher("Maria Jones", "a@example.com");
		UUID course = createCourse(teacherA, "English B1", "en", "en");
		UUID lesson = createLesson(teacherA, course, "Greetings", 1);
		UUID anna = teacherStudent(teacherA, "Anna Smith", "anna@example.com");
		assignCourse(course, anna);
		TestClient teacher = loggedInAs("a@example.com");
		open(teacher, course, anna, lesson).then().statusCode(204);
		// with the one notification of that open, already read
		jdbc.sql("update notifications set read_at = created_at").update();
		List<NotificationRow> before = readNotifications();
		testClock().advance(Duration.ofHours(1));
		Instant later = Instant.now(clock);

		// when teacher A closes the lesson and opens it again
		var close = close(teacher, course, anna, lesson);
		var reopen = open(teacher, course, anna, lesson);

		// then the student has two notifications with equal params, and the first one is unchanged
		assertStatuses(204, List.of(close, reopen));
		assertEquals(1, before.size(), "the first open gave one notification");
		List<NotificationRow> after = readNotificationsOf(anna);
		assertEquals(2, after.size());
		assertEquals(2, countNotifications());
		assertEquals(before.get(0), after.get(0));
		NotificationRow again = after.get(1);
		assertNotEquals(before.get(0).id(), again.id());
		assertEquals(before.get(0).params(), again.params());
		assertEquals(new Stored(anna, LESSON_OPENED,
				lessonOpenedParams(lesson, course, "Greetings", "Maria Jones"), teacherA, anna, later, null),
				again.stored());
	}

	@Test
	@DisplayName("[notifications/R1-S3] Opening all lessons gives one notification with the count")
	void openingAllLessonsGivesOneNotificationWithTheCount() {
		// given teacher "Ольга Петрова" with "Русский язык" of three lessons, one already open for "Анна Иванова"
		UUID olga = teacher("Ольга Петрова", "olga@example.com");
		UUID russian = createCourse(olga, "Русский язык", "ru", null);
		UUID first = createLesson(olga, russian, "Алфавит", 1);
		createLesson(olga, russian, "Падежи", 2);
		createLesson(olga, russian, "Глаголы", 3);
		// and "English B1" of one closed lesson and "Empty course" without lessons, the student assigned to all three
		UUID english = createCourse(olga, "English B1", "en", "en");
		createLesson(olga, english, "Greetings", 1);
		UUID empty = createCourse(olga, "Empty course", "en", null);
		UUID anna = teacherStudent(olga, "Анна Иванова", "anna@example.com");
		UUID other = teacherStudent(olga, "Борис Орлов", "boris@example.com");
		for (UUID course : List.of(russian, english, empty)) {
			assignCourse(course, anna);
			assignCourse(course, other);
		}
		createAccess(russian, anna, first);
		TestClient teacher = loggedInAs("olga@example.com");
		Instant now = Instant.now(clock);

		// when the teacher opens all lessons for the student in each course, and then does the same three calls again
		List<Response> responses = new ArrayList<>();
		for (int run = 0; run < 2; run++) {
			for (UUID course : List.of(russian, english, empty)) {
				responses.add(openAllLessons(teacher, course, anna));
			}
		}

		// then all six responses are 204
		assertEquals(6, responses.size());
		assertStatuses(204, responses);
		// and exactly two notifications are stored, with the counts of the newly opened lessons and none for the empty course
		List<NotificationRow> rows = readNotifications();
		assertEquals(2, rows.size());
		assertEquals(Set.of(
				new Stored(anna, LESSONS_OPENED,
						lessonsOpenedParams(russian, "Русский язык", 2, "Ольга Петрова"), olga, anna, now, null),
				new Stored(anna, LESSONS_OPENED,
						lessonsOpenedParams(english, "English B1", 1, "Ольга Петрова"), olga, anna, now, null)),
				storedOf(rows));
	}

	@Test
	@DisplayName("[notifications/R1-S4] Opening a lesson for all students notifies the newly opened ones")
	void openingALessonForAllStudentsNotifiesTheNewlyOpenedOnes() {
		// given teacher "Maria Jones" with three students assigned to "English B1" and "Tom Gray" not assigned to it
		UUID maria = teacher("Maria Jones", "maria@example.com");
		UUID english = createCourse(maria, "English B1", "en", "en");
		UUID greetings = createLesson(maria, english, "Greetings", 1);
		createLesson(maria, english, "Food", 2);
		UUID anna = teacherStudent(maria, "Anna Smith", "anna@example.com");
		UUID boris = teacherStudent(maria, "Борис Орлов", "boris@example.com");
		UUID kate = teacherStudent(maria, "Kate Brown", "kate@example.com");
		teacherStudent(maria, "Tom Gray", "tom@example.com");
		assignCourse(english, anna);
		assignCourse(english, boris);
		assignCourse(english, kate);
		// and "Greetings" open only for "Kate Brown"
		createAccess(english, kate, greetings);
		TestClient teacher = loggedInAs("maria@example.com");
		Instant now = Instant.now(clock);

		// when the teacher opens "Greetings" for all students, and then once more
		List<Response> responses = List.of(
				openLessonForAll(teacher, english, greetings),
				openLessonForAll(teacher, english, greetings));

		// then both responses are 204
		assertStatuses(204, responses);
		// and exactly two notifications are stored, for "Anna Smith" and "Борис Орлов" only
		List<NotificationRow> rows = readNotifications();
		assertEquals(2, rows.size());
		assertEquals(Set.of(
				new Stored(anna, LESSON_OPENED,
						lessonOpenedParams(greetings, english, "Greetings", "Maria Jones"), maria, anna, now, null),
				new Stored(boris, LESSON_OPENED,
						lessonOpenedParams(greetings, english, "Greetings", "Maria Jones"), maria, boris, now, null)),
				storedOf(rows));
	}

	@Test
	@DisplayName("[notifications/R1-S5] A refused open notifies nobody")
	void aRefusedOpenNotifiesNobody() {
		// given teacher A with a course, a closed lesson, an assigned student, an unassigned one and a second course
		UUID teacherA = teacher("Maria Jones", "a@example.com");
		UUID course = createCourse(teacherA, "English B1", "en", "en");
		UUID lesson = createLesson(teacherA, course, "Greetings", 1);
		UUID second = createCourse(teacherA, "Maths", "en", null);
		UUID secondLesson = createLesson(teacherA, second, "Algebra", 1);
		UUID anna = teacherStudent(teacherA, "Anna Smith", "anna@example.com");
		UUID unassigned = teacherStudent(teacherA, "Вера", "vera@example.com");
		assignCourse(course, anna);
		assignCourse(second, anna);
		// and teacher B with a course, a lesson and an assigned student
		UUID teacherB = teacher("Ольга Петрова", "b@example.com");
		UUID courseB = createCourse(teacherB, "Грамматика", "ru", null);
		UUID lessonB = createLesson(teacherB, courseB, "Глагол", 1);
		UUID boris = teacherStudent(teacherB, "Борис Орлов", "boris@example.com");
		assignCourse(courseB, boris);
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A makes the seven refused calls
		List<Response> refused = List.of(
				open(teacher, courseB, boris, lessonB),
				open(teacher, course, unassigned, lesson),
				open(teacher, course, anna, secondLesson),
				openAllLessons(teacher, courseB, boris),
				openAllLessons(teacher, course, unassigned),
				openLessonForAll(teacher, courseB, lessonB),
				openLessonForAll(teacher, course, secondLesson));
		long notificationsAfterRefusals = countNotifications();
		long accessAfterRefusals = countAccess();

		// then every response is 404 NOT_FOUND, and no notification and no access is stored
		for (Response response : refused) {
			assertNotFound(response);
		}
		assertEquals(0, notificationsAfterRefusals);
		assertEquals(0, accessAfterRefusals);

		// when teacher A then opens the closed lesson for the assigned student
		var allowed = open(teacher, course, anna, lesson);

		// then the response is 204 and exactly one notification is stored in total, for that student
		allowed.then().statusCode(204);
		assertEquals(List.of(anna), readNotifications().stream().map(NotificationRow::recipientId).toList());
	}

	@Test
	@DisplayName("[notifications/R1-S6] A failed notification undoes the open")
	void aFailedNotificationUndoesTheOpen() {
		// given teacher "Ольга Петрова" with the closed lesson "Басни Крылова" and two assigned students
		UUID olga = teacher("Ольга Петрова", "olga@example.com");
		UUID literature = createCourse(olga, "Литература 9 класс", "ru", null);
		UUID fables = createLesson(olga, literature, "Басни Крылова", 1);
		UUID lower = createUser(UUID.fromString("10000000-0000-0000-0000-000000000001"), "STUDENT",
				"Анна Иванова", "anna@example.com", null, true, "ru");
		UUID higher = createUser(UUID.fromString("f0000000-0000-0000-0000-000000000002"), "STUDENT",
				"Борис Орлов", "boris@example.com", null, true, "ru");
		for (UUID student : List.of(lower, higher)) {
			assignStudent(olga, student);
			assignCourse(literature, student);
		}
		// and a database trigger that fails the insert into notifications for the student with the higher id only
		refuseNotificationsOf(higher);
		TestClient teacher = loggedInAs("olga@example.com");

		List<Response> responses;
		String logged;
		try (LogCapture log = new LogCapture()) {
			// when the teacher opens the lesson for that student, then for all students, then all lessons for that student
			responses = List.of(
					open(teacher, literature, higher, fables),
					openLessonForAll(teacher, literature, fables),
					openAllLessons(teacher, literature, higher));
			logged = log.text();
		}

		// then all three responses are 500
		assertStatuses(500, responses);
		// and the lesson is closed for both students and no notification is stored
		assertEquals(0, countAccess());
		assertEquals(0, countNotifications());
		// and neither a response body nor the log contains the titles or the teacher's name
		assertTrue(logged.contains("this notification is refused"), "the failure is in the captured log");
		for (String secret : List.of("Басни Крылова", "Литература 9 класс", "Ольга Петрова")) {
			for (Response response : responses) {
				assertFalse(response.asString().contains(secret), response.asString());
			}
			assertFalse(logged.contains(secret), "the log holds " + secret);
		}
		// and calling the internal add operation outside a transaction fails and stores nothing
		assertThrows(IllegalTransactionStateException.class,
				() -> notifications.add(lower, NotificationType.LESSON_OPENED,
						Map.of("lessonId", fables.toString()), new NotificationPair(olga, lower)));
		assertEquals(0, countNotifications());
	}

	@Test
	@DisplayName("[notifications/R1-S7] A notification keeps the names of the moment of the open")
	void aNotificationKeepsTheNamesOfTheMomentOfTheOpen() {
		// given teacher A with a course and a lesson whose titles are 200 characters each
		UUID teacherA = teacher("Maria Jones", "a@example.com");
		String courseTitle = "C".repeat(200);
		String lessonTitle = "Ж".repeat(200);
		UUID course = createCourse(teacherA, courseTitle, "en", "en");
		UUID lesson = createLesson(teacherA, course, lessonTitle, 1);
		UUID anna = teacherStudent(teacherA, "Anna Smith", "anna@example.com");
		UUID boris = teacherStudent(teacherA, "Борис Орлов", "boris@example.com");
		assignCourse(course, anna);
		assignCourse(course, boris);
		TestClient teacher = loggedInAs("a@example.com");
		Instant now = Instant.now(clock);
		// opened one lesson at a time for one student and with all lessons for another
		open(teacher, course, anna, lesson).then().statusCode(204);
		openAllLessons(teacher, course, boris).then().statusCode(204);
		jdbc.sql("update notifications set read_at = created_at where recipient_id = :id").param("id", anna).update();
		List<NotificationRow> before = readNotifications();
		testClock().advance(Duration.ofHours(1));

		// when the lesson, the course and the teacher are renamed, and then the lesson is deleted
		var renameLesson = teacher.patch("/api/teacher/courses/" + course + "/lessons/" + lesson,
				Map.of("title", "New lesson title"));
		var renameCourse = teacher.patch("/api/teacher/courses/" + course, Map.of("title", "New course title"));
		var renameTeacher = teacher.patch("/api/me",
				Map.of("name", "New Name", "timeZone", "UTC", "nativeLanguage", "en"));
		var delete = teacher.delete("/api/teacher/courses/" + course + "/lessons/" + lesson);

		// then every response succeeds
		renameLesson.then().statusCode(200);
		renameCourse.then().statusCode(200);
		renameTeacher.then().statusCode(200);
		delete.then().statusCode(204);
		// and both notifications were stored with the full titles and the old name, and are unchanged
		assertEquals(2, before.size());
		assertEquals(Set.of(
				new Stored(anna, LESSON_OPENED, lessonOpenedParams(lesson, course, lessonTitle, "Maria Jones"),
						teacherA, anna, now, now),
				new Stored(boris, LESSONS_OPENED, lessonsOpenedParams(course, courseTitle, 1, "Maria Jones"),
						teacherA, boris, now, null)),
				storedOf(before));
		assertEquals(before, readNotifications());
	}

	@Test
	@DisplayName("[notifications/R1-S8] Two parallel opens of one lesson notify once")
	void twoParallelOpensOfOneLessonNotifyOnce() throws Exception {
		// given teacher A with a closed lesson and an assigned student
		UUID teacherA = teacher("Maria Jones", "a@example.com");
		UUID course = createCourse(teacherA, "English B1", "en", "en");
		UUID lesson = createLesson(teacherA, course, "Greetings", 1);
		UUID anna = teacherStudent(teacherA, "Anna Smith", "anna@example.com");
		assignCourse(course, anna);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient first = teacher.snapshot();
		TestClient second = teacher.snapshot();
		Instant now = Instant.now(clock);

		// when two calls that open the lesson for the student run at the same moment
		List<Response> responses = Parallel.run(List.of(
				() -> open(first, course, anna, lesson),
				() -> open(second, course, anna, lesson)));

		// then both responses are 204, the lesson is open once and exactly one notification is stored
		assertStatuses(204, responses);
		assertEquals(List.of(new AccessRow(course, anna, lesson, now)), readAccess());
		assertEquals(List.of(new Stored(anna, LESSON_OPENED,
				lessonOpenedParams(lesson, course, "Greetings", "Maria Jones"), teacherA, anna, now, null)),
				readNotifications().stream().map(NotificationRow::stored).toList());
	}

	/** The data of one run of R1-S9: each run has its own teacher. */
	private record Run(
			UUID teacher,
			UUID course,
			UUID lesson,
			UUID anna,
			UUID boris,
			TestClient client) {
	}

	/** One of the three open calls. */
	private record OpenCall(
			String name,
			Function<Run, Response> call) {
	}

	@Test
	@DisplayName("[notifications/R1-S9] An open waiting behind a removal or a deactivation notifies nobody removed")
	void anOpenWaitingBehindARemovalOrADeactivationNotifiesNobodyRemoved() throws Exception {
		// given the three calls, each to run on fresh data
		List<OpenCall> calls = List.of(
				new OpenCall("one lesson", run -> open(run.client(), run.course(), run.anna(), run.lesson())),
				new OpenCall("all lessons", run -> openAllLessons(run.client(), run.course(), run.anna())),
				new OpenCall("for all students", run -> openLessonForAll(run.client(), run.course(), run.lesson())));

		// when each call waits behind a transaction that holds teacher A's row and removes "Anna Smith"
		List<Run> removalRuns = new ArrayList<>();
		List<Response> behindRemoval = new ArrayList<>();
		for (int i = 0; i < calls.size(); i++) {
			Run run = freshRun("removal" + i);
			removalRuns.add(run);
			behindRemoval.add(behind(run, calls.get(i), lock -> lock.execute(
					"delete from teacher_students where teacher_id = ? and student_id = ?",
					run.teacher(), run.anna())));
		}
		// and, in a second run of each call, behind one that holds it and deactivates teacher A
		List<Run> deactivationRuns = new ArrayList<>();
		List<Response> behindDeactivation = new ArrayList<>();
		for (int i = 0; i < calls.size(); i++) {
			Run run = freshRun("deactivation" + i);
			deactivationRuns.add(run);
			behindDeactivation.add(behind(run, calls.get(i), lock -> lock.execute(
					"update users set active = false, session_version = session_version + 1 where id = ?",
					run.teacher())));
		}

		// then behind the removal the responses are 404, 404 and 204
		assertNotFound(behindRemoval.get(0));
		assertNotFound(behindRemoval.get(1));
		behindRemoval.get(2).then().statusCode(204);
		// and "Anna Smith" has no notification and no access, and only the open-for-all call gives "Борис Орлов" one
		for (Run run : removalRuns) {
			assertEquals(List.of(), readNotificationsOf(run.anna()));
			assertFalse(readAccess().stream().anyMatch(row -> row.studentId().equals(run.anna())));
		}
		assertEquals(List.of(), readNotificationsOf(removalRuns.get(0).boris()));
		assertEquals(List.of(), readNotificationsOf(removalRuns.get(1).boris()));
		Run forAll = removalRuns.get(2);
		assertEquals(List.of(LESSON_OPENED),
				readNotificationsOf(forAll.boris()).stream().map(NotificationRow::type).toList());
		assertEquals(lessonOpenedParams(forAll.lesson(), forAll.course(), "Greetings", "Maria Jones"),
				readNotificationsOf(forAll.boris()).get(0).params());
		// and behind the deactivation all three responses are 401, and nothing is stored or opened
		for (Response response : behindDeactivation) {
			response.then().statusCode(401).body("code", equalTo("UNAUTHENTICATED"));
		}
		for (Run run : deactivationRuns) {
			assertFalse(readAccess().stream().anyMatch(row -> row.courseId().equals(run.course())));
			assertEquals(List.of(), readNotificationsOf(run.anna()));
			assertEquals(List.of(), readNotificationsOf(run.boris()));
		}
		assertEquals(1, countNotifications());
	}

	private interface HeldWrite {

		void run(HeldLock lock) throws Exception;
	}

	/** Sends the call while the test holds the teacher's row, proves that it waits, then writes and commits. */
	private Response behind(Run run, OpenCall call, HeldWrite write) throws Exception {
		ExecutorService executor = Executors.newSingleThreadExecutor();
		try (HeldLock lock = new HeldLock(dataSource, "select id from users where id = ? for update", run.teacher())) {
			write.run(lock);
			Future<Response> response = executor.submit(() -> call.call().apply(run));
			lock.awaitNewWaiter(jdbc, new HashSet<>(), call.name(), response);
			lock.commit();
			return response.get(30, TimeUnit.SECONDS);
		}
		finally {
			executor.shutdownNow();
		}
	}

	private Run freshRun(String name) {
		UUID teacher = teacher("Maria Jones", name + "@example.com");
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		UUID anna = teacherStudent(teacher, "Anna Smith", "anna." + name + "@example.com");
		UUID boris = teacherStudent(teacher, "Борис Орлов", "boris." + name + "@example.com");
		assignCourse(course, anna);
		assignCourse(course, boris);
		return new Run(teacher, course, lesson, anna, boris, loggedInAs(name + "@example.com"));
	}

	private UUID teacher(String name, String email) {
		return createUser("TEACHER", name, email, PASSWORD, true);
	}

	private void refuseNotificationsOf(UUID recipient) {
		jdbc.sql("""
				create function refuse_one_notification() returns trigger as $$
				begin
					if new.recipient_id = '%s'::uuid then
						raise exception 'this notification is refused';
					end if;
					return new;
				end $$ language plpgsql
				""".formatted(recipient)).update();
		jdbc.sql("""
				create trigger refuse_one_notification before insert on notifications
				for each row execute function refuse_one_notification()
				""").update();
	}

	private static Set<Stored> storedOf(List<NotificationRow> rows) {
		return Set.copyOf(rows.stream().map(NotificationRow::stored).toList());
	}

	private static void assertStatuses(int status, List<Response> responses) {
		assertEquals(Collections.nCopies(responses.size(), status),
				responses.stream().map(Response::statusCode).toList());
	}
}
