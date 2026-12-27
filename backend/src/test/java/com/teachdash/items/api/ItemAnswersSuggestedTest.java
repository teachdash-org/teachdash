package com.teachdash.items.api;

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
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.BiConsumer;
import java.util.function.Supplier;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import io.restassured.path.json.JsonPath;
import io.restassured.response.Response;

import com.teachdash.homework.support.HomeworkReviewApiTest;
import com.teachdash.media.support.LogCapture;
import com.teachdash.support.TestClient;

/** items R15 and R16: the flag of proposed answers on the teacher calls, and clearing it. Setup sets it by SQL. */
class ItemAnswersSuggestedTest extends HomeworkReviewApiTest {

	private static final Set<String> ITEM_PROPERTIES = Set.of("id", "type", "title", "payload", "teacherOnly", "hint",
			"maxAttempts", "answersSuggested", "position", "version", "createdAt", "updatedAt");

	private static final String GAPS = "{\"segments\": [{\"type\": \"text\", \"text\": \"The baker bakes \"}, "
			+ "{\"type\": \"gap\", \"answers\": [\"bread\"]}]}";

	private static final String NEW_GAPS = "{\"segments\": [{\"type\": \"text\", \"text\": \"The baker sells \"}, "
			+ "{\"type\": \"gap\", \"answers\": [\"cakes\"]}]}";

	private static final String RUSSIAN_GAPS = "{\"segments\": [{\"type\": \"text\", \"text\": \"Пекарь печёт \"}, "
			+ "{\"type\": \"gap\", \"answers\": [\"хлеб\"]}]}";

	private static String items(Object course, Object lesson, Object part) {
		return "/api/teacher/courses/" + course + "/lessons/" + lesson + "/parts/" + part + "/items";
	}

	private static String clear(Object course, Object lesson, Object part, Object item) {
		return items(course, lesson, part) + "/" + item + "/answers-suggested";
	}

	/** Teacher A or B with a course, a lesson and a part. */
	private record Tree(
			UUID teacher,
			UUID course,
			UUID lesson,
			UUID part) {

		String items() {
			return ItemAnswersSuggestedTest.items(course, lesson, part);
		}

		String item(Object item) {
			return items() + "/" + item;
		}

		String clear(Object item) {
			return ItemAnswersSuggestedTest.clear(course, lesson, part, item);
		}
	}

	private Tree tree(String email, String courseTitle, String instruction, String target) {
		UUID teacher = createTeacher(email, TEACHER_PASSWORD);
		UUID course = createCourse(teacher, courseTitle, instruction, target);
		UUID lesson = createLesson(teacher, course, "Present Simple", 1);
		return new Tree(teacher, course, lesson, createPart(teacher, lesson, "Warm-up", 1));
	}

	private Tree english() {
		return tree("a@example.com", "English B1", "en", "en");
	}

	/** A gap-fill item with the flag stored as given; version 1, the current clock time. */
	private UUID gapFill(Tree tree, String title, String payload, int position, boolean suggested) {
		UUID item = createItem(tree.teacher(), tree.part(), "gap-fill", title, payload, position, 1);
		setAnswersSuggested(item, suggested);
		return item;
	}

	private static Map<String, Object> map(String json) {
		return JsonPath.from(json).getMap("");
	}

	/** The status and the flag of a response that holds an item, "missing" when the property is absent. */
	private static String outcome(Response response) {
		if (response.statusCode() != 200) {
			return String.valueOf(response.statusCode());
		}
		return "200 " + answersSuggestedIn(response.jsonPath().getMap(""));
	}

	private static Instant instant(Response response, String path) {
		String value = response.jsonPath().getString(path);
		return value == null ? null : Instant.parse(value);
	}

	private static Map<String, Object> moveBody(Object course, Object lesson, Object part) {
		return Map.of("targetCourseId", course.toString(), "targetLessonId", lesson.toString(), "targetPartId",
				part.toString());
	}

	/** A raw request, since RestAssured cannot send a query with a broken escape. */
	private record RawResponse(
			int status,
			String body) {
	}

	private RawResponse sendRawDelete(TestClient client, String target, String json) {
		byte[] body = json.getBytes(StandardCharsets.UTF_8);
		String head = "DELETE " + target + " HTTP/1.0\r\nHost: localhost:" + port + "\r\nCookie: SESSION="
				+ client.cookie("SESSION") + "; XSRF-TOKEN=" + client.cookie("XSRF-TOKEN") + "\r\nX-XSRF-TOKEN: "
				+ client.cookie("XSRF-TOKEN") + "\r\nContent-Type: application/json\r\nContent-Length: " + body.length
				+ "\r\n\r\n";
		try (Socket socket = new Socket()) {
			socket.connect(new InetSocketAddress("localhost", port), 10_000);
			socket.setSoTimeout(10_000);
			OutputStream out = socket.getOutputStream();
			out.write(head.getBytes(StandardCharsets.US_ASCII));
			out.write(body);
			out.flush();
			String whole = new String(socket.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
			return new RawResponse(Integer.parseInt(whole.substring(9, 12)),
					whole.substring(whole.indexOf("\r\n\r\n") + 4));
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	private static void assertValidationFailed(Response response) {
		assertEquals(400, response.statusCode(), response.asString());
		assertEquals("VALIDATION_FAILED", response.jsonPath().getString("code"), response.asString());
	}

	@Test
	@DisplayName("[items/R15-S5] The teacher item responses carry the flag")
	void theTeacherItemResponsesCarryTheFlag() {
		// given a part with a flagged gap fill "Flagged" and a theory item "Plain", and another own part in the lesson
		Tree tree = english();
		UUID flagged = gapFill(tree, "Flagged", GAPS, 1, true);
		createItem(tree.teacher(), tree.part(), "theory", "Plain", "{\"text\": \"Bread is warm.\"}", 2, 1);
		UUID other = createPart(tree.teacher(), tree.lesson(), "Reading", 2);
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A lists, moves, sets and clears teacher-only, hint and attempt limit, and moves it to the other part
		Response listed = teacher.get(tree.items());
		Map<String, Response> responses = new LinkedHashMap<>();
		responses.put("position", teacher.patch(tree.item(flagged) + "/position", Map.of("position", 2)));
		responses.put("teacher-only set", teacher.put(tree.item(flagged) + "/teacher-only"));
		responses.put("teacher-only clear", teacher.delete(tree.item(flagged) + "/teacher-only"));
		responses.put("hint set", teacher.put(tree.item(flagged) + "/hint", Map.of("text", "Think of bread.")));
		responses.put("hint clear", teacher.delete(tree.item(flagged) + "/hint"));
		Response limited = teacher.put(tree.item(flagged) + "/attempts", Map.of("maxAttempts", 5));
		responses.put("attempts set", limited);
		Response unlimited = teacher.delete(tree.item(flagged) + "/attempts");
		responses.put("attempts clear", unlimited);
		responses.put("move", teacher.post(tree.item(flagged) + "/move",
				moveBody(tree.course(), tree.lesson(), other)));

		// then every response is 200, the list shows true and false and each other response true
		List<Executable> checks = new ArrayList<>();
		checks.add(() -> {
			assertEquals(200, listed.statusCode(), listed.asString());
			List<Map<String, Object>> elements = listed.jsonPath().getList("$");
			assertEquals(List.of("Flagged true", "Plain false"),
					elements.stream().map(item -> item.get("title") + " " + answersSuggestedIn(item)).toList());
		});
		responses.forEach((name, response) -> checks
				.add(() -> assertEquals("200 true", outcome(response), name + ": " + response.asString())));
		checks.add(() -> assertEquals(5, limited.jsonPath().<Integer>get("maxAttempts"), limited.asString()));
		checks.add(() -> {
			assertEquals(200, unlimited.statusCode(), unlimited.asString());
			assertTrue(unlimited.jsonPath().getMap("").containsKey("maxAttempts"), unlimited.asString());
			assertNull(unlimited.jsonPath().get("maxAttempts"), unlimited.asString());
		});
		assertAll(checks);
	}

	@Test
	@DisplayName("[items/R15-S6] Moves, hint, attempt limit and teacher-only keep the stored flag")
	void theOtherWritesKeepTheStoredFlag() {
		// given a flagged gap fill behind a second flagged one, another part of the lesson and a part of another course
		Tree tree = english();
		UUID second = gapFill(tree, "Second", NEW_GAPS, 1, true);
		UUID flagged = gapFill(tree, "Flagged", GAPS, 2, true);
		UUID part2 = createPart(tree.teacher(), tree.lesson(), "Reading", 2);
		UUID course2 = createCourse(tree.teacher(), "English B2", "en", "en");
		UUID lesson2 = createLesson(tree.teacher(), course2, "Past Simple", 1);
		UUID part3 = createPart(tree.teacher(), lesson2, "Writing", 1);
		TestClient teacher = loggedInAs("a@example.com");
		String last = items(course2, lesson2, part3) + "/" + flagged;

		// when teacher A moves it, sets and clears teacher-only, hint and attempt limit, the flags stored before each call
		List<String> after = new ArrayList<>();
		BiConsumer<String, Supplier<Response>> step = (name, call) -> {
			setAnswersSuggested(flagged, true);
			setAnswersSuggested(second, true);
			Response response = call.get();
			after.add(name + " " + response.statusCode() + " " + storedAnswersSuggested(flagged) + ", second "
					+ storedAnswersSuggested(second) + " at " + readItem(second).position());
		};
		// the second item is shifted by this move and closes the gap of the next one
		step.accept("position", () -> teacher.patch(tree.item(flagged) + "/position", Map.of("position", 1)));
		step.accept("part", () -> teacher.post(tree.item(flagged) + "/move",
				moveBody(tree.course(), tree.lesson(), part2)));
		step.accept("course", () -> teacher.post(items(tree.course(), tree.lesson(), part2) + "/" + flagged + "/move",
				moveBody(course2, lesson2, part3)));
		step.accept("teacher-only set", () -> teacher.put(last + "/teacher-only"));
		step.accept("teacher-only clear", () -> teacher.delete(last + "/teacher-only"));
		step.accept("hint set", () -> teacher.put(last + "/hint", Map.of("text", "Think of bread.")));
		step.accept("hint clear", () -> teacher.delete(last + "/hint"));
		step.accept("attempts set", () -> teacher.put(last + "/attempts", Map.of("maxAttempts", 5)));
		step.accept("attempts clear", () -> teacher.delete(last + "/attempts"));

		// then every call is 200 and after each the stored flag is true, also that of the second item
		assertEquals(List.of("position 200 true, second true at 2", "part 200 true, second true at 1",
				"course 200 true, second true at 1", "teacher-only set 200 true, second true at 1",
				"teacher-only clear 200 true, second true at 1", "hint set 200 true, second true at 1",
				"hint clear 200 true, second true at 1", "attempts set 200 true, second true at 1",
				"attempts clear 200 true, second true at 1"), after);
	}

	@Test
	@DisplayName("[items/R15-S13] The flag blocks nothing")
	void theFlagBlocksNothing() {
		// given a student of teacher A and a flagged gap fill with one gap accepting "bread" in a hidden part
		Setup setup = englishSetup();
		UUID item = createItem(setup.teacher(), setup.part(), "gap-fill", "Bread", GAPS, 1, 1);
		setAnswersSuggested(item, true);
		hidePart(setup.part());
		TestClient teacher = loggedInAs("a@example.com");
		TestClient student = loggedInAs("anna@example.com");

		// when teacher A shows the part, creates a homework, starts a session, focuses, and the student reads and submits
		Response shown = teacher.delete("/api/teacher/courses/" + setup.course() + "/lessons/" + setup.lesson()
				+ "/parts/" + setup.part() + "/hidden");
		Response homework = teacher.post(homeworkPath(setup.course(), setup.student()),
				Map.of("title", "Week 1", "itemIds", List.of(item.toString())));
		Response started = teacher.post("/api/teacher/live-sessions", Map.of("courseId", setup.course().toString(),
				"lessonId", setup.lesson().toString(), "studentIds", List.of(setup.student().toString())));
		String session = started.statusCode() == 201 ? started.jsonPath().getString("id")
				: UUID.randomUUID().toString();
		Response focused = teacher.put("/api/teacher/live-sessions/" + session + "/state",
				Map.of("partId", setup.part().toString(), "itemId", item.toString()));
		Response lesson = student.get("/api/student/courses/" + setup.course() + "/lessons/" + setup.lesson());
		Response submitted = submit(student, setup.course(), setup.lesson(), item, "bread");

		// then the calls succeed, the student reads the item, the submit is exact and correct, and the flag stays true
		assertAll(
				() -> assertEquals(200, shown.statusCode(), "show the part: " + shown.asString()),
				() -> assertEquals(201, homework.statusCode(), "homework: " + homework.asString()),
				() -> assertEquals(201, started.statusCode(), "live session: " + started.asString()),
				() -> assertEquals(204, focused.statusCode(), "focus: " + focused.asString()),
				() -> {
					assertEquals(200, lesson.statusCode(), "student read: " + lesson.asString());
					assertTrue(lesson.asString().contains(item.toString()), lesson.asString());
				},
				() -> {
					assertEquals(200, submitted.statusCode(), "submit: " + submitted.asString());
					assertEquals(SUBMIT_PROPERTIES, submitted.jsonPath().getMap("").keySet());
					assertEquals(item.toString(), submitted.jsonPath().getString("itemId"));
					assertEquals("correct", submitted.jsonPath().getString("result"));
					assertEquals(json("true"), tree(submitted).get("complete"));
					assertEquals(1, tree(submitted).get("units").size(), submitted.asString());
					assertUnit(tree(submitted), "0", "correct", 1, null, true, List.of("bread"));
				},
				() -> assertTrue(storedAnswersSuggested(item), "stored flag"));
	}

	@Test
	@DisplayName("[items/R16-S1] Clear the flag of an English item")
	void clearTheFlagOfAnEnglishItem() {
		// given two flagged gap fills "Bread" (with a hint and a limit) and "Cakes" at T, and the clock advanced one hour
		Instant created = Instant.now(clock);
		Tree tree = english();
		UUID bread = gapFill(tree, "Bread", GAPS, 1, true);
		UUID cakes = gapFill(tree, "Cakes", NEW_GAPS, 2, true);
		setHint(bread, "Think of the oven.");
		setMaxAttempts(bread, 4);
		TestClient teacher = loggedInAs("a@example.com");
		testClock().advance(Duration.ofHours(1));

		// when teacher A sends the DELETE for "Bread" and lists the part
		Response cleared = teacher.delete(tree.clear(bread));
		Response listed = teacher.get(tree.items());

		// then the response is the item with the flag false, updatedAt T plus one hour and the rest as before
		assertAll(
				() -> assertEquals(200, cleared.statusCode(), cleared.asString()),
				() -> assertEquals(ITEM_PROPERTIES, cleared.jsonPath().getMap("").keySet()),
				() -> assertEquals("200 false", outcome(cleared), cleared.asString()),
				() -> assertEquals(Integer.valueOf(1), cleared.jsonPath().<Integer>get("version"), "version"),
				() -> assertEquals(created.plus(Duration.ofHours(1)), instant(cleared, "updatedAt"), "updatedAt"),
				() -> assertEquals(map(GAPS), cleared.jsonPath().getMap("payload")),
				() -> assertEquals("Bread", cleared.jsonPath().getString("title")),
				() -> assertEquals("Think of the oven.", cleared.jsonPath().getString("hint")),
				() -> assertEquals(Integer.valueOf(4), cleared.jsonPath().<Integer>get("maxAttempts"), "maxAttempts"),
				() -> assertFalse(storedAnswersSuggested(bread), "stored flag of Bread"),
				// and the list shows "Cakes" still flagged and untouched
				() -> {
					assertEquals(200, listed.statusCode(), listed.asString());
					assertEquals(cakes.toString(), listed.jsonPath().getString("[1].id"));
					assertEquals(true, answersSuggestedIn(listed.jsonPath().getMap("[1]")), listed.asString());
					assertEquals(created, instant(listed, "[1].updatedAt"), "updatedAt of Cakes");
				});
	}

	@Test
	@DisplayName("[items/R16-S2] Repeat, and an item that never had the flag")
	void repeatAndAnItemThatNeverHadTheFlag() {
		// given a Russian flagged gap fill and an unflagged one, both at T, and the clock advanced one hour
		Instant created = Instant.now(clock);
		Tree tree = tree("a@example.com", "Пекарня", "ru", null);
		UUID flagged = gapFill(tree, "Хлеб", RUSSIAN_GAPS, 1, true);
		UUID plain = gapFill(tree, "Тесто", RUSSIAN_GAPS, 2, false);
		TestClient teacher = loggedInAs("a@example.com");
		testClock().advance(Duration.ofHours(1));

		// when teacher A sends the DELETE for the first, again one hour later, and for the second
		Response first = teacher.delete(tree.clear(flagged));
		testClock().advance(Duration.ofHours(1));
		Response repeated = teacher.delete(tree.clear(flagged));
		Response never = teacher.delete(tree.clear(plain));

		// then every response is 200 false with version 1, the times move and the Cyrillic payloads are unchanged
		List<Response> responses = List.of(first, repeated, never);
		List<Integer> hours = List.of(1, 2, 2);
		List<Executable> checks = new ArrayList<>();
		for (int i = 0; i < 3; i++) {
			Response response = responses.get(i);
			int after = hours.get(i);
			checks.add(() -> {
				assertEquals("200 false", outcome(response), response.asString());
				assertEquals(1, response.jsonPath().getInt("version"));
				assertEquals(created.plus(Duration.ofHours(after)), instant(response, "updatedAt"));
				assertEquals(map(RUSSIAN_GAPS), response.jsonPath().getMap("payload"));
			});
		}
		checks.add(() -> assertFalse(storedAnswersSuggested(flagged)));
		checks.add(() -> assertFalse(storedAnswersSuggested(plain)));
		assertAll(checks);
	}

	@Test
	@DisplayName("[items/R16-S3] A successful edit clears the flag")
	void aSuccessfulEditClearsTheFlag() {
		// given three flagged gap fills with version 1
		Tree tree = english();
		UUID newPayload = gapFill(tree, null, GAPS, 1, true);
		UUID newTitle = gapFill(tree, "Old title", GAPS, 2, true);
		UUID same = gapFill(tree, null, GAPS, 3, true);
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A edits a new payload, a new title with the same payload, and the same payload with no title
		List<Response> responses = List.of(
				teacher.patch(tree.item(newPayload), Map.of("version", 1, "payload", map(NEW_GAPS))),
				teacher.patch(tree.item(newTitle), Map.of("version", 1, "payload", map(GAPS), "title", "New title")),
				teacher.patch(tree.item(same), Map.of("version", 1, "payload", map(GAPS))));

		// then every response is 200 with version 2 and the flag false, and each stored flag is false
		List<UUID> ids = List.of(newPayload, newTitle, same);
		List<Executable> checks = new ArrayList<>();
		for (int i = 0; i < 3; i++) {
			Response response = responses.get(i);
			UUID id = ids.get(i);
			String name = List.of("new payload", "new title", "same content").get(i);
			checks.add(() -> {
				assertEquals("200 false", outcome(response), name + ": " + response.asString());
				assertEquals(2, response.jsonPath().getInt("version"), name);
			});
			checks.add(() -> assertFalse(storedAnswersSuggested(id), name + " stored"));
		}
		assertAll(checks);
	}

	@Test
	@DisplayName("[items/R16-S4] A refused edit keeps the flag")
	void aRefusedEditKeepsTheFlag() {
		// given a flagged gap fill with version 2
		Tree tree = english();
		UUID item = createItem(tree.teacher(), tree.part(), "gap-fill", "Bread", GAPS, 1, 2);
		setAnswersSuggested(item, true);
		TestClient teacher = loggedInAs("a@example.com");
		List<String> before = itemSnapshot();
		testClock().advance(Duration.ofHours(1));

		// when teacher A edits with a stale version, an empty payload and a bad title, the row read after each
		Response stale = teacher.patch(tree.item(item), Map.of("version", 1, "payload", map(NEW_GAPS)));
		List<String> afterStale = itemSnapshot();
		Response empty = teacher.patch(tree.item(item), Map.of("version", 2, "payload", Map.of()));
		List<String> afterEmpty = itemSnapshot();
		Response title = teacher.patch(tree.item(item),
				Map.of("version", 2, "payload", map(NEW_GAPS), "title", "!!!"));
		List<String> afterTitle = itemSnapshot();

		// then the responses are 409, 400 and 400, and the stored item is unchanged, its flag true
		assertAll(
				() -> assertPlainError(stale, 409, "VERSION_CONFLICT"),
				() -> assertValidationFailed(empty),
				() -> assertValidationFailed(title),
				() -> assertEquals(before, afterStale, "after the stale version"),
				() -> assertEquals(before, afterEmpty, "after the empty payload"),
				() -> assertEquals(before, afterTitle, "after the bad title"),
				() -> assertTrue(storedAnswersSuggested(item)));
	}

	@Test
	@DisplayName("[items/R16-S5] Foreign, unknown, malformed and mismatched ids are not found")
	void foreignUnknownMalformedAndMismatchedIdsAreNotFound() {
		// given teacher A with two courses, lessons, parts and flagged items, and teacher B with one of each
		Tree a = english();
		UUID aItem = gapFill(a, "Секрет один", GAPS, 1, true);
		UUID aCourse2 = createCourse(a.teacher(), "Maths", "ru", null);
		UUID aLesson2 = createLesson(a.teacher(), aCourse2, "Fractions", 1);
		UUID aPart2 = createPart(a.teacher(), aLesson2, "Halves", 1);
		UUID aItem2 = createItem(a.teacher(), aPart2, "gap-fill", GAPS, 1);
		setAnswersSuggested(aItem2, true);
		Tree b = tree("b@example.com", "Грамматика", "ru", null);
		UUID bItem = gapFill(b, "Секрет два", RUSSIAN_GAPS, 1, true);
		TestClient teacherA = loggedInAs("a@example.com");
		TestClient teacherB = loggedInAs("b@example.com");
		List<String> before = itemSnapshot();

		List<String> paths = new ArrayList<>();
		// B's course, lesson, part and item among own ids, then all four of B
		paths.add(clear(b.course(), a.lesson(), a.part(), aItem));
		paths.add(clear(a.course(), b.lesson(), a.part(), aItem));
		paths.add(clear(a.course(), a.lesson(), b.part(), aItem));
		paths.add(clear(a.course(), a.lesson(), a.part(), bItem));
		paths.add(clear(b.course(), b.lesson(), b.part(), bItem));
		// an unknown id and "abc" at each level
		for (Object bad : List.of(UUID.randomUUID(), "abc")) {
			paths.add(clear(bad, a.lesson(), a.part(), aItem));
			paths.add(clear(a.course(), bad, a.part(), aItem));
			paths.add(clear(a.course(), a.lesson(), bad, aItem));
			paths.add(clear(a.course(), a.lesson(), a.part(), bad));
		}
		// an own lesson, part or item under the wrong own parent
		paths.add(clear(a.course(), aLesson2, aPart2, aItem2));
		paths.add(clear(a.course(), a.lesson(), aPart2, aItem2));
		paths.add(clear(a.course(), a.lesson(), a.part(), aItem2));

		// when teacher A sends the DELETE with each, and teacher B with A's ids
		Map<String, Response> responses = new LinkedHashMap<>();
		paths.forEach(path -> responses.put("A " + responses.size() + " " + path, teacherA.delete(path)));
		for (String path : List.of(a.clear(aItem), clear(aCourse2, aLesson2, aPart2, aItem2))) {
			responses.put("B " + path, teacherB.delete(path));
		}

		// then every response is 404 NOT_FOUND with no errors and nothing of the other teacher, and no row changes
		List<Executable> checks = new ArrayList<>();
		responses.forEach((name, response) -> checks.add(() -> {
			assertEquals(404, response.statusCode(), name);
			assertEquals("NOT_FOUND", response.jsonPath().getString("code"), name);
			assertFalse(response.jsonPath().getMap("").containsKey("errors"), name);
			for (String text : List.of("Секрет", "Пекарь", "хлеб", "Грамматика", "baker", "bread")) {
				assertFalse(response.asString().contains(text), name + " " + response.asString());
			}
		}));
		checks.add(() -> assertEquals(before, itemSnapshot()));
		assertAll(checks);
	}

	@Test
	@DisplayName("[items/R16-S6] Only an active teacher clears the flag")
	void onlyAnActiveTeacherClearsTheFlag() {
		// given a flagged item of teacher A, an admin, a student, a client with no session, and teacher A
		Tree tree = english();
		UUID item = gapFill(tree, "Bread", GAPS, 1, true);
		assignedStudent(tree.teacher(), tree.course(), "Anna", "anna@example.com");
		TestClient admin = loggedInAdmin();
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");
		TestClient withoutCsrf = loggedInAs("a@example.com").withoutCsrfHeader();
		TestClient anonymous = newClient();
		anonymous.get("/api/teacher/courses");
		List<String> before = itemSnapshot();
		testClock().advance(Duration.ofHours(1));
		String path = tree.clear(item);

		// when teacher A sends it without a CSRF token, and, deactivated, each of the others sends the DELETE
		Response csrf = withoutCsrf.delete(path);
		jdbc.sql("update users set active = false where id = :id").param("id", tree.teacher()).update();
		Response byAdmin = admin.delete(path);
		Response byStudent = student.delete(path);
		Response byDeactivated = teacher.delete(path);
		Response byVisitor = anonymous.delete(path);

		// then 403, 403 CSRF_INVALID and 401, and the item is unchanged
		assertAll(
				() -> assertPlainError(byAdmin, 403, "FORBIDDEN"),
				() -> assertPlainError(byStudent, 403, "FORBIDDEN"),
				() -> assertPlainError(csrf, 403, "CSRF_INVALID"),
				() -> assertPlainError(byDeactivated, 401, "UNAUTHENTICATED"),
				() -> assertPlainError(byVisitor, 401, "UNAUTHENTICATED"),
				() -> assertEquals(before, itemSnapshot()));
	}

	@Test
	@DisplayName("[items/R16-S7] Checks run in a fixed order")
	void checksRunInAFixedOrder() {
		// given a flagged item of teacher A, a student, and a deactivated teacher
		Tree tree = english();
		gapFill(tree, "Bread", GAPS, 1, true);
		assignedStudent(tree.teacher(), tree.course(), "Anna", "anna@example.com");
		createTeacher("b@example.com", TEACHER_PASSWORD);
		TestClient student = loggedInAs("anna@example.com");
		TestClient deactivated = loggedInAs("b@example.com");
		jdbc.sql("update users set active = false where email = 'b@example.com'").update();
		TestClient teacher = loggedInAs("a@example.com");

		// when the student, the deactivated teacher and teacher A send the DELETE with malformed and unknown ids
		Response byStudent = student.delete(tree.clear("abc"));
		Response byDeactivated = deactivated.delete(tree.clear("abc"));
		Response malformed = teacher.delete(tree.clear("abc"));
		Response unknown = teacher.delete(tree.clear(UUID.randomUUID()));

		// then the responses are in turn 403, 401, 404 and 404
		assertAll(
				() -> assertPlainError(byStudent, 403, "FORBIDDEN"),
				() -> assertPlainError(byDeactivated, 401, "UNAUTHENTICATED"),
				() -> assertPlainError(malformed, 404, "NOT_FOUND"),
				() -> assertPlainError(unknown, 404, "NOT_FOUND"));
	}

	@Test
	@DisplayName("[items/R16-S8] An item of an open homework is cleared, and body and query are ignored")
	void anItemOfAnOpenHomeworkIsClearedAndBodyAndQueryAreIgnored() {
		// given a flagged gap fill in a new homework with a submitted answer, and a flagged teacher-only item
		Setup setup = englishSetup();
		UUID answered = createItem(setup.teacher(), setup.part(), "gap-fill", "Bread", GAPS, 1, 1);
		UUID hidden = createItem(setup.teacher(), setup.part(), "gap-fill", "Cakes", NEW_GAPS, 2, 1);
		setAnswersSuggested(answered, true);
		setAnswersSuggested(hidden, true);
		hideItem(hidden);
		UUID homework = homeworkOf(setup.teacher(), setup.course(), setup.student(), "new", answered);
		TestClient student = loggedInAs("anna@example.com");
		submit(student, setup.course(), setup.lesson(), answered, "bread").then().statusCode(200);
		TestClient teacher = loggedInAs("a@example.com");
		String answersSql = "select to_jsonb(a)::text from answers a order by student_id, item_id";
		List<String> answersBefore = jdbc.sql(answersSql).query(String.class).list();
		String body = "{\"answersSuggested\": true, \"version\": 9}";
		String query = "?answersSuggested=true&x=%zz";

		// when teacher A sends for each the DELETE with a body and a query
		RawResponse first = sendRawDelete(teacher,
				clear(setup.course(), setup.lesson(), setup.part(), answered) + query, body);
		RawResponse second = sendRawDelete(teacher,
				clear(setup.course(), setup.lesson(), setup.part(), hidden) + query, body);

		// then both are 200 false with version 1, teacher-only as before, homework and answers unchanged
		List<Executable> checks = new ArrayList<>();
		for (RawResponse response : List.of(first, second)) {
			checks.add(() -> assertEquals(200, response.status(), response.body()));
			checks.add(() -> assertEquals(false, answersSuggestedIn(map(response.body())), response.body()));
			checks.add(() -> assertEquals(Integer.valueOf(1), JsonPath.from(response.body()).<Integer>get("version"),
					response.body()));
		}
		checks.add(() -> assertEquals(Boolean.FALSE, JsonPath.from(first.body()).<Boolean>get("teacherOnly")));
		checks.add(() -> assertEquals(Boolean.TRUE, JsonPath.from(second.body()).<Boolean>get("teacherOnly")));
		checks.add(() -> assertFalse(storedAnswersSuggested(answered), "stored flag of the first"));
		checks.add(() -> assertFalse(storedAnswersSuggested(hidden), "stored flag of the second"));
		checks.add(() -> assertEquals(List.of(answered), homeworkItemIds(homework)));
		checks.add(() -> assertEquals(1, answersBefore.size()));
		checks.add(() -> assertEquals(answersBefore, jdbc.sql(answersSql).query(String.class).list()));
		checks.add(() -> assertTrue(isHidden(hidden), "the second stays teacher-only"));
		assertAll(checks);
	}

	@Test
	@DisplayName("[items/R16-S14] An editor opened before a clear still saves")
	void anEditorOpenedBeforeAClearStillSaves() {
		// given a flagged item whose version 1 the teacher has read
		Tree tree = english();
		UUID item = gapFill(tree, "Bread", GAPS, 1, true);
		TestClient teacher = loggedInAs("a@example.com");
		teacher.get(tree.items()).then().statusCode(200);

		// when teacher A sends the DELETE and then an edit with version 1
		Response cleared = teacher.delete(tree.clear(item));
		Response edited = teacher.patch(tree.item(item), Map.of("version", 1, "payload", map(NEW_GAPS)));

		// then both are 200 and the stored item has the new payload, version 2 and the flag false
		assertAll(
				() -> assertEquals(200, cleared.statusCode(), cleared.asString()),
				() -> assertEquals(200, edited.statusCode(), edited.asString()),
				() -> assertEquals(json(NEW_GAPS), json(readItem(item).payload())),
				() -> assertEquals(2, readItem(item).version()),
				() -> assertFalse(storedAnswersSuggested(item), "stored flag"));
	}

	@Test
	@DisplayName("[items/R16-S15] Only ids reach the log")
	void onlyIdsReachTheLog() {
		// given a flagged item with a distinctive title and text, and the log output captured
		Tree tree = english();
		UUID item = gapFill(tree, "СекретныйЗаголовок",
				"{\"segments\": [{\"type\": \"text\", \"text\": \"СекретныйТекст \"}, "
						+ "{\"type\": \"gap\", \"answers\": [\"тайна\"]}]}",
				1, true);
		TestClient teacher = loggedInAs("a@example.com");

		try (LogCapture capture = new LogCapture()) {
			// when teacher A sends the DELETE
			Response cleared = teacher.delete(tree.clear(item));

			// then the log has a line with both ids and no part of the title or payload
			String log = capture.text();
			List<Executable> checks = new ArrayList<>();
			checks.add(() -> assertEquals(200, cleared.statusCode(), cleared.asString()));
			checks.add(() -> assertTrue(log.lines()
					.anyMatch(line -> line.contains(tree.teacher().toString()) && line.contains(item.toString())),
					"a line with both ids in: " + log));
			for (String secret : List.of("СекретныйЗаголовок", "СекретныйТекст", "тайна")) {
				checks.add(() -> assertFalse(log.contains(secret), "The log holds " + secret));
			}
			assertAll(checks);
		}
	}
}
