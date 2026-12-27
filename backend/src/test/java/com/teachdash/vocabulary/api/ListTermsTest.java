package com.teachdash.vocabulary.api;

import static com.teachdash.support.EchoCheck.assertAbsent;
import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;

import com.teachdash.support.TestClient;
import com.teachdash.vocabulary.support.PracticeApiTest;

/** vocabulary R2: the kind of the entries in the list and in the practice of words. */
class ListTermsTest extends PracticeApiTest {

	private record Fixture(
			UUID physics,
			UUID maths,
			TestClient client) {
	}

	/** The student of R2-S10: two words of two pairs, one of them tied with a term of the same source language. */
	private Fixture studentWithWordsAndTerms() {
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID english = createCourse(teacher, "English B1", "ru", "en");
		UUID physics = createCourse(teacher, "Физика", "ru", null);
		UUID maths = createCourse(teacher, "Maths", "en", null);
		UUID student = assignedStudent(teacher, english, "Anna", "anna@example.com", "ru");
		assignCourse(physics, student);
		assignCourse(maths, student);
		Instant now = Instant.now(clock);
		insertEntry(student, teacher, english, null, null, "apple", "яблоко", null, "en", "ru", now.minusSeconds(2));
		insertEntry(student, teacher, null, null, null, "Ёлка", "fir tree", null, "ru", "en", now);
		insertTerm(student, teacher, physics, physics, null, null, "Сила", "F = m·a", null, "ru", now);
		insertTerm(student, teacher, maths, maths, null, null, "function", "a rule x → y", null, "en",
				now.minusSeconds(1));
		return new Fixture(physics, maths, loggedInAs("anna@example.com"));
	}

	private static List<String> sortedTexts(Response response) {
		return textsOf(response).stream().sorted().toList();
	}

	/** 200 with no-store, these texts in any order, this total, and every item with the list properties. */
	private static void assertList(Response response, int total, String... texts) {
		response.then().statusCode(200).header("Cache-Control", containsString("no-store"));
		assertEquals(List.of(texts).stream().sorted().toList(), sortedTexts(response));
		assertEquals(total, response.jsonPath().getInt("total"));
		for (Map<String, Object> item : response.jsonPath().<Map<String, Object>>getList("items")) {
			assertEquals(LIST_ITEM_PROPERTIES, item.keySet());
		}
	}

	/** Every item is a term: no translation language. */
	private static void assertTerms(Response response) {
		for (Map<String, Object> item : response.jsonPath().<Map<String, Object>>getList("items")) {
			assertEquals("TERM", item.get("kind"));
			assertNull(item.get("translationLanguage"));
		}
	}

	private static void assertTerm(Response response, String text, String sourceLanguage, UUID course, String title) {
		Map<String, Object> item = itemWithText(response, text);
		assertEquals(sourceLanguage, item.get("sourceLanguage"));
		assertEquals(Map.of("id", course.toString(), "title", title), item.get("course"));
	}

	@Test
	@DisplayName("[vocabulary/R2-S10] With no kind the list holds words only, each with its kind")
	void withNoKindTheListHoldsWordsOnly() {
		// given a student with two words and two terms
		Fixture f = studentWithWordsAndTerms();

		// when the student lists with no kind, "", "  " and "WORD", and gets a TYPE batch with no kind
		Response none = listEntries(f.client());
		Response empty = listEntries(f.client(), "kind", "");
		Response blank = listEntries(f.client(), "kind", "  ");
		Response word = listEntries(f.client(), "kind", "WORD");
		Response practice = batch(f.client(), "mode", "TYPE");

		// then all four lists are 200 with the two words only, and the batch has the two word pairs only
		List<Response> lists = List.of(none, empty, blank, word);
		List<String> labels = List.of("no kind", "empty", "blank", "WORD");
		assertAll(
				() -> assertAll("lists",
						java.util.stream.IntStream
								.range(0, lists.size()).<org.junit.jupiter.api.function.Executable>mapToObj(
										i -> () -> assertAll(labels.get(i), () -> {
											Response response = lists.get(i);
											assertList(response, 2, "apple", "Ёлка");
											for (Map<String, Object> item : response.jsonPath()
													.<Map<String, Object>>getList("items")) {
												assertEquals("WORD", item.get("kind"));
												assertNotNull(item.get("translationLanguage"));
											}
											assertAbsent(response, "Сила", "F = m·a", "function", "a rule x → y");
										}))),
				() -> assertAll("batch", () -> {
					practice.then().statusCode(200).header("Cache-Control", containsString("no-store"));
					List<Map<String, Object>> pairs = practice.jsonPath().getList("pairs");
					assertEquals(2, pairs.size());
					assertEquals(Set.of(
							Map.of("sourceLanguage", "en", "translationLanguage", "ru", "total", 1, "learned", 0),
							Map.of("sourceLanguage", "ru", "translationLanguage", "en", "total", 1, "learned", 0)),
							Set.copyOf(pairs));
					assertAbsent(practice, "Сила", "F = m·a", "function", "a rule x → y");
				}));
	}

	@Test
	@DisplayName("[vocabulary/R2-S11] The kind filter shows terms or both, and search, paging and total follow it")
	void theKindFilterShowsTermsOrBoth() {
		// given the student of R2-S10
		Fixture f = studentWithWordsAndTerms();

		// when the student lists with each kind, searches, pages and filters by course
		Response term = listEntries(f.client(), "kind", "TERM");
		Response all = listEntries(f.client(), "kind", "ALL");
		Response termSearch = listEntries(f.client(), "kind", "TERM", "q", "СИЛА");
		Response wordSearch = listEntries(f.client(), "q", "f = m");
		Response paged = listEntries(f.client(), "kind", "ALL", "size", "1");
		Response course = listEntries(f.client(), "kind", "TERM", "courseId", f.physics().toString());
		Response lowerCase = listEntries(f.client(), "kind", "term");
		Response plural = listEntries(f.client(), "kind", "WORDS");
		Response secret = listEntries(f.client(), "kind", "секрет");

		assertAll(
				// then TERM gives the two terms with their course and ALL gives all four
				() -> assertAll("TERM", () -> {
					assertList(term, 2, "Сила", "function");
					assertTerms(term);
					assertTerm(term, "Сила", "ru", f.physics(), "Физика");
					assertTerm(term, "function", "en", f.maths(), "Maths");
				}),
				() -> assertAll("ALL", () -> assertList(all, 4, "apple", "Ёлка", "Сила", "function")),
				// and the search, the page and the course filter follow the kind
				() -> assertAll("TERM and q", () -> {
					assertList(termSearch, 1, "Сила");
					assertTerms(termSearch);
				}),
				() -> assertAll("q with no kind", () -> assertList(wordSearch, 0)),
				() -> assertAll("size 1", () -> {
					paged.then().statusCode(200);
					assertEquals(1, paged.jsonPath().getList("items").size());
					assertEquals(4, paged.jsonPath().getInt("total"));
				}),
				() -> assertAll("courseId", () -> {
					assertList(course, 1, "Сила");
					assertTerms(course);
				}),
				// and the last three are 400 INVALID_FORMAT on kind
				() -> assertAll("term", () -> assertValidationFailed(lowerCase, error("kind", "INVALID_FORMAT"))),
				() -> assertAll("WORDS", () -> assertValidationFailed(plural, error("kind", "INVALID_FORMAT"))),
				() -> assertAll("секрет", () -> assertValidationFailed(secret, error("kind", "INVALID_FORMAT")),
						() -> assertAbsent(secret, "секрет")));
	}

	@Test
	@DisplayName("[vocabulary/R2-S12] A student who has only terms sees empty answers with no null language")
	void aStudentWithOnlyTermsSeesEmptyAnswers() {
		// given a student of teacher A with native language ru, one course with no target language and two terms
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID physics = createCourse(teacher, "Физика", "ru", null);
		UUID student = assignedStudent(teacher, physics, "Anna", "anna@example.com", "ru");
		insertTerm(student, teacher, physics, "Сила", "F = m·a", "ru");
		insertTerm(student, teacher, physics, "set", "a collection", "ru");
		TestClient client = loggedInAs("anna@example.com");
		TestClient teacherClient = loggedInAs("a@example.com");

		// when the student lists and gets both batches, and A lists the entries and reads the courses
		Response list = listEntries(client);
		Response type = batch(client, "mode", "TYPE");
		Response choose = batch(client, "mode", "CHOOSE");
		Response teacherEntries = teacherList(teacherClient, student);
		Response courses = teacherCourses(teacherClient, student);

		// then every response is 200 and empty
		assertAll(
				() -> assertAll("student list", () -> assertList(list, 0)),
				() -> assertAll("TYPE batch", () -> assertEmptyBatch(type)),
				() -> assertAll("CHOOSE batch", () -> assertEmptyBatch(choose)),
				() -> assertAll("teacher list", () -> assertList(teacherEntries, 0)),
				() -> assertAll("courses", () -> {
					courses.then().statusCode(200);
					assertEquals(List.of(), courses.jsonPath().getList("courses"));
				}));
	}

	private static void assertEmptyBatch(Response response) {
		response.then().statusCode(200);
		assertEquals(Set.of("mode", "sourceLanguage", "translationLanguage", "pairs", "tasks"),
				response.jsonPath().getMap("$").keySet());
		assertNull(response.jsonPath().get("sourceLanguage"));
		assertNull(response.jsonPath().get("translationLanguage"));
		assertEquals(List.of(), response.jsonPath().getList("pairs"));
		assertEquals(List.of(), response.jsonPath().getList("tasks"));
	}
}
