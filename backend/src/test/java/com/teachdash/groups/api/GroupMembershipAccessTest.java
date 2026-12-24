package com.teachdash.groups.api;

import static com.teachdash.groups.support.GroupPaths.assertDone;
import static com.teachdash.groups.support.GroupPaths.coursePath;
import static com.teachdash.groups.support.GroupPaths.coursesPath;
import static com.teachdash.groups.support.GroupPaths.groupLessonAccessPath;
import static com.teachdash.groups.support.GroupPaths.groupLessonsPath;
import static com.teachdash.groups.support.GroupPaths.memberPath;
import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;

import com.teachdash.answers.support.AnswersApiTest;
import com.teachdash.support.TestClient;

/** groups R6: what joining and leaving a group changes. Extends the answers base for its data helpers. */
class GroupMembershipAccessTest extends AnswersApiTest {

	@AfterEach
	void dropTrigger() {
		jdbc.sql("drop trigger if exists fail_group_join on lesson_access").update();
		jdbc.sql("drop function if exists fail_group_join()").update();
		jdbc.sql("drop sequence if exists group_join_failures").update();
	}

	@Test
	@DisplayName("[groups/R6-S1] A joiner gets the group's courses and open lessons only")
	void aJoinerGetsTheGroupsCoursesAndOpenLessonsOnly() {
		// given teacher A with "Morning" holding "English B1" ("Greetings" open for the group, "Food" and "Travel"
		// closed), "Литература 9 класс" ("Басни Крылова" open) and "Maths" (only "Algebra", closed), with the member
		// "Борис", assigned only to "English B1" at T and without access; "Вечер" holding "English B1" with "Travel"
		// open and "History" with "Rome" open; "Анна", assigned to "English B1" at T with "Food" open since T, and
		// the clock later
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID english = createCourse(teacherA, "English B1", "ru", "en");
		UUID greetings = createLesson(teacherA, english, "Greetings", 1);
		UUID food = createLesson(teacherA, english, "Food", 2);
		UUID travel = createLesson(teacherA, english, "Travel", 3);
		UUID literature = createCourse(teacherA, "Литература 9 класс", "ru", "ru");
		UUID fables = createLesson(teacherA, literature, "Басни Крылова", 1);
		UUID maths = createCourse(teacherA, "Maths", "ru", "ru");
		createLesson(teacherA, maths, "Algebra", 1);
		UUID history = createCourse(teacherA, "History", "ru", "ru");
		UUID rome = createLesson(teacherA, history, "Rome", 1);
		UUID group = insertGroup(teacherA, "Morning");
		insertGroupCourse(group, english);
		insertGroupCourse(group, literature);
		insertGroupCourse(group, maths);
		insertGroupLesson(group, greetings);
		insertGroupLesson(group, fables);
		UUID boris = insertOwnStudent(teacherA, "Борис", "boris@example.com");
		insertGroupMember(group, boris);
		UUID vecher = insertGroup(teacherA, "Вечер");
		insertGroupCourse(vecher, english);
		insertGroupCourse(vecher, history);
		insertGroupLesson(vecher, travel);
		insertGroupLesson(vecher, rome);
		UUID anna = insertOwnStudent(teacherA, "Анна", "anna@example.com");
		Instant before = Instant.now(clock).minus(Duration.ofDays(1));
		assignCourse(english, boris, before);
		assignCourse(english, anna, before);
		createAccess(english, anna, food, before);
		TestClient teacher = loggedInAs("a@example.com");
		Instant time = Instant.now(clock);

		// when teacher A adds "Анна" to the group
		var added = teacher.put(memberPath(group, anna));

		// then the response is 204 and "Анна" is a member beside "Борис"
		assertDone(added);
		assertEquals(2, readGroupMembers().size());
		assertEquals(Set.of(
				new GroupMemberRow(group, boris, teacherA, time),
				new GroupMemberRow(group, anna, teacherA, time)),
				Set.copyOf(readGroupMembers()));
		// and she is assigned to "English B1" since T and to "Литература 9 класс" and "Maths" since the fixed time,
		// not to "History", and "Борис" still has only his assignment to "English B1" since T
		assertEquals(4, readAssignments().size());
		assertEquals(Set.of(
				new AssignmentRow(english, boris, teacherA, before),
				new AssignmentRow(english, anna, teacherA, before),
				new AssignmentRow(literature, anna, teacherA, time),
				new AssignmentRow(maths, anna, teacherA, time)),
				Set.copyOf(readAssignments()));
		// and the open lessons are open since the fixed time and "Food" is still open since T; "Travel", "Algebra"
		// and "Rome" are closed for her, and "Борис" has no access
		assertEquals(3, readAccess().size());
		assertEquals(Set.of(
				new AccessRow(english, anna, greetings, time),
				new AccessRow(literature, anna, fables, time),
				new AccessRow(english, anna, food, before)),
				Set.copyOf(readAccess()));
	}

	@Test
	@DisplayName("[groups/R6-S2] A repeated or refused add applies nothing")
	void aRepeatedOrRefusedAddAppliesNothing() {
		// given teacher A with the group "Full" of 30 members holding a course with an open lesson, its member
		// "Анна" not assigned to it, an own student "Boris" outside it, and a student of teacher B
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		UUID course = createCourse(teacherA, "English B1", "ru", "en");
		UUID lesson = createLesson(teacherA, course, "Greetings", 1);
		UUID group = insertGroup(teacherA, "Full");
		insertGroupCourse(group, course);
		insertGroupLesson(group, lesson);
		UUID anna = insertOwnStudent(teacherA, "Анна", "anna@example.com");
		insertGroupMember(group, anna);
		for (int i = 1; i <= 29; i++) {
			insertGroupMember(group, insertOwnStudent(teacherA, "Member " + i, "member" + i + "@example.com"));
		}
		UUID boris = insertOwnStudent(teacherA, "Boris", "boris@example.com");
		UUID gleb = insertOwnStudent(teacherB, "Глеб", "gleb@example.com");
		var members = readGroupMembers();
		assertEquals(30, members.size());
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A adds "Анна", "Boris" and teacher B's student
		var again = teacher.put(memberPath(group, anna));
		var full = teacher.put(memberPath(group, boris));
		var foreign = teacher.put(memberPath(group, gleb));

		// then the responses are 204, 409 GROUP_FULL and 404 NOT_FOUND
		assertDone(again);
		full.then().statusCode(409).body("code", equalTo("GROUP_FULL"));
		assertNotFound(foreign);
		// and no assignment and no access is stored for any of them, and the members are unchanged
		assertEquals(List.of(), readAssignments());
		assertEquals(List.of(), readAccess());
		assertEquals(members, readGroupMembers());
	}

	@Test
	@DisplayName("[groups/R6-S3] Leaving the group or the teacher")
	void leavingTheGroupOrTheTeacher() {
		// given teacher A with a group holding a course with "Greetings" open and "Food" closed, the members
		// "Anna" and "Борис", both with "Greetings" open and a stored answer, and another course
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID course = createCourse(teacherA, "English B1", "ru", "en");
		UUID greetings = createLesson(teacherA, course, "Greetings", 1);
		UUID food = createLesson(teacherA, course, "Food", 2);
		UUID other = createCourse(teacherA, "Литература 9 класс", "ru", "ru");
		UUID group = insertGroup(teacherA, "Morning");
		insertGroupCourse(group, course);
		insertGroupLesson(group, greetings);
		UUID anna = insertOwnStudent(teacherA, "Anna", "anna@example.com");
		UUID boris = insertOwnStudent(teacherA, "Борис", "boris@example.com");
		UUID item = createItem(teacherA, createPart(teacherA, greetings, "Part", 1), "gap-fill", "{}", 1);
		for (UUID student : List.of(anna, boris)) {
			insertGroupMember(group, student);
			assignCourse(course, student);
			createAccess(course, student, greetings);
			createAnswer(student, item, "correct", "[\"hello\"]");
		}
		var answerOfAnna = readAnswers().stream().filter(row -> row.studentId().equals(anna)).toList();
		var assignmentOfAnna = readAssignments().stream().filter(row -> row.studentId().equals(anna)).toList();
		var accessOfAnna = readAccess().stream().filter(row -> row.studentId().equals(anna)).toList();
		assertEquals(List.of(1, 1, 1),
				List.of(answerOfAnna.size(), assignmentOfAnna.size(), accessOfAnna.size()));
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A removes "Anna" from the group, closes "Greetings" and opens "Food" for the group,
		// removes "Борис" from their students and assigns another course to the group
		var left = teacher.delete(memberPath(group, anna));
		var closed = teacher.delete(groupLessonAccessPath(group, course, greetings));
		var opened = teacher.put(groupLessonAccessPath(group, course, food));
		var removed = teacher.delete("/api/teacher/students/" + boris);
		var assigned = teacher.put(coursePath(group, other));

		// then every response is 204
		for (Response response : List.of(left, closed, opened, removed, assigned)) {
			assertDone(response);
		}
		// and "Anna" keeps her assignment, "Greetings" open, "Food" closed, her answer and gets no other course,
		// and "Борис" has no assignment or access
		assertEquals(assignmentOfAnna, readAssignments());
		assertEquals(accessOfAnna, readAccess());
		assertEquals(answerOfAnna, readAnswers().stream().filter(row -> row.studentId().equals(anna)).toList());
		// and there is no membership
		assertEquals(List.of(), readGroupMembers());
		// and the group's course and lesson records are stored
		assertEquals(Set.of(course, other),
				Set.copyOf(readGroupCourses().stream().map(GroupCourseRow::courseId).toList()));
		assertEquals(2, readGroupCourses().size());
		assertEquals(List.of(new GroupLessonRow(group, course, food)), readGroupLessons());
	}

	@Test
	@DisplayName("[groups/R6-S4] A failure during a join stores nothing")
	void aFailureDuringAJoinStoresNothing() {
		// given teacher A with a group holding a course with an open lesson, "Анна" outside it, and a trigger
		// that fails the lesson access of "Анна" once her assignment is made
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID course = createCourse(teacherA, "English B1", "ru", "en");
		UUID lesson = createLesson(teacherA, course, "Greetings", 1);
		UUID group = insertGroup(teacherA, "Morning");
		insertGroupCourse(group, course);
		insertGroupLesson(group, lesson);
		UUID anna = insertOwnStudent(teacherA, "Анна", "anna@example.com");
		// the sequence is not rolled back, so it counts the failures that the trigger raised
		jdbc.sql("create sequence group_join_failures").update();
		jdbc.sql("""
				create function fail_group_join() returns trigger as $$
				begin
					if new.student_id = '%s'::uuid and exists (select 1 from course_assignments
							where student_id = new.student_id and course_id = new.course_id) then
						perform nextval('group_join_failures');
						raise exception 'the lesson access fails after the assignment';
					end if;
					return new;
				end $$ language plpgsql
				""".formatted(anna)).update();
		jdbc.sql("""
				create trigger fail_group_join before insert on lesson_access
				for each row execute function fail_group_join()
				""").update();
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A adds "Анна" to the group
		var added = teacher.put(memberPath(group, anna));

		// then the response is 500
		added.then().statusCode(500);
		// and it failed at the access, after the assignment
		assertTrue(jdbc.sql("select is_called and last_value = 1 from group_join_failures")
				.query(Boolean.class)
				.single());
		// and no membership, assignment or access is stored
		assertEquals(List.of(), readGroupMembers());
		assertEquals(List.of(), readAssignments());
		assertEquals(List.of(), readAccess());
	}

	@Test
	@DisplayName("[groups/R6-S5] A member sees nothing of another member")
	void aMemberSeesNothingOfAnotherMember() {
		// given a group of teacher A holding a Russian course with a lesson with an item, open for the group,
		// the members "Анна" and "Boris" who both saved answers, and a second course
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID course = createCourse(teacherA, "Русский язык", "ru", "ru");
		UUID lesson = createLesson(teacherA, course, "Животные", 1);
		UUID item = createGapFillItem(teacherA, createPart(teacherA, lesson, "Часть", 1), "Звери", 1, 1,
				gap("кот"));
		UUID other = createCourse(teacherA, "Литература 9 класс", "ru", "ru");
		UUID group = insertGroup(teacherA, "Утро");
		insertGroupCourse(group, course);
		insertGroupLesson(group, lesson);
		UUID anna = insertOwnStudent(teacherA, "Анна", "anna@example.com");
		UUID boris = insertOwnStudent(teacherA, "Boris", "boris@example.com");
		for (UUID student : List.of(anna, boris)) {
			insertGroupMember(group, student);
			assignCourse(course, student);
			createAccess(course, student, lesson);
		}
		createAnswer(anna, item, "wrong", "[\"крокодил\"]");
		createAnswer(boris, item, "correct", "[\"кот\"]");
		var members = readGroupMembers();
		var assignments = readAssignments();
		var access = readAccess();
		var answers = readAnswers();
		var courseRecords = readGroupCourses();
		var lessonRecords = readGroupLessons();
		TestClient student = loggedInAs("boris@example.com");
		TestClient teacher = loggedInAs("a@example.com");

		// when "Boris" reads the lesson and his answers, reads the answers of "Анна" as a teacher and sends each
		// R4 and R5 request, and teacher A then opens the lesson for the group
		var lessonOfBoris = read(student, course, lesson);
		var answersOfBoris = student.get(
				"/api/student/courses/" + course + "/lessons/" + lesson + "/answers");
		List<Response> forbidden = new ArrayList<>();
		forbidden.add(student.get("/api/teacher/courses/" + course + "/students/" + anna + "/lessons/" + lesson
				+ "/answers"));
		forbidden.add(student.put(coursePath(group, other)));
		forbidden.add(student.delete(coursePath(group, course)));
		forbidden.add(student.get(coursesPath(group)));
		forbidden.add(student.put(groupLessonAccessPath(group, course, lesson)));
		forbidden.add(student.delete(groupLessonAccessPath(group, course, lesson)));
		forbidden.add(student.get(groupLessonsPath(group, course)));
		var membersAfterBoris = readGroupMembers();
		var assignmentsAfterBoris = readAssignments();
		var accessAfterBoris = readAccess();
		var answersAfterBoris = readAnswers();
		var courseRecordsAfterBoris = readGroupCourses();
		var lessonRecordsAfterBoris = readGroupLessons();
		var ofTeacher = teacher.put(groupLessonAccessPath(group, course, lesson));

		// then the lesson and the answers of "Boris" are 200 and hold nothing of "Анна"
		for (Response response : List.of(lessonOfBoris, answersOfBoris)) {
			response.then().statusCode(200);
			String body = new String(response.asByteArray(), StandardCharsets.UTF_8);
			for (String secret : List.of("Анна", anna.toString(), "крокодил")) {
				assertFalse(body.contains(secret));
			}
		}
		// and every teacher request of "Boris" is 403
		for (Response response : forbidden) {
			assertForbidden(response);
		}
		// and nothing is changed
		assertEquals(members, membersAfterBoris);
		assertEquals(assignments, assignmentsAfterBoris);
		assertEquals(access, accessAfterBoris);
		assertEquals(answers, answersAfterBoris);
		assertEquals(courseRecords, courseRecordsAfterBoris);
		assertEquals(lessonRecords, lessonRecordsAfterBoris);
		// and teacher A's request is 204
		assertDone(ofTeacher);
	}
}
