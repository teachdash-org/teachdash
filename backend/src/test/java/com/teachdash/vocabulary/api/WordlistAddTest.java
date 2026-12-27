package com.teachdash.vocabulary.api;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;

import com.teachdash.support.TestClient;
import com.teachdash.vocabulary.support.WordlistAddApiTest;

import static com.teachdash.items.support.WordlistPayloads.row;

/** item-wordlist R3: a student adds the words of a wordlist item to their dictionary. */
class WordlistAddTest extends WordlistAddApiTest {

	private static List<Map<String, Object>> fruit() {
		return List.of(row("apple", "Apfel"), row("pear", "Birne"), row("plum", "Pflaume"));
	}

	private record Case(
			String body,
			String field,
			String code,
			String echoed) {
	}

	@Test
	@DisplayName("[item-wordlist/R3-S1] The selected words are added with the item's own pair, even when the student's native language differs")
	void theSelectedWordsAreAddedWithTheItemsOwnPair() {
		// given a student "Anna Smith" with native language "uk" assigned to the course "English B1" with the wordlist item (language "de") open
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID anna = assignedStudent(teacher, course, "Anna Smith", "anna@example.com", "uk");
		var lesson = wordlistLesson(teacher, course, anna, "Fruit", 1, "de", fruit());
		TestClient client = loggedInAs("anna@example.com");

		// when Anna posts {"words": ["plum", "apple"]} to the add endpoint
		Response response = postWords(client, lesson, "{\"words\": [\"plum\", \"apple\"]}");

		// then the response is 200 with no-store, exactly added and skipped, skipped empty
		assertAdded(response);
		assertEquals(List.of(), response.jsonPath().getList("skipped"));
		// and added holds two entries in the request order with the row texts
		assertEquals(List.of("plum", "apple"), addedTexts(response));
		assertEquals(List.of("Pflaume", "Apfel"), response.jsonPath().getList("added.translation"));
		for (int i = 0; i < 2; i++) {
			Map<String, Object> entry = response.jsonPath().getMap("added[" + i + "]");
			assertEquals(ENTRY_PROPERTIES, entry.keySet());
			assertEquals("WORD", entry.get("kind"));
			assertNull(entry.get("context"));
			assertEquals("en", entry.get("sourceLanguage"));
			assertEquals("de", entry.get("translationLanguage"));
			assertEquals(course.toString(), response.jsonPath().getString("added[" + i + "].course.id"));
			assertEquals("English B1", response.jsonPath().getString("added[" + i + "].course.title"));
			assertEquals(lesson.lessonId().toString(), response.jsonPath().getString("added[" + i + "].lesson.id"));
			assertEquals("Fruit", response.jsonPath().getString("added[" + i + "].lesson.title"));
			assertEquals(lesson.itemId().toString(), entry.get("itemId"));
			assertEquals("STUDENT", entry.get("addedBy"));
		}
		// and the student's own list holds exactly these two entries, with the owning teacher A, and not "pear"
		assertEquals(List.of("apple", "plum"), storedTexts(anna).stream().sorted().toList());
		assertEquals(2, countEntries(anna));
		assertEquals(List.of(teacher, teacher),
				jdbc.sql("select teacher_id from vocabulary_entries where student_id = :s")
						.param("s", anna).query(UUID.class).list());
	}

	@Test
	@DisplayName("[item-wordlist/R3-S2] Add all the words of a Russian wordlist, the first of repeated rows is used")
	void addAllTheWordsOfARussianWordlist() {
		// given a student "Анна Иванова" with native language "en" assigned to the course "Русский язык" with the wordlist item open
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Русский язык", "ru", "ru");
		UUID anna = assignedStudent(teacher, course, "Анна Иванова", "anna@example.com", "en");
		var lesson = wordlistLesson(teacher, course, anna, "Слова", 1, "en", List.of(row("Ёлка", "fir tree"),
				row("щётка", "brush"), row("Ёлка", "spruce"), row("дом", "house")));
		TestClient client = loggedInAs("anna@example.com");

		// when she posts {"all": true} to the add endpoint
		Response response = postWords(client, lesson, "{\"all\": true}");

		// then the response is 200 and added holds three entries in item order
		assertAdded(response);
		assertEquals(List.of("Ёлка", "щётка", "дом"), addedTexts(response));
		assertEquals(List.of("fir tree", "brush", "house"), response.jsonPath().getList("added.translation"));
		assertEquals(List.of("ru", "ru", "ru"), response.jsonPath().getList("added.sourceLanguage"));
		assertEquals(List.of("en", "en", "en"), response.jsonPath().getList("added.translationLanguage"));
		// and skipped is exactly the third row
		assertSkipped(response, "Ёлка");
		assertEquals(Map.of("word", "Ёлка", "reason", "DUPLICATE"), response.jsonPath().getMap("skipped[0]"));
		// and her list holds exactly the three entries with the translation "fir tree" for "Ёлка"
		assertEquals(3, countEntries(anna));
		assertEquals("fir tree",
				jdbc.sql("select translation from vocabulary_entries where student_id = :s and text = 'Ёлка'")
						.param("s", anna).query(String.class).single());
	}

	@Test
	@DisplayName("[item-wordlist/R3-S3] Words the student already has are skipped, in any case and with ё or е, and a repeated requested word is added once")
	void wordsTheStudentAlreadyHasAreSkipped() {
		// given a student with native language "uk" assigned to the course "Русский язык" with a wordlist item and two existing entries
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Русский язык", "ru", "ru");
		UUID student = assignedStudent(teacher, course, "Anna", "anna@example.com", "uk");
		var lesson = wordlistLesson(teacher, course, student, "Слова", 1, "en",
				List.of(row("ёлка", "fir tree"), row("Дом", "house"), row("кот", "cat")));
		UUID existing = insertEntry(student, teacher, "ЕЛКА", "old tree", "ru", "en");
		insertEntry(student, teacher, "дом", "Haus", "ru", "de");
		TestClient client = loggedInAs("anna@example.com");

		// when the student posts {"words": ["ёлка", "Дом", "кот", "кот"]}
		Response response = postWords(client, lesson, "{\"words\": [\"ёлка\", \"Дом\", \"кот\", \"кот\"]}");

		// then the response is 200 and added holds "Дом" and "кот"
		assertAdded(response);
		assertEquals(List.of("Дом", "кот"), addedTexts(response));
		// and skipped is exactly the ёлка and the repeated кот
		assertSkipped(response, "ёлка", "кот");
		// and the existing entries are unchanged
		assertEquals("old tree", jdbc.sql("select translation from vocabulary_entries where id = :id")
				.param("id", existing).query(String.class).single());
		assertEquals(4, countEntries(student));
		// and a post of the same body again is 200 with added empty and all four words skipped
		Response again = postWords(client, lesson, "{\"words\": [\"ёлка\", \"Дом\", \"кот\", \"кот\"]}");
		assertAdded(again);
		assertEquals(List.of(), addedTexts(again));
		assertSkipped(again, "ёлка", "Дом", "кот", "кот");
	}

	@Test
	@DisplayName("[item-wordlist/R3-S4] The body must have exactly one of words or all, and each word must be a stored word")
	void theBodyMustHaveExactlyOneOfWordsOrAll() {
		// given a student with the item of R3-S1 open (rows "apple", "pear", "plum"), and no entries
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID student = assignedStudent(teacher, course, "Anna Smith", "anna@example.com", "uk");
		var lesson = wordlistLesson(teacher, course, student, "Fruit", 1, "de", fruit());
		TestClient client = loggedInAs("anna@example.com");
		List<String> fiftyOne = new ArrayList<>();
		for (int i = 1; i <= 51; i++) {
			fiftyOne.add("\"nothing" + i + "\"");
		}
		List<Case> cases = List.of(
				new Case("{}", "words", "REQUIRED", null),
				new Case("{\"words\": null}", "words", "REQUIRED", null),
				new Case("{\"all\": null}", "words", "REQUIRED", null),
				new Case("{\"words\": null, \"all\": null}", "words", "REQUIRED", null),
				new Case("{\"words\": []}", "words", "REQUIRED", null),
				new Case("{\"words\": [\"apple\"], \"all\": true}", "all", "INVALID_FORMAT", "apple"),
				new Case("{\"words\": [], \"all\": true}", "all", "INVALID_FORMAT", null),
				new Case("{\"words\": [\"apple\"], \"all\": false}", "all", "INVALID_FORMAT", "apple"),
				new Case("{\"all\": false}", "all", "INVALID_FORMAT", null),
				new Case("{\"all\": \"true\"}", "all", "INVALID_FORMAT", null),
				new Case("{\"all\": 1}", "all", "INVALID_FORMAT", null),
				new Case("{\"words\": [\"apple\", \"Pear\"]}", "words[1]", "INVALID_FORMAT", "Pear"),
				new Case("{\"words\": [\"apple\", \" pear\"]}", "words[1]", "INVALID_FORMAT", " pear"),
				new Case("{\"words\": \"apple\"}", "words", "INVALID_FORMAT", "apple"),
				new Case("{\"words\": {\"0\": \"apple\"}}", "words", "INVALID_FORMAT", "apple"),
				new Case("{\"words\": [null]}", "words[0]", "INVALID_FORMAT", null),
				new Case("{\"words\": [\"apple\", 1]}", "words[1]", "INVALID_FORMAT", null),
				new Case("{\"words\": [[\"apple\"]]}", "words[0]", "INVALID_FORMAT", null),
				new Case("{\"words\": [" + String.join(", ", fiftyOne) + "]}", "words", "TOO_LONG", "nothing1"));

		// when the student posts each body
		List<Response> responses = new ArrayList<>();
		for (Case c : cases) {
			responses.add(postWords(client, lesson, c.body()));
		}

		// then each is 400 VALIDATION_FAILED with exactly the one error of the case
		for (int i = 0; i < cases.size(); i++) {
			Case c = cases.get(i);
			assertValidationFailed(responses.get(i), error(c.field(), c.code()));
			// and no body contains a sent word or a rejectedValue
			responses.get(i).then().body(not(containsString("rejectedValue")));
			if (c.echoed() != null) {
				responses.get(i).then().body(not(containsString(c.echoed())));
			}
		}
		// and the student has no entry
		assertEquals(0, countEntries(student));
	}

	@Test
	@DisplayName("[item-wordlist/R3-S5] Without a usable language pair the add is 409 TRANSLATION_NOT_APPLICABLE and nothing is added")
	void withoutAUsableLanguagePairTheAddIs409() {
		// given a student with native language "en" assigned to two courses with a wordlist item each
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID english = createCourse(teacher, "English B1", "en", "en");
		UUID russian = createCourse(teacher, "Русский язык", "ru", "ru");
		UUID student = student(teacher, "Anna", "anna@example.com", "en");
		assignCourse(english, student);
		assignCourse(russian, student);
		var b = wordlistLesson(teacher, english, student, "B", 1, "ru", List.of(row("apple", "яблоко")));
		var c = wordlistLesson(teacher, russian, student, "C", 1, "ru", List.of(row("дом", "дом")));
		TestClient client = loggedInAs("anna@example.com");

		// when the student posts {"all": true} to each item and then {} to the item of (b)
		List<Response> conflicts = List.of(
				postWords(client, b, "{\"all\": true}"),
				postWords(client, c, "{\"all\": true}"));
		Response invalid = postWords(client, b, "{}");

		// then the first two responses are 409 TRANSLATION_NOT_APPLICABLE with no errors and no word
		for (Response response : conflicts) {
			assertConflict(response, "TRANSLATION_NOT_APPLICABLE");
			response.then().body(not(containsString("Ёлка"))).body(not(containsString("apple")))
					.body(not(containsString("дом")));
		}
		// and the third is 400 REQUIRED on words
		assertValidationFailed(invalid, error("words", "REQUIRED"));
		// and the student has no entry
		assertEquals(0, countEntries(student));
	}

	@Test
	@DisplayName("[item-wordlist/R3-S9] Auth: no session, teacher and admin, and a deactivated student are refused before anything is read")
	void noSessionTeacherAdminAndADeactivatedStudentAreRefused() {
		// given a student assigned to the course of R3-S1, a teacher, an admin, and a deactivated student with an old session
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID anna = assignedStudent(teacher, course, "Anna Smith", "anna@example.com", "uk");
		var lesson = wordlistLesson(teacher, course, anna, "Fruit", 1, "de", fruit());
		TestClient teacherClient = loggedInAs("a@example.com");
		TestClient admin = loggedInAdmin();
		TestClient deactivated = loggedInAs("anna@example.com");
		setInactive(anna);
		TestClient visitor = newClient();

		// when each of them posts {"all": true} and {}
		List<TestClient> clients = List.of(visitor, teacherClient, admin, deactivated);
		List<Response> valid = new ArrayList<>();
		List<Response> invalid = new ArrayList<>();
		for (TestClient client : clients) {
			valid.add(postWords(client, lesson, "{\"all\": true}"));
			invalid.add(postWords(client, lesson, "{}"));
		}

		// then the unauthenticated request is 401, the teacher's and the admin's are 403, the deactivated student's is 401, for both bodies
		for (List<Response> responses : List.of(valid, invalid)) {
			assertUnauthenticated(responses.get(0));
			assertForbidden(responses.get(1));
			assertForbidden(responses.get(2));
			assertUnauthenticated(responses.get(3));
		}
		// and no entry exists
		assertEquals(0, countRows("vocabulary_entries"));
	}

	@Test
	@DisplayName("[item-wordlist/R3-S10] Another teacher's student, an unassigned course, a lesson not open, a wrong item or a deactivated teacher is 404, before the body and the languages are checked")
	void hiddenItemsAre404() {
		// given teacher A with the course of R3-S1 and a wordlist item, W assigned with the lesson open, and a second open lesson with a wordlist item
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		UUID teacherA2 = createTeacher("a2@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID w = assignedStudent(teacher, course, "Wanda", "w@example.com", "uk");
		var open = wordlistLesson(teacher, course, w, "Fruit", 1, "de", fruit());
		var other = wordlistLesson(teacher, course, w, "Other", 2, "de", fruit());
		// and a student X of teacher B, a student Y of teacher A not assigned, a student Z with the lesson not open
		UUID courseB = createCourse(teacherB, "B course", "en", "en");
		UUID x = assignedStudent(teacherB, courseB, "Xenia", "x@example.com", "uk");
		var ofB = wordlistLesson(teacherB, courseB, x, "B lesson", 1, "de", fruit());
		UUID y = student(teacher, "Yan", "y@example.com", "uk");
		UUID z = assignedStudent(teacher, course, "Zoe", "z@example.com", "uk");
		var closed = wordlistLesson(teacher, course, null, "Closed", 3, "de", fruit());
		// and a student of teacher A2 with a course and a wordlist item, A2 then deactivated through the admin endpoint
		UUID courseA2 = createCourse(teacherA2, "A2 course", "en", "en");
		UUID v = assignedStudent(teacherA2, courseA2, "Vera", "v@example.com", "uk");
		var ofA2 = wordlistLesson(teacherA2, courseA2, v, "A2 lesson", 1, "de", fruit());
		TestClient admin = loggedInAdmin();
		admin.post("/api/admin/teachers/" + teacherA2 + "/deactivate").then().statusCode(204);
		TestClient xClient = loggedInAs("x@example.com");
		TestClient yClient = loggedInAs("y@example.com");
		TestClient zClient = loggedInAs("z@example.com");
		TestClient wClient = loggedInAs("w@example.com");
		TestClient vClient = loggedInAs("v@example.com");
		UUID theory = jdbc.sql(
				"select id from items where part_id in (select id from parts where lesson_id = :l) and type = 'theory'")
				.param("l", open.lessonId()).query(UUID.class).single();
		String base = "/api/student/courses/" + course + "/lessons/" + open.lessonId() + "/items/";

		// when each posts {"all": true}, and X and W also post {}
		List<Response> responses = new ArrayList<>();
		for (String body : List.of("{\"all\": true}", "{}")) {
			responses.add(postWords(xClient, open, body));
			responses.add(wClient.post(base + UUID.randomUUID() + "/vocabulary", body));
			responses.add(wClient.post(base + theory + "/vocabulary", body));
			responses.add(wClient.post(base + other.itemId() + "/vocabulary", body));
			responses.add(wClient.post(base + ofB.itemId() + "/vocabulary", body));
			responses.add(wClient.post(base + "not-a-uuid/vocabulary", body));
		}
		responses.add(postWords(yClient, open, "{\"all\": true}"));
		responses.add(postWords(zClient, closed, "{\"all\": true}"));
		responses.add(postWords(vClient, ofA2, "{\"all\": true}"));

		// then every response is 404 NOT_FOUND with no errors property
		for (Response response : responses) {
			assertMissing(response);
		}
		// and no entry exists
		assertEquals(0, countRows("vocabulary_entries"));
		assertEquals(0, countEntries(y) + countEntries(z) + countEntries(v) + countEntries(w) + countEntries(x));
	}

	@Test
	@DisplayName("[item-wordlist/R3-S12] Null equals absent, and unknown top-level fields are ignored")
	void nullEqualsAbsentAndUnknownFieldsAreIgnored() {
		// given a student with native language "uk" and the item of R3-S1 open, and no entries
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID student = assignedStudent(teacher, course, "Anna Smith", "anna@example.com", "uk");
		var lesson = wordlistLesson(teacher, course, student, "Fruit", 1, "de", fruit());
		TestClient client = loggedInAs("anna@example.com");

		// when the student posts three bodies
		Response first = postWords(client, lesson, "{\"words\": [\"apple\"], \"extra\": 1}");
		Response second = postWords(client, lesson, "{\"words\": null, \"all\": true}");
		Response third = postWords(client, lesson, "{\"words\": [\"plum\"], \"all\": null}");

		// then the first is 200 with "apple" added
		assertAdded(first);
		assertEquals(List.of("apple"), addedTexts(first));
		// and the second is 200 with "pear" and "plum" added and "apple" skipped
		assertAdded(second);
		assertEquals(List.of("pear", "plum"), addedTexts(second));
		assertSkipped(second, "apple");
		// and the third is 200 with added empty and "plum" skipped
		assertAdded(third);
		assertEquals(List.of(), addedTexts(third));
		assertSkipped(third, "plum");
		// and the student has exactly the three entries
		assertEquals(3, countEntries(student));
	}

	@Test
	@DisplayName("[item-wordlist/R3-S13] The body is read after the access checks: a broken body to a hidden item is 404")
	void theBodyIsReadAfterTheAccessChecks() {
		// given a student W assigned with the lesson open, a student Y not assigned, and a student Z with the lesson not open
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID w = assignedStudent(teacher, course, "Wanda", "w@example.com", "uk");
		var open = wordlistLesson(teacher, course, w, "Fruit", 1, "de", fruit());
		var closed = wordlistLesson(teacher, course, null, "Closed", 2, "de", fruit());
		student(teacher, "Yan", "y@example.com", "uk");
		UUID z = assignedStudent(teacher, course, "Zoe", "z@example.com", "uk");
		TestClient wClient = loggedInAs("w@example.com");
		TestClient yClient = loggedInAs("y@example.com");
		TestClient zClient = loggedInAs("z@example.com");
		List<String> bodies = List.of("{\"words\":", "{\"all\":true} xyz", "", "{\"all\": 5}", "{\"words\": \"x\"}");

		// when Y, Z and W (to an unknown item id) post each body, and W posts the broken bodies to the wordlist item
		List<Response> hidden = new ArrayList<>();
		for (String body : bodies) {
			hidden.add(postWords(yClient, open, body));
			hidden.add(postWords(zClient, closed, body));
			hidden.add(wClient.post(addPath(course, open.lessonId(), UUID.randomUUID()), body));
		}
		List<Response> malformed = new ArrayList<>();
		for (String body : List.of("{\"words\":", "{\"all\":true} xyz", "", "null", "[]", "\"x\"")) {
			malformed.add(postWords(wClient, open, body));
		}

		// then every response to the hidden items is 404 NOT_FOUND with no errors property
		for (Response response : hidden) {
			assertMissing(response);
		}
		// and the six to the wordlist item are 400 MALFORMED_REQUEST with no errors property
		for (Response response : malformed) {
			assertMalformed(response);
		}
		// and no entry exists
		assertEquals(0, countRows("vocabulary_entries"));
		assertEquals(0, countEntries(z));
	}
}
