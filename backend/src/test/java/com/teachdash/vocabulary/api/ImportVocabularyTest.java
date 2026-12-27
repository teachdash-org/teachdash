package com.teachdash.vocabulary.api;

import static com.teachdash.support.EchoCheck.assertAbsent;
import static com.teachdash.support.EchoCheck.withoutUuids;
import static com.teachdash.vocabulary.support.Imports.addedPairs;
import static com.teachdash.vocabulary.support.Imports.addedTexts;
import static com.teachdash.vocabulary.support.Imports.assertImported;
import static com.teachdash.vocabulary.support.Imports.assertRejected;
import static com.teachdash.vocabulary.support.Imports.assertSkipped;
import static com.teachdash.vocabulary.support.Imports.rejected;
import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;

import com.teachdash.support.TestClient;
import com.teachdash.vocabulary.support.Imports;
import com.teachdash.vocabulary.support.VocabularyApiTest;

/** vocabulary R10: a student imports entries from pasted lines (the cap scenarios are in the limit test). */
class ImportVocabularyTest extends VocabularyApiTest {

	private record Fixture(
			UUID teacher,
			UUID course,
			UUID student,
			TestClient client) {
	}

	/** A student with native language ru and an assigned course with target language en. */
	private Fixture fixture() {
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "ru", "en");
		UUID student = assignedStudent(teacher, course, "Anna", "anna@example.com", "ru");
		return new Fixture(teacher, course, student, loggedInAs("anna@example.com"));
	}

	private Set<List<String>> storedPairs(UUID studentId) {
		return new HashSet<>(jdbc.sql("select text, translation from vocabulary_entries where student_id = :student")
				.param("student", studentId)
				.query((rs, i) -> List.of(rs.getString("text"), rs.getString("translation")))
				.list());
	}

	@Test
	@DisplayName("[vocabulary/R10-S1] An import answers with the exact shape and stores the entries of the student")
	void anImportAnswersWithTheExactShapeAndStoresTheEntries() {
		// given a student with native language ru and a course with target en, and a second with en and target ru
		Fixture f = fixture();
		UUID russian = createCourse(f.teacher(), "Russian A2", "en", "ru");
		UUID boris = assignedStudent(f.teacher(), russian, "Boris", "boris@example.com", "en");
		TestClient borisClient = loggedInAs("boris@example.com");

		// when each posts the lines with their course
		Response first = Imports.post(f.client(), f.course(), "apple - яблоко\npear - груша");
		Response second = Imports.post(borisClient, russian, "Ёлка - fir tree");

		// then both are 200 with no-store and exactly added, skipped and rejected
		assertImported(first);
		assertImported(second);
		assertSkipped(first);
		assertRejected(first);
		assertEquals(List.of(List.of("apple", "яблоко"), List.of("pear", "груша")), addedPairs(first));
		for (int i = 0; i < 2; i++) {
			Map<String, Object> entry = first.jsonPath().getMap("added[" + i + "]");
			assertEquals(ENTRY_PROPERTIES, entry.keySet());
			assertEquals("WORD", entry.get("kind"));
			assertEquals("en", entry.get("sourceLanguage"));
			assertEquals("ru", entry.get("translationLanguage"));
			assertEquals(Map.of("id", f.course().toString(), "title", "English B1"), entry.get("course"));
			assertNull(entry.get("context"));
			assertNull(entry.get("lesson"));
			assertNull(entry.get("itemId"));
			assertEquals("STUDENT", entry.get("addedBy"));
			assertEquals(entry.get("createdAt"), entry.get("updatedAt"));
		}
		assertEquals(List.of("WORD"), second.jsonPath().getList("added.kind"));
		// and each stored row has the student as owner, teacher A and no context, lesson or item
		List<Map<String, Object>> rows = jdbc.sql("select student_id, teacher_id, context, lesson_id, item_id "
				+ "from vocabulary_entries where student_id = :student")
				.param("student", f.student())
				.query()
				.listOfRows();
		assertEquals(2, rows.size());
		for (Map<String, Object> row : rows) {
			assertEquals(f.student(), row.get("student_id"));
			assertEquals(f.teacher(), row.get("teacher_id"));
			assertNull(row.get("context"));
			assertNull(row.get("lesson_id"));
			assertNull(row.get("item_id"));
		}
		assertEquals(Set.of(List.of("apple", "яблоко"), List.of("pear", "груша")), storedPairs(f.student()));
		// and the second adds "Ёлка" with its ё, ru to en
		assertEquals(List.of(List.of("Ёлка", "fir tree")), addedPairs(second));
		assertEquals("ru", second.jsonPath().getString("added[0].sourceLanguage"));
		assertEquals("en", second.jsonPath().getString("added[0].translationLanguage"));
		assertEquals(Set.of(List.of("Ёлка", "fir tree")), storedPairs(boris));
	}

	@Test
	@DisplayName("[vocabulary/R10-S2] A line is split at the first TAB, else at the first spaced dash, and both parts are trimmed")
	void aLineIsSplitAtTheFirstTabElseAtTheFirstSpacedDash() {
		// given a student with an assigned course with target language en
		Fixture f = fixture();
		String text = "apple\tяблоко\n  well-known — известный  \nice-cream - мороженое\npear – груша\n"
				+ "plum\u00a0\u2014\u00a0слива\ndog - собака - пёс\nblack - and - white\tчёрно-белый\n"
				+ "cat\t - кот\t(домашний)\n\u00a0lemon - лимон\u00a0";

		// when the student imports the text
		Response response = Imports.post(f.client(), f.course(), text);

		// then all lines are added in order with the split and trimmed parts
		assertImported(response);
		assertRejected(response);
		assertSkipped(response);
		List<List<String>> expected = List.of(
				List.of("apple", "яблоко"),
				List.of("well-known", "известный"),
				List.of("ice-cream", "мороженое"),
				List.of("pear", "груша"),
				List.of("plum", "слива"),
				List.of("dog", "собака - пёс"),
				List.of("black - and - white", "чёрно-белый"),
				List.of("cat", "- кот\t(домашний)"),
				List.of("lemon", "лимон"));
		assertEquals(expected, addedPairs(response));
		// and the stored texts and translations are equal to these
		assertEquals(new HashSet<>(expected), storedPairs(f.student()));
		assertEquals(expected.size(), countEntries(f.student()));
	}

	@Test
	@DisplayName("[vocabulary/R10-S3] Line numbers count all lines, and blank lines are ignored")
	void lineNumbersCountAllLinesAndBlankLinesAreIgnored() {
		// given a student with an assigned course with target language en
		Fixture f = fixture();

		// when the student imports lines with CRLF and blank lines, and then a text with a lone CR
		Response first = Imports.post(f.client(), f.course(),
				"apple - яблоко\r\n\r\n \t\u00a0\r\nbroken\r\npear - груша\r\n");
		Response second = Imports.post(f.client(), f.course(), "plum - слива\rfig - инжир");

		// then the first adds two, skips none and rejects line 4
		assertImported(first);
		assertEquals(List.of("apple", "pear"), addedTexts(first));
		assertSkipped(first);
		assertRejected(first, rejected(4, "line", "INVALID_FORMAT"));
		// and the second adds one entry, the lone CR kept in the translation
		assertImported(second);
		assertEquals(List.of(List.of("plum", "слива\rfig - инжир")), addedPairs(second));
	}

	@Test
	@DisplayName("[vocabulary/R10-S4] Each bad line is rejected once with its field and code, and no marker is stripped")
	void eachBadLineIsRejectedOnceWithItsFieldAndCode() {
		// given a student with an assigned course with target language en
		Fixture f = fixture();
		String text = String.join("\n", "apple", "pear -груша", "plum- слива", "fig - ", " - инжир", "kiwi\t",
				"\tкиви", "lime -", "- лайм", " - ", "1. apple — яблоко", "• dog — собака");

		// when the student imports the lines
		Response response = Imports.post(f.client(), f.course(), text);

		// then nothing is skipped and the ten bad lines are rejected
		assertImported(response);
		assertSkipped(response);
		assertRejected(response,
				rejected(1, "line", "INVALID_FORMAT"),
				rejected(2, "line", "INVALID_FORMAT"),
				rejected(3, "line", "INVALID_FORMAT"),
				rejected(4, "translation", "REQUIRED"),
				rejected(5, "text", "REQUIRED"),
				rejected(6, "translation", "REQUIRED"),
				rejected(7, "text", "REQUIRED"),
				rejected(8, "line", "INVALID_FORMAT"),
				rejected(9, "line", "INVALID_FORMAT"),
				rejected(10, "text", "REQUIRED"));
		// and only the two marked lines are added and stored
		assertEquals(List.of(List.of("1. apple", "яблоко"), List.of("• dog", "собака")), addedPairs(response));
		assertEquals(Set.of(List.of("1. apple", "яблоко"), List.of("• dog", "собака")), storedPairs(f.student()));
		assertEquals(2, countEntries(f.student()));
	}

	@Test
	@DisplayName("[vocabulary/R10-S4] A line ending in a bare dash before a Windows line break is INVALID_FORMAT")
	void aBareDashBeforeAWindowsLineBreakIsAnInvalidFormat() {
		// given a student with an assigned course with target language en
		Fixture f = fixture();
		String text = "lime -\r\nplum - слива";

		// when the student imports the lines
		Response response = Imports.post(f.client(), f.course(), text);

		// then line 1 is rejected as a whole line and the other line is added
		assertImported(response);
		assertRejected(response, rejected(1, "line", "INVALID_FORMAT"));
		assertEquals(List.of(List.of("plum", "слива")), addedPairs(response));
	}

	@Test
	@DisplayName("[vocabulary/R10-S5] A word takes 200 characters and a translation 500, counted after the trim")
	void aWordTakes200CharactersAndATranslation500AfterTheTrim() {
		// given a student with an assigned course with target language en
		Fixture f = fixture();
		String text = String.join("\n",
				"a".repeat(200) + "\t" + "Ж".repeat(500),
				"Я".repeat(201) + "\tx",
				"w3\t" + "Ж".repeat(501),
				"Я".repeat(201) + "\t" + "Ж".repeat(501),
				"\t" + "Ж".repeat(501),
				"   " + "b".repeat(200) + "   \t   " + "б".repeat(500) + "   ");

		// when the student imports the lines
		Response response = Imports.post(f.client(), f.course(), text);

		// then lines 1 and 6 are added in full and the others are rejected
		assertImported(response);
		assertEquals(List.of(
				List.of("a".repeat(200), "Ж".repeat(500)),
				List.of("b".repeat(200), "б".repeat(500))), addedPairs(response));
		assertSkipped(response);
		assertRejected(response,
				rejected(2, "text", "TOO_LONG"),
				rejected(3, "translation", "TOO_LONG"),
				rejected(4, "text", "TOO_LONG"),
				rejected(5, "text", "REQUIRED"));
		// and the body echoes neither rejected part
		assertAbsent(response, "Я", "Ж".repeat(501));
		assertEquals(2, countEntries(f.student()));
	}

	@Test
	@DisplayName("[vocabulary/R10-S6] A duplicate is skipped, in the dictionary or earlier in the paste")
	void aDuplicateIsSkippedInTheDictionaryOrEarlierInThePaste() {
		// given a student with native language en, two courses with target ru and the entries Ёлка, Дом and " груша"
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID first = createCourse(teacher, "Russian A2", "en", "ru");
		UUID second = createCourse(teacher, "Russian B1", "en", "ru");
		UUID student = assignedStudent(teacher, first, "Anna", "anna@example.com", "en");
		assignCourse(second, student);
		insertEntry(student, teacher, first, null, null, "Ёлка", "fir tree", null, "ru", "en",
				java.time.Instant.now(clock));
		insertEntry(student, teacher, second, null, null, "Дом", "house", null, "ru", "en",
				java.time.Instant.now(clock));
		TestClient client = loggedInAs("anna@example.com");
		add(client, first, " груша", "pear").then().statusCode(201);
		String text = String.join("\n", "елка - spruce", "ЁЛКА - x", "ёж - hedgehog", "Еж - urchin", "кот - ",
				"Кот - cat", "кот - tomcat", "дом - house", "груша - pear");

		// when the student imports the text and then imports it again
		Response once = Imports.post(client, first, text);
		Response again = Imports.post(client, first, text);

		// then the first adds three words, skips the duplicates and rejects line 5
		assertImported(once);
		assertEquals(List.of("ёж", "Кот", "груша"), addedTexts(once));
		assertSkipped(once, 1, 2, 4, 7, 8);
		assertRejected(once, rejected(5, "translation", "REQUIRED"));
		// and the second adds nothing, skips all the others and the dictionary has 6 entries
		assertImported(again);
		assertEquals(List.of(), addedTexts(again));
		assertSkipped(again, 1, 2, 3, 4, 6, 7, 8, 9);
		assertRejected(again, rejected(5, "translation", "REQUIRED"));
		assertEquals(6, countEntries(student));
	}

	@Test
	@DisplayName("[vocabulary/R10-S7] A bad body names the field, echoes nothing and adds nothing")
	void aBadBodyNamesTheFieldEchoesNothingAndAddsNothing() {
		// given a student with an assigned course with target language en
		Fixture f = fixture();
		String secret = "секрет - secret";
		String tooLong = secret + "\n".repeat(60001 - secret.length());
		String tooManyLines = String.join("\n", java.util.Collections.nCopies(301, secret));
		Map<String, Object> noText = Imports.body(f.course(), null);
		noText.remove("text");
		Map<String, Object> noCourse = Imports.body(f.course(), secret);
		noCourse.remove("courseId");

		List<Object> bodies = List.of(
				noText,
				Imports.body(f.course(), null),
				Imports.body(f.course(), ""),
				Imports.body(f.course(), " \n\u00a0\n\t\r\n"),
				Imports.body(f.course(), 5),
				Imports.body(f.course(), List.of(secret)),
				Imports.body(f.course(), secret + NUL),
				Imports.body(f.course(), tooLong),
				Imports.body(f.course(), tooManyLines),
				noCourse,
				Imports.body("abc", secret),
				new LinkedHashMap<String, Object>(),
				Imports.body(UUID.randomUUID(), tooManyLines));
		List<List<Map<String, String>>> expected = List.of(
				List.of(error("text", "REQUIRED")),
				List.of(error("text", "REQUIRED")),
				List.of(error("text", "REQUIRED")),
				List.of(error("text", "REQUIRED")),
				List.of(error("text", "INVALID_TYPE")),
				List.of(error("text", "INVALID_TYPE")),
				List.of(error("text", "INVALID_FORMAT")),
				List.of(error("text", "TOO_LONG")),
				List.of(error("text", "TOO_LONG")),
				List.of(error("courseId", "REQUIRED")),
				List.of(error("courseId", "INVALID_FORMAT")),
				List.of(error("courseId", "REQUIRED"), error("text", "REQUIRED")),
				List.of(error("text", "TOO_LONG")));

		// when the student posts each body and a request with no body
		List<Response> responses = new ArrayList<>();
		for (Object body : bodies) {
			responses.add(f.client().post(Imports.PATH, body));
		}
		Response none = f.client().post(Imports.PATH);

		// then every response is 400 with no-store and the exact errors
		for (int i = 0; i < expected.size(); i++) {
			Response response = responses.get(i);
			String label = "body #" + (i + 1);
			assertEquals(400, response.statusCode(), label);
			response.then().header("Cache-Control", containsString("no-store"));
			assertEquals("VALIDATION_FAILED", response.jsonPath().getString("code"), label);
			assertEquals(expected.get(i), response.jsonPath().getList("errors"), label);
		}
		assertEquals(400, none.statusCode());
		assertEquals("MALFORMED_REQUEST", none.jsonPath().getString("code"));
		none.then().header("Cache-Control", containsString("no-store"));
		// and no body contains the sent words and no entry is stored
		for (Response response : responses) {
			assertAbsent(response, "секрет", "secret");
		}
		assertAbsent(none, "секрет", "secret");
		assertEquals(0, countEntries(f.student()));

		// and 300 different words with blank lines between them, and a text of exactly 60000 characters, are accepted
		StringBuilder words = new StringBuilder();
		for (int i = 0; i < 300; i++) {
			words.append("word").append(i).append(" - слово").append(i).append("\n\n");
		}
		Response many = Imports.post(f.client(), f.course(), words.toString());
		String line = "apple - яблоко";
		String full = line + "\n".repeat(60000 - line.length());
		assertEquals(60000, full.length());
		Response exact = Imports.post(f.client(), f.course(), full);
		assertImported(many);
		assertEquals(300, addedTexts(many).size());
		assertImported(exact);
		assertEquals(List.of("apple"), addedTexts(exact));
		assertEquals(301, countEntries(f.student()));
	}

	@Test
	@DisplayName("[vocabulary/R10-S8] The course is checked before the language pair, and the pair before any line")
	void theCourseIsCheckedBeforeThePairAndThePairBeforeAnyLine() {
		// given a student with native language ru and the courses of the scenario
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		UUID samePair = createCourse(teacher, "Same Pair Title", "en", "ru");
		UUID student = assignedStudent(teacher, samePair, "Anna", "anna@example.com", "ru");
		UUID notAssigned = createCourse(teacher, "Not Assigned Title", "ru", "en");
		UUID foreign = createCourse(teacherB, "Foreign Title", "ru", null);
		UUID unknown = UUID.randomUUID();
		UUID removed = createCourse(teacher, "Removed Title", "ru", "en");
		assignCourse(removed, student);
		jdbc.sql("delete from course_assignments where course_id = :course").param("course", removed).update();
		TestClient client = loggedInAs("anna@example.com");
		List<UUID> missing = List.of(notAssigned, foreign, unknown, removed);
		List<String> missingTitles = List.of("Not Assigned Title", "Foreign Title", "no title", "Removed Title");

		// when the student imports broken lines for the first and a good line for the others
		Response conflict = Imports.post(client, samePair, "broken\nещё одна");
		List<Response> notFound = new ArrayList<>();
		for (UUID course : missing) {
			notFound.add(Imports.post(client, course, "apple - яблоко"));
		}

		// then the first is 409 TRANSLATION_NOT_APPLICABLE without errors or result lists
		assertConflict(conflict, "TRANSLATION_NOT_APPLICABLE");
		assertFalse(conflict.jsonPath().getMap("$").containsKey("added"));
		assertFalse(conflict.jsonPath().getMap("$").containsKey("skipped"));
		assertFalse(conflict.jsonPath().getMap("$").containsKey("rejected"));
		// and the other four are 404 NOT_FOUND naming no course, with no-store
		for (int i = 0; i < missing.size(); i++) {
			Response response = notFound.get(i);
			assertHidden(response);
			assertAbsent(response, missing.get(i).toString(), missingTitles.get(i));
		}
		assertEquals(0, countEntries(student));
	}

	@Test
	@DisplayName("[vocabulary/R10-S11] Only an active student imports, and only into the own dictionary")
	void onlyAnActiveStudentImportsAndOnlyIntoTheOwnDictionary() {
		// given students X and Y of teacher A, Y with "apple", and the other callers
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "ru", "en");
		UUID x = assignedStudent(teacher, course, "Xenia", "x@example.com", "ru");
		UUID y = assignedStudent(teacher, course, "Yan", "y@example.com", "ru");
		OpenLesson lesson = openLessonWithItem(teacher, course, x, "Fruit", 1);
		insertEntry(y, teacher, course, null, null, "apple", "яблоко", null, "en", "ru",
				java.time.Instant.now(clock));
		TestClient teacherClient = loggedInAs("a@example.com");
		TestClient admin = loggedInAdmin();
		UUID old = assignedStudent(teacher, course, "Old", "old@example.com", "ru");
		TestClient deactivated = loggedInAs("old@example.com");
		setInactive(old);
		TestClient visitor = newClient();
		TestClient xClient = loggedInAs("x@example.com");
		Map<String, Object> invalid = Imports.body("abc", "");
		Map<String, Object> unknownCourse = Imports.body(UUID.randomUUID(), "apple - яблоко");

		// when the four others post an invalid and a valid body, and X posts with extra properties
		List<Response> forbidden = new ArrayList<>();
		List<Response> unauthenticated = new ArrayList<>();
		for (TestClient client : List.of(teacherClient, admin, deactivated, visitor)) {
			List<Response> responses = client == teacherClient || client == admin ? forbidden : unauthenticated;
			responses.add(client.post(Imports.PATH, invalid));
			responses.add(client.post(Imports.PATH, unknownCourse));
		}
		Map<String, Object> extra = Imports.body(course, "apple - яблоко");
		extra.put("studentId", y.toString());
		extra.put("addedBy", "TEACHER");
		extra.put("lessonId", lesson.lessonId().toString());
		extra.put("itemId", lesson.itemId().toString());
		Response own = xClient.post(Imports.PATH, extra);

		// then the teacher and the admin get 403, the deactivated student and the visitor 401
		for (Response response : forbidden) {
			assertForbidden(response);
		}
		for (Response response : unauthenticated) {
			assertUnauthenticated(response);
		}
		// and X's response adds "apple" to X's dictionary as the student, with no lesson or item
		assertImported(own);
		assertEquals(List.of("apple"), addedTexts(own));
		assertEquals("STUDENT", own.jsonPath().getString("added[0].addedBy"));
		assertNull(own.jsonPath().get("added[0].lesson"));
		assertNull(own.jsonPath().get("added[0].itemId"));
		assertEquals(List.of("apple"), storedTexts(x));
		assertEquals(List.of("apple"), storedTexts(y));
		assertEquals(0, countEntries(old));
		assertEquals(2, countRows("vocabulary_entries"));
	}

	@Test
	@DisplayName("[vocabulary/R10-S12] The pasted text never reaches the logs")
	void thePastedTextNeverReachesTheLogs() {
		// given a student with an assigned course with target language en and the captured log
		Fixture f = fixture();
		List<String> lines = new ArrayList<>();
		List<String> secrets = new ArrayList<>();
		for (int i = 0; i < 7; i++) {
			lines.add("Zq-Word-552" + i + " - Zq-Перевод-663" + i);
			secrets.add("Zq-Word-552" + i);
			secrets.add("Zq-Перевод-663" + i);
		}
		for (int i = 0; i < 5; i++) {
			lines.add(lines.get(i));
		}
		for (int i = 0; i < 3; i++) {
			lines.add("Zq-NoSeparator-774" + i);
			secrets.add("Zq-NoSeparator-774" + i);
		}
		secrets.add("Zq-Long-8851");
		secrets.add("Zq-Nul-9961");
		String longLine = "Zq-Long-8851 - Zq-Long-8851";
		String tooLong = longLine + "\n".repeat(60001 - longLine.length());
		String withNul = "Zq-Nul-9961 - Zq-Nul-9961" + NUL;

		try (LogCapture logs = new LogCapture()) {
			// when the student imports, then sends a too long text and one with NUL
			Response success = Imports.post(f.client(), f.course(), String.join("\n", lines));
			Response longResponse = Imports.post(f.client(), f.course(), tooLong);
			Response nulResponse = Imports.post(f.client(), f.course(), withNul);

			// then the outcomes are as expected
			assertImported(success);
			assertEquals(7, addedTexts(success).size());
			assertSkipped(success, 8, 9, 10, 11, 12);
			assertEquals(3, success.jsonPath().getList("rejected").size());
			longResponse.then().statusCode(400);
			nulResponse.then().statusCode(400);
			// and the log holds none of the words, translations or lines
			String text = logs.text();
			for (String secret : secrets) {
				assertFalse(text.contains(secret), "The log holds " + secret);
			}
			// and the line of the successful import holds the student id and the three counts
			List<Pattern> counts = List.of(
					Pattern.compile("added\\D{0,3}7\\b"),
					Pattern.compile("skipped\\D{0,3}5\\b"),
					Pattern.compile("rejected\\D{0,3}3\\b"));
			assertTrue(text.lines()
					.filter(line -> line.contains(f.student().toString()))
					.map(line -> withoutUuids(line))
					.anyMatch(line -> counts.stream().allMatch(count -> count.matcher(line).find())),
					"No log line holds the student id with added 7, skipped 5 and rejected 3");
		}
	}
}
