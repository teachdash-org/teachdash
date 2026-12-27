package com.teachdash.vocabulary.api;

import static com.teachdash.support.EchoCheck.assertAbsent;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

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

import io.restassured.response.Response;

import com.teachdash.support.TestClient;
import com.teachdash.vocabulary.support.HeldCalls;
import com.teachdash.vocabulary.support.TeacherVocabularyApiTest;

/** vocabulary R12: a student adds terms to a course with no target language. */
class AddTermTest extends TeacherVocabularyApiTest {

	@Autowired
	private DataSource dataSource;

	private Map<String, Object> storedRow(Response response) {
		return jdbc.sql("select * from vocabulary_entries where id = :id")
				.param("id", UUID.fromString(response.jsonPath().getString("id")))
				.query()
				.singleRow();
	}

	private static void assertTerm(Response response, String sourceLanguage, String text, String definition) {
		assertCreated(response);
		assertEquals("TERM", response.jsonPath().getString("kind"));
		assertNull(response.jsonPath().get("translationLanguage"));
		assertEquals(sourceLanguage, response.jsonPath().getString("sourceLanguage"));
		assertEquals(text, response.jsonPath().getString("text"));
		assertEquals(definition, response.jsonPath().getString("translation"));
	}

	private static Executable labelled(String label, Executable check) {
		return () -> assertAll(label, check);
	}

	@Test
	@DisplayName("[vocabulary/R12-S1] A term is added with the exact properties, texts as sent")
	void aTermIsAddedWithTheExactPropertiesTextsAsSent() {
		// given a student with native language ru, courses Физика and Maths with no target, an open lesson of Физика
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID physics = createCourse(teacher, "Физика", "ru", null);
		UUID maths = createCourse(teacher, "Maths", "en", null);
		UUID student = assignedStudent(teacher, physics, "Anna", "anna@example.com", "ru");
		assignCourse(maths, student);
		OpenLesson lesson = openLessonWithItem(teacher, physics, student, "Кинематика", 1);
		TestClient client = loggedInAs("anna@example.com");
		TestClient teacherClient = loggedInAs("a@example.com");
		Map<String, Object> first = body(physics, "  Ускорение ", "a = Δv/Δt, м/с²");
		first.put("context", "Ещё ёж.");
		first.put("lessonId", lesson.lessonId().toString());
		first.put("itemId", lesson.itemId().toString());
		first.put("kind", "WORD");

		// when the student adds the two terms and lists, and so does the teacher
		Response force = add(client, first);
		Response square = add(client, maths, "x²", "x^2, a square $x \\cdot x$");
		Response own = listEntries(client, "kind", "TERM");
		Response teachers = teacherList(teacherClient, student, "kind", "TERM");

		// then both are 201 terms with the texts as sent, and only `course` names the course
		assertAll(
				labelled("first", () -> {
					assertTerm(force, "ru", "  Ускорение ", "a = Δv/Δt, м/с²");
					assertEquals("Ещё ёж.", force.jsonPath().getString("context"));
					assertEquals(Map.of("id", physics.toString(), "title", "Физика"),
							force.jsonPath().getMap("course"));
					assertEquals(Map.of("id", lesson.lessonId().toString(), "title", "Кинематика"),
							force.jsonPath().getMap("lesson"));
					assertEquals(lesson.itemId().toString(), force.jsonPath().getString("itemId"));
					assertEquals(2, force.asString().split(physics.toString(), -1).length, force.asString());
				}),
				labelled("second", () -> {
					assertTerm(square, "en", "x²", "x^2, a square $x \\cdot x$");
					assertNull(square.jsonPath().get("context"));
					assertEquals(Map.of("id", maths.toString(), "title", "Maths"), square.jsonPath().getMap("course"));
					assertEquals(2, square.asString().split(maths.toString(), -1).length, square.asString());
				}),
				labelled("student list", () -> assertTermList(own, physics, maths)),
				labelled("teacher list", () -> assertTermList(teachers, physics, maths)));
	}

	/** 200 with the two terms, each with the list properties and each course id once. */
	private static void assertTermList(Response response, UUID physics, UUID maths) {
		response.then().statusCode(200);
		assertEquals(2, response.jsonPath().getInt("total"));
		List<Map<String, Object>> items = response.jsonPath().getList("items");
		assertEquals(2, items.size());
		for (Map<String, Object> item : items) {
			assertEquals(LIST_ITEM_PROPERTIES, item.keySet());
			assertEquals("TERM", item.get("kind"));
		}
		assertEquals(2, response.asString().split(physics.toString(), -1).length, response.asString());
		assertEquals(2, response.asString().split(maths.toString(), -1).length, response.asString());
	}

	@Test
	@DisplayName("[vocabulary/R12-S2] Letter case and punctuation keep terms apart, ё and е do not")
	void letterCaseAndPunctuationKeepTermsApartButNotYo() {
		// given a student with a course with no target language
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Физика", "ru", null);
		UUID student = assignedStudent(teacher, course, "Anna", "anna@example.com", "ru");
		TestClient client = loggedInAs("anna@example.com");
		List<String> accepted = List.of("P", "p", "M", "m", "n!", "n", "Функция", "функция", "ёлка");

		// when the student adds the terms in turn
		List<Response> first = accepted.stream().map(text -> add(client, course, text, "определение")).toList();
		Response lowerWithoutYo = add(client, course, "елка", "определение");
		Response upper = add(client, course, "Ёлка", "определение");
		Response upperWithoutYo = add(client, course, "Елка", "определение");

		// then all up to "ёлка" are 201, "елка" is 409 with no text, "Ёлка" is 201 and "Елка" is 409
		List<Executable> checks = new ArrayList<>();
		for (int i = 0; i < accepted.size(); i++) {
			String text = accepted.get(i);
			Response response = first.get(i);
			checks.add(labelled(text, () -> assertTerm(response, "ru", text, "определение")));
		}
		checks.add(labelled("елка", () -> {
			assertConflict(lowerWithoutYo, "DUPLICATE_ENTRY");
			assertAbsent(lowerWithoutYo, "елка", "ёлка", "определение");
		}));
		checks.add(labelled("Ёлка", () -> assertTerm(upper, "ru", "Ёлка", "определение")));
		checks.add(labelled("Елка", () -> assertConflict(upperWithoutYo, "DUPLICATE_ENTRY")));
		assertAll(checks);
		List<String> stored = new ArrayList<>(accepted);
		stored.add("Ёлка");
		assertEquals(stored.stream().sorted().toList(), storedTexts(student).stream().sorted().toList());
	}

	@Test
	@DisplayName("[vocabulary/R12-S3] The same term may be saved in each course and also as a word")
	void theSameTermMayBeSavedInEachCourseAndAlsoAsAWord() {
		// given a student with two English and one Russian course with no target, and an English language course
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID maths = createCourse(teacher, "Maths", "en", null);
		UUID programming = createCourse(teacher, "Programming", "en", null);
		UUID algebra = createCourse(teacher, "Алгебра", "ru", null);
		UUID english = createCourse(teacher, "English B1", "ru", "en");
		UUID student = assignedStudent(teacher, maths, "Anna", "anna@example.com", "ru");
		assignCourse(programming, student);
		assignCourse(algebra, student);
		assignCourse(english, student);
		TestClient client = loggedInAs("anna@example.com");

		// when the student adds the six entries in turn
		Response inMaths = add(client, maths, "function", "a rule");
		Response inProgramming = add(client, programming, "function", "a block of code");
		Response asWord = add(client, english, "function", "функция");
		Response inAlgebra = add(client, algebra, "Функция", "правило");
		Response cyrillicInMaths = add(client, maths, "Функция", "правило");
		Response again = add(client, maths, "function", "another rule");

		// then the first five are 201 and the last is 409
		assertAll(
				labelled("Maths", () -> assertTerm(inMaths, "en", "function", "a rule")),
				labelled("Programming", () -> assertTerm(inProgramming, "en", "function", "a block of code")),
				labelled("English B1", () -> {
					assertCreated(asWord);
					assertEquals("WORD", asWord.jsonPath().getString("kind"));
					assertEquals("ru", asWord.jsonPath().getString("translationLanguage"));
				}),
				labelled("Алгебра", () -> assertTerm(inAlgebra, "ru", "Функция", "правило")),
				labelled("Функция in Maths", () -> assertTerm(cyrillicInMaths, "en", "Функция", "правило")),
				labelled("again", () -> assertConflict(again, "DUPLICATE_ENTRY")));
		assertEquals(5, countEntries(student));
	}

	@Test
	@DisplayName("[vocabulary/R12-S4] Line breaks of a definition become spaces, those of a term and a context stay, and words do not change")
	void lineBreaksOfADefinitionBecomeSpaces() {
		// given a student with a course with no target language and one with target language en
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID physics = createCourse(teacher, "Физика", "ru", null);
		UUID english = createCourse(teacher, "English B1", "ru", "en");
		UUID student = assignedStudent(teacher, physics, "Anna", "anna@example.com", "ru");
		assignCourse(english, student);
		TestClient client = loggedInAs("anna@example.com");
		Map<String, Object> term = body(physics, "a\nb", "1\r\n2\r3\n4\u20285\u20296\u00857");
		term.put("context", "Ё\r\nж");

		// when the student adds the term and the word
		Response added = add(client, term);
		Response word = add(client, english, "apple", "яблоко\nплод");

		// then the definition is one line, the term and the context are as sent, and the word keeps its break
		assertAll(
				labelled("term", () -> {
					assertTerm(added, "ru", "a\nb", "1 2 3 4 5 6 7");
					assertEquals("Ё\r\nж", added.jsonPath().getString("context"));
					Map<String, Object> row = storedRow(added);
					assertEquals("1 2 3 4 5 6 7", row.get("translation"));
					assertEquals("a\nb", row.get("text"));
					assertEquals("Ё\r\nж", row.get("context"));
				}),
				labelled("word", () -> {
					assertCreated(word);
					assertEquals("яблоко\nплод", word.jsonPath().getString("translation"));
					assertEquals("яблоко\nплод", storedRow(word).get("translation"));
				}));
	}

	@Test
	@DisplayName("[vocabulary/R12-S5] A term takes 200 characters and a definition 500, counted as sent")
	void aTermTakes200CharactersAndADefinition500() {
		// given a student with a course with no target language
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Физика", "ru", null);
		UUID student = assignedStudent(teacher, course, "Anna", "anna@example.com", "ru");
		TestClient client = loggedInAs("anna@example.com");

		// when the student adds the four terms
		Response longest = add(client, course, "Я".repeat(200), "Ж".repeat(500));
		Response longTerm = add(client, course, "Я".repeat(201), "x");
		Response longDefinition = add(client, course, "Масса", "Ж".repeat(501));
		Response longAsSent = add(client, course, "Сила", "a".repeat(499) + "\r\n");

		// then the first is 201, the others name the long field without the value, and one entry is stored
		assertAll(
				labelled("200 and 500", () -> assertTerm(longest, "ru", "Я".repeat(200), "Ж".repeat(500))),
				labelled("term of 201", () -> {
					assertValidationFailed(longTerm, error("text", "TOO_LONG"));
					assertAbsent(longTerm, "ЯЯЯ");
				}),
				labelled("definition of 501", () -> {
					assertValidationFailed(longDefinition, error("translation", "TOO_LONG"));
					assertAbsent(longDefinition, "ЖЖЖ");
				}),
				labelled("499 and a line break", () -> {
					assertValidationFailed(longAsSent, error("translation", "TOO_LONG"));
					assertAbsent(longAsSent, "aaa");
				}),
				labelled("stored", () -> assertEquals(1, countEntries(student))));
	}

	@Test
	@DisplayName("[vocabulary/R12-S7] Parallel adds cannot store a term twice")
	void parallelAddsCannotStoreATermTwice() throws Exception {
		// given a student and a course with no target language
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Физика", "ru", null);
		UUID student = assignedStudent(teacher, course, "Anna", "anna@example.com", "ru");
		List<Callable<Response>> calls = new ArrayList<>();
		for (String text : List.of("ёлка", "елка", "ёлка", "елка", "ёлка")) {
			TestClient client = loggedInAs("anna@example.com");
			calls.add(() -> add(client, course, text, "дерево"));
		}

		// when the student sends the 5 requests at once
		HeldCalls.Held held = HeldCalls.behindStudent(dataSource, jdbc, student, calls);

		// then each waited for the student's row, exactly one is 201, the others are duplicates, one entry is stored
		List<Response> created = held.responses().stream().filter(r -> r.statusCode() == 201).toList();
		assertAll(
				labelled("lock", () -> assertEquals(List.of(), held.notWaiting())),
				labelled("one created", () -> assertEquals(1, created.size(),
						held.responses().stream().map(Response::asString).toList().toString())),
				labelled("duplicates", () -> {
					for (Response response : held.responses()) {
						if (response.statusCode() != 201) {
							assertConflict(response, "DUPLICATE_ENTRY");
						}
					}
				}),
				labelled("stored", () -> assertEquals(1, countEntries(student))));
	}
}
