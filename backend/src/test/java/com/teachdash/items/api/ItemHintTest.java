package com.teachdash.items.api;

import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasKey;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.io.OutputStream;
import java.io.UncheckedIOException;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.path.json.JsonPath;
import io.restassured.response.Response;
import tools.jackson.databind.json.JsonMapper;

import com.teachdash.homework.support.HomeworkReviewApiTest;
import com.teachdash.media.support.LogCapture;
import com.teachdash.support.TestClient;

/** items R13: the hint of an item. A hint that is a precondition is set directly in the database. */
class ItemHintTest extends HomeworkReviewApiTest {

	private static final Set<String> ITEM_PROPERTIES = Set.of("id", "type", "title", "payload", "teacherOnly",
			"hint", "maxAttempts", "answersSuggested", "position", "version", "createdAt", "updatedAt");

	private static final JsonMapper JSON = JsonMapper.builder().build();

	private static String items(Object course, Object lesson, Object part) {
		return "/api/teacher/courses/" + course + "/lessons/" + lesson + "/parts/" + part + "/items";
	}

	private static String hint(Object course, Object lesson, Object part, Object item) {
		return items(course, lesson, part) + "/" + item + "/hint";
	}

	private static String textBody(String text) {
		return JSON.writeValueAsString(Map.of("text", text));
	}

	/** A teacher with a course, a lesson and a part. */
	private record Tree(
			UUID teacher,
			UUID course,
			UUID lesson,
			UUID part) {

		String items() {
			return ItemHintTest.items(course, lesson, part);
		}

		String hint(Object item) {
			return ItemHintTest.hint(course, lesson, part, item);
		}
	}

	private Tree tree(String email, String courseTitle, String instruction, String target) {
		UUID teacher = createTeacher(email, TEACHER_PASSWORD);
		UUID course = createCourse(teacher, courseTitle, instruction, target);
		UUID lesson = createLesson(teacher, course, "Present Simple", 1);
		return new Tree(teacher, course, lesson, createPart(teacher, lesson, "Warm-up", 1));
	}

	private UUID theory(Tree tree, String title, String text, int position) {
		return createItem(tree.teacher(), tree.part(), "theory", title, "{\"text\": \"" + text + "\"}", position, 1);
	}

	private UUID note(Tree tree, String text, int position) {
		return createItem(tree.teacher(), tree.part(), "test-note", "{\"text\": \"" + text + "\"}", position);
	}

	/** An item of another teacher that holds a hint, for the checks that nobody else's row changes. */
	private UUID otherTeachersHintedItem() {
		Tree other = tree("other@example.com", "Грамматика", "ru", null);
		UUID item = theory(other, "Падежи", "Разминка", 1);
		setHint(item, "Секрет другого учителя");
		return item;
	}

	private List<String> hintRows() {
		return jdbc.sql("""
				select concat_ws('|', id, coalesce(hint, '<null>'), version, updated_at)
				from items order by id
				""")
				.query(String.class)
				.list();
	}

	private String hintRow(UUID item) {
		return hintRows().stream().filter(row -> row.startsWith(item.toString())).findFirst().orElseThrow();
	}

	private static void expectHint(Response response, String hint) {
		response.then().statusCode(200).body("$", hasKey("hint"));
		assertEquals(hint, response.jsonPath().getString("hint"));
	}

	private static void expectError(Response response, int status, String code) {
		response.then().statusCode(status).body("code", equalTo(code));
	}

	private static Instant instant(Response response, String path) {
		return Instant.parse(response.path(path));
	}

	@Test
	@DisplayName("[items/R13-S1] Set the hint of an English item, replace it and send it again")
	void setTheHintOfAnEnglishItemReplaceItAndSendItAgain() {
		// given teacher A with an English course with the theory items "Rule" and "Task" created at T, another teacher's hinted item, and the clock advanced by one hour
		Instant created = Instant.now(clock);
		Tree tree = tree("a@example.com", "English B1", "en", "en");
		UUID rule = theory(tree, "Rule", "Use -s.", 1);
		UUID task = theory(tree, "Task", "Write it.", 2);
		UUID foreign = otherTeachersHintedItem();
		String foreignRow = hintRow(foreign);
		TestClient teacher = loggedInAs("a@example.com");
		testClock().advance(Duration.ofHours(1));

		// when teacher A sends the PUT, another text one hour later, the same text one hour later, and lists the part
		Response first = teacher.put(tree.hint(rule), textBody("Think of the third person."));
		testClock().advance(Duration.ofHours(1));
		Response second = teacher.put(tree.hint(rule), textBody("Add -s or -es."));
		testClock().advance(Duration.ofHours(1));
		Response third = teacher.put(tree.hint(rule), textBody("Add -s or -es."));
		Response listed = teacher.get(tree.items());

		// then the three responses are 200 with exactly the item properties, the text just sent and the rest unchanged
		List<Response> responses = List.of(first, second, third);
		List<String> texts = List.of("Think of the third person.", "Add -s or -es.", "Add -s or -es.");
		for (int i = 0; i < responses.size(); i++) {
			Response response = responses.get(i);
			expectHint(response, texts.get(i));
			assertEquals(ITEM_PROPERTIES, response.<Map<String, Object>>path("$").keySet());
			response.then()
					.body("id", equalTo(rule.toString()))
					.body("type", equalTo("theory"))
					.body("title", equalTo("Rule"))
					.body("payload", equalTo(Map.of("text", "Use -s.")))
					.body("teacherOnly", equalTo(false))
					.body("answersSuggested", equalTo(false))
					.body("position", equalTo(1))
					.body("version", equalTo(1));
			assertEquals(created, instant(response, "createdAt"));
			assertEquals(created.plus(Duration.ofHours(i + 1L)), instant(response, "updatedAt"));
		}
		// and the list shows "Rule" with the new hint and "Task" without one, untouched
		listed.then().statusCode(200)
				.body("title", equalTo(List.of("Rule", "Task")))
				.body("hint", equalTo(Arrays.asList("Add -s or -es.", null)));
		assertTrue(listed.<Map<String, Object>>path("[1]").containsKey("hint"));
		assertEquals(created, instant(listed, "[1].updatedAt"));
		assertNull(storedHint(task));
		// and the updatedAt of the part, the lesson and the course is unchanged, as is the other teacher's item
		assertEquals(created, readPartUpdatedAt(tree.part()));
		assertEquals(created, readLessonUpdatedAt(tree.lesson()));
		assertEquals(created, readCourse(tree.course()).updatedAt());
		assertEquals(foreignRow, hintRow(foreign));
	}

	@Test
	@DisplayName("[items/R13-S2] Clear the hint of a Russian item, again, and on an item that never had one")
	void clearTheHintOfARussianItem() {
		// given "Правило" with a hint and "Задание" without one at T, further hinted items, and the clock advanced by one hour
		Tree tree = tree("a@example.com", "Литература 9 класс", "ru", null);
		UUID rule = theory(tree, "Правило", "Падежи: именительный.", 1);
		UUID task = theory(tree, "Задание", "Напишите.", 2);
		UUID tip = theory(tree, "Совет", "Читайте.", 3);
		setHint(rule, "Вспомните падежи.");
		setHint(tip, "Другая подсказка.");
		UUID foreign = otherTeachersHintedItem();
		List<String> bystanders = List.of(hintRow(tip), hintRow(foreign));
		Instant created = Instant.now(clock);
		TestClient teacher = loggedInAs("a@example.com");
		testClock().advance(Duration.ofHours(1));

		// when teacher A sends the DELETE for "Правило", repeats it one hour later, and sends it for "Задание"
		Response first = teacher.delete(tree.hint(rule));
		testClock().advance(Duration.ofHours(1));
		Response again = teacher.delete(tree.hint(rule));
		Response never = teacher.delete(tree.hint(task));

		// then every response is 200 with hint null and version 1
		for (Response response : List.of(first, again, never)) {
			expectHint(response, null);
			response.then().body("version", equalTo(1));
		}
		// and updatedAt is T plus one hour, then T plus two hours twice
		assertEquals(created.plus(Duration.ofHours(1)), instant(first, "updatedAt"));
		assertEquals(created.plus(Duration.ofHours(2)), instant(again, "updatedAt"));
		assertEquals(created.plus(Duration.ofHours(2)), instant(never, "updatedAt"));
		// and the Cyrillic titles and payloads are unchanged
		first.then()
				.body("title", equalTo("Правило"))
				.body("payload", equalTo(Map.of("text", "Падежи: именительный.")));
		never.then()
				.body("title", equalTo("Задание"))
				.body("payload", equalTo(Map.of("text", "Напишите.")));
		assertNull(storedHint(rule));
		assertNull(storedHint(task));
		assertEquals(bystanders, List.of(hintRow(tip), hintRow(foreign)));
	}

	@Test
	@DisplayName("[items/R13-S3] The text is stored and returned exactly as sent")
	void theTextIsStoredAndReturnedExactlyAsSent() {
		// given three Russian items of teacher A
		Tree tree = tree("a@example.com", "Литература 9 класс", "ru", null);
		UUID first = theory(tree, "Первое", "Текст.", 1);
		UUID second = theory(tree, "Второе", "Текст.", 2);
		UUID third = theory(tree, "Третье", "Текст.", 3);
		TestClient teacher = loggedInAs("a@example.com");
		String mixed = "  Вспомните правило:\r\n\tёж <b>и</b> **ёлка**\001  ";
		String zeroWidth = "\u200B";
		// a Cyrillic "е" followed by a combining diaeresis, which normalisation would compose
		String decomposed = "\u0435\u0308лка";

		// when teacher A sends the PUT for each, with the first as JSON escapes, and lists the part (the third text is decomposed)
		Response mixedResponse = teacher.put(tree.hint(first),
				"{\"text\": \"  Вспомните правило:\\r\\n\\tёж <b>и</b> **ёлка**\\u0001  \"}");
		Response zeroWidthResponse = teacher.put(tree.hint(second), textBody(zeroWidth));
		Response decomposedResponse = teacher.put(tree.hint(third), textBody(decomposed));
		Response listed = teacher.get(tree.items());

		// then all are 200 and each hint in the response, the list and the stored row is exactly the text sent
		expectHint(mixedResponse, mixed);
		expectHint(zeroWidthResponse, zeroWidth);
		expectHint(decomposedResponse, decomposed);
		listed.then().statusCode(200);
		assertEquals(Arrays.asList(mixed, zeroWidth, decomposed), listed.jsonPath().getList("hint"));
		assertEquals(mixed, storedHint(first));
		assertEquals(zeroWidth, storedHint(second));
		assertEquals(decomposed, storedHint(third));
	}

	@Test
	@DisplayName("[items/R13-S4] The length is 1 to 500 UTF-16 units of the text as sent")
	void theLengthIsOneTo500Utf16Units() {
		// given an item of teacher A
		Tree tree = tree("a@example.com", "English B1", "en", "en");
		UUID item = note(tree, "One", 1);
		TestClient teacher = loggedInAs("a@example.com");
		String emojis = "🙂".repeat(250);
		List<String> accepted = List.of("я", "a".repeat(500), emojis);
		List<String> refused = List.of("a".repeat(501), emojis + "a", " " + "я".repeat(498) + "  ");

		// when teacher A sends the PUT with each accepted text and then each refused one
		List<Response> ok = new ArrayList<>();
		List<String> stored = new ArrayList<>();
		for (String text : accepted) {
			ok.add(teacher.put(tree.hint(item), textBody(text)));
			stored.add(storedHint(item));
		}
		List<Response> tooLong = refused.stream().map(text -> teacher.put(tree.hint(item), textBody(text))).toList();

		// then the first three are 200 with hint exactly the text
		for (int i = 0; i < accepted.size(); i++) {
			expectHint(ok.get(i), accepted.get(i));
		}
		assertEquals(accepted, stored);
		// and the last three are 400 TOO_LONG and the stored hint is still the 250 emoji
		tooLong.forEach(response -> expectFieldError(response, "TOO_LONG"));
		assertEquals(emojis, storedHint(item));
	}

	private static void expectFieldError(Response response, String code) {
		response.then().statusCode(400)
				.body("code", equalTo("VALIDATION_FAILED"))
				.body("errors", equalTo(List.of(Map.of("field", "text", "code", code))));
	}

	@Test
	@DisplayName("[items/R13-S5] A missing, blank, wrongly typed or unreadable body changes nothing")
	void aMissingBlankWronglyTypedOrUnreadableBodyChangesNothing() {
		// given an item of teacher A with a hint and updatedAt T, and the clock advanced by one hour
		Tree tree = tree("a@example.com", "English B1", "en", "en");
		UUID item = note(tree, "One", 1);
		setHint(item, "Old hint");
		Instant created = Instant.now(clock);
		TestClient teacher = loggedInAs("a@example.com");
		testClock().advance(Duration.ofHours(1));
		String path = tree.hint(item);

		// when teacher A sends the PUT with each body
		List<Response> required = new ArrayList<>();
		for (String body : List.of("{}", "{\"text\": null}", textBody(""), textBody("  \n\r\n "),
				textBody("\u00a0"), textBody(" ".repeat(501)))) {
			required.add(teacher.put(path, body));
		}
		List<Response> wrongType = new ArrayList<>();
		for (String value : List.of("1", "true", "[\"a\"]", "{\"a\": \"b\"}")) {
			wrongType.add(teacher.put(path, "{\"text\": " + value + "}"));
		}
		List<Response> wrongFormat = List.of(teacher.put(path, "{\"text\": \"a\\u0000b\"}"),
				teacher.put(path, "{\"text\": \"a\\ud800b\"}"));
		List<Response> malformed = List.of(teacher.put(path), teacher.put(path, "{"), teacher.put(path, "[]"),
				teacher.put(path, "null"));
		Response plain = teacher.put(path, "text/plain", "{\"text\": \"New\"}");

		// then each group is refused with its code
		required.forEach(response -> expectFieldError(response, "REQUIRED"));
		wrongType.forEach(response -> expectFieldError(response, "INVALID_TYPE"));
		wrongFormat.forEach(response -> expectFieldError(response, "INVALID_FORMAT"));
		malformed.forEach(response -> {
			expectError(response, 400, "MALFORMED_REQUEST");
			response.then().body("$", not(hasKey("errors")));
		});
		expectError(plain, 415, "UNSUPPORTED_MEDIA_TYPE");
		// and no body has a rejectedValue
		List<Response> all = new ArrayList<>(required);
		all.addAll(wrongType);
		all.addAll(wrongFormat);
		all.addAll(malformed);
		all.add(plain);
		all.forEach(response -> assertFalse(response.asString().contains("rejectedValue"), response.asString()));
		// and the hint and updatedAt are unchanged
		assertEquals("Old hint", storedHint(item));
		assertEquals(created, readItem(item).updatedAt());
	}

	private record RawResponse(
			int status,
			String body) {
	}

	/** Sends the request as written, so a broken percent escape in the query reaches the server. */
	private RawResponse sendRaw(TestClient client, String method, String path, String contentType, String body) {
		byte[] content = body.getBytes(StandardCharsets.UTF_8);
		String head = method + " " + path + " HTTP/1.0\r\nHost: localhost:" + port + "\r\nCookie: SESSION="
				+ client.cookie("SESSION") + "; XSRF-TOKEN=" + client.cookie("XSRF-TOKEN") + "\r\nX-XSRF-TOKEN: "
				+ client.cookie("XSRF-TOKEN") + "\r\nContent-Type: " + contentType + "\r\nContent-Length: "
				+ content.length + "\r\n\r\n";
		try (Socket socket = new Socket()) {
			socket.connect(new InetSocketAddress("localhost", port), 10_000);
			socket.setSoTimeout(10_000);
			OutputStream out = socket.getOutputStream();
			out.write(head.getBytes(StandardCharsets.US_ASCII));
			out.write(content);
			out.flush();
			String whole = new String(socket.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
			return new RawResponse(Integer.parseInt(whole.substring(9, 12)),
					whole.substring(whole.indexOf("\r\n\r\n") + 4));
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	private static void expectRaw(RawResponse response, String hint) {
		assertEquals(200, response.status(), response.body());
		assertTrue(JsonPath.from(response.body()).getMap("$").containsKey("hint"), response.body());
		assertEquals(hint, JsonPath.from(response.body()).getString("hint"), response.body());
	}

	@Test
	@DisplayName("[items/R13-S6] Unknown properties and the query are ignored, and DELETE reads no body")
	void unknownPropertiesAndTheQueryAreIgnoredAndDeleteReadsNoBody() {
		// given an item of teacher A with version 1
		Tree tree = tree("a@example.com", "English B1", "en", "en");
		UUID item = note(tree, "One", 1);
		TestClient teacher = loggedInAs("a@example.com");
		String path = tree.hint(item);
		String queried = path + "?text=a&text=b&y=%zz";

		// when teacher A sends the PUT with extra properties and a query, the DELETE with a body, sets it again and sends the DELETE with a broken text body
		RawResponse put = sendRaw(teacher, "PUT", queried, "application/json",
				"{\"text\": \"Hint\", \"hint\": \"other\", \"teacherId\": \"x\", \"version\": 99}");
		String storedAfterPut = storedHint(item);
		RawResponse firstDelete = sendRaw(teacher, "DELETE", queried, "application/json", "{\"text\": \"keep\"}");
		String storedAfterDelete = storedHint(item);
		Response setAgain = teacher.put(path, textBody("Hint"));
		RawResponse secondDelete = sendRaw(teacher, "DELETE", path, "text/plain", "{");

		// then the PUT is 200 with the text and version 1
		expectRaw(put, "Hint");
		assertEquals(1, JsonPath.from(put.body()).getInt("version"));
		assertEquals("Hint", storedAfterPut);
		// and both DELETE calls are 200 with hint null
		expectRaw(firstDelete, null);
		assertNull(storedAfterDelete);
		expectHint(setAgain, "Hint");
		expectRaw(secondDelete, null);
		assertNull(storedHint(item));
		assertEquals(1, readItem(item).version());
	}

	@Test
	@DisplayName("[items/R13-S7] Creating and editing never set or clear the hint")
	void creatingAndEditingNeverSetOrClearTheHint() {
		// given teacher A with a part and a theory item with a hint and version 1
		Tree tree = tree("a@example.com", "Литература 9 класс", "ru", null);
		UUID item = theory(tree, "Rule", "Старый текст", 1);
		setHint(item, "Old hint");
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A adds with hint, edits with hint, and adds with a payload property hint
		Response added = teacher.post(tree.items(),
				Map.of("type", "theory", "payload", Map.of("text", "New"), "hint", "New"));
		Response edited = teacher.patch(tree.items() + "/" + item,
				Map.of("version", 1, "payload", Map.of("text", "Новый текст"), "hint", "Other"));
		Response refused = teacher.post(tree.items(),
				Map.of("type", "theory", "payload", Map.of("text", "a", "hint", "b")));

		// then the add is 201 with hint null
		added.then().statusCode(201).body("$", hasKey("hint")).body("hint", nullValue());
		assertNull(storedHint(UUID.fromString(added.path("id"))));
		// and the edit is 200 with the old hint, version 2 and the new text
		expectHint(edited, "Old hint");
		edited.then().body("version", equalTo(2)).body("payload.text", equalTo("Новый текст"));
		assertEquals("Old hint", storedHint(item));
		// and the third is refused and stores nothing
		expectError(refused, 400, "VALIDATION_FAILED");
		refused.then().body("errors", equalTo(List.of(Map.of("field", "payload", "code", "UNKNOWN_FIELD"))));
		assertEquals(2, countItems(tree.part()));
	}

	@Test
	@DisplayName("[items/R13-S8] Moves, the teacher-only flag and edits keep the hint")
	void movesTheTeacherOnlyFlagAndEditsKeepTheHint() {
		// given a hinted item of teacher A, another part in the same lesson and one in a lesson of a second course
		Tree tree = tree("a@example.com", "English B1", "en", "en");
		UUID item = note(tree, "Hinted", 1);
		UUID other = note(tree, "Other", 2);
		setHint(item, "First hint");
		setHint(other, "Other hint");
		UUID secondPart = createPart(tree.teacher(), tree.lesson(), "Reading", 2);
		UUID otherCourse = createCourse(tree.teacher(), "English B2", "en", "en");
		UUID otherLesson = createLesson(tree.teacher(), otherCourse, "Past Simple", 1);
		UUID otherPart = createPart(tree.teacher(), otherLesson, "Writing", 1);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient admin = loggedInAdmin();
		String lastItem = items(otherCourse, otherLesson, otherPart) + "/" + item;

		// when teacher A moves it, hides it, changes the hint, clears the flag and edits it, and an admin reads the lesson
		Response moved = teacher.patch(tree.items() + "/" + item + "/position", Map.of("position", 2));
		Response toPart = teacher.post(tree.items() + "/" + item + "/move", Map.of("targetCourseId",
				tree.course().toString(), "targetLessonId", tree.lesson().toString(), "targetPartId",
				secondPart.toString()));
		Response toCourse = teacher.post(items(tree.course(), tree.lesson(), secondPart) + "/" + item + "/move",
				Map.of("targetCourseId", otherCourse.toString(), "targetLessonId", otherLesson.toString(),
						"targetPartId", otherPart.toString()));
		Response hidden = teacher.put(lastItem + "/teacher-only");
		Response changed = teacher.put(lastItem + "/hint", textBody("New hint"));
		Response cleared = teacher.delete(lastItem + "/teacher-only");
		Response edited = teacher.patch(lastItem, Map.of("version", 1, "payload", Map.of("text", "Edited")));
		Response read = admin.get("/api/admin/teachers/" + tree.teacher() + "/courses/" + otherCourse + "/lessons/"
				+ otherLesson);

		// then every response up to the hint PUT is 200 with the first hint
		for (Response response : List.of(moved, toPart, toCourse, hidden)) {
			expectHint(response, "First hint");
		}
		// and the hint PUT is 200, hidden, with the new text
		expectHint(changed, "New hint");
		changed.then().body("teacherOnly", equalTo(true));
		// and clearing, editing and the admin read return the new text
		expectHint(cleared, "New hint");
		expectHint(edited, "New hint");
		read.then().statusCode(200).body("parts[0].items.hint", equalTo(List.of("New hint")));
		assertEquals("New hint", storedHint(item));
		assertEquals("Other hint", storedHint(other));
	}

	@Test
	@DisplayName("[items/R13-S9] A foreign, unknown, malformed or mismatched id is not found at every level")
	void foreignUnknownMalformedOrMismatchedIdsAreNotFound() {
		// given teacher A with two courses, lessons, parts and items, and teacher B with a hinted item
		Tree a = tree("a@example.com", "English B1", "en", "en");
		UUID aItem = theory(a, "Секрет один", "Text", 1);
		setHint(aItem, "Секретная подсказка A");
		UUID aCourse2 = createCourse(a.teacher(), "Maths", "ru", null);
		UUID aLesson2 = createLesson(a.teacher(), aCourse2, "Fractions", 1);
		UUID aPart2 = createPart(a.teacher(), aLesson2, "Halves", 1);
		UUID aItem2 = createItem(a.teacher(), aPart2, "test-note", "{\"text\": \"Half\"}", 1);
		Tree b = tree("b@example.com", "Грамматика", "ru", null);
		UUID bItem = theory(b, "Падежи", "Разминка", 1);
		setHint(bItem, "Секретная подсказка B");
		TestClient teacherA = loggedInAs("a@example.com");
		TestClient teacherB = loggedInAs("b@example.com");
		List<String> before = itemSnapshot();
		List<String> hintsBefore = hintRows();
		testClock().advance(Duration.ofHours(1));

		List<String> paths = new ArrayList<>();
		// B's course, lesson, part and item among own ids, then all four of B
		paths.add(hint(b.course(), a.lesson(), a.part(), aItem));
		paths.add(hint(a.course(), b.lesson(), a.part(), aItem));
		paths.add(hint(a.course(), a.lesson(), b.part(), aItem));
		paths.add(hint(a.course(), a.lesson(), a.part(), bItem));
		paths.add(hint(b.course(), b.lesson(), b.part(), bItem));
		// an unknown id and "abc" at each level
		for (Object bad : List.of(UUID.randomUUID(), "abc")) {
			paths.add(hint(bad, a.lesson(), a.part(), aItem));
			paths.add(hint(a.course(), bad, a.part(), aItem));
			paths.add(hint(a.course(), a.lesson(), bad, aItem));
			paths.add(hint(a.course(), a.lesson(), a.part(), bad));
		}
		// an own lesson, part or item under the wrong own parent
		paths.add(hint(a.course(), aLesson2, aPart2, aItem2));
		paths.add(hint(a.course(), a.lesson(), aPart2, aItem2));
		paths.add(hint(a.course(), a.lesson(), a.part(), aItem2));
		List<String> foreign = List.of(hint(a.course(), a.lesson(), a.part(), aItem),
				hint(aCourse2, aLesson2, aPart2, aItem2));
		String body = textBody("New");

		// when teacher A sends PUT and DELETE with each, teacher B with A's ids, and teacher A with encoded ids
		List<Response> notFound = new ArrayList<>();
		for (String path : paths) {
			notFound.add(teacherA.put(path, body));
			notFound.add(teacherA.delete(path));
		}
		for (String path : foreign) {
			notFound.add(teacherB.put(path, body));
			notFound.add(teacherB.delete(path));
		}
		List<Response> refused = new ArrayList<>();
		for (int level = 0; level < 4; level++) {
			for (String bad : List.of("%20", "%01", "%EF%BF%BF", "%00", "%0A", "%ED%A0%80")) {
				Object[] ids = { a.course(), a.lesson(), a.part(), aItem };
				ids[level] = bad;
				String path = hint(ids[0], ids[1], ids[2], ids[3]);
				List<Response> target = List.of("%20", "%01", "%EF%BF%BF").contains(bad) ? notFound : refused;
				target.add(teacherA.putWithoutUrlEncoding(path, body));
				target.add(teacherA.deleteWithoutUrlEncoding(path));
			}
		}

		// then every response is 404 NOT_FOUND with no errors property
		notFound.forEach(response -> {
			response.then().statusCode(404).body("code", equalTo("NOT_FOUND")).body("$", not(hasKey("errors")));
		});
		// and the last three ids may also give 400, never a 5xx
		refused.forEach(response -> {
			assertTrue(response.statusCode() == 400 || response.statusCode() == 404,
					response.statusCode() + " " + response.asString());
			assertFalse(response.asString().contains("\"errors\""), response.asString());
		});
		// and no response holds a title or hint of a teacher
		List<Response> all = new ArrayList<>(notFound);
		all.addAll(refused);
		all.forEach(response -> {
			for (String secret : List.of("Секрет", "Падежи", "Грамматика", "Разминка")) {
				assertFalse(response.asString().contains(secret), response.asString());
			}
		});
		// and no item row changes
		assertEquals(before, itemSnapshot());
		assertEquals(hintsBefore, hintRows());
	}

	@Test
	@DisplayName("[items/R13-S10] Only an active teacher sets or clears the hint")
	void onlyAnActiveTeacherSetsOrClearsTheHint() {
		// given a hinted item of teacher A, an admin, a student of teacher A and a client with a CSRF cookie and no session
		Tree tree = tree("a@example.com", "English B1", "en", "en");
		UUID item = note(tree, "One", 1);
		setHint(item, "Old hint");
		assignedStudent(tree.teacher(), tree.course(), "Anna", "anna@example.com");
		TestClient admin = loggedInAdmin();
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");
		TestClient withoutCsrf = loggedInAs("a@example.com").withoutCsrfHeader();
		TestClient anonymous = newClient();
		anonymous.get("/api/teacher/courses");
		List<String> before = itemSnapshot();
		List<String> hintsBefore = hintRows();
		testClock().advance(Duration.ofHours(1));
		String path = tree.hint(item);
		String body = textBody("New");

		// when teacher A sends both without a CSRF token, and then, deactivated, each sends the PUT and the DELETE
		List<Response> csrf = List.of(withoutCsrf.put(path, body), withoutCsrf.delete(path));
		jdbc.sql("update users set active = false where id = :id").param("id", tree.teacher()).update();
		List<Response> forbidden = List.of(admin.put(path, body), admin.delete(path), student.put(path, body),
				student.delete(path));
		List<Response> unauthenticated = List.of(teacher.put(path, body), teacher.delete(path),
				anonymous.put(path, body), anonymous.delete(path));

		// then the admin and the student get 403 FORBIDDEN, the calls without a token 403 CSRF_INVALID, the rest 401
		forbidden.forEach(response -> expectError(response, 403, "FORBIDDEN"));
		csrf.forEach(response -> expectError(response, 403, "CSRF_INVALID"));
		unauthenticated.forEach(response -> expectError(response, 401, "UNAUTHENTICATED"));
		// and the item is unchanged
		assertEquals(before, itemSnapshot());
		assertEquals(hintsBefore, hintRows());
	}

	@Test
	@DisplayName("[items/R13-S11] Checks run in a fixed order")
	void checksRunInAFixedOrder() {
		// given an item of teacher A, an item of teacher B, a student, and a deactivated teacher
		Tree a = tree("a@example.com", "English B1", "en", "en");
		UUID aItem = note(a, "One", 1);
		Tree b = tree("b@example.com", "English B2", "en", "en");
		UUID bItem = note(b, "Two", 1);
		createTeacher("c@example.com", TEACHER_PASSWORD);
		assignedStudent(a.teacher(), a.course(), "Anna", "anna@example.com");
		TestClient student = loggedInAs("anna@example.com");
		TestClient deactivated = loggedInAs("c@example.com");
		jdbc.sql("update users set active = false where email = 'c@example.com'").update();
		TestClient teacher = loggedInAs("a@example.com");
		String malformed = a.hint("abc");
		String unknown = a.hint(UUID.randomUUID());
		String foreign = a.hint(bItem);
		String valid = textBody("New");
		List<String> before = hintRows();

		// when the PUT with an empty object and with a valid body, and the DELETE, are sent in turn
		Response byStudent = student.put(malformed, "{}");
		Response byDeactivated = deactivated.put(malformed, "{}");
		Response withMalformed = teacher.put(malformed, "{}");
		Response emptyUnknown = teacher.put(unknown, "{}");
		Response emptyForeign = teacher.put(foreign, "{}");
		Response validUnknown = teacher.put(unknown, valid);
		Response validForeign = teacher.put(foreign, valid);
		Response deleteStudent = student.delete(malformed);
		Response deleteDeactivated = deactivated.delete(malformed);
		Response deleteMalformed = teacher.delete(malformed);
		Response deleteUnknown = teacher.delete(unknown);

		// then the responses with an empty object are 403, 401, 404 and 400 REQUIRED twice, then 404
		assertAll(
				() -> expectError(byStudent, 403, "FORBIDDEN"),
				() -> expectError(byDeactivated, 401, "UNAUTHENTICATED"),
				() -> expectError(withMalformed, 404, "NOT_FOUND"),
				() -> expectFieldError(emptyUnknown, "REQUIRED"),
				() -> expectFieldError(emptyForeign, "REQUIRED"),
				() -> expectError(validUnknown, 404, "NOT_FOUND"),
				() -> expectError(validForeign, 404, "NOT_FOUND"),
				() -> expectError(deleteStudent, 403, "FORBIDDEN"),
				() -> expectError(deleteDeactivated, 401, "UNAUTHENTICATED"),
				() -> expectError(deleteMalformed, 404, "NOT_FOUND"),
				() -> expectError(deleteUnknown, 404, "NOT_FOUND"));
		assertEquals(before, hintRows());
		assertNull(storedHint(aItem));
	}

	@Test
	@DisplayName("[items/R13-S14] The hint is set and cleared in a homework on review and in a completed one")
	void theHintIsSetAndClearedInAHomeworkOnReviewAndInACompletedOne() {
		// given an answered item of teacher A in a homework on review and another in a completed homework
		Setup setup = englishSetup();
		UUID onReview = answeredItem(setup, "On review");
		homeworkWithStates(setup, "on review", List.of(onReview), "todo");
		UUID completed = answeredItem(setup, "Completed");
		homeworkWithStates(setup, "completed", List.of(completed), "done");
		TestClient teacher = loggedInAs("a@example.com");

		for (UUID item : List.of(onReview, completed)) {
			String path = hint(setup.course(), setup.lesson(), setup.part(), item);

			// when teacher A sends the PUT for the item
			Response set = teacher.put(path, textBody("Think of the verb."));

			// then it is 200 and the hint is set
			expectHint(set, "Think of the verb.");
			assertEquals("Think of the verb.", storedHint(item));

			// when teacher A sends the DELETE
			Response cleared = teacher.delete(path);

			// then it is 200 and the hint is cleared
			expectHint(cleared, null);
			assertNull(storedHint(item));
		}
	}

	@Test
	@DisplayName("[items/R13-S15] Only ids reach the log")
	void onlyIdsReachTheLog() {
		// given an item of teacher A and the log output captured
		Tree tree = tree("a@example.com", "English B1", "en", "en");
		UUID item = note(tree, "One", 1);
		TestClient teacher = loggedInAs("a@example.com");
		String secret = "СекретнаяПодсказка";
		String tooLong = secret + "ж".repeat(501 - secret.length());

		try (LogCapture capture = new LogCapture()) {
			// when teacher A sets a hint, clears it, and is refused with 501 units
			Response set = teacher.put(tree.hint(item), textBody(secret));
			long afterSet = linesWithBothIds(capture, tree.teacher(), item);
			Response cleared = teacher.delete(tree.hint(item));
			long afterClear = linesWithBothIds(capture, tree.teacher(), item);
			Response refused = teacher.put(tree.hint(item), textBody(tooLong));

			// then the responses are 200, 200 and 400 TOO_LONG
			expectHint(set, secret);
			expectHint(cleared, null);
			expectFieldError(refused, "TOO_LONG");
			// and the log has a line with both ids for the set and for the clear
			assertTrue(afterSet >= 1, capture.text());
			assertTrue(afterClear > afterSet, capture.text());
			// and no part of the hint texts
			String log = capture.text();
			for (String part : List.of("Секретная", "Подсказка", "жжжжжжжжжж")) {
				assertFalse(log.contains(part), "The log holds " + part);
			}
		}
	}

	private static long linesWithBothIds(LogCapture capture, UUID teacher, UUID item) {
		return capture.text()
				.lines()
				.filter(line -> line.contains(teacher.toString()) && line.contains(item.toString()))
				.count();
	}
}
