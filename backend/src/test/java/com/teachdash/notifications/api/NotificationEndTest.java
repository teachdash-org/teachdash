package com.teachdash.notifications.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import javax.sql.DataSource;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import io.restassured.response.Response;

import com.teachdash.answers.support.HeldLock;
import com.teachdash.notifications.support.NotificationApiTest;
import com.teachdash.support.TestClient;

/** notifications R3: the end of an assignment and the races with it. */
class NotificationEndTest extends NotificationApiTest {

	@Autowired
	private DataSource dataSource;

	@AfterEach
	void dropVoidingTrigger() {
		jdbc.sql("drop trigger if exists fail_voiding_of_notified_student on one_time_tokens").update();
		jdbc.sql("drop function if exists fail_voiding_of_notified_student()").update();
	}

	@Test
	@DisplayName("[notifications/R3-S6] Removing a student deletes the pair's notifications")
	void removingAStudentDeletesThePairsNotifications() {
		// given teacher A with two students; notifications of the pair A and "Anna Smith", of A and "Борис Орлов"
		// and one for "Anna Smith" without a pair; beside them one of another teacher's pair
		UUID teacherA = teacherWith("a@example.com");
		UUID anna = teacherStudent(teacherA, "Anna Smith", "anna@example.com");
		UUID boris = teacherStudent(teacherA, "Борис Орлов", "boris@example.com");
		UUID teacherB = teacherWith("b@example.com");
		UUID kate = teacherStudent(teacherB, "Kate Brown", "kate@example.com");
		Instant now = now();
		unread(anna, teacherA, anna, now);
		insertNotification(UUID.randomUUID(), anna, LESSON_OPENED, someParams(), teacherA, anna, now, now);
		unread(teacherA, teacherA, anna, now);
		UUID ofBoris = unread(boris, teacherA, boris, now);
		UUID withoutPair = unread(anna, null, null, now);
		UUID ofKate = unread(kate, teacherB, kate, now);
		String joinLink = createJoinLink(teacherA);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient annaClient = loggedInAs("anna@example.com");
		TestClient borisClient = loggedInAs("boris@example.com");

		// when teacher A removes "Anna Smith", and she then joins teacher A again through the join link
		Response removal = removeStudent(teacher, anna);
		Set<UUID> afterRemoval = storedIds();
		Response join = annaClient.post("/api/join-links/join", Map.of("token", joinLink));

		// then the removal is 204 and the three notifications of her pair are gone, also after the join
		removal.then().statusCode(204);
		join.then().statusCode(200);
		assertEquals(Set.of(ofBoris, withoutPair, ofKate), afterRemoval);
		assertEquals(Set.of(ofBoris, withoutPair, ofKate), storedIds());
		// and the list of "Anna Smith" holds exactly the one without a pair, that of "Борис Орлов" exactly his one
		assertInbox(listNotifications(annaClient), withoutPair);
		assertInbox(listNotifications(borisClient), ofBoris);
	}

	@Test
	@DisplayName("[notifications/R3-S7] Deactivating a teacher deletes the notifications of all their pairs")
	void deactivatingATeacherDeletesTheNotificationsOfAllTheirPairs() {
		// given teacher A with two students, notifications of both pairs and one without a pair, and teacher B's
		TestClient admin = loggedInAdmin();
		UUID teacherA = teacherWith("a@example.com");
		UUID anna = teacherStudent(teacherA, "Anna Smith", "anna@example.com");
		UUID boris = teacherStudent(teacherA, "Борис Орлов", "boris@example.com");
		UUID teacherB = teacherWith("b@example.com");
		UUID kate = teacherStudent(teacherB, "Kate Brown", "kate@example.com");
		Instant now = now();
		unread(anna, teacherA, anna, now);
		insertNotification(UUID.randomUUID(), boris, LESSON_OPENED, someParams(), teacherA, boris, now, now);
		unread(teacherA, teacherA, boris, now);
		UUID withoutPair = unread(anna, null, null, now);
		UUID ofKate = unread(kate, teacherB, kate, now);
		TestClient annaClient = loggedInAs("anna@example.com");
		TestClient kateClient = loggedInAs("kate@example.com");

		// when an admin deactivates teacher A and then reactivates teacher A
		Response deactivation = deactivateTeacher(admin, teacherA);
		Set<UUID> afterDeactivation = storedIds();
		Response reactivation = admin.post("/api/admin/teachers/" + teacherA + "/reactivate");

		// then every notification with teacher A's pair is gone, also after the reactivation
		deactivation.then().statusCode(204);
		reactivation.then().statusCode(204);
		assertEquals(Set.of(withoutPair, ofKate), afterDeactivation);
		assertEquals(Set.of(withoutPair, ofKate), storedIds());
		// and the two students list exactly their surviving one
		assertInbox(listNotifications(annaClient), withoutPair);
		assertInbox(listNotifications(kateClient), ofKate);
	}

	@Test
	@DisplayName("[notifications/R3-S8] A failed removal keeps the notifications")
	void aFailedRemovalKeepsTheNotifications() {
		// given a student without a password of teacher A, with an unused set-password link and two notifications,
		// and a trigger that fails the update voiding this student's links
		UUID teacherA = teacherWith("a@example.com");
		UUID anna = createUser("STUDENT", "Anna Smith", "anna@example.com", null, true);
		assignStudent(teacherA, anna);
		createToken(anna, "SET_PASSWORD", false, teacherA);
		Instant now = now();
		UUID older = unread(anna, teacherA, anna, now.minus(Duration.ofHours(1)));
		UUID newer = unread(anna, teacherA, anna, now);
		List<NotificationRow> before = readNotifications();
		TestClient teacher = loggedInAs("a@example.com");
		TestClient student = loggedInAs("anna@example.com");
		failVoidingOfLinksOf(anna);

		// when teacher A removes the student
		Response removal = removeStudent(teacher, anna);

		// then the response is 500, the student is still assigned and both notifications are unchanged
		removal.then().statusCode(500);
		assertEquals(1L, jdbc.sql("select count(*) from teacher_students where teacher_id = :t and student_id = :s")
				.param("t", teacherA)
				.param("s", anna)
				.query(Long.class)
				.single());
		assertEquals(before, readNotifications());
		// and a deactivation of teacher A that fails at the same voiding is 500 too and changes nothing
		deactivateTeacher(loggedInAdmin(), teacherA).then().statusCode(500);
		assertTrue(jdbc.sql("select active from users where id = :t")
				.param("t", teacherA)
				.query(Boolean.class)
				.single());
		assertEquals(1L, jdbc.sql("select count(*) from teacher_students where teacher_id = :t and student_id = :s")
				.param("t", teacherA)
				.param("s", anna)
				.query(Long.class)
				.single());
		assertEquals(before, readNotifications());
		// and the student lists exactly the two
		assertInbox(listNotifications(student), newer, older);
	}

	/** The data of one run of R3-S9: its own teacher, student and fixed ids. */
	private record Pair(
			UUID teacher,
			UUID student,
			UUID lowest,
			List<UUID> others) {
	}

	@Test
	@DisplayName("[notifications/R3-S9] Marking in parallel with a removal or a deactivation")
	void markingInParallelWithARemovalOrADeactivation() throws Exception {
		// given a student of teacher A with several notifications of the pair, the lowest id the oldest and written last
		TestClient admin = loggedInAdmin();
		Pair removed = seedPair("removal", 1);
		Pair deactivated = seedPair("deactivation", 2);
		Pair marked = seedPair("mark", 3);
		TestClient removingTeacher = loggedInAs("removal@example.com");
		TestClient removalStudent = loggedInAs("student.removal@example.com");
		TestClient deactivationStudent = loggedInAs("student.deactivation@example.com");
		TestClient markingStudent = loggedInAs("student.mark@example.com");

		// when the lowest row is held, the student calls read-all and then the teacher removes the student
		// then no other notification of the pair is locked while they wait, both are 204 and none is left
		readAllAndEndBehindTheLowest(removed, removalStudent,
				() -> removeStudent(removingTeacher, removed.student()), "the removal");
		// and on fresh data the same with an admin who deactivates the teacher
		readAllAndEndBehindTheLowest(deactivated, deactivationStudent,
				() -> deactivateTeacher(admin, deactivated.teacher()), "the deactivation");

		// and when the student marks one read while an uncommitted removal of the student has deleted it
		// the lock is closed before the executor, so a waiting call always ends
		try (ExecutorService executor = Executors.newSingleThreadExecutor();
				HeldLock removal = new HeldLock(dataSource, "select id from users where id = ? for update",
						marked.teacher())) {
			removal.execute("delete from teacher_students where teacher_id = ? and student_id = ?",
					marked.teacher(), marked.student());
			Future<Response> mark = executor.submit(() -> markRead(markingStudent, marked.lowest()));
			removal.awaitNewWaiter(jdbc, new HashSet<>(), "mark-read", mark);
			removal.commit();

			// then the call waited and, after the commit, is 404 NOT_FOUND
			assertNotFound(mark.get(30, TimeUnit.SECONDS));
		}
	}

	private void readAllAndEndBehindTheLowest(Pair pair, TestClient student, Callable<Response> end, String name)
			throws Exception {
		Set<Integer> waiting = new HashSet<>();
		Future<Response> readAll;
		Future<Response> ending;
		// the lock is closed before the executor, so a waiting call always ends
		try (ExecutorService executor = Executors.newFixedThreadPool(2);
				HeldLock lowest = new HeldLock(dataSource, "select id from notifications where id = ? for update",
						pair.lowest())) {
			readAll = executor.submit(() -> readAll(student));
			lowest.awaitNewWaiter(jdbc, waiting, "read-all", readAll);
			ending = executor.submit(end);
			lowest.awaitNewWaiter(jdbc, waiting, name, ending);

			// every other row of the pair can be locked by a third connection
			List<UUID> free = jdbc.sql("""
					select id from notifications
					where teacher_id = :teacher and student_id = :student and id <> :lowest
					for update skip locked
					""")
					.param("teacher", pair.teacher())
					.param("student", pair.student())
					.param("lowest", pair.lowest())
					.query(UUID.class)
					.list();
			assertEquals(Set.copyOf(pair.others()), Set.copyOf(free), "locked while " + name + " waits");
			lowest.release();

			assertNoContent(readAll.get(30, TimeUnit.SECONDS));
			assertNoContent(ending.get(30, TimeUnit.SECONDS));
		}
		assertEquals(0L, jdbc.sql("select count(*) from notifications where teacher_id = :teacher")
				.param("teacher", pair.teacher())
				.query(Long.class)
				.single());
	}

	/**
	 * Unread and read rows of the student and one of the teacher, all of the pair, and last the unread row with the
	 * lowest id and the oldest time, so that neither a heap scan nor the list index reaches it first.
	 */
	private Pair seedPair(String name, int run) {
		UUID teacher = teacherWith(name + "@example.com");
		UUID student = teacherStudent(teacher, "Anna Smith", "student." + name + "@example.com");
		Instant now = now();
		List<UUID> others = List.of(
				row("f0000000", run, student, teacher, student, now.minus(Duration.ofMinutes(1)), null),
				row("30000000", run, student, teacher, student, now.minus(Duration.ofMinutes(2)), null),
				row("80000000", run, student, teacher, student, now.minus(Duration.ofMinutes(3)), null),
				row("20000000", run, student, teacher, student, now.minus(Duration.ofMinutes(4)), now),
				row("50000000", run, teacher, teacher, student, now.minus(Duration.ofMinutes(5)), null));
		UUID lowest = row("10000000", run, student, teacher, student, now.minus(Duration.ofHours(1)), null);
		return new Pair(teacher, student, lowest, others);
	}

	private UUID row(String prefix, int run, UUID recipient, UUID teacher, UUID student, Instant createdAt,
			Instant readAt) {
		return insertNotification(UUID.fromString(prefix + "-0000-0000-0000-00000000000" + run), recipient,
				LESSON_OPENED, someParams(), teacher, student, createdAt, readAt);
	}

	private UUID teacherWith(String email) {
		return createUser("TEACHER", "Maria Jones", email, PASSWORD, true);
	}

	private Instant now() {
		return Instant.now(clock).truncatedTo(ChronoUnit.MILLIS);
	}

	/** Fails the update of this student's links, which is the voiding in the removal. */
	private void failVoidingOfLinksOf(UUID student) {
		jdbc.sql("""
				create function fail_voiding_of_notified_student() returns trigger as $$
				begin
					if old.user_id = '%s'::uuid then
						raise exception 'the voiding of the links of this student fails';
					end if;
					return new;
				end $$ language plpgsql
				""".formatted(student)).update();
		jdbc.sql("""
				create trigger fail_voiding_of_notified_student before update on one_time_tokens
				for each row execute function fail_voiding_of_notified_student()
				""").update();
	}
}
