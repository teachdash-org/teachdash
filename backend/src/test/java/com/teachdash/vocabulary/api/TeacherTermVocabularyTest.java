package com.teachdash.vocabulary.api;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;

import com.teachdash.support.TestClient;
import com.teachdash.vocabulary.support.TeacherVocabularyApiTest;

/** vocabulary R5: a teacher works with the terms of an own student. */
class TeacherTermVocabularyTest extends TeacherVocabularyApiTest {

	private Map<String, Object> storedRow(String id) {
		return jdbc.sql("select * from vocabulary_entries where id = :id").param("id", UUID.fromString(id))
				.query().singleRow();
	}

	private static void assertAddedTerm(Response response, String sourceLanguage, String definition) {
		assertCreated(response);
		assertEquals("TERM", response.jsonPath().getString("kind"));
		assertEquals("TEACHER", response.jsonPath().getString("addedBy"));
		assertNull(response.jsonPath().get("translationLanguage"));
		assertEquals(sourceLanguage, response.jsonPath().getString("sourceLanguage"));
		assertEquals(definition, response.jsonPath().getString("translation"));
	}

	@Test
	@DisplayName("[vocabulary/R5-S15] A teacher adds, lists, edits and deletes the terms of an own student")
	void aTeacherAddsListsEditsAndDeletesTheTermsOfAnOwnStudent() {
		// given teacher A, a student of A with two courses with no target language, and the courses and students of the scenario
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		UUID physics = createCourse(teacher, "Физика", "ru", null);
		UUID maths = createCourse(teacher, "Maths", "en", null);
		UUID student = assignedStudent(teacher, physics, "Anna", "anna@example.com", "ru");
		assignCourse(maths, student);
		UUID unassigned = createCourse(teacher, "Unassigned", "ru", null);
		UUID foreign = createCourse(teacherB, "Foreign", "en", null);
		UUID studentOfB = assignedStudent(teacherB, foreign, "Boris", "boris@example.com", "ru");
		insertTerm(studentOfB, teacherB, foreign, "set", "a collection", "en");
		TestClient a = loggedInAs("a@example.com");
		TestClient b = loggedInAs("b@example.com");

		// when A adds "Сила" and "function", "Сила" again, and to courses and a student that are not A's to use
		Response force = teacherAdd(a, student, physics, "Сила", "F = m·a\nньютон");
		Response function = teacherAdd(a, student, maths, "function", "a rule");
		Response repeat = teacherAdd(a, student, physics, "Сила", "F = m·a\nньютон");
		Response toUnassigned = teacherAdd(a, student, unassigned, "Сила", "F");
		Response toForeign = teacherAdd(a, student, foreign, "Сила", "F");
		Response forStudentOfB = teacherAdd(a, studentOfB, physics, "Сила", "F");

		// then the two adds are 201 terms of A, the repeat is 409 and the three others are 404
		assertAll(
				() -> assertAll("Сила", () -> assertAddedTerm(force, "ru", "F = m·a ньютон")),
				() -> assertAll("function", () -> assertAddedTerm(function, "en", "a rule")),
				() -> assertAll("repeat", () -> assertConflict(repeat, "DUPLICATE_ENTRY")),
				() -> assertAll("unassigned course", () -> assertNotFound(toUnassigned)),
				() -> assertAll("course of B", () -> assertNotFound(toForeign)),
				() -> assertAll("student of B", () -> assertNotFound(forStudentOfB)));
		String forceId = force.jsonPath().getString("id");
		String functionId = function.jsonPath().getString("id");
		Map<String, Object> forceRow = storedRow(forceId);

		// when A lists, patches and deletes "function", and B lists, patches and deletes "Сила"
		Response terms = teacherList(a, student, "kind", "TERM");
		Response words = teacherList(a, student);
		Response badKind = teacherList(a, student, "kind", "x");
		Response badKindOfB = teacherList(a, studentOfB, "kind", "x");
		Response patched = teacherEdit(a, student, functionId, fields("translation", "a map"));
		Response deleted = teacherDelete(a, student, functionId);
		Response listByB = teacherList(b, student, "kind", "TERM");
		Response patchByB = teacherEdit(b, student, forceId, fields("translation", "x"));
		Response deleteByB = teacherDelete(b, student, forceId);

		// then the TERM list has both, the list with no kind is empty, the patch is 200 and the delete 204
		assertAll(
				() -> assertAll("TERM list", () -> {
					terms.then().statusCode(200);
					assertEquals(List.of("function", "Сила"), textsOf(terms).stream().sorted().toList());
					assertEquals(2, terms.jsonPath().getInt("total"));
				}),
				() -> assertAll("list with no kind", () -> {
					words.then().statusCode(200);
					assertEquals(List.of(), textsOf(words));
					assertEquals(0, words.jsonPath().getInt("total"));
				}),
				() -> assertAll("kind x",
						() -> assertValidationFailed(badKind, error("kind", "INVALID_FORMAT"))),
				() -> assertAll("kind x for the student of B", () -> assertNotFound(badKindOfB)),
				() -> assertAll("patch", () -> {
					patched.then().statusCode(200).header("Cache-Control", containsString("no-store"));
					assertEquals("a map", patched.jsonPath().getString("translation"));
					assertEquals("TERM", patched.jsonPath().getString("kind"));
				}),
				() -> assertAll("delete", () -> deleted.then().statusCode(204)),
				() -> assertAll("list by B", () -> assertNotFound(listByB)),
				() -> assertAll("patch by B", () -> assertNotFound(patchByB)),
				() -> assertAll("delete by B", () -> assertNotFound(deleteByB)));

		// when A removes the student and then adds, patches and deletes "Сила"
		a.delete("/api/teacher/students/" + student).then().statusCode(204);
		Response addAfter = teacherAdd(a, student, physics, "Сила", "F");
		Response patchAfter = teacherEdit(a, student, forceId, fields("translation", "x"));
		Response deleteAfter = teacherDelete(a, student, forceId);

		// then every call is 404 and "Сила" is unchanged
		assertAll(
				() -> assertAll("add after the removal", () -> assertNotFound(addAfter)),
				() -> assertAll("patch after the removal", () -> assertNotFound(patchAfter)),
				() -> assertAll("delete after the removal", () -> assertNotFound(deleteAfter)),
				() -> assertAll("Сила", () -> assertEquals(forceRow, storedRow(forceId))));
	}
}
