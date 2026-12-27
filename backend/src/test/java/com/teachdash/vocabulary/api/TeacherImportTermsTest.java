package com.teachdash.vocabulary.api;

import static com.teachdash.vocabulary.support.Imports.addedPairs;
import static com.teachdash.vocabulary.support.Imports.assertImported;
import static com.teachdash.vocabulary.support.Imports.assertRejected;
import static com.teachdash.vocabulary.support.Imports.assertSkipped;
import static com.teachdash.vocabulary.support.Imports.rejected;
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
import com.teachdash.vocabulary.support.Imports;
import com.teachdash.vocabulary.support.TeacherVocabularyApiTest;

/** vocabulary R11: a teacher imports terms. */
class TeacherImportTermsTest extends TeacherVocabularyApiTest {

	private static void assertAddedTerms(Response response, String sourceLanguage) {
		for (Map<String, Object> entry : response.jsonPath().<Map<String, Object>>getList("added")) {
			assertEquals(ENTRY_PROPERTIES, entry.keySet());
			assertEquals("TERM", entry.get("kind"));
			assertEquals("TEACHER", entry.get("addedBy"));
			assertNull(entry.get("translationLanguage"));
			assertEquals(sourceLanguage, entry.get("sourceLanguage"));
		}
	}

	@Test
	@DisplayName("[vocabulary/R11-S7] A teacher imports terms for an own student")
	void aTeacherImportsTermsForAnOwnStudent() {
		// given a student of teacher A with two assigned courses with no target, one not assigned, and teacher B
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		createTeacher("b@example.com", TEACHER_PASSWORD);
		UUID russian = createCourse(teacher, "Физика", "ru", null);
		UUID english = createCourse(teacher, "Maths", "en", null);
		UUID unassigned = createCourse(teacher, "Химия", "ru", null);
		UUID student = assignedStudent(teacher, russian, "Anna", "anna@example.com", "ru");
		assignCourse(english, student);
		TestClient a = loggedInAs("a@example.com");
		TestClient b = loggedInAs("b@example.com");

		// when A imports into the two courses and into the unassigned one, and B into the first
		Response first = Imports.teacherPost(a, student, russian, "Сила - F = m·a\nсила - force");
		Response second = Imports.teacherPost(a, student, english, "set - a collection\nbroken");
		Response toUnassigned = Imports.teacherPost(a, student, unassigned, "масса - m");
		Response fromB = Imports.teacherPost(b, student, russian, "масса - m");

		// then the two are 200 with the terms, the others are 404 and store nothing
		assertAll(
				() -> assertAll("first", () -> {
					assertImported(first);
					assertEquals(List.of(List.of("Сила", "F = m·a"), List.of("сила", "force")), addedPairs(first));
					assertAddedTerms(first, "ru");
					assertSkipped(first);
					assertRejected(first);
				}),
				() -> assertAll("second", () -> {
					assertImported(second);
					assertEquals(List.of(List.of("set", "a collection")), addedPairs(second));
					assertAddedTerms(second, "en");
					assertSkipped(second);
					assertRejected(second, rejected(2, "line", "INVALID_FORMAT"));
				}),
				() -> assertAll("unassigned course", () -> assertNotFound(toUnassigned)),
				() -> assertAll("teacher B", () -> assertNotFound(fromB)),
				() -> assertAll("stored", () -> assertEquals(3, countEntries(student))));
	}
}
