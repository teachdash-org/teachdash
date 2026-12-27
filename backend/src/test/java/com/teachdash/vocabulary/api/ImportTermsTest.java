package com.teachdash.vocabulary.api;

import static com.teachdash.vocabulary.support.Imports.addedPairs;
import static com.teachdash.vocabulary.support.Imports.assertImported;
import static com.teachdash.vocabulary.support.Imports.assertRejected;
import static com.teachdash.vocabulary.support.Imports.assertSkipped;
import static com.teachdash.vocabulary.support.Imports.rejected;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;

import com.teachdash.support.TestClient;
import com.teachdash.vocabulary.support.Imports;
import com.teachdash.vocabulary.support.VocabularyApiTest;

/** vocabulary R10: an import of terms. */
class ImportTermsTest extends VocabularyApiTest {

	private static void assertAddedTerms(Response response, String sourceLanguage) {
		for (Map<String, Object> entry : response.jsonPath().<Map<String, Object>>getList("added")) {
			assertEquals(ENTRY_PROPERTIES, entry.keySet());
			assertEquals("TERM", entry.get("kind"));
			assertNull(entry.get("translationLanguage"));
			assertEquals(sourceLanguage, entry.get("sourceLanguage"));
		}
	}

	private static int namedLines(Response response) {
		return response.jsonPath().getList("added").size() + response.jsonPath().getList("skipped").size()
				+ response.jsonPath().getList("rejected").size();
	}

	@Test
	@DisplayName("[vocabulary/R10-S13] A term import loses no line: every line is added, skipped or rejected")
	void aTermImportLosesNoLine() {
		// given a student with courses Physics and Физика with no target language and the term "P" in Physics
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID physics = createCourse(teacher, "Physics", "en", null);
		UUID fizika = createCourse(teacher, "Физика", "ru", null);
		UUID student = assignedStudent(teacher, physics, "Anna", "anna@example.com", "ru");
		assignCourse(fizika, student);
		insertTerm(student, teacher, physics, physics, null, null, "P", "power", null, "en", Instant.now(clock));
		TestClient client = loggedInAs("anna@example.com");

		// when the student imports the lines into each course
		Response english = Imports.post(client, physics, String.join("\n", "P - x", "p - pressure",
				"M - molar mass", "m - mass", "n!\tfactorial", "n - a number", "a - b - c", "broken",
				"F - force\u2028of a body", "m - again"));
		Response russian = Imports.post(client, fizika, String.join("\n", "ёлка - дерево", "елка - x", "Елка - y",
				"P - мощность", "вода - H₂O\rжидкость"));

		// then every line is added, skipped or rejected, in order
		assertAll(
				() -> assertAll("Physics", () -> {
					assertImported(english);
					assertEquals(List.of(List.of("p", "pressure"), List.of("M", "molar mass"), List.of("m", "mass"),
							List.of("n!", "factorial"), List.of("n", "a number"), List.of("a", "b - c"),
							List.of("F", "force of a body")), addedPairs(english));
					assertAddedTerms(english, "en");
					assertSkipped(english, 1, 10);
					assertRejected(english, rejected(8, "line", "INVALID_FORMAT"));
					assertEquals(10, namedLines(english));
				}),
				() -> assertAll("Физика", () -> {
					assertImported(russian);
					assertEquals(List.of(List.of("ёлка", "дерево"), List.of("Елка", "y"), List.of("P", "мощность"),
							List.of("вода", "H₂O жидкость")), addedPairs(russian));
					assertAddedTerms(russian, "ru");
					assertSkipped(russian, 2);
					assertRejected(russian);
					assertEquals(5, namedLines(russian));
				}),
				() -> assertAll("stored", () -> assertEquals(12, countEntries(student))));
	}
}
