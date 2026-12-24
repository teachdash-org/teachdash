package com.teachdash.notifications.api;

import static com.teachdash.groups.support.GroupPaths.assertDone;
import static com.teachdash.groups.support.GroupPaths.groupLessonAccessPath;
import static com.teachdash.groups.support.GroupPaths.memberPath;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;

import com.teachdash.notifications.support.NotificationApiTest;
import com.teachdash.support.TestClient;

/** notifications R1: the opens made for a group, by opening a lesson for it and by joining it. */
class GroupOpenNotificationTest extends NotificationApiTest {

	@Test
	@DisplayName("[notifications/R1-S10] Opening a lesson for a group notifies the newly opened members once")
	void openingALessonForAGroupNotifiesTheNewlyOpenedMembersOnce() {
		// given teacher "Maria Jones" with "English B1" recorded for the group "Morning"
		UUID maria = createUser("TEACHER", "Maria Jones", "maria@example.com", PASSWORD, true);
		UUID english = createCourse(maria, "English B1", "en", "en");
		UUID greetings = createLesson(maria, english, "Greetings", 1);
		UUID group = insertGroup(maria, "Morning");
		insertGroupCourse(group, english);
		// and its members, three assigned to the course and "Tom Gray" not, and "Lena White" assigned but in no group
		UUID anna = teacherStudent(maria, "Anna Smith", "anna@example.com");
		UUID boris = teacherStudent(maria, "Борис Орлов", "boris@example.com");
		UUID kate = teacherStudent(maria, "Kate Brown", "kate@example.com");
		UUID tom = teacherStudent(maria, "Tom Gray", "tom@example.com");
		UUID lena = teacherStudent(maria, "Lena White", "lena@example.com");
		for (UUID member : List.of(anna, boris, kate, tom)) {
			insertGroupMember(group, member);
		}
		for (UUID assigned : List.of(anna, boris, kate, lena)) {
			assignCourse(english, assigned);
		}
		// and "Greetings" open only for "Kate Brown"
		createAccess(english, kate, greetings);
		TestClient teacher = loggedInAs("maria@example.com");
		Instant now = Instant.now(clock);

		// when the teacher opens "Greetings" for the group, and then once more
		Response first = teacher.put(groupLessonAccessPath(group, english, greetings));
		Response second = teacher.put(groupLessonAccessPath(group, english, greetings));

		// then both responses are 204
		assertDone(first);
		assertDone(second);
		// and exactly two notifications are stored, for "Anna Smith" and "Борис Орлов" only
		List<NotificationRow> rows = readNotifications();
		assertEquals(2, rows.size(), "stored notifications: " + rows);
		assertEquals(Set.of(
				new Stored(anna, LESSON_OPENED,
						lessonOpenedParams(greetings, english, "Greetings", "Maria Jones"), maria, anna, now, null),
				new Stored(boris, LESSON_OPENED,
						lessonOpenedParams(greetings, english, "Greetings", "Maria Jones"), maria, boris, now, null)),
				Set.copyOf(rows.stream().map(NotificationRow::stored).toList()));
	}

	@Test
	@DisplayName("[notifications/R1-S11] Joining a group notifies the new member of each lesson the join opened")
	void joiningAGroupNotifiesTheNewMemberOfEachLessonTheJoinOpened() {
		// given teacher "Ольга Петрова" with the group "9 класс" holding the literature and the English course
		UUID olga = createUser("TEACHER", "Ольга Петрова", "olga@example.com", PASSWORD, true);
		UUID literature = createCourse(olga, "Литература 9 класс", "ru", null);
		UUID fables = createLesson(olga, literature, "Басни Крылова", 1);
		UUID pushkin = createLesson(olga, literature, "Пушкин", 2);
		createLesson(olga, literature, "Лермонтов", 3);
		UUID english = createCourse(olga, "English B1", "en", "en");
		UUID greetings = createLesson(olga, english, "Greetings", 1);
		UUID group = insertGroup(olga, "9 класс");
		insertGroupCourse(group, literature);
		insertGroupCourse(group, english);
		for (UUID lesson : List.of(fables, pushkin, greetings)) {
			insertGroupLesson(group, lesson);
		}
		// and its member "Борис Орлов", who has the group's lessons open
		UUID boris = teacherStudent(olga, "Борис Орлов", "boris@example.com");
		insertGroupMember(group, boris);
		assignCourse(literature, boris);
		assignCourse(english, boris);
		createAccess(literature, boris, fables);
		createAccess(literature, boris, pushkin);
		createAccess(english, boris, greetings);
		// and "Анна Иванова" outside the group, assigned to the literature course with "Пушкин" already open
		UUID anna = teacherStudent(olga, "Анна Иванова", "anna@example.com");
		assignCourse(literature, anna);
		createAccess(literature, anna, pushkin);
		TestClient teacher = loggedInAs("olga@example.com");
		Instant now = Instant.now(clock);

		// when the teacher adds "Анна Иванова" to the group, and then adds her again
		Response first = teacher.put(memberPath(group, anna));
		Response second = teacher.put(memberPath(group, anna));

		// then both responses are 204
		assertDone(first);
		assertDone(second);
		// and exactly two notifications are stored, both hers, one for each lesson the join opened
		List<NotificationRow> rows = readNotifications();
		assertEquals(2, rows.size(), "stored notifications: " + rows);
		assertEquals(Set.of(
				new Stored(anna, LESSON_OPENED,
						lessonOpenedParams(fables, literature, "Басни Крылова", "Ольга Петрова"), olga, anna, now,
						null),
				new Stored(anna, LESSON_OPENED,
						lessonOpenedParams(greetings, english, "Greetings", "Ольга Петрова"), olga, anna, now, null)),
				Set.copyOf(rows.stream().map(NotificationRow::stored).toList()));
	}
}
