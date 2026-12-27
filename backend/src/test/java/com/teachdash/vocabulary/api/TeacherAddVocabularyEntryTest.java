package com.teachdash.vocabulary.api;

import static com.teachdash.support.EchoCheck.assertAbsent;
import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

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
import com.teachdash.vocabulary.support.TeacherVocabularyApiTest;

/** vocabulary R5: a teacher adds an entry for an own student. */
class TeacherAddVocabularyEntryTest extends TeacherVocabularyApiTest {

	@Test
	@DisplayName("[vocabulary/R5-S1] A teacher adds an entry with the exact properties and texts as sent")
	void aTeacherAddsAnEntryWithTheExactPropertiesAndTextsAsSent() {
		// given teacher A, a student with native language ru and a course with target language en assigned to the student
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID english = createCourse(teacher, "English B1", "ru", "en");
		UUID anna = assignedStudent(teacher, english, "Anna", "anna@example.com", "ru");
		OpenLesson lesson = openLessonWithItem(teacher, english, anna, "Fruit", 1);
		// and a second student with native language en and a course with target language ru assigned to them
		UUID russian = createCourse(teacher, "Russian A2", "en", "ru");
		UUID boris = assignedStudent(teacher, russian, "Boris", "boris@example.com", "en");
		TestClient client = loggedInAs("a@example.com");

		// when A adds "  apple " with a context, a valid lessonId and a valid itemId
		Map<String, Object> first = body(english, "  apple ", "яблоко");
		first.put("context", "An apple a day.");
		first.put("lessonId", lesson.lessonId().toString());
		first.put("itemId", lesson.itemId().toString());
		Response created = teacherAdd(client, anna, first);
		// and "Ёлка" with a blank context for the second student
		Map<String, Object> second = body(russian, "Ёлка", "fir tree");
		second.put("context", "   ");
		Response blank = teacherAdd(client, boris, second);
		// and "pear" with lessonId "abc" and itemId 5, and "plum" with an itemId and no lessonId
		Map<String, Object> malformed = body(english, "pear", "груша");
		malformed.put("lessonId", "abc");
		malformed.put("itemId", 5);
		Response pear = teacherAdd(client, anna, malformed);
		Map<String, Object> lone = body(english, "plum", "слива");
		lone.put("itemId", lesson.itemId().toString());
		Response plum = teacherAdd(client, anna, lone);

		// then the first response is 201 with no-store and exactly the properties, the text as sent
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
		assertEquals("TEACHER", created.jsonPath().getString("addedBy"));
		assertEquals(created.jsonPath().getString("createdAt"), created.jsonPath().getString("updatedAt"));
		// and the stored row has the student as owner and A as teacher_id
		UUID id = UUID.fromString(created.jsonPath().getString("id"));
		Map<String, Object> row = jdbc.sql("select student_id, teacher_id, added_by from vocabulary_entries "
				+ "where id = :id").param("id", id).query().singleRow();
		assertEquals(anna, row.get("student_id"));
		assertEquals(teacher, row.get("teacher_id"));
		assertEquals("TEACHER", row.get("added_by"));
		// and the second response is 201 with "Ёлка" keeping its ё, ru and en and a null context
		assertCreated(blank);
		assertEquals("Ёлка", blank.jsonPath().getString("text"));
		assertEquals("ru", blank.jsonPath().getString("sourceLanguage"));
		assertEquals("en", blank.jsonPath().getString("translationLanguage"));
		assertNull(blank.jsonPath().get("context"));
		// and "pear" and "plum" are 201 with lesson and itemId null
		for (Response response : List.of(pear, plum)) {
			assertCreated(response);
			assertNull(response.jsonPath().get("lesson"));
			assertNull(response.jsonPath().get("itemId"));
		}
		assertEquals(3, countEntries(anna));
	}

	@Test
	@DisplayName("[vocabulary/R5-S2] A course that is foreign, unknown or not assigned is not found")
	void aCourseThatIsForeignUnknownOrNotAssignedIsNotFound() {
		// given a student of teacher A with an assigned course of A, and the other courses
		UUID teacherA = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		UUID assigned = createCourse(teacherA, "Assigned Title", "ru", "en");
		UUID student = assignedStudent(teacherA, assigned, "Anna", "anna@example.com", "ru");
		UUID notAssigned = createCourse(teacherA, "Not Assigned Title", "ru", "en");
		UUID foreignAssigned = createCourse(teacherB, "Foreign Assigned Title", "ru", "en");
		UUID studentB = assignedStudent(teacherB, foreignAssigned, "Boris", "boris@example.com", "ru");
		UUID foreign = createCourse(teacherB, "Foreign Title", "ru", "en");
		UUID unknown = UUID.randomUUID();
		UUID removed = createCourse(teacherA, "Removed Title", "ru", "en");
		assignCourse(removed, student);
		jdbc.sql("delete from course_assignments where course_id = :course").param("course", removed).update();
		TestClient client = loggedInAs("a@example.com");
		Map<UUID, String> titles = Map.of(
				notAssigned, "Not Assigned Title",
				foreignAssigned, "Foreign Assigned Title",
				foreign, "Foreign Title",
				unknown, "no title",
				removed, "Removed Title");

		// when A adds an entry for each of the five other courses
		List<UUID> courses = List.of(notAssigned, foreignAssigned, foreign, unknown, removed);
		List<Response> responses = new ArrayList<>();
		for (UUID course : courses) {
			responses.add(teacherAdd(client, student, course, "apple", "яблоко"));
		}
		// and adds an entry with a valid body for the student of B
		Response foreignStudent = teacherAdd(client, studentB, assigned, "apple", "яблоко");

		// then every response is 404 with no-store, the body names neither the course nor its title
		for (int i = 0; i < courses.size(); i++) {
			assertNotFoundWithout(responses.get(i), courses.get(i).toString(), titles.get(courses.get(i)));
		}
		// and no entry is stored, and the student of B gives 404 for the student
		assertEquals(0, countEntries(student));
		assertEquals(0, countEntries(studentB));
		assertNotFoundWithout(foreignStudent, studentB.toString(), "Boris", assigned.toString());
	}

	@Test
	@DisplayName("[vocabulary/R5-S3] Bad fields name the failing field and the student is checked first")
	void badFieldsNameTheFailingFieldAndTheStudentIsCheckedFirst() {
		// given a student of teacher A, an assigned course of A with target language ru, and a student of teacher B
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Russian A2", "en", "ru");
		UUID student = assignedStudent(teacher, course, "Anna", "anna@example.com", "en");
		UUID studentB = student(teacherB, "Boris", "boris@example.com", "en");
		TestClient client = loggedInAs("a@example.com");
		String badText = "bad" + NUL + "text";

		// when A adds entries with a blank text, a translation of 501 "Ж", a context of 1001 letters, a text of 201 "Я"
		List<Response> responses = new ArrayList<>();
		responses.add(teacherAdd(client, student, course, "   ", "word"));
		responses.add(teacherAdd(client, student, course, "word", "Ж".repeat(501)));
		Map<String, Object> longContext = body(course, "word", "слово");
		longContext.put("context", "a".repeat(1001));
		responses.add(teacherAdd(client, student, longContext));
		responses.add(teacherAdd(client, student, course, "Я".repeat(201), "word"));
		// and no courseId, a text that is the number 5, a text containing NUL, and a courseId "abc"
		Map<String, Object> noCourse = body(course, "word", "слово");
		noCourse.remove("courseId");
		responses.add(teacherAdd(client, student, noCourse));
		Map<String, Object> numberText = body(course, "word", "слово");
		numberText.put("text", 5);
		responses.add(teacherAdd(client, student, numberText));
		responses.add(teacherAdd(client, student, course, badText, "слово"));
		Map<String, Object> malformedCourse = body(course, "word", "слово");
		malformedCourse.put("courseId", "abc");
		responses.add(teacherAdd(client, student, malformedCourse));
		// and a blank text with an unknown courseId for the student of A, and a blank text for the student of B
		Response blankUnknown = teacherAdd(client, student, UUID.randomUUID(), "   ", "word");
		Response foreign = teacherAdd(client, studentB, course, "   ", "word");
		// and for the student of B a text that is the number 5, malformed JSON and an array body
		Response foreignNumber = teacherAdd(client, studentB, numberText);
		Response foreignMalformed = client.post(teacherPath(studentB), "{\"text\": ");
		Response foreignArray = client.post(teacherPath(studentB), "[1]");
		// and for the student of A malformed JSON, a body null, and no body
		Response ownMalformed = client.post(teacherPath(student), "{\"text\": ");
		Response ownNull = client.post(teacherPath(student), "null");
		Response ownNone = client.post(teacherPath(student));

		// then the first eight responses are 400 VALIDATION_FAILED with the exact errors in that order
		List<Map<String, String>> expected = List.of(
				error("text", "REQUIRED"),
				error("translation", "TOO_LONG"),
				error("context", "TOO_LONG"),
				error("text", "TOO_LONG"),
				error("courseId", "REQUIRED"),
				error("text", "INVALID_TYPE"),
				error("text", "INVALID_FORMAT"),
				error("courseId", "INVALID_FORMAT"));
		for (int i = 0; i < expected.size(); i++) {
			assertValidationFailed(responses.get(i), expected.get(i));
			assertAbsent(responses.get(i), "Ж", "Я", badText);
		}
		// and the blank text with the unknown course is 400 REQUIRED on text, the one for the student of B is 404
		assertValidationFailed(blankUnknown, error("text", "REQUIRED"));
		assertNotFound(foreign);
		// and the three bad bodies for the student of B are 404 too, never 400
		assertNotFound(foreignNumber);
		assertNotFound(foreignMalformed);
		assertNotFound(foreignArray);
		// and for the student of A malformed JSON is 400 MALFORMED_REQUEST, a null body and no body are 400 VALIDATION_FAILED
		ownMalformed.then().statusCode(400);
		assertEquals("MALFORMED_REQUEST", ownMalformed.jsonPath().getString("code"));
		for (Response response : List.of(ownNull, ownNone)) {
			response.then().statusCode(400);
			assertEquals("VALIDATION_FAILED", response.jsonPath().getString("code"));
		}
		// and no entry is stored
		assertEquals(0, countEntries(student));
		assertEquals(0, countEntries(studentB));
		// and a text of 200 and a translation of 500 Cyrillic letters and a context of 1000 are accepted
		Map<String, Object> limits = body(course, "Я".repeat(200), "Ж".repeat(500));
		limits.put("context", "a".repeat(1000));
		assertCreated(teacherAdd(client, student, limits));
	}

	@Test
	@DisplayName("[vocabulary/R5-S4] No target language or equal languages give no translation")
	void noTargetLanguageOrEqualLanguagesGiveNoTranslation() {
		// given a student of teacher A with native language ru and an assigned course of A with target ru
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID same = createCourse(teacher, "Russian", "en", "ru");
		UUID student = assignedStudent(teacher, same, "Anna", "anna@example.com", "ru");
		TestClient client = loggedInAs("a@example.com");

		// when A adds an entry for the course
		Response response = teacherAdd(client, student, same, "apple", "яблоко");

		// then the response is 409 TRANSLATION_NOT_APPLICABLE with no errors and no-store, and no entry is stored
		assertConflict(response, "TRANSLATION_NOT_APPLICABLE");
		assertEquals(0, countEntries(student));
	}

	@Test
	@DisplayName("[vocabulary/R5-S5] The same word is a duplicate, also when the other entry is the student's or another teacher's")
	void theSameWordIsADuplicateAlsoWhenTheOtherEntryIsTheStudentsOrAnotherTeachers() {
		// given a student with native language en, an assigned course of A with target ru, the student's entry "Ёлка"
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Russian A2", "en", "ru");
		UUID student = assignedStudent(teacher, course, "Anna", "anna@example.com", "en");
		insertEntry(student, teacher, course, null, null, "Ёлка", "fir tree", null, "ru", "en", Instant.now(clock));
		// and the entry "Дом" with teacher_id of teacher B stored directly
		insertEntry(student, teacherB, null, null, null, "Дом", "house", null, "ru", "en", Instant.now(clock));
		TestClient client = loggedInAs("a@example.com");

		// when A adds "елка", "ЁЛКА", "дом", "Ёж" and " Ёж"
		List<Response> duplicates = List.of(
				teacherAdd(client, student, course, "елка", "fir"),
				teacherAdd(client, student, course, "ЁЛКА", "fir"),
				teacherAdd(client, student, course, "дом", "home"));
		Response hedgehog = teacherAdd(client, student, course, "Ёж", "hedgehog");
		Response padded = teacherAdd(client, student, course, " Ёж", "hedgehog");

		// then the first three are 409 DUPLICATE_ENTRY with no errors and bodies without the text
		for (Response response : duplicates) {
			assertConflict(response, "DUPLICATE_ENTRY");
			assertAbsent(response, "елка", "ЁЛКА", "Ёлка", "дом", "Дом");
		}
		// and "Ёж" is 201, the padded one is 201 as a different word, and the student has exactly 4 entries
		assertCreated(hedgehog);
		assertCreated(padded);
		assertEquals(" Ёж", padded.jsonPath().getString("text"));
		assertEquals(4, countEntries(student));
	}

	@Test
	@DisplayName("[vocabulary/R5-S11] Only a teacher with an active session writes, and a role or session error comes first")
	void onlyATeacherWithAnActiveSessionWritesAndARoleOrSessionErrorComesFirst() {
		// given a logged-in admin, a student with an active session, a deactivated teacher, a visitor and an entry
		UUID owner = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID target = student(owner, "Boris", "boris@example.com", "ru");
		UUID entry = insertEntry(target, owner, "apple", "яблоко", "en", "ru");
		TestClient admin = loggedInAdmin();
		UUID other = student(owner, "Anna", "anna@example.com", "ru");
		TestClient student = loggedInAs("anna@example.com");
		TestClient deactivated = deactivatedTeacherClient("old@example.com");
		TestClient visitor = newClient();
		Map<String, Object> invalid = body(UUID.randomUUID(), "   ", "яблоко");
		Map<String, Object> valid = fields("text", "New");

		// when each posts an invalid body and no body, patches with a valid body and no body, and deletes the ids
		List<Response> forbidden = new ArrayList<>();
		List<Response> unauthenticated = new ArrayList<>();
		for (TestClient client : List.of(admin, student, deactivated, visitor)) {
			List<Response> responses = client == admin || client == student ? forbidden : unauthenticated;
			responses.add(teacherAdd(client, target, invalid));
			responses.add(client.post(teacherPath(target)));
			for (String id : List.of(entry.toString(), "abc", UUID.randomUUID().toString())) {
				responses.add(teacherEdit(client, target, id, valid));
				responses.add(client.patch(teacherEntryPath(target, id)));
				responses.add(teacherDelete(client, target, id));
			}
		}

		// then the admin and the student get 403 FORBIDDEN, the deactivated teacher and the client get 401, never 400 or 404
		for (Response response : forbidden) {
			assertForbidden(response);
		}
		for (Response response : unauthenticated) {
			assertUnauthenticated(response);
		}
		// and the entry is unchanged and no entry is stored
		assertEquals(List.of("apple"), storedTexts(target));
		assertEquals(0, countEntries(other));
		assertEquals(1, countRows("vocabulary_entries"));
		forbidden.get(0).then().header("Cache-Control", containsString("no-store"));
	}

	@Test
	@DisplayName("[vocabulary/R5-S13] A deactivated student of the teacher can be read, edited and cleaned, but gets no new entry")
	void aDeactivatedStudentOfTheTeacherCanBeReadEditedAndCleanedButGetsNoNewEntry() {
		// given a deactivated student of teacher A with the entry "Ёлка" added by A and an assigned course with target en
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "ru", "en");
		UUID student = assignedStudent(teacher, course, "Anna", "anna@example.com", "ru");
		UUID entry = insertEntryAddedBy("TEACHER", student, teacher, course, "Ёлка", "fir tree", "ru", "en");
		setInactive(student);
		TestClient client = loggedInAs("a@example.com");

		// when A lists the entries, reads the courses, patches the entry, adds "apple" and deletes the entry
		Response list = teacherList(client, student);
		Response courses = teacherCourses(client, student);
		Response patch = teacherEdit(client, student, entry, fields("translation", "ель"));
		Response add = teacherAdd(client, student, course, "apple", "яблоко");
		long countAfterAdd = countEntries(student);
		Response delete = teacherDelete(client, student, entry);

		// then the list is 200 with the entry, the courses are 200 with the course, the patch is 200
		list.then().statusCode(200);
		assertEquals(List.of("Ёлка"), textsOf(list));
		courses.then().statusCode(200);
		assertEquals(List.of(course.toString()), courses.jsonPath().getList("courses.id"));
		patch.then().statusCode(200).header("Cache-Control", containsString("no-store"));
		assertEquals("ель", patch.jsonPath().getString("translation"));
		// and the add is 404 NOT_FOUND with no-store, and no entry is stored besides the one deleted next
		assertNotFound(add);
		assertEquals(1, countAfterAdd);
		// and the delete is 204
		delete.then().statusCode(204).header("Cache-Control", containsString("no-store"));
		assertEquals(0, countEntries(student));
		for (Response response : List.of(list, courses, patch, add, delete)) {
			assertTrue(response.statusCode() != 401);
		}
	}

	@Test
	@DisplayName("[vocabulary/R5-S14] A removal or an unassignment racing an add leaves no entry")
	void aRemovalOrAnUnassignmentRacingAnAddLeavesNoEntry() throws Exception {
		for (boolean removal : List.of(true, false)) {
			for (int attempt = 0; attempt < 8; attempt++) {
				// given a student of teacher A with one assigned course of A, a fresh fixture for each run
				String suffix = (removal ? "r" : "u") + attempt;
				UUID teacher = createTeacher("a" + suffix + "@example.com", TEACHER_PASSWORD);
				UUID course = createCourse(teacher, "Russian A2", "en", "ru");
				UUID student = assignedStudent(teacher, course, "Anna", "anna" + suffix + "@example.com", "en");
				TestClient remover = loggedInAs("a" + suffix + "@example.com");
				TestClient adder = loggedInAs("a" + suffix + "@example.com");
				String path = removal
						? "/api/teacher/students/" + student
						: "/api/teacher/courses/" + course + "/students/" + student;
				List<Callable<Response>> calls = new ArrayList<>();
				calls.add(() -> remover.delete(path));
				calls.add(() -> teacherAdd(adder, student, course, "Ёлка", "fir tree"));

				// when A removes the student (or unassigns the course) in parallel with an add of "Ёлка"
				List<Response> responses = Parallel.run(calls);

				// then the removal or unassignment is 204 and the add is 201 or 404, never 500
				assertEquals(204, responses.get(0).statusCode());
				int addStatus = responses.get(1).statusCode();
				assertTrue(addStatus == 201 || addStatus == 404, "The add was " + addStatus);
				// and the number of stored entries equals the number of 201 responses
				assertEquals(addStatus == 201 ? 1 : 0, countEntries(student));
				// and a further add after both calls finished is 404
				assertNotFound(teacherAdd(adder, student, course, "Дом", "house"));
			}
		}
	}
}
