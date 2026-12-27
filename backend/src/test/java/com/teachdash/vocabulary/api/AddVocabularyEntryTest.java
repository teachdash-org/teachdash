package com.teachdash.vocabulary.api;

import static com.teachdash.support.EchoCheck.assertAbsent;
import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;

import com.teachdash.support.Parallel;
import com.teachdash.support.TestClient;
import com.teachdash.vocabulary.support.VocabularyApiTest;

/** vocabulary R1: a student adds an entry. */
class AddVocabularyEntryTest extends VocabularyApiTest {

	@Test
	@DisplayName("[vocabulary/R1-S1] An entry is added with the exact properties, texts as sent and a blank context as null")
	void anEntryIsAddedWithTheExactPropertiesTextsAsSentAndABlankContextAsNull() {
		// given a student with native language ru and a course with target language en of teacher A assigned to the student
		UUID teacherA = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID english = createCourse(teacherA, "English B1", "ru", "en");
		UUID anna = assignedStudent(teacherA, english, "Anna", "anna@example.com", "ru");
		// and a second assigned course with target language ru for a student with native language en
		UUID russian = createCourse(teacherA, "Russian A2", "en", "ru");
		UUID boris = assignedStudent(teacherA, russian, "Boris", "boris@example.com", "en");
		TestClient annaClient = loggedInAs("anna@example.com");
		TestClient borisClient = loggedInAs("boris@example.com");

		// when the student adds the entry "  apple " for the first course
		Map<String, Object> first = body(english, "  apple ", "яблоко");
		first.put("context", "An apple a day.");
		Response created = add(annaClient, first);
		// and the second student adds "Ёлка" with a blank context and then "Дом" with no context
		Map<String, Object> second = body(russian, "Ёлка", "fir tree");
		second.put("context", "   ");
		Response blank = add(borisClient, second);
		Response none = add(borisClient, russian, "Дом", "house");

		// then the first response is 201 with no-store and exactly the properties, texts as sent
		assertCreated(created);
		assertEquals("  apple ", created.jsonPath().getString("text"));
		assertEquals("яблоко", created.jsonPath().getString("translation"));
		assertEquals("An apple a day.", created.jsonPath().getString("context"));
		assertEquals("en", created.jsonPath().getString("sourceLanguage"));
		assertEquals("ru", created.jsonPath().getString("translationLanguage"));
		assertEquals(english.toString(), created.jsonPath().getString("course.id"));
		assertEquals("English B1", created.jsonPath().getString("course.title"));
		assertNull(created.jsonPath().get("lesson"));
		assertNull(created.jsonPath().get("itemId"));
		assertEquals("STUDENT", created.jsonPath().getString("addedBy"));
		assertEquals(created.jsonPath().getString("createdAt"), created.jsonPath().getString("updatedAt"));
		// and the stored row has the student as owner and teacher A as teacher_id
		UUID id = UUID.fromString(created.jsonPath().getString("id"));
		assertEquals(anna, jdbc.sql("select student_id from vocabulary_entries where id = :id").param("id", id)
				.query(UUID.class).single());
		assertEquals(teacherA, jdbc.sql("select teacher_id from vocabulary_entries where id = :id").param("id", id)
				.query(UUID.class).single());
		// and the second student's responses are 201, "Ёлка" keeps its ё, the languages are ru and en, and both have a null context
		assertCreated(blank);
		assertEquals("Ёлка", blank.jsonPath().getString("text"));
		assertEquals("ru", blank.jsonPath().getString("sourceLanguage"));
		assertEquals("en", blank.jsonPath().getString("translationLanguage"));
		assertNull(blank.jsonPath().get("context"));
		assertCreated(none);
		// and every one of them is a word
		for (Response response : List.of(created, blank, none)) {
			assertEquals("WORD", response.jsonPath().getString("kind"));
		}
		assertNull(none.jsonPath().get("context"));
		assertEquals(2, countEntries(boris));
	}

	@Test
	@DisplayName("[vocabulary/R1-S2] An entry can name the lesson and the item it came from")
	void anEntryCanNameTheLessonAndTheItemItCameFrom() {
		// given a student, an assigned course with target language en, an open lesson with an item, and a second item in another lesson
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "ru", "en");
		UUID student = assignedStudent(teacher, course, "Anna", "anna@example.com", "ru");
		OpenLesson greetings = openLessonWithItem(teacher, course, student, "Greetings", 1);
		OpenLesson food = openLessonWithItem(teacher, course, student, "Food", 2);
		TestClient client = loggedInAs("anna@example.com");

		// when the student adds an entry with that lessonId and the first item's itemId and a context that is not in the item's text
		Map<String, Object> withItem = body(course, "apple", "яблоко");
		withItem.put("lessonId", greetings.lessonId().toString());
		withItem.put("itemId", greetings.itemId().toString());
		withItem.put("context", "Not in the item text");
		Response created = add(client, withItem);
		// and one with the same lessonId and the second item's id
		Map<String, Object> wrongItem = body(course, "pear", "груша");
		wrongItem.put("lessonId", greetings.lessonId().toString());
		wrongItem.put("itemId", food.itemId().toString());
		Response wrong = add(client, wrongItem);
		// and one with only that lessonId
		Map<String, Object> lessonOnly = body(course, "plum", "слива");
		lessonOnly.put("lessonId", greetings.lessonId().toString());
		Response onlyLesson = add(client, lessonOnly);

		// then the first response is 201 with the lesson, the item and the context as sent
		assertCreated(created);
		assertEquals(greetings.lessonId().toString(), created.jsonPath().getString("lesson.id"));
		assertEquals("Greetings", created.jsonPath().getString("lesson.title"));
		assertEquals(greetings.itemId().toString(), created.jsonPath().getString("itemId"));
		assertEquals("Not in the item text", created.jsonPath().getString("context"));
		// and the entry with the other lesson's item is 404
		wrong.then().statusCode(404);
		// and the entry with only the lessonId is 201 with the lesson and a null itemId
		assertCreated(onlyLesson);
		assertEquals(greetings.lessonId().toString(), onlyLesson.jsonPath().getString("lesson.id"));
		assertEquals("Greetings", onlyLesson.jsonPath().getString("lesson.title"));
		assertNull(onlyLesson.jsonPath().get("itemId"));
		assertEquals(2, countEntries(student));
	}

	@Test
	@DisplayName("[vocabulary/R1-S3] A course that is not assigned is not found")
	void aCourseThatIsNotAssignedIsNotFound() {
		// given a student, a course of the student's teacher that is not assigned, a course of teacher B, an unknown course id and a removed course
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		UUID notAssigned = createCourse(teacher, "Unassigned secret title", "ru", "en");
		UUID foreign = createCourse(teacherB, "Foreign secret title", "ru", "en");
		UUID removed = createCourse(teacher, "Removed secret title", "ru", "en");
		UUID student = assignedStudent(teacher, removed, "Anna", "anna@example.com", "ru");
		jdbc.sql("delete from course_assignments where course_id = :course").param("course", removed).update();
		UUID unknown = UUID.randomUUID();
		TestClient client = loggedInAs("anna@example.com");

		// when the student adds an entry for each of the four courses
		Map<UUID, String> titles = Map.of(
				notAssigned, "Unassigned secret title",
				foreign, "Foreign secret title",
				unknown, "no title",
				removed, "Removed secret title");
		List<UUID> courses = List.of(notAssigned, foreign, unknown, removed);
		List<Response> responses = new ArrayList<>();
		for (UUID course : courses) {
			responses.add(add(client, course, "apple", "яблоко"));
		}

		// then every response is 404 with no-store, the body names neither the course nor its title, and no entry is stored
		for (int i = 0; i < courses.size(); i++) {
			assertHidden(responses.get(i));
			assertAbsent(responses.get(i), courses.get(i).toString(), titles.get(courses.get(i)));
		}
		assertEquals(0, countEntries(student));
	}

	@Test
	@DisplayName("[vocabulary/R1-S4] A lesson or item the student cannot reach is not found")
	void aLessonOrItemTheStudentCannotReachIsNotFound() {
		// given a student, an assigned course with target language en, a closed lesson, an open lesson of another assigned course, an unknown lesson id, and an open lesson with an item of a different lesson
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "ru", "en");
		UUID student = assignedStudent(teacher, course, "Anna", "anna@example.com", "ru");
		OpenLesson closed = lessonWithItem(teacher, course, "Closed", 1);
		UUID otherCourse = createCourse(teacher, "English B2", "ru", "en");
		assignCourse(otherCourse, student);
		OpenLesson otherCourseLesson = openLessonWithItem(teacher, otherCourse, student, "Elsewhere", 1);
		OpenLesson open = openLessonWithItem(teacher, course, student, "Open", 2);
		OpenLesson different = openLessonWithItem(teacher, course, student, "Different", 3);
		TestClient client = loggedInAs("anna@example.com");

		// when the student adds an entry with each of these lessonId values
		List<Response> responses = new ArrayList<>();
		for (UUID lesson : List.of(closed.lessonId(), otherCourseLesson.lessonId(), UUID.randomUUID())) {
			Map<String, Object> body = body(course, "apple", "яблоко");
			body.put("lessonId", lesson.toString());
			responses.add(add(client, body));
		}
		// and one with the open lesson and the other lesson's itemId
		Map<String, Object> wrongItem = body(course, "apple", "яблоко");
		wrongItem.put("lessonId", open.lessonId().toString());
		wrongItem.put("itemId", different.itemId().toString());
		responses.add(add(client, wrongItem));

		// then every response is 404 and no entry is stored
		for (Response response : responses) {
			response.then().statusCode(404);
		}
		assertEquals(0, countEntries(student));
	}

	@Test
	@DisplayName("[vocabulary/R1-S5] Bad fields name the failing field without echoing the value")
	void badFieldsNameTheFailingFieldWithoutEchoingTheValue() {
		// given a student and an assigned course with target language ru, and an item of one of its lessons
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Russian A2", "en", "ru");
		UUID student = assignedStudent(teacher, course, "Anna", "anna@example.com", "en");
		OpenLesson lesson = openLessonWithItem(teacher, course, student, "Greetings", 1);
		TestClient client = loggedInAs("anna@example.com");
		String badText = "bad" + NUL + "text";

		// when the student adds entries with a blank text, a translation of 501 "Ж", a context of 1001 "a", a text of 201 "Я", no courseId, an itemId and no lessonId, a text that is the number 5, a context that is true, and a text containing NUL
		List<Response> responses = new ArrayList<>();
		responses.add(add(client, course, "   ", "word"));
		responses.add(add(client, course, "word", "Ж".repeat(501)));
		Map<String, Object> longContext = body(course, "word", "слово");
		longContext.put("context", "a".repeat(1001));
		responses.add(add(client, longContext));
		responses.add(add(client, course, "Я".repeat(201), "word"));
		Map<String, Object> noCourse = body(course, "word", "слово");
		noCourse.remove("courseId");
		responses.add(add(client, noCourse));
		Map<String, Object> itemOnly = body(course, "word", "слово");
		itemOnly.put("itemId", lesson.itemId().toString());
		responses.add(add(client, itemOnly));
		Map<String, Object> numberText = body(course, "word", "слово");
		numberText.put("text", 5);
		responses.add(add(client, numberText));
		Map<String, Object> booleanContext = body(course, "word", "слово");
		booleanContext.put("context", true);
		responses.add(add(client, booleanContext));
		responses.add(add(client, course, badText, "слово"));

		// then every response is 400 VALIDATION_FAILED with the failing field and its code, in that order
		List<Map<String, String>> expected = List.of(
				error("text", "REQUIRED"),
				error("translation", "TOO_LONG"),
				error("context", "TOO_LONG"),
				error("text", "TOO_LONG"),
				error("courseId", "REQUIRED"),
				error("lessonId", "REQUIRED"),
				error("text", "INVALID_TYPE"),
				error("context", "INVALID_TYPE"),
				error("text", "INVALID_FORMAT"));
		for (int i = 0; i < expected.size(); i++) {
			assertValidationFailed(responses.get(i), expected.get(i));
			assertAbsent(responses.get(i), "Ж", "Я", badText);
		}
		// and no entry is stored
		assertEquals(0, countEntries(student));
		// and a text of 200 and a translation of 500 Cyrillic letters and a context of 1000 are accepted
		Map<String, Object> limits = body(course, "Я".repeat(200), "Ж".repeat(500));
		limits.put("context", "a".repeat(1000));
		assertCreated(add(client, limits));
	}

	@Test
	@DisplayName("[vocabulary/R1-S6] No target language or equal languages give no translation")
	void noTargetLanguageOrEqualLanguagesGiveNoTranslation() {
		// given a student with native language ru, an assigned course with target language ru, and an unassigned course of teacher B with no target language
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		UUID same = createCourse(teacher, "Russian", "en", "ru");
		UUID foreign = createCourse(teacherB, "Foreign", "en", null);
		UUID student = assignedStudent(teacher, same, "Anna", "anna@example.com", "ru");
		TestClient client = loggedInAs("anna@example.com");

		// when the student adds an entry for each of the two courses
		Response first = add(client, same, "apple", "яблоко");
		Response second = add(client, foreign, "apple", "яблоко");

		// then the first response is 409 TRANSLATION_NOT_APPLICABLE with no errors and no-store
		assertConflict(first, "TRANSLATION_NOT_APPLICABLE");
		// and the second is 404 with no-store, and no entry is stored
		assertHidden(second);
		assertEquals(0, countEntries(student));
	}

	@Test
	@DisplayName("[vocabulary/R1-S7] The same word again is a duplicate, ignoring case and ё only")
	void theSameWordAgainIsADuplicateIgnoringCaseAndYoOnly() {
		// given a student with native language en, two assigned courses with target language ru, and the entry "Ёлка" in the first course
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID first = createCourse(teacher, "Russian A2", "en", "ru");
		UUID second = createCourse(teacher, "Russian B1", "en", "ru");
		UUID student = assignedStudent(teacher, first, "Anna", "anna@example.com", "en");
		assignCourse(second, student);
		insertEntry(student, teacher, first, null, null, "Ёлка", "fir tree", null, "ru", "en", Instant.now(clock));
		TestClient client = loggedInAs("anna@example.com");

		// when the student adds "елка", then "ЁЛКА", then "Ёлка" for the second course with a different translation
		List<Response> responses = List.of(
				add(client, first, "елка", "fir"),
				add(client, first, "ЁЛКА", "fir"),
				add(client, second, "Ёлка", "spruce"));

		// then every response is 409 DUPLICATE_ENTRY with no errors, the body does not contain the text, and the student still has one entry
		for (Response response : responses) {
			assertConflict(response, "DUPLICATE_ENTRY");
			assertAbsent(response, "елка", "ЁЛКА", "Ёлка");
		}
		assertEquals(1, countEntries(student));
	}

	@Test
	@DisplayName("[vocabulary/R1-S8] Other cases, pairs, students and padded texts are not duplicates")
	void otherCasesPairsStudentsAndPaddedTextsAreNotDuplicates() {
		// given students X and Y with native language ru of teacher A, an assigned course with target language en, and X's entry "Apple"
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "ru", "en");
		UUID x = assignedStudent(teacher, course, "Xenia", "x@example.com", "ru");
		UUID y = assignedStudent(teacher, course, "Yan", "y@example.com", "ru");
		UUID first = insertEntry(x, teacher, course, null, null, "Apple", "яблоко", null, "en", "ru",
				Instant.now(clock));
		TestClient xClient = loggedInAs("x@example.com");
		TestClient yClient = loggedInAs("y@example.com");

		// when X adds "APPLE", Y adds "apple" and X adds " Apple" with a leading space
		Response sameWord = add(xClient, course, "APPLE", "яблоко");
		Response otherStudent = add(yClient, course, "apple", "яблоко");
		Response padded = add(xClient, course, " Apple", "яблоко");
		// and after X's native language is set to de by a direct update, X adds "apple" again
		jdbc.sql("update users set native_language = 'de' where id = :id").param("id", x).update();
		Response otherPair = add(xClient, course, "apple", "Apfel");

		// then X's first answer is 409 DUPLICATE_ENTRY, Y's is 201, and X's padded text is 201 with the text as sent
		assertConflict(sameWord, "DUPLICATE_ENTRY");
		assertCreated(otherStudent);
		assertCreated(padded);
		assertEquals(" Apple", padded.jsonPath().getString("text"));
		// and X's last answer is 201 with translationLanguage de while X's first entry still has translationLanguage ru
		assertCreated(otherPair);
		assertEquals("de", otherPair.jsonPath().getString("translationLanguage"));
		assertEquals("ru", jdbc.sql("select translation_language from vocabulary_entries where id = :id")
				.param("id", first).query(String.class).single());
	}

	@Test
	@DisplayName("[vocabulary/R1-S9] Parallel requests cannot create a duplicate")
	void parallelRequestsCannotCreateADuplicate() throws Exception {
		// given a student and an assigned course with target language ru
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Russian A2", "en", "ru");
		UUID student = assignedStudent(teacher, course, "Anna", "anna@example.com", "en");
		List<Callable<Response>> calls = new ArrayList<>();
		for (String text : List.of("Ёлка", "елка", "ЁЛКА", "ЕЛКА", "ёлка")) {
			TestClient client = loggedInAs("anna@example.com");
			calls.add(() -> add(client, course, text, "fir tree"));
		}

		// when the student sends 5 parallel requests that add the five spellings
		List<Response> responses = Parallel.run(calls);

		// then exactly one response is 201, the others are 409 DUPLICATE_ENTRY, and the student has exactly one entry
		assertEquals(1, responses.stream().filter(r -> r.statusCode() == 201).count());
		for (Response response : responses) {
			if (response.statusCode() != 201) {
				assertConflict(response, "DUPLICATE_ENTRY");
			}
		}
		assertEquals(1, countEntries(student));
	}

	@Test
	@DisplayName("[vocabulary/R1-S12] Only students with an active session add entries")
	void onlyStudentsWithAnActiveSessionAddEntries() {
		// given a logged-in teacher, a logged-in admin, a deactivated student with an old session and a client with no session
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		TestClient teacherClient = loggedInAs("a@example.com");
		TestClient admin = loggedInAdmin();
		UUID student = student(teacher, "Anna", "anna@example.com", "ru");
		TestClient deactivated = loggedInAs("anna@example.com");
		setInactive(student);
		TestClient visitor = newClient();
		// and an invalid body and a course the user cannot reach in each request
		Map<String, Object> invalid = body(UUID.randomUUID(), "   ", "яблоко");

		// when each of them posts an entry
		Response teacherResponse = add(teacherClient, invalid);
		Response adminResponse = add(admin, invalid);
		Response deactivatedResponse = add(deactivated, invalid);
		Response visitorResponse = add(visitor, invalid);

		// then the teacher and the admin get 403 FORBIDDEN, the others get 401 UNAUTHENTICATED, and no entry is stored
		assertForbidden(teacherResponse);
		assertForbidden(adminResponse);
		assertUnauthenticated(deactivatedResponse);
		assertUnauthenticated(visitorResponse);
		assertEquals(0, countRows("vocabulary_entries"));
		teacherResponse.then().header("Cache-Control", containsString("no-store"));
	}
}
