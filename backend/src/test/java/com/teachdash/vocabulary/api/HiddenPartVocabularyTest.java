package com.teachdash.vocabulary.api;

import static com.teachdash.items.support.WordlistPayloads.row;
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
import com.teachdash.vocabulary.support.WordlistAddApiTest;

/** parts R8: hidden parts and the student's dictionary. */
class HiddenPartVocabularyTest extends WordlistAddApiTest {

	private static void assertStatus(Response response, int status) {
		assertEquals(status, response.statusCode(), response.asString());
	}

	private UUID partOf(UUID item) {
		return jdbc.sql("select part_id from items where id = :id").param("id", item).query(UUID.class).single();
	}

	@Test
	@DisplayName("[parts/R8-S12] No dictionary entry or wordlist words come from a hidden part")
	void noDictionaryEntryOrWordlistWordsComeFromAHiddenPart() {
		// given a student with an open lesson with a hidden part holding a Russian wordlist
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Русский язык", "ru", "ru");
		UUID anna = assignedStudent(teacher, course, "Anna Smith", "anna@example.com", "uk");
		WordlistLesson hidden = wordlistLesson(teacher, course, anna, "Слова", 1, "en",
				List.of(row("дом", "house"), row("лес", "forest")));
		hidePart(partOf(hidden.itemId()));
		TestClient student = loggedInAs("anna@example.com");

		// when the student adds an entry naming that item, and adds all words, once also with the body "{"
		Map<String, Object> entry = body(course, "река", "river");
		entry.put("lessonId", hidden.lessonId().toString());
		entry.put("itemId", hidden.itemId().toString());
		Response added = add(student, entry);
		Response all = postWords(student, hidden, "{\"all\": true}");
		Response malformed = postWords(student, hidden, "{");

		// then every response is 404 NOT_FOUND and nothing is stored
		assertAll(
				() -> assertMissing(added),
				() -> assertMissing(all),
				() -> assertMissing(malformed),
				() -> assertEquals(0L, countEntries(anna)));
	}

	@Test
	@DisplayName("[parts/R8-S13] An older entry keeps its texts without the item id")
	void anOlderEntryKeepsItsTextsWithoutTheItemId() {
		// given a student with an English and a Russian entry, each added from an item whose part is then hidden
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID english = createCourse(teacher, "English B1", "en", "en");
		UUID russian = createCourse(teacher, "Русский язык", "ru", "ru");
		UUID anna = assignedStudent(teacher, english, "Anna Smith", "anna@example.com", "uk");
		assignCourse(russian, anna);
		OpenLesson enLesson = openLessonWithItem(teacher, english, anna, "Fruit", 1);
		OpenLesson ruLesson = openLessonWithItem(teacher, russian, anna, "Фрукты", 1);
		UUID enEntry = insertEntry(anna, teacher, english, enLesson.lessonId(), enLesson.itemId(), "apple",
				"яблуко", "An apple", "en", "uk", Instant.now(clock));
		insertEntry(anna, teacher, russian, ruLesson.lessonId(), ruLesson.itemId(), "груша", "груша (uk)",
				"Одна груша", "ru", "uk", Instant.now(clock));
		hidePart(enLesson.partId());
		hidePart(ruLesson.partId());
		TestClient student = loggedInAs("anna@example.com");
		TestClient owner = loggedInAs("a@example.com");

		// when the student lists and edits one, the teacher lists, the parts are shown and the student lists again
		Response listed = listEntries(student);
		Response edited = student.patch(entryPath(enEntry), Map.of("translation", "яблуко"));
		Response byTeacher = owner.get("/api/teacher/students/" + anna + "/vocabulary");
		showPart(enLesson.partId());
		showPart(ruLesson.partId());
		Response again = listEntries(student);

		// then the student sees no itemId with lesson and texts unchanged, the teacher does, and the show restores it
		assertAll(
				() -> assertStatus(listed, 200),
				() -> assertNull(itemWithText(listed, "apple").get("itemId"), "list, English"),
				() -> assertNull(itemWithText(listed, "груша").get("itemId"), "list, Russian"),
				() -> assertEquals(Map.of("id", enLesson.lessonId().toString(), "title", "Fruit"),
						itemWithText(listed, "apple").get("lesson")),
				() -> assertEquals(Map.of("id", ruLesson.lessonId().toString(), "title", "Фрукты"),
						itemWithText(listed, "груша").get("lesson")),
				() -> assertEquals("яблуко", itemWithText(listed, "apple").get("translation")),
				() -> assertEquals("An apple", itemWithText(listed, "apple").get("context")),
				() -> assertStatus(edited, 200),
				() -> assertNull(edited.jsonPath().get("itemId"), "edit"),
				() -> assertEquals("apple", edited.jsonPath().getString("text")),
				() -> assertEquals("яблуко", edited.jsonPath().getString("translation")),
				() -> assertEquals("An apple", edited.jsonPath().getString("context")),
				() -> assertEquals(enLesson.lessonId().toString(), edited.jsonPath().getString("lesson.id")),
				() -> assertStatus(byTeacher, 200),
				() -> assertEquals(enLesson.itemId().toString(), itemWithText(byTeacher, "apple").get("itemId")),
				() -> assertEquals(ruLesson.itemId().toString(), itemWithText(byTeacher, "груша").get("itemId")),
				() -> assertEquals(enLesson.itemId().toString(), itemWithText(again, "apple").get("itemId")),
				() -> assertEquals(ruLesson.itemId().toString(), itemWithText(again, "груша").get("itemId")));
	}
}
