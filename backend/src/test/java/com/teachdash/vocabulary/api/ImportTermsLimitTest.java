package com.teachdash.vocabulary.api;

import static com.teachdash.vocabulary.support.Imports.addedPairs;
import static com.teachdash.vocabulary.support.Imports.addedTexts;
import static com.teachdash.vocabulary.support.Imports.assertImported;
import static com.teachdash.vocabulary.support.Imports.assertRejected;
import static com.teachdash.vocabulary.support.Imports.assertSkipped;
import static com.teachdash.vocabulary.support.Imports.rejected;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;

import javax.sql.DataSource;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.TestPropertySource;

import io.restassured.response.Response;

import com.teachdash.support.TestClient;
import com.teachdash.vocabulary.support.HeldCalls;
import com.teachdash.vocabulary.support.Imports;
import com.teachdash.vocabulary.support.VocabularyApiTest;

/** vocabulary R10: an import of terms at the per-student limit, set to 3. */
@TestPropertySource(properties = "teachdash.vocabulary.max-per-student=3")
class ImportTermsLimitTest extends VocabularyApiTest {

	@Autowired
	private DataSource dataSource;

	private static Executable labelled(String label, Executable check) {
		return () -> assertAll(label, check);
	}

	@Test
	@DisplayName("[vocabulary/R10-S14] The limits, the cap and parallel imports of terms")
	void theLimitsTheCapAndParallelImportsOfTerms() throws Exception {
		// given the limit 3, a student with one word and the term "Δ", and a second student with no entries
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Physics", "en", null);
		UUID first = assignedStudent(teacher, course, "Anna", "anna@example.com", "ru");
		UUID second = assignedStudent(teacher, course, "Boris", "boris@example.com", "ru");
		insertEntry(first, teacher, "apple", "яблоко", "en", "ru");
		insertTerm(first, teacher, course, "Δ", "delta", "en");
		TestClient client = loggedInAs("anna@example.com");
		TestClient other = loggedInAs("boris@example.com");

		// when the first imports the three texts, the second the long lines and then 4 parallel imports
		Response over = Imports.post(client, course, "Δ - delta\nΣ - sum\nσ - deviation");
		long afterOver = countEntries(first);
		Response exact = Imports.post(client, course, "Δ - delta\nΣ - sum");
		long afterExact = countEntries(first);
		Response full = Imports.post(client, course, "Δ - x\nΣ - y");
		long afterFull = countEntries(first);
		Response limits = Imports.post(other, course, "a".repeat(200) + " - " + "Ж".repeat(500) + "\n"
				+ "a".repeat(201) + " - x\n" + "b - " + "Ж".repeat(501));
		long afterLimits = countEntries(second);
		List<Callable<Response>> calls = new ArrayList<>();
		for (int i = 0; i < 4; i++) {
			TestClient parallel = loggedInAs("boris@example.com");
			calls.add(() -> Imports.post(parallel, course, "Ёж - зверь"));
		}
		HeldCalls.Held held = HeldCalls.behindStudent(dataSource, jdbc, second, calls);
		long afterParallel = countEntries(second);
		List<String> textsAfterParallel = storedTexts(second);
		// and "Ёлка" with "Елка" in one paste with room for one, then "Еж" at the cap with "Ёж" stored
		Response paste = Imports.post(other, course, "Ёлка - дерево\nЕлка - x");
		long afterPaste = countEntries(second);
		Response atCap = Imports.post(other, course, "Еж - y");
		long afterAtCap = countEntries(second);

		// then
		assertAll(
				labelled("over the cap", () -> {
					assertConflict(over, "VOCABULARY_LIMIT_REACHED");
					assertEquals(2, afterOver);
				}),
				labelled("up to the cap", () -> {
					assertImported(exact);
					assertEquals(List.of("Σ"), addedTexts(exact));
					assertSkipped(exact, 1);
					assertRejected(exact);
					assertEquals(3, afterExact);
				}),
				labelled("at the cap", () -> {
					assertImported(full);
					assertEquals(List.of(), addedTexts(full));
					assertSkipped(full, 1, 2);
					assertRejected(full);
					assertEquals(3, afterFull);
				}),
				labelled("lengths", () -> {
					assertImported(limits);
					assertEquals(List.of(List.of("a".repeat(200), "Ж".repeat(500))), addedPairs(limits));
					assertSkipped(limits);
					assertRejected(limits, rejected(2, "text", "TOO_LONG"), rejected(3, "translation", "TOO_LONG"));
					assertEquals(1, afterLimits);
				}),
				labelled("parallel", () -> {
					assertEquals(List.of(), held.notWaiting());
					List<String> added = new ArrayList<>();
					for (Response response : held.responses()) {
						assertImported(response);
						added.addAll(addedTexts(response));
					}
					assertEquals(List.of("Ёж"), added);
					assertEquals(1, textsAfterParallel.stream().filter("Ёж"::equals).count());
					assertEquals(2, afterParallel);
				}),
				labelled("Ёлка and Елка in one paste", () -> {
					assertImported(paste);
					assertEquals(List.of("Ёлка"), addedTexts(paste));
					assertSkipped(paste, 2);
					assertRejected(paste);
					assertEquals(3, afterPaste);
				}),
				labelled("Еж at the cap", () -> {
					assertImported(atCap);
					assertEquals(List.of(), addedTexts(atCap));
					assertSkipped(atCap, 1);
					assertRejected(atCap);
					assertEquals(3, afterAtCap);
				}));
	}
}
