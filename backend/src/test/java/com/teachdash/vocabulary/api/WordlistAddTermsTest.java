package com.teachdash.vocabulary.api;

import static com.teachdash.items.support.WordlistPayloads.row;
import static com.teachdash.support.EchoCheck.assertLogAbsent;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.slf4j.LoggerFactory;

import io.restassured.response.Response;

import com.teachdash.media.support.LogCapture;
import com.teachdash.support.TestClient;
import com.teachdash.vocabulary.support.WordlistAddApiTest;

/** item-wordlist R4: a word list of a course without a target language adds terms. */
class WordlistAddTermsTest extends WordlistAddApiTest {

	private static Executable labelled(String label, Executable check) {
		return () -> assertAll(label, check);
	}

	private String storedPayload(UUID itemId) {
		return jdbc.sql("select payload::text from items where id = :id")
				.param("id", itemId)
				.query(String.class)
				.single();
	}

	@Test
	@DisplayName("[item-wordlist/R4-S1] All rows of a Russian list with no translation language become terms")
	void allRowsOfAListWithNoLanguageBecomeTerms() {
		// given a student of a course with no target language with an open list with no translation language
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Физика", "ru", null);
		UUID student = assignedStudent(teacher, course, "Анна", "anna@example.com", "ru");
		WordlistLesson lesson = wordlistLesson(teacher, course, student, "Механика", 1, null, List.of(
				row("Сила", "F = m·a\r\nв ньютонах"), row("ёмкость", "C = q/U"), row("емкость", "x"),
				row("Путь", "s = v·t")));
		String before = storedPayload(lesson.itemId());
		TestClient client = loggedInAs("anna@example.com");

		// when the student posts {"all": true}
		Response response = postWords(client, lesson, "{\"all\": true}");

		// then the response is 200 with the three terms, the repeat skipped and the item unchanged
		assertAdded(response);
		assertEquals(List.of("Сила", "ёмкость", "Путь"), addedTexts(response));
		List<Map<String, Object>> added = response.jsonPath().getList("added");
		for (Map<String, Object> term : added) {
			assertEquals(ENTRY_PROPERTIES, term.keySet());
			assertEquals("TERM", term.get("kind"));
			assertEquals("ru", term.get("sourceLanguage"));
			assertNull(term.get("translationLanguage"));
			assertNull(term.get("context"));
			assertEquals(Map.of("id", course.toString(), "title", "Физика"), term.get("course"));
			assertEquals(Map.of("id", lesson.lessonId().toString(), "title", "Механика"), term.get("lesson"));
			assertEquals(lesson.itemId().toString(), term.get("itemId"));
		}
		assertEquals("F = m·a в ньютонах", added.get(0).get("translation"));
		assertSkipped(response, "емкость");
		assertEquals(3, countEntries(student));
		assertEquals(before, storedPayload(lesson.itemId()));
	}

	@Test
	@DisplayName("[item-wordlist/R4-S2] An item with a translation language adds terms, and letter case keeps them apart")
	void anItemWithALanguageAddsTermsAndCaseKeepsThemApart() {
		// given a student of a course with no target language, a list with a language, and the word "P"
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Physics", "en", null);
		UUID student = assignedStudent(teacher, course, "Anna", "anna@example.com", "en");
		WordlistLesson lesson = wordlistLesson(teacher, course, student, "Letters", 1, "en", List.of(
				row("P", "power"), row("p", "pressure"), row("n!", "factorial"), row("n", "a number")));
		insertEntry(student, teacher, "P", "пэ", "en", "ru");
		TestClient client = loggedInAs("anna@example.com");
		String body = "{\"words\": [\"p\", \"P\", \"n!\", \"n\"]}";

		// when the student posts the four words, and then the same again
		Response first = postWords(client, lesson, body);
		Response second = postWords(client, lesson, body);

		// then the first adds four terms in the request order and the second skips all four
		assertNotEquals(409, first.statusCode(), first.asString());
		assertAdded(first);
		assertEquals(List.of("p", "P", "n!", "n"), addedTexts(first));
		assertSkipped(first);
		for (Map<String, Object> term : first.jsonPath().<Map<String, Object>>getList("added")) {
			assertEquals("TERM", term.get("kind"));
			assertEquals("en", term.get("sourceLanguage"));
			assertNull(term.get("translationLanguage"));
		}
		assertAdded(second);
		assertEquals(List.of(), addedTexts(second));
		assertSkipped(second, "p", "P", "n!", "n");
		assertEquals(5, countEntries(student));
	}

	@Test
	@DisplayName("[item-wordlist/R4-S4] The add of terms keeps the access checks and logs no word")
	void theAddOfTermsKeepsTheAccessChecksAndLogsNoWord() {
		// given a course with no target language, an unassigned and an assigned student, a hidden and a visible list
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Физика", "ru", null);
		student(teacher, "Ben", "ben@example.com", "ru");
		UUID anna = assignedStudent(teacher, course, "Анна", "anna@example.com", "ru");
		WordlistLesson visible = wordlistLesson(teacher, course, anna, "Механика", 1, null, List.of(
				row("Жq-Сила-7712", "Zq-Def-Force-3381"), row("Жq-Масса-7713", "Zq-Def-Mass-3382")));
		WordlistLesson hidden = wordlistLesson(teacher, course, anna, "Скрытое", 2, null, List.of(
				row("Жq-Тайна-7714", "Zq-Def-Secret-3383")));
		hideItem(hidden.itemId());
		TestClient ben = loggedInAs("ben@example.com");
		TestClient client = loggedInAs("anna@example.com");

		try (LogCapture logs = new LogCapture()) {
			LoggerFactory.getLogger(WordlistAddTermsTest.class).info("capture-marker-R4-S4");

			// when the first student posts to the visible item, the second to the hidden and then the visible one
			Response outsiderAll = postWords(ben, visible, "{\"all\": true}");
			Response outsiderEmpty = postWords(ben, visible, "{}");
			Response hiddenAll = postWords(client, hidden, "{\"all\": true}");
			Response hiddenEmpty = postWords(client, hidden, "{}");
			Response empty = postWords(client, visible, "{}");
			long afterRefusals = jdbc.sql("select count(*) from vocabulary_entries").query(Long.class).single();
			Response all = postWords(client, visible, "{\"all\": true}");

			// then four 404, then 400 on words with nothing added, then 200, and no word in the log
			assertAll(
					labelled("unassigned, all", () -> assertMissing(outsiderAll)),
					labelled("unassigned, {}", () -> assertMissing(outsiderEmpty)),
					labelled("teacher-only, all", () -> assertMissing(hiddenAll)),
					labelled("teacher-only, {}", () -> assertMissing(hiddenEmpty)),
					labelled("visible, {}", () -> assertValidationFailed(empty, error("words", "REQUIRED"))),
					labelled("nothing added", () -> assertEquals(0, afterRefusals)),
					labelled("visible, all", () -> {
						assertAdded(all);
						assertEquals(List.of("Жq-Сила-7712", "Жq-Масса-7713"), addedTexts(all));
					}),
					labelled("log", () -> {
						String text = logs.text();
						assertTrue(text.contains("capture-marker-R4-S4"), "the log output is not captured");
						assertLogAbsent(text, "Жq-Сила-7712", "Жq-Масса-7713", "Жq-Тайна-7714", "Zq-Def-Force-3381",
								"Zq-Def-Mass-3382", "Zq-Def-Secret-3383");
					}));
		}
	}
}
