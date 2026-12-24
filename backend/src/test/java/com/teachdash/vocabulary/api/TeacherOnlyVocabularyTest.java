package com.teachdash.vocabulary.api;

import static com.teachdash.items.support.WordlistPayloads.json;
import static com.teachdash.items.support.WordlistPayloads.payload;
import static com.teachdash.items.support.WordlistPayloads.row;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import javax.sql.DataSource;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import io.restassured.response.Response;

import com.teachdash.answers.support.HeldLock;
import com.teachdash.support.TestClient;
import com.teachdash.vocabulary.support.WordlistAddApiTest;

/** vocabulary R1, R2 and item-wordlist R3: teacher-only items in the student's dictionary. */
class TeacherOnlyVocabularyTest extends WordlistAddApiTest {

	private static final String LOCK_TEACHER = "select id from users where id = ? for update";

	private static final long REQUEST_LIMIT_SECONDS = 30;

	@Autowired
	private DataSource dataSource;

	/** The responses of two requests sent in order behind the held row, and those not seen waiting there. */
	private record Raced(
			Response first,
			Response second,
			List<String> notWaiting) {
	}

	private Raced race(UUID teacher, String firstName, Callable<Response> first, String secondName,
			Callable<Response> second) throws Exception {
		List<String> notWaiting = new ArrayList<>();
		try (HeldLock lock = new HeldLock(dataSource, LOCK_TEACHER, teacher)) {
			ExecutorService pool = Executors.newFixedThreadPool(2);
			try {
				Set<Integer> waiting = new HashSet<>();
				Future<Response> firstRequest = pool.submit(first);
				awaitWaiting(lock, waiting, firstName, firstRequest, notWaiting);
				Future<Response> secondRequest = pool.submit(second);
				awaitWaiting(lock, waiting, secondName, secondRequest, notWaiting);
				lock.release();
				return new Raced(firstRequest.get(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS),
						secondRequest.get(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS), notWaiting);
			}
			finally {
				lock.release();
				pool.shutdownNow();
				pool.awaitTermination(REQUEST_LIMIT_SECONDS, TimeUnit.SECONDS);
			}
		}
	}

	private void awaitWaiting(HeldLock lock, Set<Integer> waiting, String name, Future<Response> request,
			List<String> notWaiting) {
		try {
			lock.awaitNewWaiter(jdbc, waiting, name, request);
		}
		catch (AssertionError e) {
			notWaiting.add(e.getMessage());
		}
	}

	private static String flagPath(Object course, Object lesson, Object part, Object item) {
		return "/api/teacher/courses/" + course + "/lessons/" + lesson + "/parts/" + part + "/items/" + item
				+ "/teacher-only";
	}

	private static String described(Response response) {
		return response.statusCode() + " " + response.asString();
	}

	private static void assertStatus(Response response, int status) {
		assertEquals(status, response.statusCode(), described(response));
	}

	private long entriesOfItem(UUID item) {
		return jdbc.sql("select count(*) from vocabulary_entries where item_id = :item")
				.param("item", item)
				.query(Long.class)
				.single();
	}

	private Response addFor(TestClient student, UUID course, UUID lesson, UUID item, String text) {
		Map<String, Object> body = body(course, text, "переклад");
		body.put("lessonId", lesson.toString());
		body.put("itemId", item.toString());
		return add(student, body);
	}

	@Test
	@DisplayName("[vocabulary/R1-S13] An entry cannot name a teacher-only item")
	void anEntryCannotNameATeacherOnlyItem() throws Exception {
		// given a student with an open English lesson with a hidden item and two visible ones
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID anna = assignedStudent(teacher, course, "Anna Smith", "anna@example.com", "uk");
		OpenLesson lesson = openLessonWithItem(teacher, course, anna, "Fruit", 1);
		UUID hidden = lesson.itemId();
		hideItem(hidden);
		UUID flagFirst = createItem(teacher, lesson.partId(), "theory", "{\"text\":\"Two\"}", 2, "Two");
		UUID addFirst = createItem(teacher, lesson.partId(), "theory", "{\"text\":\"Three\"}", 3, "Three");
		TestClient student = loggedInAs("anna@example.com");
		TestClient owner = loggedInAs("a@example.com");

		// when the student adds an entry naming the hidden item, and the flag PUT and the add are sent in both
		// orders behind the held teacher row
		Response first = addFor(student, course, lesson.lessonId(), hidden, "apple");
		long afterFirst = countEntries(anna);
		Raced putThenAdd = race(teacher,
				"the PUT", () -> owner.put(flagPath(course, lesson.lessonId(), lesson.partId(), flagFirst)),
				"the add", () -> addFor(student, course, lesson.lessonId(), flagFirst, "pear"));
		Raced addThenPut = race(teacher,
				"the add", () -> addFor(student, course, lesson.lessonId(), addFirst, "plum"),
				"the PUT", () -> owner.put(flagPath(course, lesson.lessonId(), lesson.partId(), addFirst)));
		Response listed = listEntries(student);

		// then the first add is 404 and stores nothing, with the flag first the add is 404 and stores nothing,
		// with the add first it is 201, the PUT is 200 and the entry has no itemId
		assertAll(
				() -> assertStatus(first, 404),
				() -> assertEquals("NOT_FOUND", first.jsonPath().getString("code")),
				() -> assertEquals(0L, afterFirst),
				() -> assertStatus(putThenAdd.first(), 200),
				() -> assertStatus(putThenAdd.second(), 404),
				() -> assertEquals(0L, entriesOfItem(flagFirst)),
				() -> assertStatus(addThenPut.first(), 201),
				() -> assertStatus(addThenPut.second(), 200),
				() -> assertTrue(isHidden(addFirst)),
				() -> assertEquals(1L, entriesOfItem(addFirst)),
				() -> assertNull(itemWithText(listed, "plum").get("itemId")),
				() -> assertTrue(putThenAdd.notWaiting().isEmpty(), putThenAdd.notWaiting().toString()),
				() -> assertTrue(addThenPut.notWaiting().isEmpty(), addThenPut.notWaiting().toString()));
	}

	@Test
	@DisplayName("[vocabulary/R2-S9] An older entry of a hidden item keeps its texts without the item id")
	void anOlderEntryOfAHiddenItemKeepsItsTextsWithoutTheItemId() {
		// given a student with an English and a Russian entry, each added from an item that is then hidden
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
		hideItem(enLesson.itemId());
		hideItem(ruLesson.itemId());
		TestClient student = loggedInAs("anna@example.com");
		TestClient owner = loggedInAs("a@example.com");

		// when the student lists and edits, the teacher lists, then the flag is cleared and the student lists again
		Response listed = listEntries(student);
		Response edited = student.patch(entryPath(enEntry), Map.of("translation", "яблуко"));
		Response byTeacher = owner.get("/api/teacher/students/" + anna + "/vocabulary");
		Response enCleared = owner.delete(
				flagPath(english, enLesson.lessonId(), enLesson.partId(), enLesson.itemId()));
		Response ruCleared = owner.delete(
				flagPath(russian, ruLesson.lessonId(), ruLesson.partId(), ruLesson.itemId()));
		Response again = listEntries(student);

		// then the student sees no itemId with lesson and texts unchanged, the teacher does, and clearing restores it
		assertAll(
				() -> assertStatus(listed, 200),
				() -> assertNull(itemWithText(listed, "apple").get("itemId")),
				() -> assertNull(itemWithText(listed, "груша").get("itemId")),
				() -> assertEquals(Map.of("id", enLesson.lessonId().toString(), "title", "Fruit"),
						itemWithText(listed, "apple").get("lesson")),
				() -> assertEquals(Map.of("id", ruLesson.lessonId().toString(), "title", "Фрукты"),
						itemWithText(listed, "груша").get("lesson")),
				() -> assertEquals("яблуко", itemWithText(listed, "apple").get("translation")),
				() -> assertEquals("An apple", itemWithText(listed, "apple").get("context")),
				() -> assertStatus(edited, 200),
				() -> assertNull(edited.jsonPath().get("itemId")),
				() -> assertEquals("apple", edited.jsonPath().getString("text")),
				() -> assertEquals("яблуко", edited.jsonPath().getString("translation")),
				() -> assertEquals("An apple", edited.jsonPath().getString("context")),
				() -> assertEquals(enLesson.lessonId().toString(), edited.jsonPath().getString("lesson.id")),
				() -> assertStatus(byTeacher, 200),
				() -> assertEquals(enLesson.itemId().toString(), itemWithText(byTeacher, "apple").get("itemId")),
				() -> assertEquals(ruLesson.itemId().toString(), itemWithText(byTeacher, "груша").get("itemId")),
				() -> assertStatus(enCleared, 200),
				() -> assertStatus(ruCleared, 200),
				() -> assertEquals(enLesson.itemId().toString(), itemWithText(again, "apple").get("itemId")),
				() -> assertEquals(ruLesson.itemId().toString(), itemWithText(again, "груша").get("itemId")));
	}

	@Test
	@DisplayName("[item-wordlist/R3-S14] The words of a teacher-only wordlist cannot be added")
	void theWordsOfATeacherOnlyWordlistCannotBeAdded() throws Exception {
		// given a student with an open lesson with a hidden Russian wordlist and two visible ones
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Русский язык", "ru", "ru");
		UUID anna = assignedStudent(teacher, course, "Anna Smith", "anna@example.com", "uk");
		WordlistLesson hidden = wordlistLesson(teacher, course, anna, "Слова", 1, "en",
				List.of(row("дом", "house"), row("лес", "forest")));
		hideItem(hidden.itemId());
		UUID part = jdbc.sql("select part_id from items where id = :id").param("id", hidden.itemId())
				.query(UUID.class).single();
		UUID flagFirst = createItem(teacher, part, "wordlist",
				json(payload("en", row("река", "river"), row("гора", "mountain"))), 3, "Природа");
		UUID addFirst = createItem(teacher, part, "wordlist",
				json(payload("en", row("кот", "cat"), row("пёс", "dog"))), 4, "Звери");
		TestClient student = loggedInAs("anna@example.com");
		TestClient owner = loggedInAs("a@example.com");

		// when the student adds the hidden words, also with the body "{", and hiding and adding are sent in both
		// orders behind the held teacher row
		Response all = postWords(student, hidden, "{\"all\": true}");
		Response malformed = postWords(student, hidden, "{");
		long afterHidden = countEntries(anna);
		Raced putThenAdd = race(teacher,
				"the PUT", () -> owner.put(flagPath(course, hidden.lessonId(), part, flagFirst)),
				"the add", () -> student.post(addPath(course, hidden.lessonId(), flagFirst), "{\"all\": true}"));
		Raced addThenPut = race(teacher,
				"the add", () -> student.post(addPath(course, hidden.lessonId(), addFirst), "{\"all\": true}"),
				"the PUT", () -> owner.put(flagPath(course, hidden.lessonId(), part, addFirst)));

		// then the first calls are 404 and add nothing, with the flag first the add is 404, with the add first
		// it is 200 and the entries stay
		assertAll(
				() -> assertMissing(all),
				() -> assertMissing(malformed),
				() -> assertEquals(0L, afterHidden),
				() -> assertStatus(putThenAdd.first(), 200),
				() -> assertStatus(putThenAdd.second(), 404),
				() -> assertEquals(0L, entriesOfItem(flagFirst)),
				() -> assertStatus(addThenPut.first(), 200),
				() -> assertStatus(addThenPut.second(), 200),
				() -> assertTrue(isHidden(addFirst)),
				() -> assertEquals(2L, entriesOfItem(addFirst)),
				() -> assertTrue(putThenAdd.notWaiting().isEmpty(), putThenAdd.notWaiting().toString()),
				() -> assertTrue(addThenPut.notWaiting().isEmpty(), addThenPut.notWaiting().toString()));
	}
}
