package com.teachdash.groups.api;

import static com.teachdash.groups.support.GroupPaths.FIRST_STUDENT;
import static com.teachdash.groups.support.GroupPaths.SECOND_STUDENT;
import static com.teachdash.groups.support.GroupPaths.assertDone;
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

/** groups R5: the lessons open for a group. Extends the answers base for its data helpers. */
class GroupLessonAccessTest extends AnswersApiTest {

	private static final String STUDENT_SESSION = "/api/student/live-session";

	private static final String CURRENT_SESSION = "/api/teacher/live-sessions/current";

	/** The stored homework with its items, one JSON text per row. */
	private List<String> readHomework() {
		return jdbc.sql("""
				select to_jsonb(h)::text || to_jsonb(i)::text
				from homework h join homework_items i on i.homework_id = h.id
				order by h.id, i.item_id
				""")
				.query(String.class)
				.list();
	}

	@AfterEach
	void dropTrigger() {
		jdbc.sql("drop trigger if exists fail_group_access on lesson_access").update();
		jdbc.sql("drop function if exists fail_group_access()").update();
		jdbc.sql("drop sequence if exists group_access_failures").update();
	}

	@Test
	@DisplayName("[groups/R5-S1] Open a lesson for every member, a repeat changes nothing")
	void openALessonForEveryMemberARepeatChangesNothing() {
		// given teacher A with a course with two lessons recorded for "Morning", both members assigned,
		// "Greetings" open for "Anna" since T, "Empty" without members and "Evening" with the only member "Clara",
		// both holding the course, "Clara" assigned to it, and the clock later
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID course = createCourse(teacherA, "English B1", "ru", "en");
		UUID greetings = createLesson(teacherA, course, "Greetings", 1);
		createLesson(teacherA, course, "Food", 2);
		UUID group = insertGroup(teacherA, "Morning");
		insertGroupCourse(group, course);
		UUID anna = insertOwnStudent(teacherA, "Anna", "anna@example.com");
		UUID boris = insertOwnStudent(teacherA, "Boris", "boris@example.com");
		insertGroupMember(group, anna);
		insertGroupMember(group, boris);
		assignCourse(course, anna);
		assignCourse(course, boris);
		Instant before = Instant.now(clock).minus(Duration.ofDays(1));
		createAccess(course, anna, greetings, before);
		UUID empty = insertGroup(teacherA, "Empty");
		insertGroupCourse(empty, course);
		UUID evening = insertGroup(teacherA, "Evening");
		insertGroupCourse(evening, course);
		UUID clara = insertOwnStudent(teacherA, "Clara", "clara@example.com");
		insertGroupMember(evening, clara);
		assignCourse(course, clara);
		TestClient teacher = loggedInAs("a@example.com");
		Instant time = Instant.now(clock);

		// when teacher A opens "Greetings" for "Morning", again an hour later, and for "Empty"
		var opened = teacher.put(groupLessonAccessPath(group, course, greetings));
		testClock().advance(Duration.ofHours(1));
		var again = teacher.put(groupLessonAccessPath(group, course, greetings));
		var ofEmpty = teacher.put(groupLessonAccessPath(empty, course, greetings));

		// then all three are 204 with an empty body
		assertDone(opened);
		assertDone(again);
		assertDone(ofEmpty);
		// and exactly one lesson record for "Morning" and one for "Empty", none for "Evening"
		assertEquals(2, readGroupLessons().size());
		assertEquals(Set.of(
				new GroupLessonRow(group, course, greetings),
				new GroupLessonRow(empty, course, greetings)),
				Set.copyOf(readGroupLessons()));
		// and "Anna" keeps T, "Boris" has the time of the first call, "Food" is closed for both, and nothing is
		// open for "Clara"
		assertEquals(2, readAccess().size());
		assertEquals(Set.of(
				new AccessRow(course, anna, greetings, before),
				new AccessRow(course, boris, greetings, time)),
				Set.copyOf(readAccess()));
	}

	@Test
	@DisplayName("[groups/R5-S2] Closing closes the lesson for every member and keeps their work")
	void closingClosesTheLessonForEveryMemberAndKeepsTheirWork() {
		// given teacher A with a course with two lessons recorded for "Утро" and "Вечер", "Анна" and "Борис"
		// assigned, "Басни" open for both and recorded for both groups, "Анна" with an answer and homework on it,
		// "Пушкин" opened for "Анна" one by one, "Вера", a member of "Вечер" only, assigned, with "Басни" open,
		// and "Пусто" without members holding the course with "Басни" recorded
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID course = createCourse(teacherA, "Литература 9 класс", "ru", "ru");
		UUID fables = createLesson(teacherA, course, "Басни", 1);
		UUID pushkin = createLesson(teacherA, course, "Пушкин", 2);
		UUID utro = insertGroup(teacherA, "Утро");
		UUID vecher = insertGroup(teacherA, "Вечер");
		insertGroupCourse(utro, course);
		insertGroupCourse(vecher, course);
		insertGroupLesson(utro, fables);
		insertGroupLesson(vecher, fables);
		UUID anna = insertOwnStudent(teacherA, "Анна", "anna@example.com");
		UUID boris = insertOwnStudent(teacherA, "Борис", "boris@example.com");
		insertGroupMember(utro, anna);
		insertGroupMember(utro, boris);
		insertGroupMember(vecher, boris);
		assignCourse(course, anna);
		assignCourse(course, boris);
		createAccess(course, anna, fables);
		createAccess(course, boris, fables);
		createAccess(course, anna, pushkin);
		UUID vera = insertOwnStudent(teacherA, "Вера", "vera@example.com");
		insertGroupMember(vecher, vera);
		assignCourse(course, vera);
		createAccess(course, vera, fables);
		UUID pusto = insertGroup(teacherA, "Пусто");
		insertGroupCourse(pusto, course);
		insertGroupLesson(pusto, fables);
		UUID part = createPart(teacherA, fables, "Part", 1);
		UUID item = createItem(teacherA, part, "gap-fill", "{}", 1);
		createAnswer(anna, item, "correct", "[\"ворона\"]");
		createHomework(teacherA, course, anna, item);
		var answers = readAnswers();
		var homework = readHomework();
		var assignments = readAssignments();
		var courseRecords = readGroupCourses();
		assertEquals(List.of(1, 1, 3, 3),
				List.of(answers.size(), homework.size(), assignments.size(), courseRecords.size()));
		assertEquals(4, readAccess().size());
		assertEquals(3, readGroupLessons().size());
		var accessOfVera = readAccess().stream().filter(row -> row.studentId().equals(vera)).toList();
		assertEquals(1, accessOfVera.size());
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A closes "Басни" and then "Пушкин" for "Утро", and "Басни" for "Пусто"
		var closedFables = teacher.delete(groupLessonAccessPath(utro, course, fables));
		var closedPushkin = teacher.delete(groupLessonAccessPath(utro, course, pushkin));
		var closedOfEmpty = teacher.delete(groupLessonAccessPath(pusto, course, fables));

		// then every response is 204
		assertDone(closedFables);
		assertDone(closedPushkin);
		assertDone(closedOfEmpty);
		// and both lessons are closed for "Анна" and "Борис", and "Басни" stays open for "Вера"
		assertEquals(accessOfVera, readAccess());
		// and "Утро" and "Пусто" have no lesson record and the one of "Вечер" stays
		assertEquals(List.of(new GroupLessonRow(vecher, course, fables)), readGroupLessons());
		assertEquals(courseRecords, readGroupCourses());
		// and the answer, the homework and the assignments are unchanged
		assertEquals(answers, readAnswers());
		assertEquals(homework, readHomework());
		assertEquals(assignments, readAssignments());
	}

	@Test
	@DisplayName("[groups/R5-S3] Closing removes the member from a live session of the lesson")
	void closingRemovesTheMemberFromALiveSessionOfTheLesson() {
		// given teacher A with a lesson recorded as open for a group with "Anna", "Борис" outside the group,
		// and a live session on the lesson with both
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID course = createCourse(teacherA, "English B1", "ru", "en");
		UUID lesson = createLesson(teacherA, course, "Greetings", 1);
		UUID group = insertGroup(teacherA, "Morning");
		insertGroupCourse(group, course);
		insertGroupLesson(group, lesson);
		UUID anna = insertOwnStudent(teacherA, "Anna", "anna@example.com");
		UUID boris = insertOwnStudent(teacherA, "Борис", "boris@example.com");
		insertGroupMember(group, anna);
		assignCourse(course, anna);
		assignCourse(course, boris);
		createAccess(course, anna, lesson);
		createAccess(course, boris, lesson);
		startLiveSession(teacherA, course, lesson, anna, boris);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient annaClient = loggedInAs("anna@example.com");
		TestClient borisClient = loggedInAs("boris@example.com");

		// when teacher A closes the lesson for the group, both students read the session and teacher A the current one
		var closed = teacher.delete(groupLessonAccessPath(group, course, lesson));
		var ofAnna = annaClient.get(STUDENT_SESSION);
		var ofBoris = borisClient.get(STUDENT_SESSION);
		var current = teacher.get(CURRENT_SESSION);

		// then the close is 204, "Anna" reads 204 and "Борис" 200
		assertDone(closed);
		ofAnna.then().statusCode(204);
		ofBoris.then().statusCode(200);
		// and the session goes on with "Борис" only
		current.then().statusCode(200).body("endedAt", equalTo(null));
		List<Map<String, Object>> participants = current.jsonPath().getList("participants");
		assertEquals(List.of(Map.of("studentId", boris.toString(), "name", "Борис")), participants);
	}

	@Test
	@DisplayName("[groups/R5-S4] A member without the course assignment is skipped until assigned again")
	void aMemberWithoutTheCourseAssignmentIsSkippedUntilAssignedAgain() {
		// given teacher A with a course recorded for a group with "Anna" and "Борис", "Борис" not assigned to it
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID course = createCourse(teacherA, "English B1", "ru", "en");
		UUID lesson = createLesson(teacherA, course, "Greetings", 1);
		UUID group = insertGroup(teacherA, "Morning");
		insertGroupCourse(group, course);
		UUID anna = insertOwnStudent(teacherA, "Anna", "anna@example.com");
		UUID boris = insertOwnStudent(teacherA, "Борис", "boris@example.com");
		insertGroupMember(group, anna);
		insertGroupMember(group, boris);
		assignCourse(course, anna);
		var assignments = readAssignments();
		TestClient teacher = loggedInAs("a@example.com");
		Instant time = Instant.now(clock);

		// when teacher A opens a lesson for the group, assigns "Борис", opens it again an hour later and closes it
		var opened = teacher.put(groupLessonAccessPath(group, course, lesson));
		var accessAfterOpen = readAccess();
		var assignmentsAfterOpen = readAssignments();
		var recordsAfterOpen = readGroupLessons();
		var assigned = teacher.put(studentAssignmentPath(course, boris));
		testClock().advance(Duration.ofHours(1));
		var openedAgain = teacher.put(groupLessonAccessPath(group, course, lesson));
		var accessAfterSecondOpen = readAccess();
		var assignmentsAfterSecondOpen = readAssignments();
		var closed = teacher.delete(groupLessonAccessPath(group, course, lesson));

		// then all four are 204
		for (Response response : List.of(opened, assigned, openedAgain, closed)) {
			assertDone(response);
		}
		// and after the first open only "Anna" has the lesson, "Борис" has no assignment, and the record is stored
		assertEquals(List.of(new AccessRow(course, anna, lesson, time)), accessAfterOpen);
		assertEquals(assignments, assignmentsAfterOpen);
		assertEquals(List.of(new GroupLessonRow(group, course, lesson)), recordsAfterOpen);
		// and after the second open "Борис" has it too and the time of "Anna" is unchanged
		assertEquals(2, accessAfterSecondOpen.size());
		assertEquals(Set.of(
				new AccessRow(course, anna, lesson, time),
				new AccessRow(course, boris, lesson, time.plus(Duration.ofHours(1)))),
				Set.copyOf(accessAfterSecondOpen));
		// and after the close neither has access, both stay assigned and the group has no record
		assertEquals(List.of(), readAccess());
		assertEquals(2, assignmentsAfterSecondOpen.size());
		assertEquals(assignmentsAfterSecondOpen, readAssignments());
		assertEquals(List.of(), readGroupLessons());
	}

	@Test
	@DisplayName("[groups/R5-S5] The lessons of a group's course are listed with the group's state")
	void theLessonsOfAGroupsCourseAreListedWithTheGroupsState() {
		// given teacher A with a course with three lessons recorded for a group, "Food" open for the group
		// and closed for "Boris" one by one
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID course = createCourse(teacherA, "English B1", "ru", "en");
		UUID greetings = createLesson(teacherA, course, "Greetings", 1);
		UUID food = createLesson(teacherA, course, "Food", 2);
		UUID travel = createLesson(teacherA, course, "Travel", 3);
		UUID group = insertGroup(teacherA, "Morning");
		insertGroupCourse(group, course);
		insertGroupLesson(group, food);
		UUID anna = insertOwnStudent(teacherA, "Anna", "anna@example.com");
		UUID boris = insertOwnStudent(teacherA, "Boris", "boris@example.com");
		insertGroupMember(group, anna);
		insertGroupMember(group, boris);
		assignCourse(course, anna);
		assignCourse(course, boris);
		createAccess(course, anna, food);
		TestClient teacher = loggedInAs("a@example.com");
		String lessonsOfCourse = "/api/teacher/courses/" + course + "/lessons";

		// when teacher A lists, adds "Москва", moves "Travel" to position 1 and lists again
		var first = teacher.get(groupLessonsPath(group, course));
		var added = teacher.post(lessonsOfCourse, Map.of("title", "Москва"));
		var moved = teacher.patch(lessonsOfCourse + "/" + travel + "/position", Map.of("position", 1));
		var second = teacher.get(groupLessonsPath(group, course));

		// then the first list has the three lessons at positions 1 to 3, only "Food" open
		first.then().statusCode(200);
		assertEquals(List.of(
				lessonItem(greetings, "Greetings", 1, false),
				lessonItem(food, "Food", 2, true),
				lessonItem(travel, "Travel", 3, false)),
				first.jsonPath().<Map<String, Object>>getList("$"));
		// and the second is in the new order, "Москва" not open
		added.then().statusCode(201);
		moved.then().statusCode(200);
		second.then().statusCode(200);
		assertEquals(List.of(
				lessonItem(travel, "Travel", 1, false),
				lessonItem(greetings, "Greetings", 2, false),
				lessonItem(food, "Food", 3, true),
				lessonItem(UUID.fromString(added.jsonPath().getString("id")), "Москва", 4, false)),
				second.jsonPath().<Map<String, Object>>getList("$"));
	}

	private static Map<String, Object> lessonItem(UUID id, String title, int position, boolean open) {
		return Map.of("id", id.toString(), "title", title, "position", position, "open", open);
	}

	@Test
	@DisplayName("[groups/R5-S6] Ids that do not belong are not found and change nothing")
	void idsThatDoNotBelongAreNotFoundAndChangeNothing() {
		// given teacher A with "Morning" holding "English B1" with "Greetings" open, the course "Maths" not
		// recorded, "Empty" without members holding "English B1", and teacher B with "Секрет" with a member
		// and "Пусто" without, both holding "Грамматика" with "Глагол" open
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		UUID english = createCourse(teacherA, "English B1", "ru", "en");
		UUID greetings = createLesson(teacherA, english, "Greetings", 1);
		UUID maths = createCourse(teacherA, "Maths", "ru", "ru");
		UUID algebra = createLesson(teacherA, maths, "Algebra", 1);
		UUID morning = insertGroup(teacherA, "Morning");
		UUID empty = insertGroup(teacherA, "Empty");
		UUID anna = insertOwnStudent(teacherA, "Anna", "anna@example.com");
		insertGroupMember(morning, anna);
		for (UUID group : List.of(morning, empty)) {
			insertGroupCourse(group, english);
			insertGroupLesson(group, greetings);
		}
		assignCourse(english, anna);
		assignCourse(maths, anna);
		createAccess(english, anna, greetings);
		createAccess(maths, anna, algebra);
		UUID grammar = createCourse(teacherB, "Грамматика", "ru", "ru");
		UUID verb = createLesson(teacherB, grammar, "Глагол", 1);
		UUID secret = insertGroup(teacherB, "Секрет");
		UUID emptyOfB = insertGroup(teacherB, "Пусто");
		UUID gleb = insertOwnStudent(teacherB, "Глеб", "gleb@example.com");
		insertGroupMember(secret, gleb);
		for (UUID group : List.of(secret, emptyOfB)) {
			insertGroupCourse(group, grammar);
			insertGroupLesson(group, verb);
		}
		assignCourse(grammar, gleb);
		createAccess(grammar, gleb, verb);
		var courseRecords = readGroupCourses();
		var lessonRecords = readGroupLessons();
		var assignments = readAssignments();
		var access = readAccess();
		assertEquals(List.of(4, 4, 3, 3),
				List.of(courseRecords.size(), lessonRecords.size(), assignments.size(), access.size()));
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A uses foreign, unknown, malformed and blank ids at each level
		List<Response> responses = new ArrayList<>();
		addAll(responses, teacher, secret, grammar, verb);
		addAll(responses, teacher, emptyOfB, grammar, verb);
		addAll(responses, teacher, UUID.randomUUID(), english, greetings);
		addAll(responses, teacher, "not-a-uuid", english, greetings);
		responses.add(teacher.putWithoutUrlEncoding(groupLessonAccessPath("%20", english, greetings)));
		responses.add(teacher.deleteWithoutUrlEncoding(groupLessonAccessPath("%20", english, greetings)));
		responses.add(teacher.getWithoutUrlEncoding(groupLessonsPath("%20", english)));
		addAll(responses, teacher, morning, maths, algebra);
		addAll(responses, teacher, morning, grammar, verb);
		addAll(responses, teacher, morning, UUID.randomUUID(), greetings);
		addAll(responses, teacher, morning, "not-a-uuid", greetings);
		responses.add(teacher.putWithoutUrlEncoding(groupLessonAccessPath(morning, "%20", greetings)));
		responses.add(teacher.deleteWithoutUrlEncoding(groupLessonAccessPath(morning, "%20", greetings)));
		responses.add(teacher.getWithoutUrlEncoding(groupLessonsPath(morning, "%20")));
		for (Object lesson : List.of(algebra, verb, UUID.randomUUID(), "not-a-uuid")) {
			responses.add(teacher.put(groupLessonAccessPath(morning, english, lesson)));
			responses.add(teacher.delete(groupLessonAccessPath(morning, english, lesson)));
		}
		responses.add(teacher.putWithoutUrlEncoding(groupLessonAccessPath(morning, english, "%20")));
		responses.add(teacher.deleteWithoutUrlEncoding(groupLessonAccessPath(morning, english, "%20")));
		addAll(responses, teacher, empty, maths, algebra);
		addAll(responses, teacher, empty, grammar, verb);
		for (Object lesson : List.of(algebra, verb)) {
			responses.add(teacher.put(groupLessonAccessPath(empty, english, lesson)));
			responses.add(teacher.delete(groupLessonAccessPath(empty, english, lesson)));
		}

		// then every response is 404 without errors and without teacher B's names
		assertEquals(50, responses.size());
		for (Response response : responses) {
			assertNotFound(response);
			String body = new String(response.asByteArray(), StandardCharsets.UTF_8);
			for (String name : List.of("Секрет", "Пусто", "Грамматика", "Глагол")) {
				assertFalse(body.contains(name));
			}
		}
		// and every record and access is unchanged
		assertEquals(courseRecords, readGroupCourses());
		assertEquals(lessonRecords, readGroupLessons());
		assertEquals(assignments, readAssignments());
		assertEquals(access, readAccess());
	}

	/** Open, close and list for the given ids. */
	private static void addAll(List<Response> responses, TestClient client, Object group, Object course,
			Object lesson) {
		responses.add(client.put(groupLessonAccessPath(group, course, lesson)));
		responses.add(client.delete(groupLessonAccessPath(group, course, lesson)));
		responses.add(client.get(groupLessonsPath(group, course)));
	}

	@Test
	@DisplayName("[groups/R5-S7] Only active teachers use the lessons of a group")
	void onlyActiveTeachersUseTheLessonsOfAGroup() {
		// given a group of teacher A with a member and one without, both holding a course with an open and a
		// closed lesson, an admin, a student, teacher A deactivated in the database, a client without a session,
		// one without session and CSRF token, and teacher B
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		createTeacher("b@example.com", "teacher-pass-1");
		UUID course = createCourse(teacherA, "English B1", "ru", "en");
		UUID open = createLesson(teacherA, course, "Greetings", 1);
		UUID shut = createLesson(teacherA, course, "Food", 2);
		UUID group = insertGroup(teacherA, "Morning");
		UUID empty = insertGroup(teacherA, "Empty");
		for (UUID each : List.of(group, empty)) {
			insertGroupCourse(each, course);
			insertGroupLesson(each, open);
		}
		UUID anna = insertOwnStudent(teacherA, "Anna", "anna@example.com");
		insertGroupMember(group, anna);
		assignCourse(course, anna);
		createAccess(course, anna, open);
		var courseRecords = readGroupCourses();
		var lessonRecords = readGroupLessons();
		var assignments = readAssignments();
		var access = readAccess();
		assertEquals(List.of(2, 2, 1, 1),
				List.of(courseRecords.size(), lessonRecords.size(), assignments.size(), access.size()));
		TestClient admin = loggedInAdmin();
		createStudent("student@example.com", "student-pass-1");
		TestClient student = loggedInAs("student@example.com");
		TestClient deactivated = loggedInAs("a@example.com");
		jdbc.sql("update users set active = false where id = :id").param("id", teacherA).update();
		TestClient anonymous = newClient();
		TestClient neither = newClient().withoutCsrfHeader();
		TestClient clientB = loggedInAs("b@example.com");

		// when each of them opens, closes and lists, two clients write without a CSRF token,
		// and teacher B then does so with it
		List<Response> forbidden = new ArrayList<>();
		List<Response> unauthenticated = new ArrayList<>();
		for (TestClient client : List.of(admin, student, deactivated, anonymous)) {
			List<Response> target = client == admin || client == student ? forbidden : unauthenticated;
			for (UUID each : List.of(group, empty)) {
				target.add(client.put(groupLessonAccessPath(each, course, shut)));
				target.add(client.delete(groupLessonAccessPath(each, course, open)));
				target.add(client.get(groupLessonsPath(each, course)));
			}
			addAll(target, client, "not-a-uuid", "not-a-uuid", "not-a-uuid");
		}
		List<Response> noToken = new ArrayList<>();
		for (TestClient client : List.of(clientB.snapshot().withoutCsrfHeader(), neither)) {
			for (UUID each : List.of(group, empty)) {
				noToken.add(client.put(groupLessonAccessPath(each, course, shut)));
				noToken.add(client.delete(groupLessonAccessPath(each, course, open)));
			}
		}
		List<Response> ofB = new ArrayList<>();
		for (UUID each : List.of(group, empty)) {
			ofB.add(clientB.put(groupLessonAccessPath(each, course, shut)));
			ofB.add(clientB.delete(groupLessonAccessPath(each, course, open)));
			ofB.add(clientB.get(groupLessonsPath(each, course)));
		}

		// then the admin's and the student's responses are 403 FORBIDDEN
		assertEquals(18, forbidden.size());
		for (Response response : forbidden) {
			response.then().statusCode(403).body("code", equalTo("FORBIDDEN"));
		}
		// and the deactivated teacher's and the client's are 401
		assertEquals(18, unauthenticated.size());
		for (Response response : unauthenticated) {
			response.then().statusCode(401).body("code", equalTo("UNAUTHENTICATED"));
		}
		// and the writes without a token are refused
		for (Response response : noToken) {
			response.then().statusCode(403).body("code", equalTo("CSRF_INVALID"));
		}
		// and teacher B's requests are not found
		for (Response response : ofB) {
			response.then().statusCode(404).body("code", equalTo("NOT_FOUND"));
		}
		// and the records and access are unchanged
		assertEquals(courseRecords, readGroupCourses());
		assertEquals(lessonRecords, readGroupLessons());
		assertEquals(assignments, readAssignments());
		assertEquals(access, readAccess());
	}

	@Test
	@DisplayName("[groups/R5-S8] A failure at one member changes nothing")
	void aFailureAtOneMemberChangesNothing() {
		// given teacher A with a group of two members, "Greetings" closed, "Food" open for the group and both,
		// and a trigger that fails the change of the second member's access once the first member's is made
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID course = createCourse(teacherA, "English B1", "ru", "en");
		UUID greetings = createLesson(teacherA, course, "Greetings", 1);
		UUID food = createLesson(teacherA, course, "Food", 2);
		UUID group = insertGroup(teacherA, "Morning");
		insertGroupCourse(group, course);
		insertGroupLesson(group, food);
		insertOwnStudent(FIRST_STUDENT, teacherA, "Анна", "anna@example.com");
		insertOwnStudent(SECOND_STUDENT, teacherA, "Boris", "boris@example.com");
		for (UUID student : List.of(FIRST_STUDENT, SECOND_STUDENT)) {
			insertGroupMember(group, student);
			assignCourse(course, student);
			createAccess(course, student, food);
		}
		var lessonRecords = readGroupLessons();
		var access = readAccess();
		assertEquals(List.of(1, 2), List.of(lessonRecords.size(), access.size()));
		// the sequence is not rolled back, so it counts the failures that the trigger raised
		jdbc.sql("create sequence group_access_failures").update();
		jdbc.sql("""
				create function fail_group_access() returns trigger as $$
				begin
					if tg_op = 'INSERT' then
						if new.student_id = '%2$s'::uuid and exists (select 1 from lesson_access
								where student_id = '%1$s'::uuid and lesson_id = new.lesson_id) then
							perform nextval('group_access_failures');
							raise exception 'the open of the second member fails after the first';
						end if;
						return new;
					end if;
					if old.student_id = '%2$s'::uuid and not exists (select 1 from lesson_access
							where student_id = '%1$s'::uuid and lesson_id = old.lesson_id) then
						perform nextval('group_access_failures');
						raise exception 'the close of the second member fails after the first';
					end if;
					return old;
				end $$ language plpgsql
				""".formatted(FIRST_STUDENT, SECOND_STUDENT)).update();
		jdbc.sql("""
				create trigger fail_group_access before insert or delete on lesson_access
				for each row execute function fail_group_access()
				""").update();
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A opens "Greetings" for the group, and then closes "Food"
		var opened = teacher.put(groupLessonAccessPath(group, course, greetings));
		var closed = teacher.delete(groupLessonAccessPath(group, course, food));

		// then both are 500
		opened.then().statusCode(500);
		closed.then().statusCode(500);
		// and each failed at the second member, after the first member's change
		assertTrue(jdbc.sql("select is_called and last_value = 2 from group_access_failures")
				.query(Boolean.class)
				.single());
		// and "Greetings" has no record and no access, and "Food" keeps its record and both accesses
		assertEquals(lessonRecords, readGroupLessons());
		assertEquals(access, readAccess());
	}

	@Test
	@DisplayName("[groups/R5-S11] Closing one lesson keeps the group's other open lessons")
	void closingOneLessonKeepsTheGroupsOtherOpenLessons() {
		// given teacher A with a course with "Басни" and "Пушкин", both recorded as open for "Утро" and open for
		// its member "Анна"
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID course = createCourse(teacherA, "Литература 9 класс", "ru", "ru");
		UUID fables = createLesson(teacherA, course, "Басни", 1);
		UUID pushkin = createLesson(teacherA, course, "Пушкин", 2);
		UUID utro = insertGroup(teacherA, "Утро");
		insertGroupCourse(utro, course);
		insertGroupLesson(utro, fables);
		insertGroupLesson(utro, pushkin);
		UUID anna = insertOwnStudent(teacherA, "Анна", "anna@example.com");
		insertGroupMember(utro, anna);
		assignCourse(course, anna);
		createAccess(course, anna, fables);
		createAccess(course, anna, pushkin);
		var accessToPushkin = readAccess().stream().filter(row -> row.lessonId().equals(pushkin)).toList();
		assertEquals(1, accessToPushkin.size());
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A closes "Басни" for "Утро" and then lists the lessons for the group
		var closed = teacher.delete(groupLessonAccessPath(utro, course, fables));
		var listed = teacher.get(groupLessonsPath(utro, course));

		// then the close is 204
		assertDone(closed);
		// and "Басни" has no record and is closed for "Анна", and "Пушкин" keeps its record and her access
		assertEquals(List.of(new GroupLessonRow(utro, course, pushkin)), readGroupLessons());
		assertEquals(accessToPushkin, readAccess());
		// and the list has "Пушкин" alone open
		listed.then().statusCode(200);
		assertEquals(List.of(
				lessonItem(fables, "Басни", 1, false),
				lessonItem(pushkin, "Пушкин", 2, true)),
				listed.jsonPath().<Map<String, Object>>getList("$"));
	}

	@Test
	@DisplayName("[groups/R5-S12] A course held only by another group of the teacher is not found")
	void aCourseHeldOnlyByAnotherGroupOfTheTeacherIsNotFound() {
		// given teacher A with "Morning" holding "English B1", "Evening" holding "Maths" with "Algebra" open for
		// it, and "Anna", a member of "Morning" only, assigned to both courses with "Algebra" open one by one
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID english = createCourse(teacherA, "English B1", "ru", "en");
		UUID maths = createCourse(teacherA, "Maths", "ru", "ru");
		UUID algebra = createLesson(teacherA, maths, "Algebra", 1);
		UUID morning = insertGroup(teacherA, "Morning");
		insertGroupCourse(morning, english);
		UUID evening = insertGroup(teacherA, "Evening");
		insertGroupCourse(evening, maths);
		insertGroupLesson(evening, algebra);
		UUID anna = insertOwnStudent(teacherA, "Anna", "anna@example.com");
		insertGroupMember(morning, anna);
		assignCourse(english, anna);
		assignCourse(maths, anna);
		createAccess(maths, anna, algebra);
		var courseRecords = readGroupCourses();
		var lessonRecords = readGroupLessons();
		var access = readAccess();
		assertEquals(List.of(2, 1, 1), List.of(courseRecords.size(), lessonRecords.size(), access.size()));
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A sends the open, the close and the list request for "Maths" and "Algebra" on "Morning"
		List<Response> responses = new ArrayList<>();
		addAll(responses, teacher, morning, maths, algebra);

		// then every response is 404
		assertEquals(3, responses.size());
		for (Response response : responses) {
			assertNotFound(response);
		}
		// and the records of both groups and the access of "Anna" are unchanged
		assertEquals(courseRecords, readGroupCourses());
		assertEquals(lessonRecords, readGroupLessons());
		assertEquals(access, readAccess());
	}

	@Test
	@DisplayName("[groups/R5-S13] Closing skips a member unassigned from the course")
	void closingSkipsAMemberUnassignedFromTheCourse() {
		// given teacher A with a course recorded for "Утро" with "Анна" and "Борис", both assigned, a lesson open
		// for the group and both, and "Борис" then unassigned from the course one by one
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID course = createCourse(teacherA, "Литература 9 класс", "ru", "ru");
		UUID fables = createLesson(teacherA, course, "Басни", 1);
		UUID utro = insertGroup(teacherA, "Утро");
		insertGroupCourse(utro, course);
		insertGroupLesson(utro, fables);
		UUID anna = insertOwnStudent(teacherA, "Анна", "anna@example.com");
		UUID boris = insertOwnStudent(teacherA, "Борис", "boris@example.com");
		for (UUID student : List.of(anna, boris)) {
			insertGroupMember(utro, student);
			assignCourse(course, student);
			createAccess(course, student, fables);
		}
		TestClient teacher = loggedInAs("a@example.com");
		assertDone(teacher.delete(studentAssignmentPath(course, boris)));
		var assignments = readAssignments();
		assertEquals(List.of(anna), assignments.stream().map(AssignmentRow::studentId).toList());
		assertEquals(1, readGroupLessons().size());

		// when teacher A closes the lesson for the group
		var closed = teacher.delete(groupLessonAccessPath(utro, course, fables));

		// then the close is 204
		assertDone(closed);
		// and the lesson is closed for "Анна" and "Борис" still has no access, and the group has no lesson record
		assertEquals(List.of(), readAccess());
		assertEquals(List.of(), readGroupLessons());
		// and "Борис" still has no assignment
		assertEquals(assignments, readAssignments());
	}
}
