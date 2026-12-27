package com.teachdash.studentcontent.api;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;

import com.teachdash.studentcontent.support.StudentContentApiTest;
import com.teachdash.support.TestClient;

import static com.teachdash.items.support.WordlistPayloads.json;
import static com.teachdash.items.support.WordlistPayloads.payload;
import static com.teachdash.items.support.WordlistPayloads.row;
import static com.teachdash.items.support.WordlistPayloads.words;
import static org.junit.jupiter.api.Assertions.assertAll;

/** item-wordlist R2: a student reads a wordlist item. */
class ReadWordlistLessonTest extends StudentContentApiTest {

	private UUID studentWithNativeLanguage(UUID teacher, UUID course, String name, String email, String language) {
		UUID id = createUser("STUDENT", name, email, null, true, language);
		assignStudent(teacher, id);
		assignCourse(course, id);
		return id;
	}

	@Test
	@DisplayName("[item-wordlist/R2-S1] An English lesson shows the wordlist exactly as stored")
	void anEnglishLessonShowsTheWordlistAsStored() {
		// given a student "Anna Smith" (native language "ru") assigned to the course "English B1" with the lesson "Fruit" open
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID anna = studentWithNativeLanguage(teacher, course, "Anna Smith", "anna@example.com", "ru");
		UUID lesson = createLesson(teacher, course, "Fruit", 1);
		UUID part = createPart(teacher, lesson, "Part", 1);
		createItem(teacher, part, "theory", "{\"text\":\"Rule text\"}", 1, "Rule");
		var stored = payload("ru", row("pear", "груша"), row("apple", "яблоко"), row("pear", "бергамот"));
		createItem(teacher, part, "wordlist", json(stored), 2, "Fruit words");
		createAccess(course, anna, lesson);
		TestClient student = loggedInAs("anna@example.com");

		// when Anna reads the lesson
		Response response = read(student, course, lesson);

		// then the response is 200 with no-store
		response.then().statusCode(200).header("Cache-Control", containsString("no-store"));
		// and the wordlist item has exactly the properties id, type, title, hint and content
		Map<String, Object> item = response.jsonPath().getMap("parts[0].items[1]");
		assertEquals("wordlist", item.get("type"));
		assertEquals(Set.of("id", "type", "title", "hint", "maxAttempts", "content"), item.keySet());
		assertEquals(null, item.get("hint"));
		assertEquals(null, item.get("maxAttempts"));
		assertEquals("Fruit words", item.get("title"));
		// and the content is the stored payload, the rows in the stored order, each row with exactly word and translation
		assertEquals(stored, item.get("content"));
		List<Map<String, Object>> words = response.jsonPath().getList("parts[0].items[1].content.words");
		assertEquals(3, words.size());
		for (Map<String, Object> word : words) {
			assertEquals(Set.of("word", "translation"), word.keySet());
		}
		assertEquals(Set.of("translationLanguage", "words"),
				response.jsonPath().getMap("parts[0].items[1].content").keySet());
	}

	@Test
	@DisplayName("[item-wordlist/R2-S2] A Russian lesson shows Cyrillic words unchanged")
	void aRussianLessonShowsCyrillicWordsUnchanged() {
		// given a student "Анна Иванова" (native language "en") assigned to the course "Русский язык" with a lesson open holding a wordlist item
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Русский язык", "ru", "ru");
		UUID anna = studentWithNativeLanguage(teacher, course, "Анна Иванова", "anna@example.com", "en");
		UUID lesson = createLesson(teacher, course, "Слова", 1);
		UUID part = createPart(teacher, lesson, "Часть", 1);
		var stored = payload("en", row("Ёлка", "fir tree"), row("Щётка", "brush"));
		createItem(teacher, part, "wordlist", json(stored), 1, "Слова");
		createAccess(course, anna, lesson);
		TestClient student = loggedInAs("anna@example.com");

		// when "Анна Иванова" reads the lesson
		Response response = read(student, course, lesson);

		// then the response is 200 and the content equals the stored payload character by character, rows in the stored order
		response.then().statusCode(200);
		assertEquals(stored, response.jsonPath().getMap("parts[0].items[0].content"));
		String body = new String(response.asByteArray(), java.nio.charset.StandardCharsets.UTF_8);
		assertEquals(true, body.contains("Ёлка") && body.contains("Щётка"));
	}

	@Test
	@DisplayName("[item-wordlist/R2-S5] A list of terms shows exactly the words")
	void aListOfTermsShowsExactlyTheWords() {
		// given a student in two courses with no target language, each with an open lesson with a list of terms
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID physics = createCourse(teacher, "Физика", "ru", null);
		UUID maths = createCourse(teacher, "Maths", "en", null);
		UUID anna = studentWithNativeLanguage(teacher, physics, "Анна", "anna@example.com", "ru");
		assignCourse(maths, anna);
		var force = words(row("Сила", "F = m·a"));
		var set = words(row("set", "a collection"));
		UUID forceLesson = openWordlist(teacher, physics, anna, force);
		UUID setLesson = openWordlist(teacher, maths, anna, set);
		TestClient student = loggedInAs("anna@example.com");

		// when the student reads both lessons
		Response first = read(student, physics, forceLesson);
		Response second = read(student, maths, setLesson);

		// then both are 200, and each content has exactly the key words, the rows as stored
		assertAll(
				() -> {
					first.then().statusCode(200);
					assertEquals(force, first.jsonPath().getMap("parts[0].items[0].content"));
				},
				() -> {
					second.then().statusCode(200);
					assertEquals(set, second.jsonPath().getMap("parts[0].items[0].content"));
				});
	}

	private UUID openWordlist(UUID teacher, UUID course, UUID student, Map<String, Object> payload) {
		UUID lesson = createLesson(teacher, course, "Terms", 1);
		UUID part = createPart(teacher, lesson, "Part", 1);
		createItem(teacher, part, "wordlist", json(payload), 1, "Terms");
		createAccess(course, student, lesson);
		return lesson;
	}
}
