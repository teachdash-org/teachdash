package com.teachdash.parts.api;

import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasKey;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;

import com.teachdash.media.support.LogCapture;
import com.teachdash.support.ApiTest;
import com.teachdash.support.TestClient;

/** parts R7. A hidden part that is a precondition is set directly in the database. */
class ShowAllPartsTest extends ApiTest {

	private static final Set<String> PART_PROPERTIES = Set.of("id", "title", "position", "hidden", "createdAt",
			"updatedAt");

	private static String showAll(Object course, Object lesson) {
		return "/api/teacher/courses/" + course + "/lessons/" + lesson + "/parts/show-all";
	}

	private static void assertError(Response response, int status, String code) {
		response.then().statusCode(status).body("code", equalTo(code));
	}

	/** Teacher A (a@example.com) with a course and a lesson. */
	private record Tree(
			UUID teacher,
			UUID course,
			UUID lesson) {
	}

	private Tree tree() {
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		UUID course = createCourse(teacher, "English B1", "en", "en");
		return new Tree(teacher, course, createLesson(teacher, course, "Present Simple", 1));
	}

	private UUID hiddenPart(UUID teacher, UUID lesson, String title, int position) {
		UUID part = createPart(teacher, lesson, title, position);
		hidePart(part);
		return part;
	}

	@Test
	@DisplayName("[parts/R7-S1] Every hidden part of the lesson is shown, others are untouched")
	void everyHiddenPartOfTheLessonIsShownOthersAreUntouched() {
		// given the hidden "Page 1" (a teacher-only item) and "Page 2", the visible "Warm-up" and another lesson with a hidden part, at T, and the clock advanced by one hour
		Instant created = Instant.now(clock);
		Tree tree = tree();
		UUID second = hiddenPart(tree.teacher(), tree.lesson(), "Page 2", 3);
		UUID warmUp = createPart(tree.teacher(), tree.lesson(), "Warm-up", 1);
		UUID first = hiddenPart(tree.teacher(), tree.lesson(), "Page 1", 2);
		UUID note = createItem(tree.teacher(), first, "theory", "{\"text\": \"Note\"}", 1);
		hideItem(note);
		UUID otherLesson = createLesson(tree.teacher(), tree.course(), "Past simple", 2);
		UUID otherPart = hiddenPart(tree.teacher(), otherLesson, "Page 9", 1);
		TestClient teacher = loggedInAs("a@example.com");
		testClock().advance(Duration.ofHours(1));

		// when teacher A sends show-all for the lesson
		Response response = teacher.post(showAll(tree.course(), tree.lesson()));

		// then the three parts come in position order, none hidden, only the two shown ones updated
		response.then().statusCode(200);
		List<Map<String, Object>> parts = response.path("$");
		assertEquals(List.of("Warm-up", "Page 1", "Page 2"), parts.stream().map(part -> part.get("title")).toList());
		parts.forEach(part -> assertEquals(PART_PROPERTIES, part.keySet()));
		assertEquals(List.of(false, false, false), response.jsonPath().getList("hidden"));
		assertEquals(List.of(created, created.plus(Duration.ofHours(1)), created.plus(Duration.ofHours(1))),
				response.jsonPath().getList("updatedAt", String.class).stream().map(Instant::parse).toList());
		assertFalse(isPartHidden(first));
		assertFalse(isPartHidden(second));
		assertEquals(created, readPartUpdatedAt(warmUp));
		assertEquals(created.plus(Duration.ofHours(1)), readPartUpdatedAt(first));
		// and the item stays teacher-only, the other lesson stays hidden, the lesson and course are unchanged
		assertTrue(isHidden(note));
		assertTrue(isPartHidden(otherPart));
		assertEquals(created, readPartUpdatedAt(otherPart));
		assertEquals(created, readLessonUpdatedAt(tree.lesson()));
		assertEquals(created, readCourse(tree.course()).updatedAt());
	}

	@Test
	@DisplayName("[parts/R7-S2] A lesson with nothing hidden gives the same answer")
	void aLessonWithNothingHiddenGivesTheSameAnswer() {
		// given a Russian lesson with two visible parts and a lesson with no parts, at T, and the clock advanced by one hour
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID course = createCourse(teacherA, "Литература 9 класс", "ru", null);
		UUID lesson = createLesson(teacherA, course, "Падежи", 1);
		UUID emptyLesson = createLesson(teacherA, course, "Роды", 2);
		createPart(teacherA, lesson, "Разминка", 1);
		createPart(teacherA, lesson, "Итоги", 2);
		TestClient teacher = loggedInAs("a@example.com");
		List<String> before = partSnapshot();
		testClock().advance(Duration.ofHours(1));

		// when teacher A sends show-all for each, twice
		List<Response> full = List.of(teacher.post(showAll(course, lesson)), teacher.post(showAll(course, lesson)));
		List<Response> none = List.of(teacher.post(showAll(course, emptyLesson)),
				teacher.post(showAll(course, emptyLesson)));

		// then every response is 200 with the two parts or [], and no updatedAt changes
		full.forEach(response -> {
			response.then().statusCode(200);
			assertEquals(List.of("Разминка", "Итоги"), response.jsonPath().getList("title"));
		});
		none.forEach(response -> response.then().statusCode(200).body("$", empty()));
		assertEquals(before, partSnapshot());
	}

	@Test
	@DisplayName("[parts/R7-S3] A foreign, unknown, malformed or mismatched course or lesson is not found")
	void aForeignUnknownMalformedOrMismatchedCourseOrLessonIsNotFound() {
		// given teacher A with "English B1" and "Maths" with a lesson with a hidden part, and teacher B with "Грамматика" and a lesson with a hidden part
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID english = createCourse(teacherA, "English B1", "en", "en");
		UUID maths = createCourse(teacherA, "Maths", "en", "en");
		UUID fractions = createLesson(teacherA, maths, "Fractions", 1);
		UUID own = hiddenPart(teacherA, fractions, "Halves", 1);
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		UUID grammar = createCourse(teacherB, "Грамматика", "ru", null);
		UUID cases = createLesson(teacherB, grammar, "Падежи", 1);
		UUID foreign = hiddenPart(teacherB, cases, "Разминка", 1);
		TestClient teacher = loggedInAs("a@example.com");
		Object unknown = UUID.randomUUID();
		List<String> paths = List.of(
				showAll(grammar, cases),
				showAll(maths, cases),
				showAll(english, fractions),
				showAll(grammar, fractions),
				showAll(unknown, fractions),
				showAll(maths, unknown),
				showAll("abc", fractions),
				showAll(maths, "abc"));
		List<String> before = partSnapshot();

		// when teacher A sends show-all for each
		List<Response> responses = paths.stream().map(teacher::post).toList();

		// then every response is 404 NOT_FOUND with no errors and no title of B, and both parts are still hidden
		assertAll(responses.stream().map(response -> () -> {
			assertError(response, 404, "NOT_FOUND");
			response.then().body("$", not(hasKey("errors")));
			assertFalse(Stream.of("Грамматика", "Падежи", "Разминка").anyMatch(response.asString()::contains),
					response.asString());
		}));
		assertEquals(before, partSnapshot());
		assertTrue(isPartHidden(own));
		assertTrue(isPartHidden(foreign));
	}

	@Test
	@DisplayName("[parts/R7-S4] Only an active teacher shows all parts")
	void onlyAnActiveTeacherShowsAllParts() {
		// given a lesson with a hidden part, an admin, a student, a visitor and teacher A2 who is then deactivated
		Tree tree = tree();
		UUID part = hiddenPart(tree.teacher(), tree.lesson(), "Page 1", 1);
		insertOwnStudent(tree.teacher(), "Anna", "anna@example.com");
		createTeacher("a2@example.com", "teacher-pass-1");
		TestClient admin = loggedInAdmin();
		TestClient student = loggedInAs("anna@example.com");
		TestClient deactivated = loggedInAs("a2@example.com");
		jdbc.sql("update users set active = false where email = 'a2@example.com'").update();
		TestClient visitor = newClient();
		TestClient teacher = loggedInAs("a@example.com");
		TestClient withoutToken = loggedInAs("a@example.com").withoutCsrfHeader();
		String path = showAll(tree.course(), tree.lesson());

		// when each of them sends show-all, teacher A without a token, and then with it
		Response byAdmin = admin.post(path);
		Response byStudent = student.post(path);
		Response noToken = withoutToken.post(path);
		Response byDeactivated = deactivated.post(path);
		Response byVisitor = visitor.post(path);
		boolean stillHidden = isPartHidden(part);
		Response last = teacher.post(path);

		// then 403, 403 CSRF_INVALID and 401, the part stays hidden, and the last call is 200
		assertAll(
				() -> assertError(byAdmin, 403, "FORBIDDEN"),
				() -> assertError(byStudent, 403, "FORBIDDEN"),
				() -> assertError(noToken, 403, "CSRF_INVALID"),
				() -> assertError(byDeactivated, 401, "UNAUTHENTICATED"),
				() -> assertError(byVisitor, 401, "UNAUTHENTICATED"),
				() -> assertTrue(stillHidden),
				() -> last.then().statusCode(200));
		assertFalse(isPartHidden(part));
	}

	@Test
	@DisplayName("[parts/R7-S5] Checks run in a fixed order")
	void checksRunInAFixedOrder() {
		// given a student and a deactivated teacher
		Tree tree = tree();
		insertOwnStudent(tree.teacher(), "Anna", "anna@example.com");
		createTeacher("b@example.com", "teacher-pass-1");
		TestClient student = loggedInAs("anna@example.com");
		TestClient deactivated = loggedInAs("b@example.com");
		jdbc.sql("update users set active = false where email = 'b@example.com'").update();
		TestClient teacher = loggedInAs("a@example.com");
		String malformed = showAll("abc", "abc");

		// when show-all is sent with malformed ids by each, and then by teacher A with an unknown lesson id
		Response byStudent = student.post(malformed);
		Response byDeactivated = deactivated.post(malformed);
		Response withMalformed = teacher.post(malformed);
		Response withUnknown = teacher.post(showAll(tree.course(), UUID.randomUUID()));

		// then the responses are in turn 403, 401, 404 and 404
		assertAll(
				() -> assertError(byStudent, 403, "FORBIDDEN"),
				() -> assertError(byDeactivated, 401, "UNAUTHENTICATED"),
				() -> assertError(withMalformed, 404, "NOT_FOUND"),
				() -> assertError(withUnknown, 404, "NOT_FOUND"));
	}

	@Test
	@DisplayName("[parts/R7-S7] No title reaches the log")
	void noTitleReachesTheLog() {
		// given a lesson with hidden parts with distinctive titles
		Tree tree = tree();
		hiddenPart(tree.teacher(), tree.lesson(), "секретнаяразминка", 1);
		hiddenPart(tree.teacher(), tree.lesson(), "secretsummary", 2);
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A sends show-all, with the log output captured
		Response response;
		String text;
		try (LogCapture log = new LogCapture()) {
			response = teacher.post(showAll(tree.course(), tree.lesson()));
			text = log.text();
		}

		// then the response is 200 and the log holds none of the titles
		response.then().statusCode(200);
		assertFalse(text.contains("секретнаяразминка"), text);
		assertFalse(text.contains("secretsummary"), text);
	}
}
