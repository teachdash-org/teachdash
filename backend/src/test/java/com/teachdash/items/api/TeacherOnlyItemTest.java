package com.teachdash.items.api;

import static org.hamcrest.Matchers.nullValue;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasKey;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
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
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.path.json.JsonPath;
import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

import com.teachdash.homework.support.HomeworkReviewApiTest;
import com.teachdash.media.support.LogCapture;
import com.teachdash.support.TestClient;

/** items R8 and R9-S1: the teacher-only flag. A hidden item that is a precondition is set directly in the database. */
class TeacherOnlyItemTest extends HomeworkReviewApiTest {

	private static final Set<String> ITEM_PROPERTIES = Set.of("id", "type", "title", "payload", "teacherOnly", "hint",
			"maxAttempts", "answersSuggested",
			"position", "version", "createdAt", "updatedAt");

	private static String items(Object course, Object lesson, Object part) {
		return "/api/teacher/courses/" + course + "/lessons/" + lesson + "/parts/" + part + "/items";
	}

	private static String flag(Object course, Object lesson, Object part, Object item) {
		return items(course, lesson, part) + "/" + item + "/teacher-only";
	}

	/** Teacher A (a@example.com) with a course, a lesson and a part, logged in. */
	private record Tree(
			UUID teacher,
			UUID course,
			UUID lesson,
			UUID part) {

		String items() {
			return TeacherOnlyItemTest.items(course, lesson, part);
		}

		String flag(Object item) {
			return TeacherOnlyItemTest.flag(course, lesson, part, item);
		}
	}

	private Tree tree(String email, String courseTitle, String instruction, String target) {
		UUID teacher = createTeacher(email, TEACHER_PASSWORD);
		UUID course = createCourse(teacher, courseTitle, instruction, target);
		UUID lesson = createLesson(teacher, course, "Present Simple", 1);
		return new Tree(teacher, course, lesson, createPart(teacher, lesson, "Warm-up", 1));
	}

	private UUID note(Tree tree, String text, int position) {
		return createItem(tree.teacher(), tree.part(), "test-note", "{\"text\": \"" + text + "\"}", position);
	}

	private UUID theory(Tree tree, String title, String text, int position) {
		return createItem(tree.teacher(), tree.part(), "theory", title, "{\"text\": \"" + text + "\"}", position, 1);
	}

	private static void expectFlag(Response response, boolean teacherOnly) {
		response.then().statusCode(200).body("teacherOnly", equalTo(teacherOnly));
	}

	private static void expectError(Response response, int status, String code) {
		response.then().statusCode(status).body("code", equalTo(code));
	}

	@Test
	@DisplayName("[items/R8-S1] Set the flag on an English item, and set it again")
	void setTheFlagOnAnEnglishItemAndSetItAgain() {
		// given teacher A with an English course with a part holding the theory items "Teacher note" and "Rule", created at T with version 1, and the clock advanced by one hour
		Instant created = Instant.now(clock);
		Tree tree = tree("a@example.com", "English B1", "en", "en");
		UUID teacherNote = theory(tree, "Teacher note", "Ask about weekends.", 1);
		UUID rule = theory(tree, "Rule", "Use do and does.", 2);
		TestClient teacher = loggedInAs("a@example.com");
		testClock().advance(Duration.ofHours(1));

		// when teacher A sends the PUT for "Teacher note", advances the clock by one hour and sends it again, and lists the part
		Response first = teacher.put(tree.flag(teacherNote));
		testClock().advance(Duration.ofHours(1));
		Response second = teacher.put(tree.flag(teacherNote));
		Response listed = teacher.get(tree.items());

		// then both responses are 200 with exactly the item properties, hidden, the rest unchanged and updatedAt moved
		int hours = 1;
		for (Response response : List.of(first, second)) {
			expectFlag(response, true);
			response.then()
					.body("id", equalTo(teacherNote.toString()))
					.body("type", equalTo("theory"))
					.body("title", equalTo("Teacher note"))
					.body("payload", equalTo(Map.of("text", "Ask about weekends.")))
					.body("position", equalTo(1))
					.body("version", equalTo(1))
					.body("hint", nullValue()).body("maxAttempts", nullValue())
					.body("answersSuggested", equalTo(false));
			assertEquals(ITEM_PROPERTIES, response.<Map<String, Object>>path("$").keySet());
			assertEquals(created, Instant.parse(response.path("createdAt")));
			assertEquals(created.plus(Duration.ofHours(hours++)), Instant.parse(response.path("updatedAt")));
		}
		// and the list shows "Teacher note" hidden and "Rule" not hidden and untouched
		listed.then().statusCode(200)
				.body("title", equalTo(List.of("Teacher note", "Rule")))
				.body("teacherOnly", equalTo(List.of(true, false)));
		assertEquals(created, Instant.parse(listed.path("[1].updatedAt")));
		// and the updatedAt of the part, the lesson and the course is unchanged
		assertEquals(created, readPartUpdatedAt(tree.part()));
		assertEquals(created, readLessonUpdatedAt(tree.lesson()));
		assertEquals(created, readCourse(tree.course()).updatedAt());
		assertEquals(created, readItem(rule).updatedAt());
	}

	@Test
	@DisplayName("[items/R8-S2] Clear the flag on a Russian item, also on an item that never had it")
	void clearTheFlagOnARussianItem() {
		// given teacher A with a Russian course holding the hidden theory item "Заметка учителя" and the never hidden "Правило", both at T, and the clock advanced by one hour
		Tree tree = tree("a@example.com", "Литература 9 класс", "ru", null);
		UUID hidden = theory(tree, "Заметка учителя", "Спросить про выходные.", 1);
		UUID rule = theory(tree, "Правило", "Падежи: именительный.", 2);
		hideItem(hidden);
		Instant created = Instant.now(clock);
		TestClient teacher = loggedInAs("a@example.com");
		testClock().advance(Duration.ofHours(1));

		// when teacher A sends the DELETE for each, and repeats the first
		Response first = teacher.delete(tree.flag(hidden));
		Response other = teacher.delete(tree.flag(rule));
		Response again = teacher.delete(tree.flag(hidden));

		// then every response is 200, not hidden, version 1, updatedAt T plus one hour
		for (Response response : List.of(first, other, again)) {
			expectFlag(response, false);
			response.then().body("version", equalTo(1));
			assertEquals(created.plus(Duration.ofHours(1)), Instant.parse(response.path("updatedAt")));
		}
		// and the Cyrillic titles and payloads are unchanged
		first.then()
				.body("title", equalTo("Заметка учителя"))
				.body("payload", equalTo(Map.of("text", "Спросить про выходные.")));
		other.then()
				.body("title", equalTo("Правило"))
				.body("payload", equalTo(Map.of("text", "Падежи: именительный.")));
		assertFalse(isHidden(hidden));
		assertFalse(isHidden(rule));
	}

	private record RawResponse(
			int status,
			String body) {
	}

	/** Sends the request line as written, so a broken percent escape in the query reaches the server. */
	private RawResponse sendRaw(TestClient client, String requestLine) {
		String head = requestLine + "\r\nHost: localhost:" + port + "\r\nCookie: SESSION=" + client.cookie("SESSION")
				+ "; XSRF-TOKEN=" + client.cookie("XSRF-TOKEN") + "\r\nX-XSRF-TOKEN: " + client.cookie("XSRF-TOKEN")
				+ "\r\nContent-Length: 0\r\n\r\n";
		try (Socket socket = new Socket()) {
			socket.connect(new InetSocketAddress("localhost", port), 10_000);
			socket.setSoTimeout(10_000);
			OutputStream out = socket.getOutputStream();
			out.write(head.getBytes(StandardCharsets.US_ASCII));
			out.flush();
			String whole = new String(socket.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
			return new RawResponse(Integer.parseInt(whole.substring(9, 12)),
					whole.substring(whole.indexOf("\r\n\r\n") + 4));
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	@Test
	@DisplayName("[items/R8-S3] No request body is used and the query is ignored")
	void noRequestBodyIsUsedAndTheQueryIsIgnored() {
		// given an item of teacher A that is not hidden
		Tree tree = tree("a@example.com", "English B1", "en", "en");
		UUID item = note(tree, "One", 1);
		TestClient teacher = loggedInAs("a@example.com");
		String path = tree.flag(item);

		// when teacher A sends the PUT with no body, a JSON body, a broken text body and a query, then the DELETE with a body
		List<Response> puts = new ArrayList<>();
		puts.add(teacher.put(path));
		puts.add(teacher.put(path, "{\"teacherOnly\": false, \"teacherId\": \"x\"}"));
		puts.add(teacher.put(path, "text/plain", "{"));
		RawResponse queried = sendRaw(teacher, "PUT " + path + "?teacherOnly=false&teacherOnly=x&y=%zz HTTP/1.0");
		boolean hiddenAfterPuts = isHidden(item);
		Response delete = teacher.delete(path, "{\"teacherOnly\": true}");

		// then every PUT is 200 with teacherOnly true and the DELETE is 200 with teacherOnly false
		puts.forEach(response -> expectFlag(response, true));
		assertEquals(200, queried.status(), queried.body());
		assertTrue(JsonPath.from(queried.body()).getBoolean("teacherOnly"), queried.body());
		assertTrue(hiddenAfterPuts);
		expectFlag(delete, false);
		assertFalse(isHidden(item));
	}

	@Test
	@DisplayName("[items/R8-S4] Creating and editing never set or clear the flag")
	void creatingAndEditingNeverSetOrClearTheFlag() {
		// given teacher A with a part and a hidden item of the type test-note with version 1
		Tree tree = tree("a@example.com", "English B1", "en", "en");
		UUID hidden = note(tree, "Старый текст", 1);
		hideItem(hidden);
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A adds with teacherOnly true, edits the hidden item with teacherOnly false, and adds with a payload property teacherOnly
		Response added = teacher.post(tree.items(),
				Map.of("type", "test-note", "payload", Map.of("text", "New"), "teacherOnly", true));
		Response edited = teacher.patch(tree.items() + "/" + hidden,
				Map.of("version", 1, "payload", Map.of("text", "Новый текст"), "teacherOnly", false));
		Response refused = teacher.post(tree.items(),
				Map.of("type", "test-note", "payload", Map.of("text", "X", "teacherOnly", true)));

		// then the add is 201 and not hidden
		added.then().statusCode(201).body("teacherOnly", equalTo(false));
		assertFalse(isHidden(UUID.fromString(added.path("id"))));
		// and the edit is 200, still hidden, version 2, with the new text
		expectFlag(edited, true);
		edited.then().body("version", equalTo(2)).body("payload.text", equalTo("Новый текст"));
		assertTrue(isHidden(hidden));
		// and the third is 400 VALIDATION_FAILED as for any unknown payload property and stores nothing
		expectError(refused, 400, "VALIDATION_FAILED");
		refused.then().body("errors",
				equalTo(List.of(Map.of("field", "payload", "code", "UNKNOWN_FIELD"))));
		assertEquals(2, countItems(tree.part()));
	}

	@Test
	@DisplayName("[items/R8-S5] Every move keeps the flag")
	void everyMoveKeepsTheFlag() {
		// given a hidden item of teacher A in a part, another own part in the same lesson and one in a lesson of a second course
		Tree tree = tree("a@example.com", "English B1", "en", "en");
		UUID hidden = note(tree, "Hidden", 1);
		note(tree, "Other", 2);
		hideItem(hidden);
		UUID secondPart = createPart(tree.teacher(), tree.lesson(), "Reading", 2);
		UUID otherCourse = createCourse(tree.teacher(), "English B2", "en", "en");
		UUID otherLesson = createLesson(tree.teacher(), otherCourse, "Past Simple", 1);
		UUID otherPart = createPart(tree.teacher(), otherLesson, "Writing", 1);
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A moves it to another position, to the other part and then to the lesson of the other course
		Response moved = teacher.patch(tree.items() + "/" + hidden + "/position", Map.of("position", 2));
		Response toPart = teacher.post(tree.items() + "/" + hidden + "/move", Map.of("targetCourseId",
				tree.course().toString(), "targetLessonId", tree.lesson().toString(), "targetPartId",
				secondPart.toString()));
		Response toCourse = teacher.post(items(tree.course(), tree.lesson(), secondPart) + "/" + hidden + "/move",
				Map.of("targetCourseId", otherCourse.toString(), "targetLessonId", otherLesson.toString(),
						"targetPartId", otherPart.toString()));

		// then each response is 200 with teacherOnly true
		for (Response response : List.of(moved, toPart, toCourse)) {
			expectFlag(response, true);
		}
		// and listing the last part shows it hidden
		teacher.get(items(otherCourse, otherLesson, otherPart))
				.then()
				.statusCode(200)
				.body("id", equalTo(List.of(hidden.toString())))
				.body("teacherOnly", equalTo(List.of(true)));
	}

	@Test
	@DisplayName("[items/R8-S6] A foreign, unknown, malformed or mismatched id is not found at every level")
	void foreignUnknownMalformedOrMismatchedIdsAreNotFound() {
		// given teacher A with two courses, lessons, parts and items, and teacher B with a course, lesson, part and item
		Tree a = tree("a@example.com", "English B1", "en", "en");
		UUID aItem = theory(a, "Секрет один", "Text", 1);
		UUID aCourse2 = createCourse(a.teacher(), "Maths", "ru", null);
		UUID aLesson2 = createLesson(a.teacher(), aCourse2, "Fractions", 1);
		UUID aPart2 = createPart(a.teacher(), aLesson2, "Halves", 1);
		UUID aItem2 = createItem(a.teacher(), aPart2, "test-note", "{\"text\": \"Half\"}", 1);
		hideItem(aItem2);
		Tree b = tree("b@example.com", "Грамматика", "ru", null);
		UUID bItem = theory(b, "Падежи", "Разминка", 1);
		UUID bHidden = theory(b, "Секрет два", "Разминка", 2);
		hideItem(bHidden);
		TestClient teacherA = loggedInAs("a@example.com");
		TestClient teacherB = loggedInAs("b@example.com");
		List<String> before = itemSnapshot();

		List<String> paths = new ArrayList<>();
		// B's course, lesson, part and item among own ids, then all four of B
		paths.add(flag(b.course(), a.lesson(), a.part(), aItem));
		paths.add(flag(a.course(), b.lesson(), a.part(), aItem));
		paths.add(flag(a.course(), a.lesson(), b.part(), aItem));
		paths.add(flag(a.course(), a.lesson(), a.part(), bItem));
		paths.add(flag(a.course(), a.lesson(), a.part(), bHidden));
		paths.add(flag(b.course(), b.lesson(), b.part(), bItem));
		paths.add(flag(b.course(), b.lesson(), b.part(), bHidden));
		// an unknown id and "abc" at each level
		for (Object bad : List.of(UUID.randomUUID(), "abc")) {
			paths.add(flag(bad, a.lesson(), a.part(), aItem));
			paths.add(flag(a.course(), bad, a.part(), aItem));
			paths.add(flag(a.course(), a.lesson(), bad, aItem));
			paths.add(flag(a.course(), a.lesson(), a.part(), bad));
		}
		// an own lesson, part or item under the wrong own parent
		paths.add(flag(a.course(), aLesson2, aPart2, aItem2));
		paths.add(flag(a.course(), a.lesson(), aPart2, aItem2));
		paths.add(flag(a.course(), a.lesson(), a.part(), aItem2));
		List<String> foreign = List.of(flag(a.course(), a.lesson(), a.part(), aItem),
				flag(aCourse2, aLesson2, aPart2, aItem2));

		// when teacher A sends PUT and DELETE with each, and teacher B sends both with A's ids
		List<Response> responses = new ArrayList<>();
		for (String path : paths) {
			responses.add(teacherA.put(path));
			responses.add(teacherA.delete(path));
		}
		for (String path : foreign) {
			responses.add(teacherB.put(path));
			responses.add(teacherB.delete(path));
		}

		// then every response is 404 NOT_FOUND with no errors property and no title of the other teacher
		responses.forEach(response -> {
			response.then().statusCode(404).body("code", equalTo("NOT_FOUND")).body("$", not(hasKey("errors")));
			for (String title : List.of("Секрет", "Падежи", "Грамматика", "Разминка")) {
				assertFalse(response.asString().contains(title), response.asString());
			}
		});
		// and no item row changes
		assertEquals(before, itemSnapshot());
	}

	@Test
	@DisplayName("[items/R8-S7] An id with encoded control characters or surrogates changes nothing")
	void idsWithEncodedControlCharactersChangeNothing() {
		// given an item of teacher A
		Tree tree = tree("a@example.com", "English B1", "en", "en");
		UUID item = note(tree, "One", 1);
		TestClient teacher = loggedInAs("a@example.com");
		List<String> before = itemSnapshot();
		testClock().advance(Duration.ofHours(1));

		// when teacher A sends the PUT with each bad id at each path level in turn
		List<Response> notFound = new ArrayList<>();
		List<Response> refused = new ArrayList<>();
		for (int level = 0; level < 4; level++) {
			for (String bad : List.of("%20", "%01", "%EF%BF%BF", "%00", "%0A", "%ED%A0%80")) {
				Object[] ids = { tree.course(), tree.lesson(), tree.part(), item };
				ids[level] = bad;
				Response response = teacher.putWithoutUrlEncoding(flag(ids[0], ids[1], ids[2], ids[3]));
				(List.of("%20", "%01", "%EF%BF%BF").contains(bad) ? notFound : refused).add(response);
			}
		}

		// then the first three are 404 NOT_FOUND
		notFound.forEach(response -> expectError(response, 404, "NOT_FOUND"));
		// and the last three are 400 or 404, never a 5xx
		refused.forEach(response -> assertTrue(response.statusCode() == 400 || response.statusCode() == 404,
				response.statusCode() + " " + response.asString()));
		// and the item is unchanged
		assertEquals(before, itemSnapshot());
	}

	@Test
	@DisplayName("[items/R8-S8] Only an active teacher sets or clears the flag")
	void onlyAnActiveTeacherSetsOrClearsTheFlag() {
		// given an item of teacher A, an admin, a student of teacher A, a client with a CSRF cookie and no session, and teacher A
		Tree tree = tree("a@example.com", "English B1", "en", "en");
		UUID item = note(tree, "One", 1);
		assignedStudent(tree.teacher(), tree.course(), "Anna", "anna@example.com");
		TestClient admin = loggedInAdmin();
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");
		TestClient withoutCsrf = loggedInAs("a@example.com").withoutCsrfHeader();
		TestClient anonymous = newClient();
		anonymous.get("/api/teacher/courses");
		List<String> before = itemSnapshot();
		testClock().advance(Duration.ofHours(1));
		String path = tree.flag(item);

		// when teacher A sends both without a CSRF token, and then, deactivated, each of the others sends the PUT and the DELETE
		List<Response> csrf = List.of(withoutCsrf.put(path), withoutCsrf.delete(path));
		jdbc.sql("update users set active = false where id = :id").param("id", tree.teacher()).update();
		List<Response> forbidden = List.of(admin.put(path), admin.delete(path), student.put(path),
				student.delete(path));
		List<Response> unauthenticated = List.of(teacher.put(path), teacher.delete(path), anonymous.put(path),
				anonymous.delete(path));

		// then the admin and the student get 403 FORBIDDEN, the calls without a token 403 CSRF_INVALID, the rest 401
		forbidden.forEach(response -> expectError(response, 403, "FORBIDDEN"));
		csrf.forEach(response -> expectError(response, 403, "CSRF_INVALID"));
		unauthenticated.forEach(response -> expectError(response, 401, "UNAUTHENTICATED"));
		// and the item is unchanged
		assertEquals(before, itemSnapshot());
	}

	@Test
	@DisplayName("[items/R8-S9] Checks run in a fixed order")
	void checksRunInAFixedOrder() {
		// given an item of teacher A in a homework with the status new, a student, and a deactivated teacher
		Setup setup = englishSetup();
		UUID item = item(setup, "One");
		homeworkOf(setup.teacher(), setup.course(), setup.student(), "new", item);
		createTeacher("b@example.com", TEACHER_PASSWORD);
		TestClient student = loggedInAs("anna@example.com");
		TestClient deactivated = loggedInAs("b@example.com");
		jdbc.sql("update users set active = false where email = 'b@example.com'").update();
		TestClient teacher = loggedInAs("a@example.com");
		String malformed = flag("abc", "abc", "abc", "abc");

		// when the PUT is sent by the student, the deactivated teacher, and teacher A with a malformed, an unknown and the real ids
		Response byStudent = student.put(malformed);
		Response byDeactivated = deactivated.put(malformed);
		Response withMalformed = teacher.put(malformed);
		Response withUnknown = teacher.put(flag(setup.course(), setup.lesson(), setup.part(), UUID.randomUUID()));
		Response real = teacher.put(flag(setup.course(), setup.lesson(), setup.part(), item));

		// then the responses are in turn 403, 401, 404, 404 and 409 ITEM_IN_HOMEWORK
		assertAll(
				() -> expectError(byStudent, 403, "FORBIDDEN"),
				() -> expectError(byDeactivated, 401, "UNAUTHENTICATED"),
				() -> expectError(withMalformed, 404, "NOT_FOUND"),
				() -> expectError(withUnknown, 404, "NOT_FOUND"),
				() -> expectError(real, 409, "ITEM_IN_HOMEWORK"));
		assertFalse(isHidden(item));
	}

	@Test
	@DisplayName("[items/R8-S10] An item of a homework not yet completed cannot be hidden")
	void anItemOfAHomeworkNotYetCompletedCannotBeHidden() {
		// given teacher A with "Анна Иванова" and "Boris" and four answerable items of a Russian lesson in a new, on review, returned (Boris) and completed homework
		Setup setup = setup("Литература 9 класс", "ru", null, "Анна Иванова", "anna@example.com");
		UUID boris = assignedStudent(setup.teacher(), setup.course(), "Boris", "boris@example.com");
		createAccess(setup.course(), boris, setup.lesson());
		UUID inNew = item(setup, "Первый");
		UUID inReview = item(setup, "Второй");
		UUID inReturned = item(setup, "Третий");
		UUID inCompleted = item(setup, "Четвёртый");
		homeworkOf(setup.teacher(), setup.course(), setup.student(), "new", inNew);
		homeworkOf(setup.teacher(), setup.course(), setup.student(), "on review", inReview);
		homeworkOf(setup.teacher(), setup.course(), boris, "returned", inReturned);
		homeworkOf(setup.teacher(), setup.course(), setup.student(), "completed", inCompleted);
		TestClient teacher = loggedInAs("a@example.com");
		List<String> itemsBefore = itemSnapshot();
		Rows homeworkBefore = rows();
		testClock().advance(Duration.ofHours(1));

		// when teacher A sends the PUT for each, and then the DELETE for the first
		List<Response> refused = new ArrayList<>();
		for (UUID item : List.of(inNew, inReview, inReturned)) {
			refused.add(teacher.put(flag(setup.course(), setup.lesson(), setup.part(), item)));
		}
		List<String> itemsAfterRefused = itemSnapshot();
		Rows homeworkAfterRefused = rows();
		Response completed = teacher.put(flag(setup.course(), setup.lesson(), setup.part(), inCompleted));
		Response cleared = teacher.delete(flag(setup.course(), setup.lesson(), setup.part(), inNew));

		// then the first three are 409 ITEM_IN_HOMEWORK with no errors and change neither the items nor the homework
		refused.forEach(response -> {
			expectError(response, 409, "ITEM_IN_HOMEWORK");
			response.then().body("$", not(hasKey("errors")));
		});
		assertEquals(itemsBefore, itemsAfterRefused);
		assertEquals(homeworkBefore, homeworkAfterRefused);
		// and the fourth is 200 hidden, and the DELETE is 200
		expectFlag(completed, true);
		assertTrue(isHidden(inCompleted));
		expectFlag(cleared, false);
	}

	@Test
	@DisplayName("[items/R8-S14] Only ids reach the log")
	void onlyIdsReachTheLog() {
		// given a hidden candidate item with a distinctive title and text, and another one in a new homework
		Setup setup = englishSetup();
		UUID candidate = createItem(setup.teacher(), setup.part(), "theory", "СекретныйЗаголовок",
				"{\"text\": \"СекретныйТекст\"}", 1, 1);
		UUID inHomework = createItem(setup.teacher(), setup.part(), "gap-fill", "ЗакрытоеНазвание",
				"{\"segments\": [{\"type\": \"text\", \"text\": \"ЗакрытыйТекст \"}, {\"type\": \"gap\", \"accepted\": [\"тайна\"]}]}",
				2, 1);
		homeworkOf(setup.teacher(), setup.course(), setup.student(), "new", inHomework);
		TestClient teacher = loggedInAs("a@example.com");

		try (LogCapture capture = new LogCapture()) {
			// when teacher A sets the flag, clears it, and is refused for the other item
			Response set = teacher.put(flag(setup.course(), setup.lesson(), setup.part(), candidate));
			Response cleared = teacher.delete(flag(setup.course(), setup.lesson(), setup.part(), candidate));
			Response refused = teacher.put(flag(setup.course(), setup.lesson(), setup.part(), inHomework));

			// then the calls are answered
			expectFlag(set, true);
			expectFlag(cleared, false);
			expectError(refused, 409, "ITEM_IN_HOMEWORK");
			// and the log holds no title or payload text
			String log = capture.text();
			for (String secret : List.of("СекретныйЗаголовок", "СекретныйТекст", "ЗакрытоеНазвание",
					"ЗакрытыйТекст", "тайна")) {
				assertFalse(log.contains(secret), "The log holds " + secret);
			}
		}
	}

	@Test
	@DisplayName("[items/R9-S1] Clearing the flag brings back everything kept")
	void clearingTheFlagBringsBackEverythingKept() {
		// given a Russian course for an English speaker with an open lesson, an answered free-text item with a comment and a verdict, a completed homework holding it and a vocabulary entry added from it
		UUID teacherId = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacherId, "Русский язык для начинающих", "en", "ru");
		UUID student = createUser("STUDENT", "Anna Smith", "anna@example.com", "student-pass-1", true, "en");
		assignStudent(teacherId, student);
		assignCourse(course, student);
		UUID lesson = createLesson(teacherId, course, "Greetings", 1);
		createAccess(course, student, lesson);
		UUID part = createPart(teacherId, lesson, "Hello", 1);
		UUID item = createItem(teacherId, part, "free-text", "Мой день",
				"{\"prompt\": \"Опишите свой день.\", \"minLength\": 1, \"maxLength\": 200}", 1, 1);
		createItem(teacherId, part, "theory", "Rule", "{\"text\": \"Visible rule.\"}", 2, 1);
		createAnswer(student, item, "unchecked", "\"Я читаю.\"");
		setVerdict(student, item, "correct", Instant.now(clock));
		setComment(student, item, "Отлично", Instant.now(clock));
		UUID homework = homeworkOf(teacherId, course, student, "completed", item);
		jdbc.sql("""
				insert into vocabulary_entries (id, student_id, teacher_id, course_id, lesson_id, item_id, text,
				    translation, source_language, translation_language, added_by, created_at, updated_at)
				values (:id, :student, :teacher, :course, :lesson, :item, 'читать', 'to read', 'ru', 'en', 'STUDENT',
				    now(), now())
				""")
				.param("id", UUID.randomUUID())
				.param("student", student)
				.param("teacher", teacherId)
				.param("course", course)
				.param("lesson", lesson)
				.param("item", item)
				.update();
		TestClient teacher = loggedInAs("a@example.com");
		TestClient anna = loggedInAs("anna@example.com");
		List<String> reads = List.of(
				"/api/student/courses/" + course + "/lessons/" + lesson,
				"/api/student/courses/" + course + "/lessons/" + lesson + "/answers",
				"/api/student/courses/" + course + "/progress",
				"/api/student/homework/" + homework,
				"/api/student/vocabulary");
		List<JsonNode> before = readAll(anna, reads);
		for (int read : new int[] { 0, 1, 3, 4 }) {
			assertTrue(before.get(read).toString().contains(item.toString()), reads.get(read) + " " + before.get(read));
		}
		assertTrue(before.get(1).toString().contains("Я читаю."), before.get(1).toString());
		assertTrue(before.get(1).toString().contains("Отлично"), before.get(1).toString());
		String path = flag(course, lesson, part, item);

		// when teacher A hides the item, then clears the flag, and the student reads after each step
		Response hide = teacher.put(path);
		List<JsonNode> hidden = readAll(anna, reads);
		Response show = teacher.delete(path);
		List<JsonNode> after = readAll(anna, reads);

		// then while hidden the item, its answer and its itemId are absent from all five reads
		expectFlag(hide, true);
		for (int i = 0; i < reads.size(); i++) {
			assertFalse(hidden.get(i).toString().contains(item.toString()), reads.get(i) + " " + hidden.get(i));
		}
		assertFalse(hidden.get(1).toString().contains("Я читаю."), hidden.get(1).toString());
		assertFalse(hidden.get(2).equals(before.get(2)), "progress still counts the item: " + hidden.get(2));
		assertTrue(hidden.get(4).toString().contains("\"itemId\":null"), hidden.get(4).toString());
		// and after clearing all five equal what they were before
		expectFlag(show, false);
		for (int i = 0; i < reads.size(); i++) {
			assertEquals(before.get(i), after.get(i), reads.get(i));
		}
		assertTrue(after.get(1).toString().contains("Отлично"), after.get(1).toString());
	}

	private static List<JsonNode> readAll(TestClient client, List<String> paths) {
		List<JsonNode> bodies = new ArrayList<>();
		for (String path : paths) {
			Response response = client.get(path);
			response.then().statusCode(200);
			bodies.add(tree(response));
		}
		return bodies;
	}
}
