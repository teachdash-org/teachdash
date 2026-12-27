package com.teachdash.vocabulary.api;

import static com.teachdash.support.EchoCheck.assertAbsent;
import static com.teachdash.vocabulary.support.Imports.addedPairs;
import static com.teachdash.vocabulary.support.Imports.addedTexts;
import static com.teachdash.vocabulary.support.Imports.assertImported;
import static com.teachdash.vocabulary.support.Imports.assertRejected;
import static com.teachdash.vocabulary.support.Imports.assertSkipped;
import static com.teachdash.vocabulary.support.Imports.rejected;
import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;

import com.teachdash.support.Parallel;
import com.teachdash.support.TestClient;
import com.teachdash.vocabulary.support.Imports;
import com.teachdash.vocabulary.support.TeacherVocabularyApiTest;

/** vocabulary R11: a teacher imports entries for an own student (the cap scenario is in the limit test). */
class TeacherImportVocabularyTest extends TeacherVocabularyApiTest {

	@Test
	@DisplayName("[vocabulary/R11-S1] A teacher imports words for an own student")
	void aTeacherImportsWordsForAnOwnStudent() {
		// given teacher A, a student with ru and target en, a second with en and target ru, holding teacher B's "Дом"
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		UUID english = createCourse(teacher, "English B1", "ru", "en");
		UUID russian = createCourse(teacher, "Russian A2", "en", "ru");
		UUID anna = assignedStudent(teacher, english, "Anna", "anna@example.com", "ru");
		UUID boris = assignedStudent(teacher, russian, "Boris", "boris@example.com", "en");
		insertEntry(boris, teacherB, "Дом", "house", "ru", "en");
		TestClient client = loggedInAs("a@example.com");

		// when A imports the lines for each student
		Response first = Imports.teacherPost(client, anna, english, "apple - яблоко\nbroken");
		Response second = Imports.teacherPost(client, boris, russian, "Ёлка - fir tree\nдом - house");

		// then both are 200 with no-store and exactly added, skipped and rejected
		assertImported(first);
		assertImported(second);
		assertEquals(List.of(List.of("apple", "яблоко")), addedPairs(first));
		assertEquals("en", first.jsonPath().getString("added[0].sourceLanguage"));
		assertEquals("ru", first.jsonPath().getString("added[0].translationLanguage"));
		assertEquals("TEACHER", first.jsonPath().getString("added[0].addedBy"));
		assertNull(first.jsonPath().get("added[0].lesson"));
		assertNull(first.jsonPath().get("added[0].itemId"));
		assertSkipped(first);
		assertRejected(first, rejected(2, "line", "INVALID_FORMAT"));
		assertEquals(List.of(List.of("Ёлка", "fir tree")), addedPairs(second));
		assertSkipped(second, 2);
		assertRejected(second);
		// and each added row has the student as owner and A as teacher_id
		for (Map.Entry<UUID, Response> added : Map.of(anna, first, boris, second).entrySet()) {
			UUID id = UUID.fromString(added.getValue().jsonPath().getString("added[0].id"));
			Map<String, Object> row = jdbc.sql("select student_id, teacher_id, added_by from vocabulary_entries "
					+ "where id = :id").param("id", id).query().singleRow();
			assertEquals(added.getKey(), row.get("student_id"));
			assertEquals(teacher, row.get("teacher_id"));
			assertEquals("TEACHER", row.get("added_by"));
		}
		assertEquals(1, countEntries(anna));
		assertEquals(2, countEntries(boris));
	}

	@Test
	@DisplayName("[vocabulary/R11-S2] Another teacher's, a removed or an unknown student is not found")
	void anotherTeachersARemovedOrAnUnknownStudentIsNotFound() {
		// given teachers A and B, a student of B, a removed student of A and a deactivated student of A with a course
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "ru", "en");
		UUID foreign = student(teacherB, "Foreign Student", "foreign@example.com", "ru");
		UUID removed = student(teacher, "Removed Student", "removed@example.com", "ru");
		jdbc.sql("delete from teacher_students where student_id = :student").param("student", removed).update();
		UUID deactivated = assignedStudent(teacher, course, "Inactive Student", "inactive@example.com", "ru");
		setInactive(deactivated);
		TestClient client = loggedInAs("a@example.com");
		Map<String, Object> valid = Imports.body(course, "apple - яблоко");
		Map<String, Object> blank = Imports.body(course, "  ");

		// when A posts a valid body, a blank text and no body for each of the four, and for the deactivated student
		List<Response> missing = new ArrayList<>();
		for (Object id : List.of(foreign, removed, UUID.randomUUID(), "abc")) {
			missing.add(client.post(Imports.teacherPath(id), valid));
			missing.add(client.post(Imports.teacherPath(id), blank));
			missing.add(client.post(Imports.teacherPath(id)));
		}
		Response inactiveBlank = client.post(Imports.teacherPath(deactivated), blank);
		Response inactiveNone = client.post(Imports.teacherPath(deactivated));
		Response inactiveValid = client.post(Imports.teacherPath(deactivated), valid);

		// then all twelve are 404 NOT_FOUND
		assertEquals(12, missing.size());
		for (Response response : missing) {
			assertNotFound(response);
		}
		// and the deactivated student's are 400 on text, 400 on body and 404
		assertValidationFailed(inactiveBlank, error("text", "REQUIRED"));
		assertValidationFailed(inactiveNone, error("body", "REQUIRED"));
		assertNotFound(inactiveValid);
		// and every response has no-store, no body names a student or a word, and nothing is stored
		List<Response> all = new ArrayList<>(missing);
		all.addAll(List.of(inactiveBlank, inactiveNone, inactiveValid));
		for (Response response : all) {
			response.then().header("Cache-Control", containsString("no-store"));
			assertAbsent(response, "Foreign Student", "Removed Student", "Inactive Student", "apple", "яблоко");
		}
		assertEquals(0, countRows("vocabulary_entries"));
	}

	@Test
	@DisplayName("[vocabulary/R11-S3] The course must be own and assigned, fields come before it and the pair before the lines")
	void theCourseMustBeOwnAndAssignedAndFieldsComeBeforeIt() {
		// given a student of teacher A with native language ru and the courses of the scenario
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		UUID samePair = createCourse(teacher, "Same Pair Title", "en", "ru");
		UUID student = assignedStudent(teacher, samePair, "Anna", "anna@example.com", "ru");
		UUID notAssigned = createCourse(teacher, "Not Assigned Title", "ru", "en");
		UUID removed = createCourse(teacher, "Removed Title", "ru", "en");
		assignCourse(removed, student);
		jdbc.sql("delete from course_assignments where course_id = :course").param("course", removed).update();
		UUID foreign = createCourse(teacherB, "Foreign Title", "ru", "en");
		assignedStudent(teacherB, foreign, "Boris", "boris@example.com", "ru");
		UUID unknown = UUID.randomUUID();
		TestClient client = loggedInAs("a@example.com");
		List<UUID> missing = List.of(notAssigned, removed, foreign, unknown);
		List<String> titles = List.of("Not Assigned Title", "Removed Title", "Foreign Title", "no title");

		// when A imports for the four, then 301 lines for B's course, then "broken" for the last
		List<Response> notFound = new ArrayList<>();
		for (UUID course : missing) {
			notFound.add(Imports.teacherPost(client, student, course, "apple - яблоко"));
		}
		Response tooMany = Imports.teacherPost(client, student, foreign,
				String.join("\n", java.util.Collections.nCopies(301, "apple - яблоко")));
		Response conflict = Imports.teacherPost(client, student, samePair, "broken");

		// then the first four are 404 NOT_FOUND naming no course
		for (int i = 0; i < missing.size(); i++) {
			assertNotFoundWithout(notFound.get(i), missing.get(i).toString(), titles.get(i));
		}
		// and the next is 400 TOO_LONG on text, with no-store
		assertValidationFailed(tooMany, error("text", "TOO_LONG"));
		tooMany.then().header("Cache-Control", containsString("no-store"));
		// and the last is 409 TRANSLATION_NOT_APPLICABLE without errors and rejected, and nothing is stored
		assertConflict(conflict, "TRANSLATION_NOT_APPLICABLE");
		assertFalse(conflict.jsonPath().getMap("$").containsKey("rejected"));
		assertEquals(0, countRows("vocabulary_entries"));
	}

	@Test
	@DisplayName("[vocabulary/R11-S5] Only a teacher with an active session imports, and a role or session error comes first")
	void onlyATeacherWithAnActiveSessionImportsAndARoleOrSessionErrorComesFirst() {
		// given an admin, a student, a deactivated teacher, a visitor, teacher A and a student of teacher B
		createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		UUID foreignCourse = createCourse(teacherB, "English B1", "ru", "en");
		UUID foreign = assignedStudent(teacherB, foreignCourse, "Boris", "boris@example.com", "ru");
		TestClient admin = loggedInAdmin();
		TestClient student = loggedInAs("boris@example.com");
		TestClient deactivated = deactivatedTeacherClient("old@example.com");
		TestClient visitor = newClient();
		TestClient teacher = loggedInAs("a@example.com");
		Map<String, Object> valid = Imports.body(foreignCourse, "apple - яблоко");
		Map<String, Object> invalid = Imports.body("abc", "");

		// when each posts a valid body, an invalid body and no body, for B's student and for "abc"
		List<Response> forbidden = new ArrayList<>();
		List<Response> unauthenticated = new ArrayList<>();
		List<Response> notFound = new ArrayList<>();
		for (TestClient client : List.of(admin, student, deactivated, visitor, teacher)) {
			List<Response> responses = client == teacher ? notFound
					: client == admin || client == student ? forbidden : unauthenticated;
			for (Object id : List.of(foreign, "abc")) {
				responses.add(client.post(Imports.teacherPath(id), valid));
				responses.add(client.post(Imports.teacherPath(id), invalid));
				responses.add(client.post(Imports.teacherPath(id)));
			}
		}

		// then the admin and the student get 403, the deactivated teacher and the visitor 401
		for (Response response : forbidden) {
			assertForbidden(response);
		}
		for (Response response : unauthenticated) {
			assertUnauthenticated(response);
		}
		// and teacher A gets 404 for all six and no entry is stored
		assertEquals(6, notFound.size());
		for (Response response : notFound) {
			assertNotFound(response);
		}
		assertEquals(0, countRows("vocabulary_entries"));
	}

	@Test
	@DisplayName("[vocabulary/R11-S6] A removal or an unassignment racing an import leaves no entry")
	void aRemovalOrAnUnassignmentRacingAnImportLeavesNoEntry() throws Exception {
		for (boolean removal : List.of(true, false)) {
			// repeated to give both orders of the race a chance, a fresh fixture each time
			for (int attempt = 0; attempt < 8; attempt++) {
				// given a student of teacher A with native language en and one assigned course with target ru
				String suffix = (removal ? "r" : "u") + attempt;
				UUID teacher = createTeacher("a" + suffix + "@example.com", TEACHER_PASSWORD);
				UUID course = createCourse(teacher, "Russian A2", "en", "ru");
				UUID student = assignedStudent(teacher, course, "Anna", "anna" + suffix + "@example.com", "en");
				TestClient remover = loggedInAs("a" + suffix + "@example.com");
				TestClient importer = loggedInAs("a" + suffix + "@example.com");
				String path = removal
						? "/api/teacher/students/" + student
						: "/api/teacher/courses/" + course + "/students/" + student;
				List<Callable<Response>> calls = new ArrayList<>();
				calls.add(() -> remover.delete(path));
				calls.add(() -> Imports.teacherPost(importer, student, course, "Ёлка - fir tree\nДом - house"));

				// when A removes the student (or unassigns the course) in parallel with an import
				List<Response> responses = Parallel.run(calls);

				// then the removal or unassignment is 204 and the import is 200 or 404, never 500
				assertEquals(204, responses.get(0).statusCode());
				Response imported = responses.get(1);
				int status = imported.statusCode();
				assertTrue(status == 200 || status == 404, "The import was " + status);
				// and after a 200 both entries are stored, after a 404 none
				if (status == 200) {
					assertImported(imported);
					assertEquals(List.of("Ёлка", "Дом"), addedTexts(imported));
				}
				assertEquals(status == 200 ? 2 : 0, countEntries(student));
				// and a further import after both calls finished is 404
				assertNotFound(Imports.teacherPost(importer, student, course, "Кот - cat"));
				assertEquals(status == 200 ? 2 : 0, countEntries(student));
			}
		}
	}
}
