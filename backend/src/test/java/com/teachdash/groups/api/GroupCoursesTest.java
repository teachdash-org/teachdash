package com.teachdash.groups.api;

import static com.teachdash.groups.support.GroupPaths.FIRST_STUDENT;
import static com.teachdash.groups.support.GroupPaths.SECOND_STUDENT;
import static com.teachdash.groups.support.GroupPaths.assertDone;
import static com.teachdash.groups.support.GroupPaths.coursePath;
import static com.teachdash.groups.support.GroupPaths.coursesPath;
import static com.teachdash.groups.support.GroupPaths.groupLessonAccessPath;
import static com.teachdash.groups.support.GroupPaths.groupLessonsPath;
import static com.teachdash.groups.support.GroupPaths.studentAssignmentPath;
import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;

import com.teachdash.answers.support.AnswersApiTest;
import com.teachdash.support.TestClient;

/** groups R4: the courses of a group. Extends the answers base for its data helpers. */
class GroupCoursesTest extends AnswersApiTest {

	/** "course|student" of an assignment, with its time. */
	private Map<String, Instant> assignmentTimes() {
		var times = new java.util.HashMap<String, Instant>();
		for (AssignmentRow row : readAssignments()) {
			times.put(row.courseId() + "|" + row.studentId(), row.createdAt());
		}
		return times;
	}

	@AfterEach
	void dropTrigger() {
		jdbc.sql("drop trigger if exists fail_group_assignment on course_assignments").update();
		jdbc.sql("drop function if exists fail_group_assignment()").update();
		jdbc.sql("drop sequence if exists group_assignment_failures").update();
	}

	@Test
	@DisplayName("[groups/R4-S1] Assign an English course to a group, also to one without members")
	void assignACourseToAGroupAlsoToOneWithoutMembers() {
		// given teacher A with a course with two lessons, "Morning" with "Anna" and "Boris", an empty group,
		// "Evening" whose only member is "Clara", and a fixed clock
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID course = createCourse(teacherA, "English B1", "ru", "en");
		createLesson(teacherA, course, "Greetings", 1);
		createLesson(teacherA, course, "Food", 2);
		UUID morning = insertGroup(teacherA, "Morning");
		UUID empty = insertGroup(teacherA, "Empty");
		UUID anna = insertOwnStudent(teacherA, "Anna", "anna@example.com");
		UUID boris = insertOwnStudent(teacherA, "Boris", "boris@example.com");
		insertGroupMember(morning, anna);
		insertGroupMember(morning, boris);
		UUID evening = insertGroup(teacherA, "Evening");
		insertGroupMember(evening, insertOwnStudent(teacherA, "Clara", "clara@example.com"));
		TestClient teacher = loggedInAs("a@example.com");
		Instant time = Instant.now(clock);

		// when teacher A assigns the course to "Morning" with a broken body and a repeated query, and to "Empty"
		var toMorning = teacher.put(coursePath(morning, course) + "?x=1&x=2", "{");
		var toEmpty = teacher.put(coursePath(empty, course));

		// then both are 204 with an empty body
		assertDone(toMorning);
		assertDone(toEmpty);
		// and "Morning" and "Empty" each have exactly one course record with the fixed time
		assertEquals(2, readGroupCourses().size());
		assertEquals(Set.of(
				new GroupCourseRow(morning, course, teacherA, time),
				new GroupCourseRow(empty, course, teacherA, time)),
				Set.copyOf(readGroupCourses()));
		// and exactly "Anna" and "Boris" are assigned at that time, so nothing is stored for "Clara"
		assertEquals(2, readAssignments().size());
		assertEquals(Set.of(
				new AssignmentRow(course, anna, teacherA, time),
				new AssignmentRow(course, boris, teacherA, time)),
				Set.copyOf(readAssignments()));
		// and no access and no lesson record is stored
		assertEquals(List.of(), readAccess());
		assertEquals(List.of(), readGroupLessons());
	}

	@Test
	@DisplayName("[groups/R4-S2] A repeated assignment keeps times and assigns an unassigned member again")
	void aRepeatedAssignmentKeepsTimesAndAssignsAnUnassignedMemberAgain() {
		// given teacher A with a course with a lesson, and "Утро" with "Анна", assigned at T0, and "Борис"
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID course = createCourse(teacherA, "Литература 9 класс", "ru", "ru");
		UUID lesson = createLesson(teacherA, course, "Басни Крылова", 1);
		UUID group = insertGroup(teacherA, "Утро");
		UUID anna = insertOwnStudent(teacherA, "Анна", "anna@example.com");
		UUID boris = insertOwnStudent(teacherA, "Борис", "boris@example.com");
		insertGroupMember(group, anna);
		insertGroupMember(group, boris);
		Instant before = Instant.now(clock).minus(Duration.ofDays(1));
		assignCourse(course, anna, before);
		TestClient teacher = loggedInAs("a@example.com");
		Instant time = Instant.now(clock);
		Instant later = time.plus(Duration.ofHours(1));

		// when teacher A assigns the course, opens the lesson, unassigns "Борис" and assigns again an hour later
		var assigned = teacher.put(coursePath(group, course));
		var opened = teacher.put(groupLessonAccessPath(group, course, lesson));
		var unassigned = teacher.delete(studentAssignmentPath(course, boris));
		testClock().advance(Duration.ofHours(1));
		var again = teacher.put(coursePath(group, course));

		// then every response is 204
		for (Response response : List.of(assigned, opened, unassigned, again)) {
			assertDone(response);
		}
		// and exactly one course record with the time T
		assertEquals(List.of(new GroupCourseRow(group, course, teacherA, time)), readGroupCourses());
		// and "Анна" keeps T0 and "Борис" is assigned again with the later time
		assertEquals(Map.of(course + "|" + anna, before, course + "|" + boris, later), assignmentTimes());
		// and the lesson is recorded and open for "Анна" only
		assertEquals(List.of(new GroupLessonRow(group, course, lesson)), readGroupLessons());
		assertEquals(Set.of(key(course, anna, lesson)), accessKeys());
	}

	@Test
	@DisplayName("[groups/R4-S3] Removing a course removes only the group's records of it")
	void removingACourseRemovesOnlyTheGroupsRecordsOfIt() {
		// given teacher A with two courses recorded with an open lesson for "Morning" and "Утро", and "Anna"
		// assigned to both with both lessons open and an answer in "English B1"
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID english = createCourse(teacherA, "English B1", "ru", "en");
		UUID greetings = createLesson(teacherA, english, "Greetings", 1);
		UUID food = createLesson(teacherA, english, "Food", 2);
		UUID literature = createCourse(teacherA, "Литература 9 класс", "ru", "ru");
		UUID fables = createLesson(teacherA, literature, "Басни Крылова", 1);
		UUID morning = insertGroup(teacherA, "Morning");
		UUID utro = insertGroup(teacherA, "Утро");
		for (UUID group : List.of(morning, utro)) {
			insertGroupCourse(group, english);
			insertGroupCourse(group, literature);
			insertGroupLesson(group, greetings);
			insertGroupLesson(group, fables);
		}
		UUID anna = insertOwnStudent(teacherA, "Anna", "anna@example.com");
		insertGroupMember(morning, anna);
		assignCourse(english, anna);
		assignCourse(literature, anna);
		createAccess(english, anna, greetings);
		createAccess(literature, anna, fables);
		UUID part = createPart(teacherA, greetings, "Part", 1);
		UUID item = createItem(teacherA, part, "gap-fill", "{}", 1);
		createAnswer(anna, item, "correct", "[\"hello\"]");
		List<GroupCourseRow> courseRecords = readGroupCourses();
		List<GroupCourseRow> keptCourses = courseRecords.stream()
				.filter(row -> !(row.groupId().equals(morning) && row.courseId().equals(english)))
				.toList();
		List<GroupLessonRow> keptLessons = readGroupLessons().stream()
				.filter(row -> !(row.groupId().equals(morning) && row.courseId().equals(english)))
				.toList();
		assertEquals(List.of(3, 3), List.of(keptCourses.size(), keptLessons.size()));
		var assignments = readAssignments();
		var access = readAccess();
		var answers = readAnswers();
		assertEquals(List.of(2, 2, 1), List.of(assignments.size(), access.size(), answers.size()));
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A removes "English B1" twice, assigns it again and lists its lessons
		var removed = teacher.delete(coursePath(morning, english));
		var coursesAfterRemoval = readGroupCourses();
		var lessonsAfterRemoval = readGroupLessons();
		var assignmentsAfterRemoval = readAssignments();
		var accessAfterRemoval = readAccess();
		var answersAfterRemoval = readAnswers();
		var removedAgain = teacher.delete(coursePath(morning, english));
		var assignedAgain = teacher.put(coursePath(morning, english));
		var lessons = teacher.get(groupLessonsPath(morning, english));

		// then the first removal is 204 and the second is 404
		assertDone(removed);
		assertNotFound(removedAgain);
		// and the first removed only the records of "English B1" for "Morning"
		assertEquals(keptCourses, coursesAfterRemoval);
		assertEquals(keptLessons, lessonsAfterRemoval);
		assertEquals(assignments, assignmentsAfterRemoval);
		assertEquals(access, accessAfterRemoval);
		assertEquals(answers, answersAfterRemoval);
		// and after the new assignment every lesson of "English B1" is listed as not open
		assertDone(assignedAgain);
		lessons.then().statusCode(200);
		assertEquals(List.of(greetings.toString(), food.toString()), lessons.jsonPath().getList("id"));
		assertEquals(List.of(false, false), lessons.jsonPath().getList("open"));
	}

	@Test
	@DisplayName("[groups/R4-S4] The courses of a group are listed by title with current titles")
	void theCoursesOfAGroupAreListedByTitleWithCurrentTitles() {
		// given teacher A with "Morning" holding six courses recorded at known times, an empty group
		// and a course that is not recorded
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID morning = insertGroup(teacherA, "Morning");
		UUID empty = insertGroup(teacherA, "Empty");
		Instant start = Instant.now(clock).truncatedTo(ChronoUnit.MILLIS).minus(Duration.ofDays(1));
		var ids = new java.util.HashMap<String, UUID>();
		var times = new java.util.HashMap<UUID, Instant>();
		int hours = 0;
		for (String title : List.of("Zebra", "alpha", "Beta", "яблоко", "Ёлки", "арбуз")) {
			UUID course = createCourse(teacherA, title, "ru", "en");
			Instant at = start.plus(Duration.ofHours(hours++));
			insertGroupCourse(morning, course, at);
			ids.put(title, course);
			times.put(course, at);
		}
		createCourse(teacherA, "Not recorded", "ru", "en");
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A lists, renames "Zebra" to "Gamma", lists again and lists the empty group
		var first = teacher.get(coursesPath(morning));
		var renamed = teacher.patch("/api/teacher/courses/" + ids.get("Zebra"), Map.of("title", "Gamma"));
		var second = teacher.get(coursesPath(morning));
		var ofEmpty = teacher.get(coursesPath(empty));

		// then the first list has the six courses by title, with exactly the stored values
		first.then().statusCode(200);
		assertCourses(first, List.of("alpha", "Beta", "Zebra", "арбуз", "Ёлки", "яблоко"),
				List.of("alpha", "Beta", "Zebra", "арбуз", "Ёлки", "яблоко"), ids, times);
		// and the second has the new title in its place
		renamed.then().statusCode(200);
		second.then().statusCode(200);
		assertCourses(second, List.of("alpha", "Beta", "Gamma", "арбуз", "Ёлки", "яблоко"),
				List.of("alpha", "Beta", "Zebra", "арбуз", "Ёлки", "яблоко"), ids, times);
		// and the empty group has an empty list
		ofEmpty.then().statusCode(200);
		assertEquals(List.of(), ofEmpty.jsonPath().getList("$"));
	}

	/** The list has these titles in order; {@code recordedAs} names, per item, the title it was recorded under. */
	private static void assertCourses(Response response, List<String> titles, List<String> recordedAs,
			Map<String, UUID> ids, Map<UUID, Instant> times) {
		List<Map<String, Object>> items = response.jsonPath().getList("$");
		assertEquals(titles, items.stream().map(item -> item.get("title")).toList());
		for (int i = 0; i < items.size(); i++) {
			Map<String, Object> item = items.get(i);
			UUID course = ids.get(recordedAs.get(i));
			assertEquals(Set.of("courseId", "title", "assignedAt"), item.keySet());
			assertEquals(course.toString(), item.get("courseId"));
			assertEquals(times.get(course), Instant.parse((String) item.get("assignedAt")));
		}
	}

	@Test
	@DisplayName("[groups/R4-S5] Another teacher's, unknown and malformed ids are not found")
	void foreignUnknownAndMalformedIdsAreNotFound() {
		// given teacher A with "Morning" with a member, a course and an empty group, and teacher B with "Секрет"
		// with a member and "Пусто" without members, both holding "Грамматика"
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		UUID morning = insertGroup(teacherA, "Morning");
		insertGroupMember(morning, insertOwnStudent(teacherA, "Anna", "anna@example.com"));
		UUID english = createCourse(teacherA, "English B1", "ru", "en");
		UUID empty = insertGroup(teacherA, "Empty");
		UUID secret = insertGroup(teacherB, "Секрет");
		UUID gleb = insertOwnStudent(teacherB, "Глеб", "gleb@example.com");
		insertGroupMember(secret, gleb);
		UUID emptyOfB = insertGroup(teacherB, "Пусто");
		UUID grammar = createCourse(teacherB, "Грамматика", "ru", "ru");
		UUID verb = createLesson(teacherB, grammar, "Глагол", 1);
		insertGroupCourse(secret, grammar);
		insertGroupCourse(emptyOfB, grammar);
		assignCourse(grammar, gleb);
		createAccess(grammar, gleb, verb);
		var courseRecords = readGroupCourses();
		var assignments = readAssignments();
		var access = readAccess();
		assertEquals(List.of(2, 1, 1), List.of(courseRecords.size(), assignments.size(), access.size()));
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A uses foreign, unknown, malformed and blank ids at each level
		List<Response> responses = new ArrayList<>();
		for (Object group : List.of(secret, UUID.randomUUID(), "not-a-uuid")) {
			responses.add(teacher.put(coursePath(group, english)));
			responses.add(teacher.delete(coursePath(group, english)));
			responses.add(teacher.get(coursesPath(group)));
		}
		responses.add(teacher.putWithoutUrlEncoding(coursePath("%20", english)));
		responses.add(teacher.deleteWithoutUrlEncoding(coursePath("%20", english)));
		responses.add(teacher.getWithoutUrlEncoding(coursesPath("%20")));
		responses.add(teacher.put(coursePath(emptyOfB, english)));
		responses.add(teacher.delete(coursePath(emptyOfB, grammar)));
		responses.add(teacher.put(coursePath(empty, grammar)));
		responses.add(teacher.delete(coursePath(empty, grammar)));
		for (Object course : List.of(grammar, UUID.randomUUID(), "not-a-uuid")) {
			responses.add(teacher.put(coursePath(morning, course)));
			responses.add(teacher.delete(coursePath(morning, course)));
		}
		responses.add(teacher.putWithoutUrlEncoding(coursePath(morning, "%20")));
		responses.add(teacher.deleteWithoutUrlEncoding(coursePath(morning, "%20")));

		// then every response is 404 without errors and without teacher B's names
		assertEquals(24, responses.size());
		for (Response response : responses) {
			assertNotFound(response);
			String body = new String(response.asByteArray(), StandardCharsets.UTF_8);
			for (String name : List.of("Секрет", "Пусто", "Грамматика")) {
				assertFalse(body.contains(name));
			}
		}
		// and no course record, assignment or access is added or removed
		assertEquals(courseRecords, readGroupCourses());
		assertEquals(assignments, readAssignments());
		assertEquals(access, readAccess());
	}

	@Test
	@DisplayName("[groups/R4-S6] Records go with the lesson, the course and the teacher's deactivation")
	void recordsGoWithTheLessonTheCourseAndTheTeachersDeactivation() {
		// given teacher A with "Morning" holding two courses with open lessons, and teacher B with a group
		// holding a course with an open lesson
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		UUID morning = insertGroup(teacherA, "Morning");
		UUID english = createCourse(teacherA, "English B1", "ru", "en");
		UUID greetings = createLesson(teacherA, english, "Greetings", 1);
		UUID food = createLesson(teacherA, english, "Food", 2);
		UUID literature = createCourse(teacherA, "Литература 9 класс", "ru", "ru");
		UUID fables = createLesson(teacherA, literature, "Басни Крылова", 1);
		insertGroupCourse(morning, english);
		insertGroupCourse(morning, literature);
		insertGroupLesson(morning, greetings);
		insertGroupLesson(morning, food);
		insertGroupLesson(morning, fables);
		UUID groupOfB = insertGroup(teacherB, "Evening");
		UUID courseOfB = createCourse(teacherB, "Maths", "ru", "ru");
		UUID lessonOfB = createLesson(teacherB, courseOfB, "Algebra", 1);
		insertGroupCourse(groupOfB, courseOfB);
		insertGroupLesson(groupOfB, lessonOfB);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient admin = loggedInAdmin();
		var coursesOfA = readGroupCourses().stream().filter(row -> row.groupId().equals(morning)).toList();
		var coursesOfB = readGroupCourses().stream().filter(row -> row.groupId().equals(groupOfB)).toList();
		var lessonsOfB = Set.of(new GroupLessonRow(groupOfB, courseOfB, lessonOfB));

		// when teacher A deletes "Food" and then "English B1", and the admin deactivates teacher A
		var lessonDeleted = teacher.delete("/api/teacher/courses/" + english + "/lessons/" + food);
		var coursesAfterLesson = Set.copyOf(readGroupCourses());
		var lessonsAfterLesson = Set.copyOf(readGroupLessons());
		var courseDeleted = teacher.delete("/api/teacher/courses/" + english);
		var coursesAfterCourse = Set.copyOf(readGroupCourses());
		var lessonsAfterCourse = Set.copyOf(readGroupLessons());
		var deactivated = admin.post("/api/admin/teachers/" + teacherA + "/deactivate");

		// then all three are successful
		assertDone(lessonDeleted);
		assertDone(courseDeleted);
		assertDone(deactivated);
		// and after the first only the record of "Food" is gone
		var all = new java.util.HashSet<>(coursesOfA);
		all.addAll(coursesOfB);
		assertEquals(all, coursesAfterLesson);
		assertEquals(Set.of(
				new GroupLessonRow(morning, english, greetings),
				new GroupLessonRow(morning, literature, fables),
				new GroupLessonRow(groupOfB, courseOfB, lessonOfB)),
				lessonsAfterLesson);
		// and after the second only the records of "Литература 9 класс" remain for teacher A
		all.removeIf(row -> row.courseId().equals(english));
		assertEquals(all, coursesAfterCourse);
		assertEquals(Set.of(
				new GroupLessonRow(morning, literature, fables),
				new GroupLessonRow(groupOfB, courseOfB, lessonOfB)),
				lessonsAfterCourse);
		// and after the third teacher A has no record, and teacher B's records are unchanged
		assertEquals(coursesOfB, readGroupCourses());
		assertEquals(lessonsOfB, Set.copyOf(readGroupLessons()));
	}

	@Test
	@DisplayName("[groups/R4-S7] Only active teachers use the courses of a group")
	void onlyActiveTeachersUseTheCoursesOfAGroup() {
		// given a group of teacher A with a member and a recorded course, a second course, an admin, a student,
		// teacher A deactivated in the database, a client without a session, one without session and CSRF token,
		// and teacher B
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		createTeacher("b@example.com", "teacher-pass-1");
		UUID group = insertGroup(teacherA, "Beginners");
		UUID anna = insertOwnStudent(teacherA, "Anna", "anna@example.com");
		insertGroupMember(group, anna);
		UUID recorded = createCourse(teacherA, "English B1", "ru", "en");
		UUID unrecorded = createCourse(teacherA, "Литература 9 класс", "ru", "ru");
		insertGroupCourse(group, recorded);
		assignCourse(recorded, anna);
		var courseRecords = readGroupCourses();
		var assignments = readAssignments();
		assertEquals(List.of(1, 1), List.of(courseRecords.size(), assignments.size()));
		TestClient admin = loggedInAdmin();
		createStudent("student@example.com", "student-pass-1");
		TestClient student = loggedInAs("student@example.com");
		TestClient deactivated = loggedInAs("a@example.com");
		jdbc.sql("update users set active = false where id = :id").param("id", teacherA).update();
		TestClient anonymous = newClient();
		TestClient neither = newClient().withoutCsrfHeader();
		TestClient clientB = loggedInAs("b@example.com");

		// when each of them assigns, removes and lists, two clients write without a CSRF token,
		// and teacher B then does so with it
		List<Response> forbidden = new ArrayList<>();
		List<Response> unauthenticated = new ArrayList<>();
		for (TestClient client : List.of(admin, student, deactivated, anonymous)) {
			List<Response> target = client == admin || client == student ? forbidden : unauthenticated;
			target.add(client.put(coursePath(group, unrecorded)));
			target.add(client.delete(coursePath(group, recorded)));
			target.add(client.get(coursesPath(group)));
			target.add(client.put(coursePath("not-a-uuid", "not-a-uuid")));
			target.add(client.delete(coursePath("not-a-uuid", "not-a-uuid")));
			target.add(client.get(coursesPath("not-a-uuid")));
		}
		List<Response> noToken = new ArrayList<>();
		for (TestClient client : List.of(clientB.snapshot().withoutCsrfHeader(), neither)) {
			noToken.add(client.put(coursePath(group, unrecorded)));
			noToken.add(client.delete(coursePath(group, recorded)));
		}
		var assignOfB = clientB.put(coursePath(group, unrecorded));
		var removeOfB = clientB.delete(coursePath(group, recorded));
		var listOfB = clientB.get(coursesPath(group));

		// then the admin's and the student's responses are 403 FORBIDDEN
		for (Response response : forbidden) {
			response.then().statusCode(403).body("code", equalTo("FORBIDDEN"));
		}
		// and the deactivated teacher's and the client's are 401
		for (Response response : unauthenticated) {
			response.then().statusCode(401).body("code", equalTo("UNAUTHENTICATED"));
		}
		// and the writes without a token are refused
		for (Response response : noToken) {
			response.then().statusCode(403).body("code", equalTo("CSRF_INVALID"));
		}
		// and teacher B's requests are not found
		for (Response response : List.of(assignOfB, removeOfB, listOfB)) {
			response.then().statusCode(404).body("code", equalTo("NOT_FOUND"));
		}
		// and the records and assignments are unchanged
		assertEquals(courseRecords, readGroupCourses());
		assertEquals(assignments, readAssignments());
	}

	@Test
	@DisplayName("[groups/R4-S8] A failure at one member stores nothing")
	void aFailureAtOneMemberStoresNothing() {
		// given teacher A with a course and a group of two members, and a trigger that fails the assignment
		// of the second member in id order once the first member is assigned
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID course = createCourse(teacherA, "English B1", "ru", "en");
		UUID group = insertGroup(teacherA, "Morning");
		insertOwnStudent(FIRST_STUDENT, teacherA, "Анна", "anna@example.com");
		insertOwnStudent(SECOND_STUDENT, teacherA, "Boris", "boris@example.com");
		insertGroupMember(group, FIRST_STUDENT);
		insertGroupMember(group, SECOND_STUDENT);
		// the sequence is not rolled back, so it counts the failures that the trigger raised
		jdbc.sql("create sequence group_assignment_failures").update();
		jdbc.sql("""
				create function fail_group_assignment() returns trigger as $$
				begin
					if new.student_id = '%2$s'::uuid and exists (select 1 from course_assignments
							where student_id = '%1$s'::uuid and course_id = new.course_id) then
						perform nextval('group_assignment_failures');
						raise exception 'the assignment of the second member fails after the first';
					end if;
					return new;
				end $$ language plpgsql
				""".formatted(FIRST_STUDENT, SECOND_STUDENT)).update();
		jdbc.sql("""
				create trigger fail_group_assignment before insert on course_assignments
				for each row execute function fail_group_assignment()
				""").update();
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A assigns the course to the group
		var response = teacher.put(coursePath(group, course));

		// then the response is 500
		response.then().statusCode(500);
		// and it failed at the second member, after the first member's assignment
		assertTrue(jdbc.sql("select is_called and last_value = 1 from group_assignment_failures")
				.query(Boolean.class)
				.single());
		// and neither the course record nor the first member's assignment is stored
		assertEquals(List.of(), readGroupCourses());
		assertEquals(List.of(), readAssignments());
	}
}
