package com.teachdash.notifications.support;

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

import org.junit.jupiter.api.AfterEach;
import org.springframework.beans.factory.annotation.Autowired;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

import com.teachdash.answers.support.HeldLock;
import com.teachdash.homework.support.HomeworkReviewApiTest;
import com.teachdash.notifications.support.NotificationApiTest.NotificationRow;
import com.teachdash.support.TestClient;

/**
 * Base of the tests of the homework and answer notifications: the homework setup of the review tests, the notification
 * rows read by direct SQL, a failing insert and a call that waits behind the teacher's row. The types are strings, so
 * the tests compile without them.
 */
public abstract class HomeworkNotificationApiTest extends HomeworkReviewApiTest {

	protected static final String HOMEWORK_SENT = "HOMEWORK_SENT";

	protected static final String HOMEWORK_ASSIGNED = "HOMEWORK_ASSIGNED";

	protected static final String HOMEWORK_RETURNED = "HOMEWORK_RETURNED";

	protected static final String HOMEWORK_COMPLETED = "HOMEWORK_COMPLETED";

	protected static final String ANSWER_CHECKED = "ANSWER_CHECKED";

	protected static final String ANSWER_COMMENTED = "ANSWER_COMMENTED";

	@Autowired
	private DataSource dataSource;

	@AfterEach
	void dropNotificationTrigger() {
		jdbc.sql("drop trigger if exists refuse_one_notification on notifications").update();
		jdbc.sql("drop function if exists refuse_one_notification()").update();
	}

	/** Every stored notification, oldest first. */
	protected List<NotificationRow> readNotifications() {
		return NotificationApiTest.readNotifications(jdbc);
	}

	protected List<NotificationRow> readNotificationsOf(UUID recipientId) {
		return readNotifications().stream().filter(row -> row.recipientId().equals(recipientId)).toList();
	}

	protected long countNotifications() {
		return countRows("notifications");
	}

	/** A JSON object from name, value pairs; a UUID becomes a string and a null stays a JSON null. */
	protected static JsonNode json(Object... namesAndValues) {
		return NotificationApiTest.json(namesAndValues);
	}

	protected static Response listNotifications(TestClient client) {
		return NotificationApiTest.listNotifications(client);
	}

	/** 200 with exactly these items, in this order, and a total of their number. */
	protected static void assertInbox(Response response, UUID... ids) {
		NotificationApiTest.assertInbox(response, ids);
	}

	/** Makes the database fail every insert of a notification for this recipient; dropped after the test. */
	protected void refuseNotificationsOf(UUID recipient) {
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

	/** A write made by the transaction that holds the teacher's row. */
	protected interface HeldWrite {

		void run(HeldLock lock) throws Exception;
	}

	/** Removes the student from the teacher, which ends the assignments by cascade. */
	protected static HeldWrite removal(UUID teacher, UUID student) {
		return lock -> lock.execute("delete from teacher_students where teacher_id = ? and student_id = ?", teacher,
				student);
	}

	/** Deactivates the teacher and ends the assignments of the teacher's students. */
	protected static HeldWrite deactivation(UUID teacher) {
		return lock -> {
			lock.execute("update users set active = false, session_version = session_version + 1 where id = ?",
					teacher);
			lock.execute("delete from teacher_students where teacher_id = ?", teacher);
		};
	}

	/**
	 * What a call did behind the held teacher row: its response, why it was not seen waiting (null when it was seen) and
	 * whether the student's assignment row was free at that moment.
	 */
	protected record Behind(
			Response response,
			String notSeenWaiting,
			boolean assignmentFree) {
	}

	/**
	 * Holds the teacher's row, sends the call, waits until the database shows it waiting for this transaction, then writes
	 * and commits. A call that waits while it holds the assignment row is not written against: the write would deadlock
	 * with it, so the held transaction is only released.
	 */
	protected Behind behindTeacherRow(UUID teacher, UUID course, UUID student, Callable<Response> call, HeldWrite write)
			throws Exception {
		ExecutorService executor = Executors.newSingleThreadExecutor();
		try (HeldLock lock = new HeldLock(dataSource, "select id from users where id = ? for update", teacher)) {
			try {
				Future<Response> response = executor.submit(call);
				String notSeenWaiting = null;
				try {
					lock.awaitNewWaiter(jdbc, new HashSet<>(), "the call", response);
				}
				catch (AssertionError e) {
					notSeenWaiting = e.getMessage();
				}
				boolean assignmentFree = assignmentIsFree(course, student);
				if (assignmentFree) {
					write.run(lock);
					lock.commit();
				}
				else {
					lock.release();
				}
				return new Behind(response.get(30, TimeUnit.SECONDS), notSeenWaiting, assignmentFree);
			}
			finally {
				lock.release();
				executor.shutdownNow();
				if (!executor.awaitTermination(30, TimeUnit.SECONDS)) {
					throw new AssertionError("the call did not end after the held transaction");
				}
			}
		}
	}

	/**
	 * Holds the teacher's row, sends both calls, each only after the one before it is seen waiting for this transaction,
	 * then releases the row and returns their responses.
	 */
	protected List<Response> queuedBehindTeacherRow(UUID teacher, Callable<Response> first, Callable<Response> second)
			throws Exception {
		ExecutorService executor = Executors.newFixedThreadPool(2);
		try (HeldLock lock = new HeldLock(dataSource, "select id from users where id = ? for update", teacher)) {
			try {
				Set<Integer> waiting = new HashSet<>();
				Future<Response> one = executor.submit(first);
				lock.awaitNewWaiter(jdbc, waiting, "the first call", one);
				Future<Response> two = executor.submit(second);
				lock.awaitNewWaiter(jdbc, waiting, "the second call", two);
				lock.release();
				return List.of(one.get(30, TimeUnit.SECONDS), two.get(30, TimeUnit.SECONDS));
			}
			finally {
				lock.release();
				executor.shutdownNow();
				if (!executor.awaitTermination(30, TimeUnit.SECONDS)) {
					throw new AssertionError("the calls did not end after the held transaction");
				}
			}
		}
	}

	/** Whether no transaction holds the assignment row, which must exist; the probe's own lock ends at once. */
	private boolean assignmentIsFree(UUID course, UUID student) {
		return !jdbc.sql("""
				select course_id from course_assignments where course_id = :course and student_id = :student
				for update skip locked
				""")
				.param("course", course)
				.param("student", student)
				.query(UUID.class)
				.list()
				.isEmpty();
	}
}
