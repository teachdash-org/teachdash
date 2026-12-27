package com.teachdash.vocabulary.api;

import static com.teachdash.support.EchoCheck.assertAbsent;
import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;

import com.teachdash.support.TestClient;
import com.teachdash.vocabulary.support.TeacherVocabularyApiTest;

/** vocabulary R9: a teacher reads the courses where entries for an own student are allowed. */
class TeacherVocabularyCoursesTest extends TeacherVocabularyApiTest {

	@Test
	@DisplayName("[vocabulary/R9-S1] The courses are the teacher's own, assigned, with a usable pair, by title")
	void theCoursesAreTheTeachersOwnAssignedWithAUsablePairByTitle() {
		// given a student of teacher A with native language ru and the assigned courses of A "Beta", "Alpha a", "alpha b" and "Ёж" that have a usable pair
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		UUID student = student(teacher, "Anna", "anna@example.com", "ru");
		UUID beta = createCourse(teacher, "Beta", "ru", "en");
		UUID alphaUpper = createCourse(teacher, "Alpha a", "ru", "en");
		UUID alphaLower = createCourse(teacher, "alpha b", "ru", "de");
		UUID yo = createCourse(teacher, "Ёж", "ru", "en");
		for (UUID course : List.of(beta, alphaUpper, alphaLower, yo)) {
			assignCourse(course, student);
		}
		// and the excluded courses: target ru, no target, not assigned, and a course of B assigned to a student of B
		UUID sameLanguage = createCourse(teacher, "Excluded Same Language", "en", "ru");
		UUID noTarget = createCourse(teacher, "Excluded No Target", "ru", null);
		createCourse(teacher, "Excluded Not Assigned", "ru", "en");
		UUID foreign = createCourse(teacherB, "Excluded Foreign", "ru", "en");
		assignCourse(sameLanguage, student);
		assignCourse(noTarget, student);
		assignCourse(foreign, student(teacherB, "Boris", "boris@example.com", "ru"));
		TestClient client = loggedInAs("a@example.com");

		// when A reads the courses of the student
		Response response = teacherCourses(client, student);

		// then the response is 200 with no-store and nativeLanguage "ru"
		response.then().statusCode(200).header("Cache-Control", containsString("no-store"));
		assertEquals(Set.of("nativeLanguage", "courses"), response.jsonPath().getMap("$").keySet());
		assertEquals("ru", response.jsonPath().getString("nativeLanguage"));
		// and the courses are exactly "Alpha a", "alpha b", "Beta" and "Ёж" in the und-x-icu order
		assertEquals(List.of("Alpha a", "alpha b", "Beta", "Ёж"), response.jsonPath().getList("courses.title"));
		assertEquals(List.of(alphaUpper.toString(), alphaLower.toString(), beta.toString(), yo.toString()),
				response.jsonPath().getList("courses.id"));
		assertEquals(List.of("en", "de", "en", "en"), response.jsonPath().getList("courses.targetLanguage"));
		// and each course has exactly id, title and targetLanguage
		for (Map<String, Object> course : response.jsonPath().<Map<String, Object>>getList("courses")) {
			assertEquals(Set.of("id", "title", "targetLanguage"), course.keySet());
		}
		// and no body contains the title of an excluded course
		assertAbsent(response, "Excluded");
	}

	@Test
	@DisplayName("[vocabulary/R9-S3] Another teacher's student, a removed student and every role or session error")
	void anotherTeachersStudentARemovedStudentAndEveryRoleOrSessionError() {
		// given teachers A and B, a student of B, a student of A that A has removed, a student of A, an unknown id
		UUID teacherA = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		UUID courseA = createCourse(teacherA, "English B1", "ru", "en");
		UUID courseB = createCourse(teacherB, "English B2", "ru", "en");
		UUID ofB = assignedStudent(teacherB, courseB, "Boris", "boris@example.com", "ru");
		UUID removed = assignedStudent(teacherA, courseA, "Vera", "vera@example.com", "ru");
		UUID ofA = assignedStudent(teacherA, courseA, "Anna", "anna@example.com", "ru");
		TestClient clientA = loggedInAs("a@example.com");
		TestClient clientB = loggedInAs("b@example.com");
		clientA.delete("/api/teacher/students/" + removed).then().statusCode(204);
		// and a logged-in admin, a student with an active session, a deactivated teacher and a client with no session
		TestClient admin = loggedInAdmin();
		TestClient student = loggedInAs("anna@example.com");
		TestClient deactivated = deactivatedTeacherClient("old@example.com");
		TestClient visitor = newClient();

		// when A reads the courses of the student of B, of the removed student, of an unknown id and of "abc"
		Response foreign = teacherCourses(clientA, ofB);
		Response removedResponse = teacherCourses(clientA, removed);
		Response unknown = teacherCourses(clientA, UUID.randomUUID());
		Response malformed = teacherCourses(clientA, "abc");
		// and B reads the courses of a student of A, and the four others read the same
		Response byB = teacherCourses(clientB, ofA);
		Response adminResponse = teacherCourses(admin, ofA);
		Response studentResponse = teacherCourses(student, ofA);
		Response deactivatedResponse = teacherCourses(deactivated, ofA);
		Response visitorResponse = teacherCourses(visitor, ofA);

		// then A's four responses and B's are 404 NOT_FOUND with no-store
		assertNotFoundWithout(foreign, "Boris", "English B2");
		assertNotFoundWithout(removedResponse, "Vera", "English B1");
		assertNotFound(unknown);
		assertNotFound(malformed);
		assertNotFoundWithout(byB, "Anna", "English B1");
		// and the admin and the student get 403 FORBIDDEN, the deactivated teacher and the client get 401
		assertForbidden(adminResponse);
		assertForbidden(studentResponse);
		assertUnauthenticated(deactivatedResponse);
		assertUnauthenticated(visitorResponse);
	}

	private static Response courses(TestClient client, Object studentId, String kind) {
		return client.getWithQuery(teacherPath(studentId) + "/courses", "kind", kind);
	}

	/** 200 with exactly these courses in this order, each with id, title and targetLanguage. */
	private static void assertCourses(Response response, List<UUID> ids, List<String> titles, List<String> targets) {
		response.then().statusCode(200).header("Cache-Control", containsString("no-store"));
		assertEquals("ru", response.jsonPath().getString("nativeLanguage"));
		assertEquals(titles, response.jsonPath().getList("courses.title"));
		assertEquals(ids.stream().map(UUID::toString).toList(), response.jsonPath().getList("courses.id"));
		assertEquals(targets, response.jsonPath().getList("courses.targetLanguage"));
		for (Map<String, Object> course : response.jsonPath().<Map<String, Object>>getList("courses")) {
			assertEquals(Set.of("id", "title", "targetLanguage"), course.keySet());
		}
	}

	@Test
	@DisplayName("[vocabulary/R9-S4] The kind parameter lists the courses for terms, for words or for both")
	void theKindParameterListsTheCoursesForTermsForWordsOrForBoth() {
		// given a student of teacher A with native language ru and the courses of the scenario
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		UUID student = student(teacher, "Anna", "anna@example.com", "ru");
		UUID english = createCourse(teacher, "English B1", "ru", "en");
		UUID russian = createCourse(teacher, "Русский", "en", "ru");
		UUID physics = createCourse(teacher, "Физика", "ru", null);
		UUID maths = createCourse(teacher, "Maths", "en", null);
		for (UUID course : List.of(english, russian, physics, maths)) {
			assignCourse(course, student);
		}
		createCourse(teacher, "Excluded Not Assigned", "ru", null);
		UUID foreign = createCourse(teacherB, "Excluded Foreign", "ru", null);
		UUID studentOfB = assignedStudent(teacherB, foreign, "Boris", "boris@example.com", "ru");
		TestClient client = loggedInAs("a@example.com");

		// when A reads the courses with each kind, and with "x" for the student of B
		Response none = teacherCourses(client, student);
		Response blank = courses(client, student, "");
		Response word = courses(client, student, "WORD");
		Response term = courses(client, student, "TERM");
		Response all = courses(client, student, "ALL");
		Response lowerCase = courses(client, student, "term");
		Response secret = courses(client, student, "секрет");
		Response ofB = courses(client, studentOfB, "x");

		List<UUID> wordIds = List.of(english);
		List<String> wordTitles = List.of("English B1");
		List<String> wordTargets = List.of("en");
		assertAll(
				// then no kind, "" and "WORD" give "English B1" only
				() -> assertAll("no kind", () -> assertCourses(none, wordIds, wordTitles, wordTargets)),
				() -> assertAll("blank", () -> assertCourses(blank, wordIds, wordTitles, wordTargets)),
				() -> assertAll("WORD", () -> assertCourses(word, wordIds, wordTitles, wordTargets)),
				// and "TERM" gives "Maths" and "Физика" with targetLanguage null
				() -> assertAll("TERM", () -> assertCourses(term, List.of(maths, physics), List.of("Maths", "Физика"),
						Arrays.asList(null, null))),
				// and "ALL" gives the three
				() -> assertAll("ALL", () -> assertCourses(all, List.of(english, maths, physics),
						List.of("English B1", "Maths", "Физика"), Arrays.asList("en", null, null))),
				// and "term" and "секрет" are 400 INVALID_FORMAT on kind
				() -> assertAll("term", () -> assertValidationFailed(lowerCase, error("kind", "INVALID_FORMAT"))),
				() -> assertAll("секрет", () -> assertValidationFailed(secret, error("kind", "INVALID_FORMAT")),
						() -> assertAbsent(secret, "секрет")),
				// and the student of B is 404, not 400
				() -> assertAll("student of B", () -> assertNotFound(ofB)));
	}
}
