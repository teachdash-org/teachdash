package com.teachdash.groups.api;

import static com.teachdash.groups.support.GroupPaths.FIRST_STUDENT;
import static com.teachdash.groups.support.GroupPaths.SECOND_STUDENT;
import static com.teachdash.groups.support.GroupPaths.assertDone;
import static com.teachdash.groups.support.GroupPaths.coursePath;
import static com.teachdash.groups.support.GroupPaths.groupLessonAccessPath;
import static com.teachdash.groups.support.GroupPaths.memberPath;
import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.sql.SQLException;
import java.util.ArrayList;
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
import org.junit.jupiter.api.Timeout;
import org.springframework.beans.factory.annotation.Autowired;

import io.restassured.response.Response;

import com.teachdash.answers.support.AnswersApiTest;
import com.teachdash.answers.support.HeldLock;
import com.teachdash.support.Parallel;
import com.teachdash.support.TestClient;

/**
 * groups R4-R6 against other writes. The deterministic tests hold the teacher's row, wait until the request is seen
 * waiting behind it, change data in the holding transaction and commit.
 */
class GroupAccessRaceTest extends AnswersApiTest {

	private static final String LOCK_TEACHER = "select 1 from users where id = ? for update";

	private static final int RACE_ROUNDS = 3;

	private static final int REQUEST_LIMIT_SECONDS = 30;

	@Autowired
	private DataSource dataSource;

	/** A write made in the holding transaction. */
	@FunctionalInterface
	private interface Change {

		void apply(HeldLock lock) throws SQLException;
	}

	/**
	 * Holds the teacher's row, starts the calls one after the other and waits until each is seen waiting, then makes
	 * the change, commits and returns the responses in the order of the calls.
	 */
	private List<Response> behindTheTeacherLock(UUID teacherId, List<Callable<Response>> calls, Change change)
			throws Exception {
		ExecutorService pool = Executors.newFixedThreadPool(calls.size());
		try {
			List<Future<Response>> requests = new ArrayList<>();
			try (HeldLock lock = new HeldLock(dataSource, LOCK_TEACHER, teacherId)) {
				Set<Integer> waiting = new HashSet<>();
				for (Callable<Response> call : calls) {
					Future<Response> request = pool.submit(call);
					requests.add(request);
					lock.awaitNewWaiter(jdbc, waiting, "request " + requests.size(), request);
				}
				change.apply(lock);
				lock.commit();
			}
			List<Response> responses = new ArrayList<>();
			for (Future<Response> request : requests) {
				responses.add(request.get(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS));
			}
			return responses;
		}
		finally {
			pool.shutdownNow();
			if (!pool.awaitTermination(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS)) {
				throw new AssertionError("a request did not end after the race");
			}
		}
	}

	private Response behindTheTeacherLock(UUID teacherId, Callable<Response> call, Change change) throws Exception {
		return behindTheTeacherLock(teacherId, List.of(call), change).get(0);
	}

	/** "course|student" of every stored assignment. */
	private Set<String> assignmentKeys() {
		return Set.copyOf(readAssignments().stream().map(row -> row.courseId() + "|" + row.studentId()).toList());
	}

	/** "group|student" of every stored membership. */
	private Set<String> memberKeys() {
		return Set.copyOf(readGroupMembers().stream().map(row -> row.groupId() + "|" + row.studentId()).toList());
	}

	@Test
	@DisplayName("[groups/R4-S9] Assigning waits for a student removal")
	void assigningWaitsForAStudentRemoval() throws Exception {
		// given teacher A with a course and a group with "Анна", first in id order, and "Boris"
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID course = createCourse(teacherA, "English B1", "ru", "en");
		UUID group = insertGroup(teacherA, "Morning");
		insertOwnStudent(FIRST_STUDENT, teacherA, "Анна", "anna@example.com");
		insertOwnStudent(SECOND_STUDENT, teacherA, "Boris", "boris@example.com");
		insertGroupMember(group, FIRST_STUDENT);
		insertGroupMember(group, SECOND_STUDENT);
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A assigns the course while another transaction holds the teacher row, and removes "Анна"
		// there once the request waits
		var assigned = behindTheTeacherLock(teacherA, () -> teacher.put(coursePath(group, course)),
				lock -> lock.execute("delete from teacher_students where teacher_id = ? and student_id = ?",
						teacherA, FIRST_STUDENT));

		// then the response is 204 and the course record is stored
		assertDone(assigned);
		assertEquals(List.of(course), readGroupCourses().stream().map(GroupCourseRow::courseId).toList());
		assertEquals(List.of(group), readGroupCourses().stream().map(GroupCourseRow::groupId).toList());
		// and "Boris" is assigned and nothing of "Анна" is stored
		assertEquals(Set.of(course + "|" + SECOND_STUDENT), assignmentKeys());
		assertEquals(Set.of(group + "|" + SECOND_STUDENT), memberKeys());
	}

	@Test
	@DisplayName("[groups/R4-S10] Removing a course waits for the course's deletion")
	void removingACourseWaitsForTheCoursesDeletion() throws Exception {
		// given teacher A with a group holding two courses
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID english = createCourse(teacherA, "English B1", "ru", "en");
		UUID literature = createCourse(teacherA, "Литература 9 класс", "ru", "ru");
		UUID group = insertGroup(teacherA, "Morning");
		insertGroupCourse(group, english);
		insertGroupCourse(group, literature);
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A removes "English B1" while another transaction holds the teacher row, and deletes the
		// course there once the request waits
		var removed = behindTheTeacherLock(teacherA, () -> teacher.delete(coursePath(group, english)),
				lock -> lock.execute("delete from courses where id = ?", english));

		// then the response is 404 and only the record of "Литература 9 класс" stays
		assertNotFound(removed);
		assertEquals(List.of(literature), readGroupCourses().stream().map(GroupCourseRow::courseId).toList());
	}

	@Test
	@DisplayName("[groups/R5-S9] Opening waits for a one-by-one unassign")
	void openingWaitsForAOneByOneUnassign() throws Exception {
		// given teacher A with a course recorded for a group with "Анна", first in id order, and "Boris"
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID course = createCourse(teacherA, "English B1", "ru", "en");
		UUID lesson = createLesson(teacherA, course, "Greetings", 1);
		UUID group = insertGroup(teacherA, "Morning");
		insertGroupCourse(group, course);
		insertOwnStudent(FIRST_STUDENT, teacherA, "Анна", "anna@example.com");
		insertOwnStudent(SECOND_STUDENT, teacherA, "Boris", "boris@example.com");
		for (UUID student : List.of(FIRST_STUDENT, SECOND_STUDENT)) {
			insertGroupMember(group, student);
			assignCourse(course, student);
		}
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A opens the lesson while another transaction holds the teacher row, and deletes the
		// assignment of "Анна" there once the request waits
		var opened = behindTheTeacherLock(teacherA,
				() -> teacher.put(groupLessonAccessPath(group, course, lesson)),
				lock -> lock.execute("delete from course_assignments where course_id = ? and student_id = ?",
						course, FIRST_STUDENT));

		// then the response is 204 and the lesson record is stored
		assertDone(opened);
		assertEquals(List.of(new GroupLessonRow(group, course, lesson)), readGroupLessons());
		// and the lesson is open for "Boris" only
		assertEquals(Set.of(key(course, SECOND_STUDENT, lesson)), accessKeys());
	}

	@Test
	@DisplayName("[groups/R5-S10] Closing waits for the group's deletion")
	void closingWaitsForTheGroupsDeletion() throws Exception {
		// given teacher A with a lesson open for a group and both its members
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID course = createCourse(teacherA, "English B1", "ru", "en");
		UUID lesson = createLesson(teacherA, course, "Greetings", 1);
		UUID group = insertGroup(teacherA, "Morning");
		insertGroupCourse(group, course);
		insertGroupLesson(group, lesson);
		UUID anna = insertOwnStudent(teacherA, "Анна", "anna@example.com");
		UUID boris = insertOwnStudent(teacherA, "Boris", "boris@example.com");
		for (UUID student : List.of(anna, boris)) {
			insertGroupMember(group, student);
			assignCourse(course, student);
			createAccess(course, student, lesson);
		}
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A closes the lesson while another transaction holds the teacher row, and deletes the group
		// there once the request waits
		var closed = behindTheTeacherLock(teacherA,
				() -> teacher.delete(groupLessonAccessPath(group, course, lesson)),
				lock -> lock.execute("delete from student_groups where id = ?", group));

		// then the response is 404 and both members still have the lesson open
		assertNotFound(closed);
		assertEquals(Set.of(key(course, anna, lesson), key(course, boris, lesson)), accessKeys());
		// and no record of the group is stored
		assertEquals(List.of(), readGroupCourses());
		assertEquals(List.of(), readGroupLessons());
	}

	@Test
	@DisplayName("[groups/R6-S6] A join waits for the deletion of one of the group's courses")
	void aJoinWaitsForTheDeletionOfOneOfTheGroupsCourses() throws Exception {
		// given teacher A with a group holding two courses, each with an open lesson, and "Анна" outside it
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID english = createCourse(teacherA, "English B1", "ru", "en");
		UUID greetings = createLesson(teacherA, english, "Greetings", 1);
		UUID literature = createCourse(teacherA, "Литература 9 класс", "ru", "ru");
		UUID fables = createLesson(teacherA, literature, "Басни Крылова", 1);
		UUID group = insertGroup(teacherA, "Morning");
		insertGroupCourse(group, english);
		insertGroupCourse(group, literature);
		insertGroupLesson(group, greetings);
		insertGroupLesson(group, fables);
		UUID anna = insertOwnStudent(teacherA, "Анна", "anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A adds "Анна" while another transaction holds the teacher row, and deletes "English B1"
		// there once the request waits
		var added = behindTheTeacherLock(teacherA, () -> teacher.put(memberPath(group, anna)),
				lock -> lock.execute("delete from courses where id = ?", english));

		// then the response is 204 and "Анна" is a member
		assertDone(added);
		assertEquals(Set.of(group + "|" + anna), memberKeys());
		// and she has "Литература 9 класс" with its open lesson and nothing of "English B1"
		assertEquals(Set.of(literature + "|" + anna), assignmentKeys());
		assertEquals(Set.of(key(literature, anna, fables)), accessKeys());
	}

	@Test
	@Timeout(value = 2, unit = TimeUnit.MINUTES)
	@DisplayName("[groups/R6-S7] Parallel group calls, one-by-one calls and a student removal")
	void parallelGroupCallsOneByOneCallsAndAStudentRemoval() throws Exception {
		// repeated with a fresh teacher each round, so a race is likely to show
		for (int round = 0; round < RACE_ROUNDS; round++) {
			// given teacher A with a course with two lessons recorded for "Morning" and "Утро", which share three
			// members and "Анна", and two students outside them
			String email = "a" + round + "@example.com";
			UUID teacherA = createTeacher(email, "teacher-pass-1");
			UUID course = createCourse(teacherA, "English B1", "ru", "en");
			UUID first = createLesson(teacherA, course, "Greetings", 1);
			UUID second = createLesson(teacherA, course, "Food", 2);
			UUID morning = insertGroup(teacherA, "Morning");
			UUID utro = insertGroup(teacherA, "Утро");
			UUID anna = insertOwnStudent(teacherA, "Анна", "anna" + round + "@example.com");
			List<UUID> shared = new ArrayList<>();
			for (int i = 1; i <= 3; i++) {
				shared.add(insertOwnStudent(teacherA, "Shared " + i, "shared" + round + "-" + i + "@example.com"));
			}
			for (UUID group : List.of(morning, utro)) {
				insertGroupCourse(group, course);
				insertGroupLesson(group, second);
				insertGroupMember(group, anna);
				for (UUID student : shared) {
					insertGroupMember(group, student);
				}
			}
			assignCourse(course, anna);
			createAccess(course, anna, second);
			for (UUID student : shared) {
				assignCourse(course, student);
				createAccess(course, student, second);
			}
			UUID joinerOfMorning = insertOwnStudent(teacherA, "Вера", "vera" + round + "@example.com");
			UUID joinerOfUtro = insertOwnStudent(teacherA, "Boris", "boris" + round + "@example.com");
			TestClient teacher = loggedInAs(email);

			// when teacher A makes group calls, one-by-one calls and removes "Анна", all at once
			List<Callable<Response>> calls = new ArrayList<>();
			TestClient remover = teacher.snapshot();
			calls.add(() -> remover.delete("/api/teacher/students/" + anna));
			calls.add(put(teacher, groupLessonAccessPath(morning, course, first)));
			calls.add(put(teacher, groupLessonAccessPath(utro, course, first)));
			calls.add(delete(teacher, groupLessonAccessPath(utro, course, second)));
			calls.add(delete(teacher, groupLessonAccessPath(morning, course, second)));
			calls.add(put(teacher, coursePath(utro, course)));
			calls.add(put(teacher, coursePath(morning, course)));
			calls.add(put(teacher, memberPath(morning, joinerOfMorning)));
			calls.add(put(teacher, memberPath(utro, joinerOfUtro)));
			calls.add(put(teacher, memberPath(utro, anna)));
			calls.add(delete(teacher, memberPath(morning, shared.get(0))));
			calls.add(delete(teacher, memberPath(utro, shared.get(1))));
			String ofAnna = "/api/teacher/courses/" + course + "/students/" + anna;
			calls.add(put(teacher, ofAnna + "/lessons/" + first + "/access"));
			calls.add(delete(teacher, ofAnna + "/lessons/" + second + "/access"));
			calls.add(delete(teacher, "/api/teacher/courses/" + course + "/students/" + shared.get(2)));
			List<Response> responses = Parallel.run(calls);

			// then the removal is 204
			String outcome = "round " + round + ": "
					+ responses.stream().map(response -> String.valueOf(response.statusCode())).toList();
			assertEquals(204, responses.get(0).statusCode(), outcome);
			// and every other response is 204 or 404, so none is a 500
			for (Response response : responses.subList(1, responses.size())) {
				if (response.statusCode() != 204) {
					assertEquals(404, response.statusCode(), outcome);
					response.then().body("code", equalTo("NOT_FOUND"));
				}
			}
			// and no membership, assignment or access of "Анна" is stored
			assertEquals(List.of(), readGroupMembers().stream()
					.filter(row -> row.studentId().equals(anna))
					.toList(), outcome);
			assertEquals(List.of(), readAssignments().stream()
					.filter(row -> row.studentId().equals(anna))
					.toList(), outcome);
			assertEquals(List.of(), readAccess().stream()
					.filter(row -> row.studentId().equals(anna))
					.toList(), outcome);
		}
	}

	private static Callable<Response> put(TestClient teacher, String path) {
		TestClient client = teacher.snapshot();
		return () -> client.put(path);
	}

	private static Callable<Response> delete(TestClient teacher, String path) {
		TestClient client = teacher.snapshot();
		return () -> client.delete(path);
	}

	@Test
	@DisplayName("[groups/R6-S8] Group writes waiting for the teacher's deactivation")
	void groupWritesWaitingForTheTeachersDeactivation() throws Exception {
		// given teacher A with a group with "Анна", "Boris" outside it, "English B1" with "Greetings" open for the
		// group and "Food" closed, "Анна" assigned with only "Greetings", and a course that is not the group's
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID english = createCourse(teacherA, "English B1", "ru", "en");
		UUID greetings = createLesson(teacherA, english, "Greetings", 1);
		UUID food = createLesson(teacherA, english, "Food", 2);
		UUID literature = createCourse(teacherA, "Литература 9 класс", "ru", "ru");
		UUID group = insertGroup(teacherA, "Morning");
		insertGroupCourse(group, english);
		insertGroupLesson(group, greetings);
		UUID anna = insertOwnStudent(teacherA, "Анна", "anna@example.com");
		UUID boris = insertOwnStudent(teacherA, "Boris", "boris@example.com");
		insertGroupMember(group, anna);
		assignCourse(english, anna);
		createAccess(english, anna, greetings);
		var members = readGroupMembers();
		var assignments = readAssignments();
		var access = readAccess();
		var courseRecords = readGroupCourses();
		var lessonRecords = readGroupLessons();
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A sends the five group writes while another transaction holds the teacher row, and is
		// marked inactive there once all of them wait
		List<Response> responses = behindTheTeacherLock(teacherA, List.of(
				put(teacher, coursePath(group, literature)),
				delete(teacher, coursePath(group, english)),
				put(teacher, groupLessonAccessPath(group, english, food)),
				delete(teacher, groupLessonAccessPath(group, english, greetings)),
				put(teacher, memberPath(group, boris))),
				lock -> lock.execute("update users set active = false where id = ?", teacherA));

		// then all five are 401
		assertEquals(5, responses.size());
		for (Response response : responses) {
			response.then().statusCode(401).body("code", equalTo("UNAUTHENTICATED"));
		}
		// and everything is as before
		assertEquals(members, readGroupMembers());
		assertEquals(assignments, readAssignments());
		assertEquals(access, readAccess());
		assertEquals(courseRecords, readGroupCourses());
		assertEquals(lessonRecords, readGroupLessons());
	}
}
