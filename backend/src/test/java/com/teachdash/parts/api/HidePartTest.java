package com.teachdash.parts.api;

import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasKey;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;

import com.teachdash.live.support.LiveEventApiTest;
import com.teachdash.live.support.SseStream;
import com.teachdash.media.support.LogCapture;
import com.teachdash.support.TestClient;

/** parts R6. A hidden part that is a precondition is set directly in the database. */
class HidePartTest extends LiveEventApiTest {

	private static final Set<String> PART_PROPERTIES = Set.of("id", "title", "position", "hidden", "createdAt",
			"updatedAt");

	private static String part(Object course, Object lesson, Object part) {
		return "/api/teacher/courses/" + course + "/lessons/" + lesson + "/parts/" + part;
	}

	private static String hidden(Object course, Object lesson, Object part) {
		return part(course, lesson, part) + "/hidden";
	}

	private UUID theory(UUID teacher, UUID part, String text, int position) {
		return createItem(teacher, part, "theory", "{\"text\": \"" + text + "\"}", position);
	}

	private void homework(UUID teacher, UUID course, UUID student, String status, UUID item) {
		UUID id = UUID.randomUUID();
		jdbc.sql("""
				insert into homework (id, teacher_id, course_id, student_id, status, created_at, updated_at)
				values (:id, :teacher, :course, :student, :status, :now, :now)
				""")
				.param("id", id)
				.param("teacher", teacher)
				.param("course", course)
				.param("student", student)
				.param("status", status)
				.param("now", Timestamp.from(Instant.now(clock)))
				.update();
		jdbc.sql("insert into homework_items (homework_id, item_id, position, state) values (:id, :item, 1, 'todo')")
				.param("id", id)
				.param("item", item)
				.update();
	}

	/** Every homework, homework item and live session row, for comparing before and after. */
	private List<String> homeworkAndSessionSnapshot() {
		return jdbc.sql("""
				select concat_ws('|', 'homework', id, status, updated_at) as line from homework
				union all
				select concat_ws('|', 'item', homework_id, item_id, position, state) from homework_items
				union all
				select concat_ws('|', 'session', id, follow_part_id, focus_item_id, state_updated_at, ended_at)
				from live_sessions
				order by line
				""")
				.query(String.class)
				.list();
	}

	private static void assertError(Response response, int status, String code) {
		response.then().statusCode(status).body("code", equalTo(code));
	}

	private static void assertPart(Response response, boolean hidden) {
		response.then().statusCode(200).body("hidden", equalTo(hidden));
		assertEquals(PART_PROPERTIES, response.<Map<String, Object>>path("$").keySet());
	}

	@Test
	@DisplayName("[parts/R6-S1] Hide an English part, and hide it again")
	void hideAnEnglishPartAndHideItAgain() {
		// given teacher A with an English lesson with "Warm-up" and "Reading" (a plain and a teacher-only item), created at T, and the clock advanced by one hour
		Instant created = Instant.now(clock);
		Teaching teaching = teaching(teacher("Teacher A", "a@example.com"), "English B1", "Present Simple");
		UUID warmUp = createPart(teaching.teacher(), teaching.lesson(), "Warm-up", 1);
		UUID reading = createPart(teaching.teacher(), teaching.lesson(), "Reading", 2);
		theory(teaching.teacher(), reading, "Text", 1);
		hideItem(theory(teaching.teacher(), reading, "Note", 2));
		TestClient teacher = loggedInAs("a@example.com");
		List<String> itemsBefore = itemSnapshot();
		testClock().advance(Duration.ofHours(1));

		// when teacher A sends the PUT for "Reading", advances the clock by one hour and sends it again
		Response first = teacher.put(hidden(teaching.course(), teaching.lesson(), reading));
		testClock().advance(Duration.ofHours(1));
		Response second = teacher.put(hidden(teaching.course(), teaching.lesson(), reading));

		// then both are 200 with exactly the part properties, hidden, unchanged but updatedAt
		int hours = 1;
		for (Response response : List.of(first, second)) {
			assertPart(response, true);
			response.then()
					.body("id", equalTo(reading.toString()))
					.body("title", equalTo("Reading"))
					.body("position", equalTo(2));
			assertEquals(created, Instant.parse(response.path("createdAt")));
			assertEquals(created.plus(Duration.ofHours(hours++)), Instant.parse(response.path("updatedAt")));
		}
		assertTrue(isPartHidden(reading));
		// and the items, "Warm-up", the lesson and the course are unchanged
		assertEquals(itemsBefore, itemSnapshot());
		assertFalse(isPartHidden(warmUp));
		assertEquals(created, readPartUpdatedAt(warmUp));
		assertEquals(created, readLessonUpdatedAt(teaching.lesson()));
		assertEquals(created, readCourse(teaching.course()).updatedAt());
	}

	@Test
	@DisplayName("[parts/R6-S2] Show a Russian part, also one that was never hidden")
	void showARussianPartAlsoOneThatWasNeverHidden() {
		// given a Russian lesson with the hidden part "Разминка" (a teacher-only and a plain item) and the visible "Итоги", created at T, and the clock advanced by one hour
		Instant created = Instant.now(clock);
		UUID teacherA = teacher("Teacher A", "a@example.com");
		UUID course = createCourse(teacherA, "Литература 9 класс", "ru", null);
		UUID lesson = createLesson(teacherA, course, "Падежи", 1);
		UUID warmUp = createPart(teacherA, lesson, "Разминка", 1);
		UUID summary = createPart(teacherA, lesson, "Итоги", 2);
		UUID note = theory(teacherA, warmUp, "Заметка", 1);
		hideItem(note);
		theory(teacherA, warmUp, "Правило", 2);
		hidePart(warmUp);
		TestClient teacher = loggedInAs("a@example.com");
		testClock().advance(Duration.ofHours(1));

		// when teacher A sends the DELETE for each, and repeats the first
		Response first = teacher.delete(hidden(course, lesson, warmUp));
		Response other = teacher.delete(hidden(course, lesson, summary));
		Response again = teacher.delete(hidden(course, lesson, warmUp));

		// then every response is 200, not hidden, updatedAt T plus one hour, titles and the item flag unchanged
		for (Response response : List.of(first, other, again)) {
			assertPart(response, false);
			assertEquals(created.plus(Duration.ofHours(1)), Instant.parse(response.path("updatedAt")));
		}
		first.then().body("title", equalTo("Разминка"));
		other.then().body("title", equalTo("Итоги"));
		assertFalse(isPartHidden(warmUp));
		assertFalse(isPartHidden(summary));
		assertTrue(isHidden(note));
	}

	@Test
	@DisplayName("[parts/R6-S3] No request body is used and the query is ignored")
	void noRequestBodyIsUsedAndTheQueryIsIgnored() {
		// given a part of teacher A that is not hidden
		Teaching teaching = teaching(teacher("Teacher A", "a@example.com"), "English B1", "Present Simple");
		UUID part = createPart(teaching.teacher(), teaching.lesson(), "Reading", 1);
		TestClient teacher = loggedInAs("a@example.com");
		String path = hidden(teaching.course(), teaching.lesson(), part);

		// when teacher A sends the PUT in four ways and then the DELETE with a body
		List<Response> puts = List.of(
				teacher.put(path),
				teacher.put(path, (Object) "{\"hidden\": false}"),
				teacher.put(path, "text/plain", "{"),
				teacher.put(path + "?hidden=false"));
		boolean storedAfterPuts = isPartHidden(part);
		Response delete = teacher.delete(path, "{\"hidden\": true}");

		// then every PUT is 200 with hidden true and the DELETE is 200 with hidden false
		assertAll(puts.stream().map(response -> () -> assertPart(response, true)));
		assertTrue(storedAfterPuts);
		assertPart(delete, false);
		assertFalse(isPartHidden(part));
	}

	@Test
	@DisplayName("[parts/R6-S4] A foreign, unknown, malformed or mismatched id is not found at every level")
	void aForeignUnknownMalformedOrMismatchedIdIsNotFound() {
		// given teacher A with two courses, lessons and parts, and teacher B with "Грамматика", a lesson and a visible and a hidden part
		Teaching a1 = teaching(teacher("Teacher A", "a@example.com"), "English B1", "Present Simple");
		UUID partA1 = createPart(a1.teacher(), a1.lesson(), "Warm-up", 1);
		UUID courseA2 = createCourse(a1.teacher(), "Maths", "en", "en");
		UUID lessonA2 = createLesson(a1.teacher(), courseA2, "Fractions", 1);
		UUID partA2 = createPart(a1.teacher(), lessonA2, "Halves", 1);
		hidePart(partA2);
		Teaching b = teaching(teacher("Teacher B", "b@example.com"), "Грамматика", "Падежи");
		UUID visibleB = createPart(b.teacher(), b.lesson(), "Разминка", 1);
		UUID hiddenB = createPart(b.teacher(), b.lesson(), "Итоги", 2);
		hidePart(hiddenB);
		UUID anna = openStudent(b, "Anna", "anna@example.com");
		UUID session = activeSession(b, anna);
		storeState(session, visibleB, null, Instant.now(clock));
		homework(b.teacher(), b.course(), anna, "new", theory(b.teacher(), visibleB, "Правило", 1));
		TestClient teacher = loggedInAs("a@example.com");
		TestClient other = loggedInAs("b@example.com");
		List<String> parts = partSnapshot();
		List<String> rows = homeworkAndSessionSnapshot();
		testClock().advance(Duration.ofHours(1));

		Object unknown = UUID.randomUUID();
		List<String> byA = new ArrayList<>(List.of(
				hidden(b.course(), a1.lesson(), partA1),
				hidden(a1.course(), b.lesson(), partA1),
				hidden(a1.course(), a1.lesson(), visibleB),
				hidden(a1.course(), a1.lesson(), hiddenB),
				hidden(b.course(), b.lesson(), visibleB),
				hidden(b.course(), b.lesson(), hiddenB),
				hidden(unknown, a1.lesson(), partA1),
				hidden(a1.course(), unknown, partA1),
				hidden(a1.course(), a1.lesson(), unknown),
				hidden("abc", a1.lesson(), partA1),
				hidden(a1.course(), "abc", partA1),
				hidden(a1.course(), a1.lesson(), "abc"),
				hidden(a1.course(), lessonA2, partA2),
				hidden(a1.course(), a1.lesson(), partA2)));
		List<String> byB = List.of(
				hidden(a1.course(), a1.lesson(), partA1),
				hidden(courseA2, lessonA2, partA2),
				hidden(b.course(), b.lesson(), partA1),
				hidden(b.course(), b.lesson(), partA2));

		// when teacher A and teacher B send PUT and DELETE with each of them
		List<Response> ofA = byA.stream()
				.flatMap(path -> Stream.of(teacher.put(path), teacher.delete(path)))
				.toList();
		List<Response> ofB = byB.stream()
				.flatMap(path -> Stream.of(other.put(path), other.delete(path)))
				.toList();

		// then every response is 404 NOT_FOUND with no errors and no title of the other teacher, and no row changes
		assertAll(Stream.concat(
				ofA.stream().map(response -> () -> assertNotFoundWithout(response,
						"Грамматика", "Падежи", "Разминка", "Итоги")),
				ofB.stream().map(response -> () -> assertNotFoundWithout(response,
						"English B1", "Present Simple", "Warm-up", "Halves", "Fractions"))));
		assertEquals(parts, partSnapshot());
		assertEquals(rows, homeworkAndSessionSnapshot());
	}

	private static void assertNotFoundWithout(Response response, String... titles) {
		assertError(response, 404, "NOT_FOUND");
		response.then().body("$", not(hasKey("errors")));
		for (String title : titles) {
			assertFalse(response.asString().contains(title), response.asString());
		}
	}

	@Test
	@DisplayName("[parts/R6-S5] Only an active teacher hides or shows a part")
	void onlyAnActiveTeacherHidesOrShowsAPart() {
		// given a visible and a hidden part of teacher A, an admin, a student, a visitor and teacher A2 who is then deactivated
		Teaching teaching = teaching(teacher("Teacher A", "a@example.com"), "English B1", "Present Simple");
		UUID visible = createPart(teaching.teacher(), teaching.lesson(), "Warm-up", 1);
		UUID concealed = createPart(teaching.teacher(), teaching.lesson(), "Reading", 2);
		hidePart(concealed);
		openStudent(teaching, "Anna", "anna@example.com");
		teacher("Teacher A2", "a2@example.com");
		TestClient admin = loggedInAdmin();
		TestClient student = loggedInAs("anna@example.com");
		TestClient deactivated = loggedInAs("a2@example.com");
		jdbc.sql("update users set active = false where email = 'a2@example.com'").update();
		TestClient visitor = newClient();
		TestClient teacher = loggedInAs("a@example.com");
		TestClient withoutToken = loggedInAs("a@example.com").withoutCsrfHeader();
		String hide = hidden(teaching.course(), teaching.lesson(), visible);
		String show = hidden(teaching.course(), teaching.lesson(), concealed);
		List<String> before = partSnapshot();

		// when each of them sends the PUT and the DELETE, teacher A without a token, and then with it
		List<Response> forbidden = List.of(admin.put(hide), admin.delete(show), student.put(hide),
				student.delete(show));
		List<Response> csrf = List.of(withoutToken.put(hide), withoutToken.delete(show));
		List<Response> unauthenticated = List.of(deactivated.put(hide), deactivated.delete(show), visitor.put(hide),
				visitor.delete(show));
		List<String> afterRefused = partSnapshot();
		Response hid = teacher.put(hide);
		Response shown = teacher.delete(show);

		// then 403, 403 CSRF_INVALID and 401, the parts unchanged, and the two last calls are 200
		assertAll(
				() -> forbidden.forEach(response -> assertError(response, 403, "FORBIDDEN")),
				() -> csrf.forEach(response -> assertError(response, 403, "CSRF_INVALID")),
				() -> unauthenticated.forEach(response -> assertError(response, 401, "UNAUTHENTICATED")),
				() -> assertEquals(before, afterRefused),
				() -> assertPart(hid, true),
				() -> assertPart(shown, false));
		assertTrue(isPartHidden(visible));
		assertFalse(isPartHidden(concealed));
	}

	@Test
	@DisplayName("[parts/R6-S6] Checks run in a fixed order")
	void checksRunInAFixedOrder() {
		// given a part of teacher A with an item in a new homework, a student, and a deactivated teacher
		Teaching teaching = teaching(teacher("Teacher A", "a@example.com"), "English B1", "Present Simple");
		UUID part = createPart(teaching.teacher(), teaching.lesson(), "Reading", 1);
		UUID anna = openStudent(teaching, "Anna", "anna@example.com");
		homework(teaching.teacher(), teaching.course(), anna, "new", theory(teaching.teacher(), part, "Text", 1));
		teacher("Teacher B", "b@example.com");
		TestClient student = loggedInAs("anna@example.com");
		TestClient deactivated = loggedInAs("b@example.com");
		jdbc.sql("update users set active = false where email = 'b@example.com'").update();
		TestClient teacher = loggedInAs("a@example.com");
		String malformed = hidden("abc", "abc", "abc");

		// when the PUT is sent by the student, the deactivated teacher, and teacher A with a malformed, an unknown and the real ids
		Response byStudent = student.put(malformed);
		Response byDeactivated = deactivated.put(malformed);
		Response withMalformed = teacher.put(malformed);
		Response withUnknown = teacher.put(hidden(teaching.course(), teaching.lesson(), UUID.randomUUID()));
		Response real = teacher.put(hidden(teaching.course(), teaching.lesson(), part));

		// then the responses are in turn 403, 401, 404, 404 and 409 ITEM_IN_HOMEWORK
		assertAll(
				() -> assertError(byStudent, 403, "FORBIDDEN"),
				() -> assertError(byDeactivated, 401, "UNAUTHENTICATED"),
				() -> assertError(withMalformed, 404, "NOT_FOUND"),
				() -> assertError(withUnknown, 404, "NOT_FOUND"),
				() -> assertError(real, 409, "ITEM_IN_HOMEWORK"));
		assertFalse(isPartHidden(part));
	}

	@Test
	@DisplayName("[parts/R6-S7] A part with an item of a homework not yet completed cannot be hidden")
	void aPartWithAnItemOfAHomeworkNotYetCompletedCannotBeHidden() {
		// given "Анна Иванова" and "Boris" and four parts of a Russian lesson with an item of a new, on review, returned (Boris) and completed homework, the first part followed by a session
		UUID teacherA = teacher("Teacher A", "a@example.com");
		UUID course = createCourse(teacherA, "Литература 9 класс", "ru", null);
		UUID lesson = createLesson(teacherA, course, "Падежи", 1);
		UUID anna = openStudent(teacherA, course, lesson, "Анна Иванова", "anna@example.com");
		UUID boris = openStudent(teacherA, course, lesson, "Boris", "boris@example.com");
		List<UUID> parts = new ArrayList<>();
		List<UUID> items = new ArrayList<>();
		for (int i = 0; i < 4; i++) {
			parts.add(createPart(teacherA, lesson, "Часть " + (i + 1), i + 1));
			items.add(theory(teacherA, parts.get(i), "Задание " + (i + 1), 1));
		}
		homework(teacherA, course, anna, "new", items.get(0));
		homework(teacherA, course, anna, "on review", items.get(1));
		homework(teacherA, course, boris, "returned", items.get(2));
		homework(teacherA, course, anna, "completed", items.get(3));
		UUID session = createSession(teacherA, course, lesson, Instant.now(clock), null, anna, boris);
		storeState(session, parts.get(0), null, Instant.now(clock));
		TestClient teacher = loggedInAs("a@example.com");
		SseStream teacherStream = stream(teacher, teacherEvents(session));
		SseStream annaStream = stream(loggedInAs("anna@example.com"), STUDENT_EVENTS);
		teacherStream.awaitEvent("state");
		annaStream.awaitEvent("state");
		List<String> partsBefore = partSnapshot();
		List<String> rowsBefore = homeworkAndSessionSnapshot();
		testClock().advance(Duration.ofHours(1));

		// when teacher A sends the PUT for each, and then the DELETE for the first
		List<Response> refused = new ArrayList<>();
		for (int i = 0; i < 3; i++) {
			refused.add(teacher.put(hidden(course, lesson, parts.get(i))));
		}
		List<String> partsAfterRefused = partSnapshot();
		List<String> rowsAfterRefused = homeworkAndSessionSnapshot();
		List<SseStream.Item> teacherSaw = readQuiet(teacherStream);
		List<SseStream.Item> annaSaw = readQuiet(annaStream);
		Response completed = teacher.put(hidden(course, lesson, parts.get(3)));
		Response shown = teacher.delete(hidden(course, lesson, parts.get(0)));

		// then the first three are 409 ITEM_IN_HOMEWORK with no errors and change and send nothing
		assertAll(refused.stream().map(response -> () -> {
			assertError(response, 409, "ITEM_IN_HOMEWORK");
			response.then().body("$", not(hasKey("errors")));
		}));
		assertEquals(partsBefore, partsAfterRefused);
		assertEquals(rowsBefore, rowsAfterRefused);
		assertTrue(Stream.concat(teacherSaw.stream(), annaSaw.stream())
				.noneMatch(seen -> seen instanceof SseStream.Event),
				teacherSaw + " " + annaSaw);
		// and the fourth is 200 hidden, and the DELETE is 200
		assertPart(completed, true);
		assertTrue(isPartHidden(parts.get(3)));
		assertPart(shown, false);
	}

	@Test
	@DisplayName("[parts/R6-S11] Renaming and moving a hidden part keep it hidden")
	void renamingAndMovingAHiddenPartKeepItHidden() {
		// given a lesson of teacher A with a hidden part "Разминка" and a visible part
		Teaching teaching = teaching(teacher("Teacher A", "a@example.com"), "English B1", "Present Simple");
		UUID warmUp = createPart(teaching.teacher(), teaching.lesson(), "Разминка", 1);
		createPart(teaching.teacher(), teaching.lesson(), "Reading", 2);
		hidePart(warmUp);
		TestClient teacher = loggedInAs("a@example.com");
		String path = part(teaching.course(), teaching.lesson(), warmUp);

		// when teacher A renames the hidden part, with "hidden": false, and then moves it to the other position
		Response renamed = teacher.patch(path, Map.of("title", "Warm-up", "hidden", false));
		Response moved = teacher.patch(path + "/position", Map.of("position", 2));

		// then both responses are 200 with hidden true, and the stored part is still hidden
		assertPart(renamed, true);
		assertPart(moved, true);
		renamed.then().body("title", equalTo("Warm-up"));
		moved.then().body("position", equalTo(2));
		assertTrue(isPartHidden(warmUp));
	}

	@Test
	@DisplayName("[parts/R6-S12] No title reaches the log")
	void noTitleReachesTheLog() {
		// given a Russian part with a distinctive title and item, and another one whose item is in an open homework
		Teaching teaching = teaching(teacher("Teacher A", "a@example.com"), "English B1", "Present Simple");
		UUID free = createPart(teaching.teacher(), teaching.lesson(), "секретнаяразминка", 1);
		createItem(teaching.teacher(), free, "theory", "секретноеназвание", "{\"text\": \"секретныйтекст\"}", 1, 1);
		UUID taken = createPart(teaching.teacher(), teaching.lesson(), "тайныеитоги", 2);
		UUID task = createItem(teaching.teacher(), taken, "theory", "тайноеназвание",
				"{\"text\": \"тайныйтекст\"}", 1, 1);
		UUID anna = openStudent(teaching, "Anna", "anna@example.com");
		homework(teaching.teacher(), teaching.course(), anna, "new", task);
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A hides and shows the first part and tries to hide the second, with the log output captured
		Response hid;
		Response shown;
		Response refused;
		String text;
		try (LogCapture log = new LogCapture()) {
			hid = teacher.put(hidden(teaching.course(), teaching.lesson(), free));
			shown = teacher.delete(hidden(teaching.course(), teaching.lesson(), free));
			refused = teacher.put(hidden(teaching.course(), teaching.lesson(), taken));
			text = log.text();
		}

		// then the responses are 200, 200 and 409, and the log holds none of the titles or item texts
		assertPart(hid, true);
		assertPart(shown, false);
		assertError(refused, 409, "ITEM_IN_HOMEWORK");
		for (String secret : List.of("секретнаяразминка", "секретноеназвание", "секретныйтекст", "тайныеитоги",
				"тайноеназвание", "тайныйтекст")) {
			assertFalse(text.contains(secret), secret);
		}
	}
}
