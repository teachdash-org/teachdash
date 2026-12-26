package com.teachdash.vocabulary.api;

import static com.teachdash.items.support.WordlistPayloads.row;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;

import javax.sql.DataSource;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.beans.factory.annotation.Autowired;

import com.teachdash.answers.support.HeldRace;
import com.teachdash.answers.support.HeldRace.Held;
import com.teachdash.support.TestClient;
import com.teachdash.vocabulary.support.WordlistAddApiTest;

import io.restassured.response.Response;

/** parts R8: hiding a part racing the student's dictionary adds, behind the teacher's row held by the test. */
class HiddenPartVocabularyRaceTest extends WordlistAddApiTest {

	private static final String LOCK_TEACHER = "select id from users where id = ? for update";

	@Autowired
	private DataSource dataSource;

	private UUID partOf(UUID item) {
		return jdbc.sql("select part_id from items where id = :id").param("id", item).query(UUID.class).single();
	}

	private long entriesOfLesson(UUID student, UUID lesson) {
		return jdbc.sql("select count(*) from vocabulary_entries where student_id = :student and lesson_id = :lesson")
				.param("student", student)
				.param("lesson", lesson)
				.query(Long.class)
				.single();
	}

	private static void assertStatus(String run, Response response, int status) {
		assertEquals(status, response.statusCode(), run + ": " + response.asString());
	}

	@Test
	@DisplayName("[parts/R8-S19] Hiding racing a dictionary add never adds from a hidden part")
	void hidingRacingADictionaryAddNeverAddsFromAHiddenPart() throws Exception {
		// given a student with open lessons with a Russian wordlist, one for each run
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Русский язык", "ru", "ru");
		UUID anna = assignedStudent(teacher, course, "Anna Smith", "anna@example.com", "uk");
		List<WordlistLesson> lessons = new ArrayList<>();
		List<List<String>> words = List.of(List.of("дом", "лес"), List.of("река", "гора"), List.of("поле", "луг"),
				List.of("море", "берег"));
		for (int i = 0; i < 4; i++) {
			lessons.add(wordlistLesson(teacher, course, anna, "Слова " + (i + 1), i + 1, "en",
					List.of(row(words.get(i).get(0), "one"), row(words.get(i).get(1), "two"))));
		}
		TestClient student = loggedInAs("anna@example.com");
		TestClient owner = loggedInAs("a@example.com");
		List<Callable<Response>> hide = lessons.stream().<Callable<Response>>map(lesson -> () -> owner.put(
				"/api/teacher/courses/" + course + "/lessons/" + lesson.lessonId() + "/parts/"
						+ partOf(lesson.itemId()) + "/hidden"))
				.toList();
		Map<String, Object> entryHidden = entry(course, lessons.get(0), "ручей");
		Map<String, Object> entryAdded = entry(course, lessons.get(1), "озеро");

		// when the hide PUT and the add are sent in both orders behind the held teacher row
		Held hideThenEntry = HeldRace.behind(dataSource, jdbc, "entry, hide first", LOCK_TEACHER, teacher,
				hide.get(0), () -> add(student, entryHidden));
		Held entryThenHide = HeldRace.behind(dataSource, jdbc, "entry first", LOCK_TEACHER, teacher,
				() -> add(student, entryAdded), hide.get(1));
		Held hideThenWords = HeldRace.behind(dataSource, jdbc, "words, hide first", LOCK_TEACHER, teacher,
				hide.get(2), () -> postWords(student, lessons.get(2), "{\"all\": true}"));
		Held wordsThenHide = HeldRace.behind(dataSource, jdbc, "words first", LOCK_TEACHER, teacher,
				() -> postWords(student, lessons.get(3), "{\"all\": true}"), hide.get(3));
		Response listed = listEntries(student);

		// then with the hide first the add is 404 and stores nothing
		List<Executable> checks = new ArrayList<>();
		for (Held held : List.of(hideThenEntry, hideThenWords)) {
			checks.add(() -> assertStatus(held.run() + ", PUT", held.first(), 200));
			checks.add(() -> assertStatus(held.run() + ", add", held.second(), 404));
		}
		checks.add(() -> assertEquals(0, entriesOfLesson(anna, lessons.get(0).lessonId()), "entry, hide first"));
		checks.add(() -> assertEquals(0, entriesOfLesson(anna, lessons.get(2).lessonId()), "words, hide first"));
		// and with the add first it succeeds, the PUT is 200, the entries stay and are listed with no itemId
		checks.add(() -> assertStatus("entry first, add", entryThenHide.first(), 201));
		checks.add(() -> assertStatus("entry first, PUT", entryThenHide.second(), 200));
		checks.add(() -> assertStatus("words first, add", wordsThenHide.first(), 200));
		checks.add(() -> assertStatus("words first, PUT", wordsThenHide.second(), 200));
		checks.add(() -> assertEquals(1, entriesOfLesson(anna, lessons.get(1).lessonId()), "entry first"));
		checks.add(() -> assertEquals(2, entriesOfLesson(anna, lessons.get(3).lessonId()), "words first"));
		checks.add(() -> assertStatus("the list", listed, 200));
		for (String text : List.of("озеро", "море", "берег")) {
			checks.add(() -> {
				Map<String, Object> item = itemWithText(listed, text);
				assertNotNull(item, text + " is not listed: " + listed.asString());
				assertNull(item.get("itemId"), text + ": " + listed.asString());
			});
		}
		for (int i = 0; i < 4; i++) {
			UUID part = partOf(lessons.get(i).itemId());
			checks.add(() -> assertTrue(isPartHidden(part), "not hidden"));
		}
		for (Held held : List.of(hideThenEntry, entryThenHide, hideThenWords, wordsThenHide)) {
			checks.add(held::assertQueued);
		}
		assertAll(checks);
	}

	private static Map<String, Object> entry(UUID course, WordlistLesson lesson, String text) {
		Map<String, Object> entry = body(course, text, "word");
		entry.put("lessonId", lesson.lessonId().toString());
		entry.put("itemId", lesson.itemId().toString());
		return entry;
	}
}
