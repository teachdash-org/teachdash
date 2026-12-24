package com.teachdash.groups.api;

import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasKey;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;

import com.teachdash.answers.support.AnswersApiTest;
import com.teachdash.support.TestClient;

/** groups R2: delete, and the access rules of rename and delete. Extends the answers base for its data helpers. */
class DeleteGroupTest extends AnswersApiTest {

	private static final String GROUPS = "/api/teacher/groups";

	private static Map<String, String> fieldError(String field, String code) {
		return Map.of("field", field, "code", code);
	}

	private static Map<String, Object> named(Object name) {
		Map<String, Object> body = new HashMap<>();
		body.put("name", name);
		return body;
	}

	private static String path(Object group) {
		return GROUPS + "/" + group;
	}

	/** The stored enrolments as "teacher|student|time" strings. */
	private List<String> enrolments() {
		return jdbc.sql("select teacher_id, student_id, created_at from teacher_students order by student_id")
				.query((rs, i) -> rs.getString("teacher_id") + "|" + rs.getString("student_id") + "|"
						+ rs.getObject("created_at", Timestamp.class))
				.list();
	}

	private static void assertNotFoundWithoutErrors(Response response) {
		response.then().statusCode(404)
				.body("code", equalTo("NOT_FOUND"))
				.body("$", not(hasKey("errors")));
	}

	@Test
	@DisplayName("[groups/R2-S6] Deleting a group keeps its members' courses, lessons and answers")
	void deletingAGroupDeletesOnlyTheGroupAndItsMemberships() {
		// given teacher A with two groups sharing "Анна", who has a course, an open lesson and an answer,
		// and teacher B with a group with a member
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		UUID anna = insertOwnStudent(teacherA, "Анна", "anna@example.com");
		UUID course = createCourse(teacherA, "Русский", "ru", "ru");
		UUID lesson = createLesson(teacherA, course, "Урок", 1);
		UUID part = createPart(teacherA, lesson, "Часть", 1);
		UUID item = createItem(teacherA, part, "gap-fill", "{}", 1);
		assignCourse(course, anna);
		createAccess(course, anna, lesson);
		createAnswer(anna, item, "correct", "[\"кот\"]");
		UUID evening = insertGroup(teacherA, "Evening");
		UUID other = insertGroup(teacherA, "Вечерняя");
		insertGroupMember(evening, anna);
		insertGroupMember(other, anna);
		UUID foreign = insertGroup(teacherB, "Evening");
		insertGroupMember(foreign, insertOwnStudent(teacherB, "Глеб", "gleb@example.com"));
		List<GroupRow> groupsKept = readGroups().stream().filter(row -> !row.id().equals(evening)).toList();
		List<GroupMemberRow> membersKept = readGroupMembers().stream()
				.filter(row -> !row.groupId().equals(evening))
				.toList();
		List<String> enrolments = enrolments();
		var assignments = readAssignments();
		var access = readAccess();
		var answers = readAnswers();
		assertEquals(List.of(1, 1, 1), List.of(assignments.size(), access.size(), answers.size()));
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A deletes "Evening"
		var response = teacher.delete(path(evening));

		// then the response is 204 with an empty body
		response.then().statusCode(204).body(equalTo(""));
		// and only the group and its memberships are gone
		assertEquals(groupsKept, readGroups());
		assertEquals(membersKept, readGroupMembers());
		assertEquals(2, membersKept.size());
		// and the student, the assignment, the access and the answer are unchanged
		assertEquals(enrolments, enrolments());
		assertEquals(assignments, readAssignments());
		assertEquals(access, readAccess());
		assertEquals(answers, readAnswers());
	}

	@Test
	@DisplayName("[groups/R2-S7] A deleted group frees its name and its slot")
	void aDeletedGroupFreesItsNameAndItsSlot() {
		// given teacher A with 50 groups, one of them "Вечерняя"
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID group = insertGroup(teacherA, "Вечерняя");
		for (int i = 1; i <= 49; i++) {
			insertGroup(teacherA, "Group " + i);
		}
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A deletes it, deletes it again and creates a group with its name
		var deleted = teacher.delete(path(group));
		var again = teacher.delete(path(group));
		var created = teacher.post(GROUPS, named("Вечерняя"));

		// then the first is 204, the second is 404 and the create is 201 with a new id
		deleted.then().statusCode(204);
		assertNotFoundWithoutErrors(again);
		created.then().statusCode(201);
		assertNotEquals(group.toString(), created.<String>path("id"));
		assertEquals(50, readGroups(teacherA).size());
	}

	@Test
	@DisplayName("[groups/R2-S8] Another teacher's, unknown and malformed ids are not found")
	void foreignUnknownAndMalformedIdsAreNotFound() {
		// given teacher A, and teacher B with the group "Секрет" with a member
		createTeacher("a@example.com", "teacher-pass-1");
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		UUID secret = insertGroup(teacherB, "Секрет");
		insertGroupMember(secret, insertOwnStudent(teacherB, "Глеб", "gleb@example.com"));
		List<GroupRow> groups = readGroups();
		List<GroupMemberRow> members = readGroupMembers();
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A renames and deletes foreign, unknown, malformed and blank ids, and sends invalid input
		List<Response> notFound = new ArrayList<>();
		notFound.add(teacher.patch(path(secret), named("New")));
		notFound.add(teacher.patch(path(UUID.randomUUID()), named("New")));
		notFound.add(teacher.patch(path("not-a-uuid"), named("New")));
		notFound.add(teacher.patchWithoutUrlEncoding(path("%20"), named("New")));
		notFound.add(teacher.delete(path(secret)));
		notFound.add(teacher.delete(path(UUID.randomUUID())));
		notFound.add(teacher.delete(path("not-a-uuid")));
		notFound.add(teacher.deleteWithoutUrlEncoding(path("%20")));
		notFound.add(teacher.patch(path("not-a-uuid"), named("")));
		notFound.add(teacher.patch(path("not-a-uuid"), "application/json", "{\"name\":"));
		var invalid = teacher.patch(path(secret), named(""));

		// then the first ten are 404 without errors
		for (Response response : notFound) {
			assertNotFoundWithoutErrors(response);
		}
		// and the last is a validation error
		invalid.then().statusCode(400)
				.body("code", equalTo("VALIDATION_FAILED"))
				.body("errors", equalTo(List.of(fieldError("name", "REQUIRED"))));
		// and no body contains teacher B's group name
		List<Response> all = new ArrayList<>(notFound);
		all.add(invalid);
		for (Response response : all) {
			assertFalse(new String(response.asByteArray(), StandardCharsets.UTF_8).contains("Секрет"));
		}
		// and teacher B's group and membership are unchanged
		assertEquals(groups, readGroups());
		assertEquals(members, readGroupMembers());
	}

	@Test
	@DisplayName("[groups/R2-S9] Only active teachers rename and delete")
	void onlyActiveTeachersRenameAndDelete() {
		// given a group of teacher A, an admin, a student, teacher A deactivated in the database,
		// a client without a session, a client without session and CSRF token, and teacher B
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		createTeacher("b@example.com", "teacher-pass-1");
		UUID group = insertGroup(teacherA, "Beginners");
		List<GroupRow> before = readGroups();
		TestClient admin = loggedInAdmin();
		createStudent("student@example.com", "student-pass-1");
		TestClient student = loggedInAs("student@example.com");
		TestClient deactivated = loggedInAs("a@example.com");
		jdbc.sql("update users set active = false where id = :id").param("id", teacherA).update();
		TestClient anonymous = newClient();
		TestClient neither = newClient().withoutCsrfHeader();
		TestClient clientB = loggedInAs("b@example.com");

		// when each of them renames and deletes, two clients do so without a CSRF token,
		// and teacher B then does so with it
		List<Response> forbidden = new ArrayList<>();
		for (TestClient client : List.of(admin, student)) {
			for (Object id : List.of(group, "not-a-uuid")) {
				forbidden.add(client.patch(path(id), named("New")));
				forbidden.add(client.delete(path(id)));
			}
		}
		List<Response> unauthenticated = new ArrayList<>();
		for (TestClient client : List.of(deactivated, anonymous)) {
			for (Object id : List.of(group, "not-a-uuid")) {
				unauthenticated.add(client.patch(path(id), named("New")));
				unauthenticated.add(client.delete(path(id)));
			}
		}
		List<Response> noToken = new ArrayList<>();
		for (TestClient client : List.of(clientB.snapshot().withoutCsrfHeader(), neither)) {
			noToken.add(client.patch(path(group), named("New")));
			noToken.add(client.delete(path(group)));
		}
		var renameOfB = clientB.patch(path(group), named("New"));
		var deleteOfB = clientB.delete(path(group));

		// then the admin's and the student's responses are 403 FORBIDDEN
		for (Response response : forbidden) {
			response.then().statusCode(403).body("code", equalTo("FORBIDDEN"));
		}
		// and the deactivated teacher's and the client's are 401
		for (Response response : unauthenticated) {
			response.then().statusCode(401).body("code", equalTo("UNAUTHENTICATED"));
		}
		// and the requests without a token are refused
		for (Response response : noToken) {
			response.then().statusCode(403).body("code", equalTo("CSRF_INVALID"));
		}
		// and teacher B's requests are not found, and the group is unchanged
		assertNotFoundWithoutErrors(renameOfB);
		assertNotFoundWithoutErrors(deleteOfB);
		assertEquals(before, readGroups());
	}

	@Test
	@DisplayName("[groups/R2-S10] Deleting a group with courses and open lessons deletes its records")
	void deletingAGroupWithCoursesAndOpenLessonsDeletesItsRecords() {
		// given teacher A with two groups sharing "Анна", both with two courses with an open lesson in each,
		// and "Анна" assigned to both courses with both lessons open and a stored answer
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID anna = insertOwnStudent(teacherA, "Анна", "anna@example.com");
		UUID english = createCourse(teacherA, "English B1", "ru", "en");
		UUID greetings = createLesson(teacherA, english, "Greetings", 1);
		UUID literature = createCourse(teacherA, "Литература 9 класс", "ru", "ru");
		UUID fables = createLesson(teacherA, literature, "Басни Крылова", 1);
		UUID evening = insertGroup(teacherA, "Evening");
		UUID other = insertGroup(teacherA, "Вечерняя");
		for (UUID group : List.of(evening, other)) {
			insertGroupMember(group, anna);
			insertGroupCourse(group, english);
			insertGroupCourse(group, literature);
			insertGroupLesson(group, greetings);
			insertGroupLesson(group, fables);
		}
		assignCourse(english, anna);
		assignCourse(literature, anna);
		createAccess(english, anna, greetings);
		createAccess(literature, anna, fables);
		UUID item = createItem(teacherA, createPart(teacherA, greetings, "Part", 1), "gap-fill", "{}", 1);
		createAnswer(anna, item, "correct", "[\"hello\"]");
		var coursesKept = readGroupCourses().stream().filter(row -> row.groupId().equals(other)).toList();
		var lessonsKept = readGroupLessons().stream().filter(row -> row.groupId().equals(other)).toList();
		var assignments = readAssignments();
		var access = readAccess();
		var answers = readAnswers();
		assertEquals(List.of(2, 2, 2, 2, 1), List.of(coursesKept.size(), lessonsKept.size(), assignments.size(),
				access.size(), answers.size()));
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A deletes "Evening"
		var response = teacher.delete(path(evening));

		// then the response is 204 with an empty body
		response.then().statusCode(204).body(equalTo(""));
		// and only the records of "Вечерняя" are stored, unchanged
		assertEquals(coursesKept, readGroupCourses());
		assertEquals(lessonsKept, readGroupLessons());
		// and "Анна" keeps the assignments, the accesses and the answer
		assertEquals(assignments, readAssignments());
		assertEquals(access, readAccess());
		assertEquals(answers, readAnswers());
	}
}
