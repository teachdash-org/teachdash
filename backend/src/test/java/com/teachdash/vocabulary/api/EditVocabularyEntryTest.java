package com.teachdash.vocabulary.api;

import static com.teachdash.support.EchoCheck.assertAbsent;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.Instant;
import java.sql.Timestamp;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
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

/** vocabulary R3: a student edits and deletes their own entries. */
class EditVocabularyEntryTest extends VocabularyApiTest {

	private static Map<String, Object> fields(Object... namesAndValues) {
		Map<String, Object> body = new LinkedHashMap<>();
		for (int i = 0; i < namesAndValues.length; i += 2) {
			body.put((String) namesAndValues[i], namesAndValues[i + 1]);
		}
		return body;
	}

	private static Response edit(TestClient client, Object id, Map<String, Object> body) {
		return client.patch(entryPath(id), body);
	}

	private static Response edited(Response response) {
		response.then().statusCode(200).header("Cache-Control", containsString("no-store"));
		assertEquals(ENTRY_PROPERTIES, response.jsonPath().getMap("$").keySet());
		return response;
	}

	private static Instant instant(Response response, String property) {
		return Instant.parse(response.jsonPath().getString(property));
	}

	/** The error body without `instance`, which is the request path and so differs by id. */
	private static Map<String, Object> withoutInstance(Response response) {
		Map<String, Object> body = new java.util.HashMap<>(response.jsonPath().getMap("$"));
		body.remove("instance");
		return body;
	}

	private static void assertNotFoundNoStore(Response response) {
		response.then().statusCode(404)
				.body("code", equalTo("NOT_FOUND"))
				.header("Cache-Control", containsString("no-store"));
	}

	@Test
	@DisplayName("[vocabulary/R3-S1] An edit changes the given fields only, and a delete removes the entry")
	void anEditChangesTheGivenFieldsOnlyAndADeleteRemovesTheEntry() {
		// given a student with the entry "apple" with context in a lesson, the entry "Ёлка" and a course for each language
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID english = createCourse(teacher, "English B1", "ru", "en");
		UUID russian = createCourse(teacher, "Russian A2", "en", "ru");
		UUID student = assignedStudent(teacher, english, "Anna", "anna@example.com", "ru");
		assignCourse(russian, student);
		OpenLesson lesson = openLessonWithItem(teacher, english, student, "Fruit", 1);
		Instant now = Instant.now(clock);
		UUID apple = insertEntry(student, teacher, english, lesson.lessonId(), lesson.itemId(), "apple", "яблоко",
				"An apple a day.", "en", "ru", now);
		UUID yolka = insertEntry(student, teacher, russian, null, null, "Ёлка", "fir tree", null, "ru", "en", now);
		TestClient client = loggedInAs("anna@example.com");

		// when the student patches the first with translation only
		testClock().advance(Duration.ofMinutes(1));
		Response translationOnly = edit(client, apple, fields("translation", "яблочко"));
		// and then with context null and text null
		testClock().advance(Duration.ofMinutes(1));
		Response nulls = edit(client, apple, fields("context", null, "text", null));
		// and then with context "  " and text "Pear"
		testClock().advance(Duration.ofMinutes(1));
		Response blankContext = edit(client, apple, fields("context", "  ", "text", "Pear"));
		// and then with {}, and with only unknown properties
		testClock().advance(Duration.ofMinutes(1));
		Response empty = edit(client, apple, fields());
		Response unknown = edit(client, apple,
				fields("foo", 1, "courseId", russian.toString(), "sourceLanguage", "de"));
		// and patches the second with Cyrillic texts
		testClock().advance(Duration.ofMinutes(1));
		Response cyrillic = edit(client, yolka, fields("text", "Ёж", "translation", "hedgehog", "context", "Мой ёж"));
		// and then deletes "Pear", lists, deletes it again, patches it, and adds "pear" again
		Response deleted = client.delete(entryPath(apple));
		Response listed = listEntries(client);
		Response deletedAgain = client.delete(entryPath(apple));
		Response patchedAfter = edit(client, apple, fields("text", "Pear"));
		Response added = add(client, english, "pear", "груша");

		// then every patch is 200 with no-store and the entry
		edited(translationOnly);
		edited(nulls);
		edited(blankContext);
		edited(empty);
		edited(unknown);
		edited(cyrillic);
		// and the first changes only translation
		assertEquals("apple", translationOnly.jsonPath().getString("text"));
		assertEquals("яблочко", translationOnly.jsonPath().getString("translation"));
		assertEquals("An apple a day.", translationOnly.jsonPath().getString("context"));
		assertTrue(instant(translationOnly, "updatedAt").isAfter(instant(translationOnly, "createdAt")));
		// and the null patch changes nothing
		assertEquals(translationOnly.jsonPath().getMap("$"), nulls.jsonPath().getMap("$"));
		// and the third clears context and sets text "Pear"
		assertEquals("Pear", blankContext.jsonPath().getString("text"));
		assertNull(blankContext.jsonPath().get("context"));
		assertEquals("яблочко", blankContext.jsonPath().getString("translation"));
		assertTrue(instant(blankContext, "updatedAt").isAfter(instant(nulls, "updatedAt")));
		// and the {} and the unknown-property patches change nothing, the course, lesson, languages and itemId as before
		assertEquals(blankContext.jsonPath().getMap("$"), empty.jsonPath().getMap("$"));
		assertEquals(blankContext.jsonPath().getMap("$"), unknown.jsonPath().getMap("$"));
		assertEquals(english.toString(), unknown.jsonPath().getString("course.id"));
		assertEquals(lesson.lessonId().toString(), unknown.jsonPath().getString("lesson.id"));
		assertEquals(lesson.itemId().toString(), unknown.jsonPath().getString("itemId"));
		assertEquals("en", unknown.jsonPath().getString("sourceLanguage"));
		assertEquals("ru", unknown.jsonPath().getString("translationLanguage"));
		// and the last has the Cyrillic texts as sent
		assertEquals("Ёж", cyrillic.jsonPath().getString("text"));
		assertEquals("hedgehog", cyrillic.jsonPath().getString("translation"));
		assertEquals("Мой ёж", cyrillic.jsonPath().getString("context"));
		assertTrue(instant(cyrillic, "updatedAt").isAfter(instant(cyrillic, "createdAt")));
		// and id, course, lesson, itemId, languages, addedBy and createdAt never change
		for (String property : List.of("id", "course", "lesson", "itemId", "sourceLanguage", "translationLanguage",
				"addedBy", "createdAt")) {
			Object expected = translationOnly.jsonPath().get(property);
			for (Response response : List.of(nulls, blankContext, empty, unknown)) {
				assertEquals(expected, response.jsonPath().get(property), property);
			}
		}
		assertEquals(apple.toString(), translationOnly.jsonPath().getString("id"));
		assertEquals("STUDENT", translationOnly.jsonPath().getString("addedBy"));
		// and the first delete is 204 with no-store, the list holds "Ёж" only with total 1
		deleted.then().statusCode(204).header("Cache-Control", containsString("no-store"));
		listed.then().statusCode(200);
		assertEquals(List.of("Ёж"), textsOf(listed));
		assertEquals(1, listed.jsonPath().getInt("total"));
		// and the second delete and the patch are 404, and the new entry is 201
		assertEquals(404, deletedAgain.statusCode());
		assertEquals(404, patchedAfter.statusCode());
		assertCreated(added);
	}

	@Test
	@DisplayName("[vocabulary/R3-S1] updatedAt moves even when the clock has not moved")
	void updatedAtMovesEvenWhenTheClockHasNotMoved() {
		// given a student with an entry created through the API
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID english = createCourse(teacher, "English B1", "ru", "en");
		UUID student = assignedStudent(teacher, english, "Anna", "anna@example.com", "ru");
		TestClient client = loggedInAs("anna@example.com");
		Response created = add(client, english, "apple", "яблоко");
		UUID id = UUID.fromString(created.jsonPath().getString("id"));

		// when the test clock is not advanced and the student patches a value twice
		Response first = edit(client, id, fields("translation", "яблочко"));
		Response second = edit(client, id, fields("translation", "яблоки"));

		// then updatedAt is after createdAt, and after the first patch's updatedAt
		edited(first);
		edited(second);
		assertTrue(instant(first, "updatedAt").isAfter(instant(first, "createdAt")));
		assertTrue(instant(second, "updatedAt").isAfter(instant(first, "updatedAt")));
		assertEquals(instant(created, "createdAt"), instant(second, "createdAt"));
	}

	@Test
	@DisplayName("[vocabulary/R3-S2] A bad edit changes nothing")
	void aBadEditChangesNothing() {
		// given a student with one entry
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID student = student(teacher, "Anna", "anna@example.com", "ru");
		UUID entry = insertEntry(student, teacher, null, null, null, "apple", "яблоко", "An apple a day.", "en", "ru",
				Instant.now(clock));
		TestClient client = loggedInAs("anna@example.com");
		String longText = "t".repeat(201);
		String longContext = "c".repeat(1001);
		String nulTranslation = "a" + NUL + "b";

		// when the student patches with a blank text, a blank translation, a too long text and context, wrong types and a NUL
		Response blankText = edit(client, entry, fields("text", "   "));
		Response blankTranslation = edit(client, entry, fields("translation", "  "));
		Response tooLongText = edit(client, entry, fields("text", longText));
		Response tooLongContext = edit(client, entry, fields("context", longContext));
		Response numberText = edit(client, entry, fields("text", 5));
		Response booleanContext = edit(client, entry, fields("context", true));
		Response nul = edit(client, entry, fields("translation", nulTranslation));

		// then the responses are 400 VALIDATION_FAILED with the exact errors
		assertValidationFailed(blankText, error("text", "REQUIRED"));
		assertValidationFailed(blankTranslation, error("translation", "REQUIRED"));
		assertValidationFailed(tooLongText, error("text", "TOO_LONG"));
		assertValidationFailed(tooLongContext, error("context", "TOO_LONG"));
		assertValidationFailed(numberText, error("text", "INVALID_TYPE"));
		assertValidationFailed(booleanContext, error("context", "INVALID_TYPE"));
		assertValidationFailed(nul, error("translation", "INVALID_FORMAT"));
		// and no body contains the rejected values
		assertAbsent(tooLongText, longText);
		assertAbsent(tooLongContext, longContext);
		assertAbsent(nul, nulTranslation);
		// and the entry is unchanged
		assertEquals(List.of("apple"), storedTexts(student));
		Map<String, Object> row = jdbc
				.sql("select translation, context, updated_at, created_at from vocabulary_entries "
						+ "where id = :id")
				.param("id", entry).query().singleRow();
		assertEquals("яблоко", row.get("translation"));
		assertEquals("An apple a day.", row.get("context"));
		assertEquals(row.get("created_at"), row.get("updated_at"));
	}

	@Test
	@DisplayName("[vocabulary/R3-S3] An edit cannot make a duplicate, and the entry itself is not one")
	void anEditCannotMakeADuplicateAndTheEntryItselfIsNotOne() {
		// given a student with the entries "Ёлка" and "Дом" in the pair ru to en
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID student = student(teacher, "Anna", "anna@example.com", "en");
		UUID yolka = insertEntry(student, teacher, "Ёлка", "fir tree", "ru", "en");
		UUID dom = insertEntry(student, teacher, "Дом", "house", "ru", "en");
		TestClient client = loggedInAs("anna@example.com");

		// when the student patches "Дом" with text "елка", then patches "Ёлка" with text "ЁЛКА", then with text "Ёлка" and a new translation
		Response duplicate = edit(client, dom, fields("text", "елка"));
		Response upper = edit(client, yolka, fields("text", "ЁЛКА"));
		Response same = edit(client, yolka, fields("text", "Ёлка", "translation", "spruce"));

		// then the first response is 409 DUPLICATE_ENTRY with no errors and "Дом" is unchanged
		assertConflict(duplicate, "DUPLICATE_ENTRY");
		assertTrue(storedTexts(student).contains("Дом"));
		// and the others are 200
		edited(upper);
		edited(same);
		assertEquals("Ёлка", same.jsonPath().getString("text"));
		assertEquals("spruce", same.jsonPath().getString("translation"));
	}

	@Test
	@DisplayName("[vocabulary/R3-S4] Parallel edits cannot make a duplicate")
	void parallelEditsCannotMakeADuplicate() throws Exception {
		// given a student with the entries "apple", "pear" and "plum" in the same pair
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID student = student(teacher, "Anna", "anna@example.com", "ru");
		insertEntry(student, teacher, "apple", "яблоко", "en", "ru");
		UUID pear = insertEntry(student, teacher, "pear", "груша", "en", "ru");
		UUID plum = insertEntry(student, teacher, "plum", "слива", "en", "ru");
		TestClient first = loggedInAs("anna@example.com");
		TestClient second = loggedInAs("anna@example.com");
		List<Callable<Response>> calls = new ArrayList<>();
		calls.add(() -> edit(first, pear, fields("text", "Fig")));
		calls.add(() -> edit(second, plum, fields("text", "fig")));

		// when the student sends two parallel patches that set "pear" and "plum" to the text "Fig" and "fig"
		List<Response> responses = Parallel.run(calls);

		// then exactly one response is 200 and the other is 409 DUPLICATE_ENTRY
		assertEquals(1, responses.stream().filter(r -> r.statusCode() == 200).count());
		for (Response response : responses) {
			if (response.statusCode() != 200) {
				assertConflict(response, "DUPLICATE_ENTRY");
			}
		}
		// and exactly one of the two entries has the text "Fig" or "fig"
		assertEquals(1, storedTexts(student).stream().filter(text -> text.equalsIgnoreCase("fig")).count());
	}

	@Test
	@DisplayName("[vocabulary/R3-S5] Another student's, unknown and malformed ids are not found")
	void anotherStudentsUnknownAndMalformedIdsAreNotFound() {
		// given students X and Y of teacher A with entries, student Z of teacher B with an entry
		UUID teacherA = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		UUID x = student(teacherA, "Xenia", "x@example.com", "ru");
		UUID y = student(teacherA, "Yan", "y@example.com", "ru");
		UUID z = student(teacherB, "Zoya", "z@example.com", "ru");
		insertEntry(x, teacherA, "xray", "t", "en", "ru");
		UUID yEntry = insertEntry(y, teacherA, "yankee", "t", "en", "ru");
		UUID zEntry = insertEntry(z, teacherB, "zulu", "t", "en", "ru");
		TestClient xClient = loggedInAs("x@example.com");
		Map<String, Object> valid = fields("text", "New", "translation", "Neu");

		// when X patches and deletes the ids of Y and of Z, an unknown id and the id "abc", each with a valid body
		List<Response> responses = new ArrayList<>();
		for (String id : List.of(yEntry.toString(), zEntry.toString(), UUID.randomUUID().toString(), "abc")) {
			responses.add(edit(xClient, id, valid));
			responses.add(xClient.delete(entryPath(id)));
		}
		// and once with an invalid body for Y's id
		responses.add(edit(xClient, yEntry, fields("text", "   ")));

		// then every response is 404 with no-store, none is 400
		for (Response response : responses) {
			assertNotFoundNoStore(response);
		}
		// and the entries of Y and Z are unchanged and still listed for their owners
		assertEquals(List.of("yankee"), storedTexts(y));
		assertEquals(List.of("zulu"), storedTexts(z));
		assertEquals(List.of("yankee"), textsOf(listEntries(loggedInAs("y@example.com"))));
		assertEquals(List.of("zulu"), textsOf(listEntries(loggedInAs("z@example.com"))));
		// and a PATCH with no body and one with the body null are 400 for Y's id and for an unknown id, with the same body
		String unknownId = UUID.randomUUID().toString();
		Response noBodyY = xClient.patch(entryPath(yEntry));
		Response noBodyUnknown = xClient.patch(entryPath(unknownId));
		Response nullBodyY = xClient.patch(entryPath(yEntry), "null");
		Response nullBodyUnknown = xClient.patch(entryPath(unknownId), "null");
		for (Response response : List.of(noBodyY, noBodyUnknown, nullBodyY, nullBodyUnknown)) {
			assertEquals(400, response.statusCode());
		}
		assertEquals(withoutInstance(noBodyY), withoutInstance(noBodyUnknown));
		assertEquals(withoutInstance(nullBodyY), withoutInstance(nullBodyUnknown));
		assertEquals(List.of("yankee"), storedTexts(y));
	}

	@Test
	@DisplayName("[vocabulary/R3-S6] Only students with an active session edit, and a role or session error comes first")
	void onlyStudentsWithAnActiveSessionEditAndARoleOrSessionErrorComesFirst() {
		// given a logged-in teacher, a logged-in admin, a deactivated student with an old session, a client with no session, and an entry
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		TestClient teacherClient = loggedInAs("a@example.com");
		TestClient admin = loggedInAdmin();
		UUID inactive = student(teacher, "Anna", "anna@example.com", "ru");
		TestClient deactivated = loggedInAs("anna@example.com");
		setInactive(inactive);
		TestClient visitor = newClient();
		UUID owner = student(teacher, "Boris", "boris@example.com", "ru");
		UUID entry = insertEntry(owner, teacher, "apple", "яблоко", "en", "ru");
		Map<String, Object> valid = fields("text", "New");

		// when each patches and deletes the entry's id, the id "abc" and an unknown id
		List<Response> forbidden = new ArrayList<>();
		List<Response> unauthenticated = new ArrayList<>();
		for (String id : List.of(entry.toString(), "abc", UUID.randomUUID().toString())) {
			for (TestClient client : List.of(teacherClient, admin)) {
				forbidden.add(edit(client, id, valid));
				forbidden.add(client.delete(entryPath(id)));
			}
			for (TestClient client : List.of(deactivated, visitor)) {
				unauthenticated.add(edit(client, id, valid));
				unauthenticated.add(client.delete(entryPath(id)));
			}
		}

		// then the teacher and the admin get 403 FORBIDDEN, the others get 401 UNAUTHENTICATED, never 404
		for (Response response : forbidden) {
			assertForbidden(response);
		}
		for (Response response : unauthenticated) {
			assertUnauthenticated(response);
		}
		// and the entry is unchanged
		assertEquals(List.of("apple"), storedTexts(owner));
	}

	@Test
	@DisplayName("[vocabulary/R3-S7] Entries stay when a lesson is closed or the student is removed from the course")
	void entriesStayWhenALessonIsClosedOrTheStudentIsRemovedFromTheCourse() {
		// given a student with entries from an open lesson of an assigned course of teacher A
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "ru", "en");
		UUID student = assignedStudent(teacher, course, "Anna", "anna@example.com", "ru");
		OpenLesson lesson = openLessonWithItem(teacher, course, student, "Fruit", 1);
		Instant now = Instant.now(clock);
		List<UUID> ids = new ArrayList<>();
		for (String text : List.of("apple", "pear", "plum", "fig")) {
			ids.add(insertEntry(student, teacher, course, lesson.lessonId(), lesson.itemId(), text, "t", null, "en",
					"ru", now));
		}
		TestClient teacherClient = loggedInAs("a@example.com");
		TestClient client = loggedInAs("anna@example.com");

		// when the teacher closes the lesson
		close(teacherClient, course, student, lesson.lessonId()).then().statusCode(204);
		Response afterClose = listEntries(client);
		Response patchedAfterClose = edit(client, ids.get(0), fields("translation", "яблочко"));
		Response deletedAfterClose = client.delete(entryPath(ids.get(3)));
		// and then removes the student from the course
		teacherClient.delete("/api/teacher/courses/" + course + "/students/" + student).then().statusCode(204);
		Response afterRemoval = listEntries(client);
		Response patchedAfterRemoval = edit(client, ids.get(1), fields("translation", "груша"));
		Response deletedAfterRemoval = client.delete(entryPath(ids.get(2)));

		// then after the close the list still holds every entry, and the student can still patch and delete them
		afterClose.then().statusCode(200);
		assertEquals(List.of("apple", "fig", "pear", "plum"), sorted(textsOf(afterClose)));
		assertEquals(4, afterClose.jsonPath().getInt("total"));
		edited(patchedAfterClose);
		deletedAfterClose.then().statusCode(204);
		// and after the removal the list still holds the entries with course and lesson null
		afterRemoval.then().statusCode(200);
		assertEquals(List.of("apple", "pear", "plum"), sorted(textsOf(afterRemoval)));
		for (Map<String, Object> item : afterRemoval.jsonPath().<Map<String, Object>>getList("items")) {
			assertNull(item.get("course"));
			assertNull(item.get("lesson"));
		}
		edited(patchedAfterRemoval);
		deletedAfterRemoval.then().statusCode(204);
		// and the stored teacher_id is unchanged
		assertEquals(List.of(teacher), jdbc.sql("select distinct teacher_id from vocabulary_entries")
				.query(UUID.class).list());
		assertEquals(2, countEntries(student));
	}

	@Test
	@DisplayName("[vocabulary/R3-S8] Entries are deleted with the student and with the owning teacher")
	void entriesAreDeletedWithTheStudentAndWithTheOwningTeacher() {
		// given students X and Y of teacher A with entries in A's course, and student Z of teacher B with entries in B's course
		UUID teacherA = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		UUID courseA = createCourse(teacherA, "English B1", "ru", "en");
		UUID courseB = createCourse(teacherB, "English B1", "ru", "en");
		UUID x = assignedStudent(teacherA, courseA, "Xenia", "x@example.com", "ru");
		UUID y = assignedStudent(teacherA, courseA, "Yan", "y@example.com", "ru");
		UUID z = assignedStudent(teacherB, courseB, "Zoya", "z@example.com", "ru");
		Instant now = Instant.now(clock);
		for (String text : List.of("apple", "pear")) {
			insertEntry(x, teacherA, courseA, null, null, text, "t", null, "en", "ru", now);
			insertEntry(y, teacherA, courseA, null, null, text, "t", null, "en", "ru", now);
			insertEntry(z, teacherB, courseB, null, null, text, "t", null, "en", "ru", now);
		}

		// when X's user row is deleted and later teacher A's user row is deleted
		jdbc.sql("delete from users where id = :id").param("id", x).update();
		long xAfterFirst = countEntries(x);
		long yAfterFirst = countEntries(y);
		long zAfterFirst = countEntries(z);
		jdbc.sql("delete from users where id = :id").param("id", teacherA).update();

		// then after the first deletion X's entries are gone and Y's and Z's remain
		assertEquals(0, xAfterFirst);
		assertEquals(2, yAfterFirst);
		assertEquals(2, zAfterFirst);
		// and after the second Y's entries are gone and Z's remain
		assertEquals(0, countEntries(y));
		assertEquals(2, countEntries(z));
	}

	@Test
	@DisplayName("[vocabulary/R3-S9] Deleting the source keeps the entry and clears the source ids")
	void deletingTheSourceKeepsTheEntryAndClearsTheSourceIds() {
		// given a student with the entries "apple" (en course) and "Ёлка" (ru course), each with a lesson and an item
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID english = createCourse(teacher, "English B1", "ru", "en");
		UUID russian = createCourse(teacher, "Russian A2", "en", "ru");
		UUID student = assignedStudent(teacher, english, "Anna", "anna@example.com", "ru");
		assignCourse(russian, student);
		OpenLesson englishLesson = openLessonWithItem(teacher, english, student, "Fruit", 1);
		OpenLesson russianLesson = openLessonWithItem(teacher, russian, student, "Trees", 1);
		Instant now = Instant.now(clock);
		UUID apple = insertEntry(student, teacher, english, englishLesson.lessonId(), englishLesson.itemId(), "apple",
				"яблоко", "An apple a day.", "en", "ru", now);
		UUID yolka = insertEntry(student, teacher, russian, russianLesson.lessonId(), russianLesson.itemId(), "Ёлка",
				"fir tree", "Мой ёж", "ru", "en", now);
		TestClient teacherClient = loggedInAs("a@example.com");
		TestClient client = loggedInAs("anna@example.com");
		String englishBase = "/api/teacher/courses/" + english + "/lessons/" + englishLesson.lessonId();
		String russianBase = "/api/teacher/courses/" + russian + "/lessons/" + russianLesson.lessonId();

		// when the teacher deletes the item, then the lesson, then the course of each entry
		Response before = listEntries(client);
		teacherClient.delete(englishBase + "/parts/" + englishLesson.partId() + "/items/" + englishLesson.itemId())
				.then().statusCode(204);
		teacherClient.delete(russianBase + "/parts/" + russianLesson.partId() + "/items/" + russianLesson.itemId())
				.then().statusCode(204);
		Response afterItem = listEntries(client);
		teacherClient.delete(englishBase).then().statusCode(204);
		teacherClient.delete(russianBase).then().statusCode(204);
		Response afterLesson = listEntries(client);
		teacherClient.delete("/api/teacher/courses/" + english).then().statusCode(204);
		teacherClient.delete("/api/teacher/courses/" + russian).then().statusCode(204);
		Response afterCourse = listEntries(client);

		// then after the item the entry has itemId null and its lesson
		afterItem.then().statusCode(200);
		afterLesson.then().statusCode(200);
		afterCourse.then().statusCode(200);
		assertNull(itemWithText(afterItem, "apple").get("itemId"));
		assertEquals(englishLesson.lessonId().toString(),
				((Map<?, ?>) itemWithText(afterItem, "apple").get("lesson")).get("id"));
		assertNull(itemWithText(afterItem, "Ёлка").get("itemId"));
		assertEquals(russianLesson.lessonId().toString(),
				((Map<?, ?>) itemWithText(afterItem, "Ёлка").get("lesson")).get("id"));
		// and after the lesson lesson null and its course
		assertNull(itemWithText(afterLesson, "apple").get("lesson"));
		assertEquals(english.toString(), ((Map<?, ?>) itemWithText(afterLesson, "apple").get("course")).get("id"));
		assertNull(itemWithText(afterLesson, "Ёлка").get("lesson"));
		assertEquals(russian.toString(), ((Map<?, ?>) itemWithText(afterLesson, "Ёлка").get("course")).get("id"));
		// and after the course course null
		assertNull(itemWithText(afterCourse, "apple").get("course"));
		assertNull(itemWithText(afterCourse, "Ёлка").get("course"));
		// and the entry stays listed with its text, translation, context, languages and createdAt
		assertEquals(2, afterCourse.jsonPath().getInt("total"));
		for (String text : List.of("apple", "Ёлка")) {
			Map<String, Object> original = itemWithText(before, text);
			Map<String, Object> last = itemWithText(afterCourse, text);
			for (String property : List.of("text", "translation", "context", "sourceLanguage", "translationLanguage",
					"createdAt")) {
				assertEquals(original.get(property), last.get(property), property);
			}
		}
		// and the stored course_id, lesson_id and item_id are null
		for (UUID id : List.of(apple, yolka)) {
			Map<String, Object> row = jdbc.sql("select course_id, lesson_id, item_id from vocabulary_entries "
					+ "where id = :id").param("id", id).query().singleRow();
			assertNull(row.get("course_id"));
			assertNull(row.get("lesson_id"));
			assertNull(row.get("item_id"));
		}
		assertNotEquals(0, countEntries(student));
	}

	private static List<String> sorted(List<String> texts) {
		return texts.stream().sorted().toList();
	}

	private Map<String, Object> storedRow(UUID entry) {
		return jdbc.sql("select * from vocabulary_entries where id = :id").param("id", entry).query().singleRow();
	}

	private static void assertTermEdited(Response response) {
		edited(response);
		assertEquals("TERM", response.jsonPath().getString("kind"));
		assertNull(response.jsonPath().get("translationLanguage"));
	}

	@Test
	@DisplayName("[vocabulary/R3-S10] An edit of a term follows the rules of terms")
	void anEditOfATermFollowsTheRulesOfTerms() {
		// given a student with the terms "P", "M", "ёж" and "n!" of one course with no target language, "p" of another, and the word "apple"
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID physics = createCourse(teacher, "Physics", "en", null);
		UUID chemistry = createCourse(teacher, "Химия", "ru", null);
		UUID student = assignedStudent(teacher, physics, "Anna", "anna@example.com", "ru");
		assignCourse(chemistry, student);
		UUID power = insertTerm(student, teacher, physics, "P", "power", "en");
		UUID mass = insertTerm(student, teacher, physics, "M", "mass", "en");
		UUID hedgehog = insertTerm(student, teacher, physics, "ёж", "зверь", "en");
		UUID factorial = insertTerm(student, teacher, physics, "n!", "factorial", "en");
		insertTerm(student, teacher, chemistry, "p", "pressure", "ru");
		UUID apple = insertEntry(student, teacher, "apple", "яблоко", "en", "ru");
		TestClient client = loggedInAs("anna@example.com");

		// when the student patches "M" with text "P", then with a definition and a context with line breaks
		Map<String, Object> massBefore = storedRow(mass);
		Response duplicate = edit(client, mass, fields("text", "P"));
		Map<String, Object> massAfterDuplicate = storedRow(mass);
		Response lineBreaks = edit(client, mass,
				fields("translation", "масса\r\nтела\u2028в кг", "context", "a\nb"));
		Map<String, Object> massAfterLineBreaks = storedRow(mass);
		// and sends that definition again, the stored updatedAt first put a day back so that a write would show
		Instant dayBefore = Instant.now(clock).minus(Duration.ofDays(1)).truncatedTo(ChronoUnit.SECONDS);
		jdbc.sql("update vocabulary_entries set updated_at = :at where id = :id")
				.param("at", Timestamp.from(dayBefore))
				.param("id", mass)
				.update();
		Map<String, Object> massBeforeResend = storedRow(mass);
		Response resent = edit(client, mass, fields("translation", "масса\r\nтела\u2028в кг"));
		Map<String, Object> massAfterResend = storedRow(mass);
		// and patches "P" with "p", "ёж" with "еж", "n!" with "ёж"
		Response letterCase = edit(client, power, fields("text", "p"));
		Response yo = edit(client, hedgehog, fields("text", "еж"));
		Map<String, Object> factorialBefore = storedRow(factorial);
		Response yoDuplicate = edit(client, factorial, fields("text", "ёж"));
		Map<String, Object> factorialAfterDuplicate = storedRow(factorial);
		// and "n!" with "n", with a definition of 501 letters and with the kind "WORD"
		Response punctuation = edit(client, factorial, fields("text", "n"));
		Map<String, Object> factorialRenamed = storedRow(factorial);
		Response tooLong = edit(client, factorial, fields("translation", "Ж".repeat(501)));
		Map<String, Object> factorialAfterTooLong = storedRow(factorial);
		Response kind = edit(client, factorial, fields("kind", "WORD"));
		// and the word with a definition of two lines
		Response word = edit(client, apple, fields("translation", "яблоко\nплод"));

		assertAll(
				// then "P" for "M" is 409 DUPLICATE_ENTRY with no errors and "M" is unchanged
				() -> assertAll("M to P", () -> assertConflict(duplicate, "DUPLICATE_ENTRY"),
						() -> assertEquals(massBefore, massAfterDuplicate)),
				// and the second patch is 200 with the definition in one line and the context as sent
				() -> assertAll("line breaks", () -> assertTermEdited(lineBreaks),
						() -> assertEquals("масса тела в кг", lineBreaks.jsonPath().getString("translation")),
						() -> assertEquals("a\nb", lineBreaks.jsonPath().getString("context")),
						() -> assertEquals("масса тела в кг", massAfterLineBreaks.get("translation")),
						() -> assertEquals("a\nb", massAfterLineBreaks.get("context"))),
				// and the same definition again is 200 and leaves updatedAt as it was
				() -> assertAll("same again", () -> assertTermEdited(resent),
						() -> assertEquals(dayBefore, Instant.parse(resent.jsonPath().getString("updatedAt"))),
						() -> assertEquals(massBeforeResend, massAfterResend)),
				// and "P" to "p" is 200, "ёж" to "еж" is 200
				() -> assertAll("P to p", () -> assertTermEdited(letterCase),
						() -> assertEquals("p", storedRow(power).get("text"))),
				() -> assertAll("ёж to еж", () -> assertTermEdited(yo),
						() -> assertEquals("еж", storedRow(hedgehog).get("text"))),
				// and "n!" to "ёж" is 409 and "n!" to "n" is 200
				() -> assertAll("n! to ёж", () -> assertConflict(yoDuplicate, "DUPLICATE_ENTRY"),
						() -> assertEquals(factorialBefore, factorialAfterDuplicate)),
				() -> assertAll("n! to n", () -> assertTermEdited(punctuation),
						() -> assertEquals("n", factorialRenamed.get("text"))),
				// and the 501 is 400 TOO_LONG on translation
				() -> assertAll("501", () -> assertValidationFailed(tooLong, error("translation", "TOO_LONG")),
						() -> assertEquals(factorialRenamed, factorialAfterTooLong)),
				// and the kind patch is 200 with kind "TERM" still
				() -> assertAll("kind", () -> assertTermEdited(kind),
						() -> assertEquals("term", storedRow(factorial).get("kind"))),
				// and the word is 200 and keeps its two lines as sent
				() -> assertAll("word", () -> edited(word),
						() -> assertEquals("яблоко\nплод", word.jsonPath().getString("translation")),
						() -> assertEquals("яблоко\nплод", storedRow(apple).get("translation"))));
	}
}
