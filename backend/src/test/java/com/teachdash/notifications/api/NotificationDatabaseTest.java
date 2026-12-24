package com.teachdash.notifications.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;

import com.teachdash.notifications.support.NotificationApiTest;
import com.teachdash.support.TestClient;

/** notifications R3: the rules the database itself keeps. */
class NotificationDatabaseTest extends NotificationApiTest {

	@Test
	@DisplayName("[notifications/R3-S10] The database keeps the pair and the recipient valid")
	void theDatabaseKeepsThePairAndTheRecipientValid() {
		// given an assigned pair, a teacher and a student who are not assigned to each other
		UUID teacherA = createTeacher("a@example.com", PASSWORD);
		UUID teacherB = createTeacher("b@example.com", PASSWORD);
		UUID anna = teacherStudent(teacherA, "Anna Smith", "anna@example.com");
		UUID boris = teacherStudent(teacherA, "Борис Орлов", "boris@example.com");
		// and notifications of a student, with and without a pair, and of another user
		Instant now = Instant.now(clock);
		insert(anna, teacherA, anna, now);
		insert(anna, null, null, now.minusSeconds(1));
		UUID borisWithPair = insert(boris, teacherA, boris, now.minusSeconds(2));
		UUID borisWithout = insert(boris, null, null, now.minusSeconds(3));
		TestClient other = loggedInAs("boris@example.com");

		// when a row is inserted directly with the unassigned pair, with only a teacher id and with only a student id
		var unassigned = assertThrows(DataIntegrityViolationException.class,
				() -> insert(anna, teacherB, anna, now));
		var teacherOnly = assertThrows(DataIntegrityViolationException.class,
				() -> insert(anna, teacherA, null, now));
		var studentOnly = assertThrows(DataIntegrityViolationException.class,
				() -> insert(anna, null, anna, now));
		long afterInserts = countNotifications();
		// and the first student's account is deleted directly
		jdbc.sql("delete from users where id = :id").param("id", anna).update();
		List<UUID> remaining = readNotifications().stream().map(NotificationRow::id).toList();
		var list = listNotifications(other);

		// then each of the three inserts is refused by the database, by the foreign key on the pair
		for (DataIntegrityViolationException refused : List.of(unassigned, teacherOnly, studentOnly)) {
			String message = refused.getMostSpecificCause().getMessage();
			assertTrue(message.contains("notifications_teacher_id_student_id_fkey"), message);
		}
		assertEquals(4, afterInserts);
		// and the deleted user's notifications are gone and the other user's remain
		assertEquals(List.of(borisWithout, borisWithPair), remaining);
		// and the list of the other logged-in user has exactly them
		list.then().statusCode(200);
		assertEquals(2, list.jsonPath().getInt("total"));
		assertEquals(Set.of(borisWithPair.toString(), borisWithout.toString()),
				Set.copyOf(list.jsonPath().getList("items.id", String.class)));
	}

	private UUID insert(UUID recipient, UUID teacherId, UUID studentId, Instant createdAt) {
		return insertNotification(UUID.randomUUID(), recipient, LESSON_OPENED,
				lessonOpenedParams(UUID.randomUUID(), UUID.randomUUID(), "Greetings", "Maria Jones"), teacherId,
				studentId, createdAt, null);
	}
}
