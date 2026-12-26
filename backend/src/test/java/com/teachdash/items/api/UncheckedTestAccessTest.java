package com.teachdash.items.api;

import static com.teachdash.items.support.UncheckedTestPayloads.freeDayEnglish;
import static com.teachdash.items.support.UncheckedTestPayloads.unchecked;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import com.teachdash.answers.support.AnswerReviewApiTest;
import com.teachdash.items.support.ChoicePayloads;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** item-test R5: who reaches an unchecked test item and its answer. */
class UncheckedTestAccessTest extends AnswerReviewApiTest {

	private static final String ANSWER = "{\"answer\": [[0, 2]]}";

	/** A teacher's course with a lesson and a part, and a student with the lesson open. */
	private record Tree(
			UUID teacher,
			UUID course,
			UUID lesson,
			UUID part,
			UUID student) {
	}

	private Tree tree(String email, String studentName, String studentEmail) {
		UUID teacher = createTeacher(email, TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID lesson = createLesson(teacher, course, "Free time", 1);
		UUID part = createPart(teacher, lesson, "Talk", 1);
		UUID student = assignedStudent(teacher, course, studentName, studentEmail);
		createAccess(course, student, lesson);
		return new Tree(teacher, course, lesson, part, student);
	}

	private static String items(UUID course, UUID lesson, UUID part) {
		return "/api/teacher/courses/" + course + "/lessons/" + lesson + "/parts/" + part + "/items";
	}

	private static Response add(TestClient client, UUID course, UUID lesson, UUID part) {
		return client.post(items(course, lesson, part),
				Map.of("type", "test", "payload", unchecked(freeDayEnglish())));
	}

	private static Response edit(TestClient client, UUID course, UUID lesson, UUID part, UUID item) {
		return client.patch(items(course, lesson, part) + "/" + item,
				Map.of("version", 1, "payload", unchecked(freeDayEnglish())));
	}

	private static Response submitTo(TestClient client, Tree tree, UUID item) {
		return submitRaw(client, tree.course(), tree.lesson(), item, ANSWER);
	}

	private Instant storedSubmittedAt(UUID student, UUID item) {
		return readAnswer(student, item).submittedAt().truncatedTo(ChronoUnit.MILLIS);
	}

	/** Every answer row with what a verdict or a submit would change. */
	private List<String> answerRows() {
		return jdbc.sql("""
				select concat_ws('|', student_id, item_id, result, answer::text, submitted_at, checked_at)
				from answers order by student_id, item_id
				""")
				.query(String.class)
				.list();
	}

	private static Executable refused(String name, Response response, int status, String code) {
		return () -> assertAll(name,
				() -> assertEquals(status, response.statusCode(), name + ": " + response.asString()),
				() -> assertEquals(code, response.jsonPath().getString("code"), name));
	}

	@Test
	@DisplayName("[item-test/R5-S17] Nobody else reaches an unchecked item or its answer")
	void nobodyElseReachesAnUncheckedItemOrItsAnswer() {
		// given teacher A with "Anna" who answered an unchecked item, teacher B with an own tree and "Борис", an admin and a visitor
		Tree a = tree("a@example.com", "Anna", "anna@example.com");
		UUID item = createItem(a.teacher(), a.part(), "test", "Quiz",
				ChoicePayloads.json(unchecked(freeDayEnglish())), 1, 1);
		createAnswer(a.student(), item, "unchecked", "[[1]]");
		Tree b = tree("b@example.com", "Борис", "boris@example.com");
		TestClient teacherA = loggedInAs("a@example.com");
		TestClient teacherB = loggedInAs("b@example.com");
		TestClient anna = loggedInAs("anna@example.com");
		TestClient boris = loggedInAs("boris@example.com");
		TestClient admin = loggedInAdmin();
		TestClient visitor = newClient();
		Instant submittedAt = storedSubmittedAt(a.student(), item);
		String verdict = verdictBody("correct", submittedAt);
		List<String> itemsBefore = itemSnapshot();
		List<String> answersBefore = answerRows();

		// when teacher B and "Борис" send every foreign combination
		Map<String, Response> foreign = new LinkedHashMap<>();
		foreign.put("add with A's ids", add(teacherB, a.course(), a.lesson(), a.part()));
		foreign.put("add with A's lesson", add(teacherB, b.course(), a.lesson(), a.part()));
		foreign.put("add with A's part", add(teacherB, b.course(), b.lesson(), a.part()));
		foreign.put("edit with A's ids", edit(teacherB, a.course(), a.lesson(), a.part(), item));
		foreign.put("edit with A's lesson", edit(teacherB, b.course(), a.lesson(), a.part(), item));
		foreign.put("edit with A's part", edit(teacherB, b.course(), b.lesson(), a.part(), item));
		foreign.put("edit with A's item", edit(teacherB, b.course(), b.lesson(), b.part(), item));
		foreign.put("Борис submits", submitTo(boris, a, item));
		Map<String, String> verdictPaths = new LinkedHashMap<>();
		verdictPaths.put("with A's ids", verdictPath(a.course(), a.student(), a.lesson(), item));
		verdictPaths.put("with A's student, lesson and item", verdictPath(b.course(), a.student(), a.lesson(), item));
		verdictPaths.put("with A's lesson and item", verdictPath(b.course(), b.student(), a.lesson(), item));
		verdictPaths.put("with A's item", verdictPath(b.course(), b.student(), b.lesson(), item));
		// the rows are read after each refused PUT, as the DELETE that follows would restore a written verdict
		Map<String, List<String>> answersAfterPut = new LinkedHashMap<>();
		verdictPaths.forEach((name, path) -> {
			foreign.put("verdict PUT " + name, teacherB.put(path, verdict));
			answersAfterPut.put("foreign verdict PUT " + name, answerRows());
			foreign.put("verdict DELETE " + name, teacherB.delete(path));
		});
		List<String> itemsAfter = itemSnapshot();
		List<String> answersAfter = answerRows();

		// and "Anna", the admin, teacher A and the visitor send what their role may not
		String own = verdictPath(a.course(), a.student(), a.lesson(), item);
		Map<String, Response> forbidden = new LinkedHashMap<>();
		for (Map.Entry<String, TestClient> who : Map.of("Anna", anna, "the admin", admin).entrySet()) {
			TestClient client = who.getValue();
			forbidden.put(who.getKey() + " add", add(client, a.course(), a.lesson(), a.part()));
			forbidden.put(who.getKey() + " edit", edit(client, a.course(), a.lesson(), a.part(), item));
			forbidden.put(who.getKey() + " verdict PUT", client.put(own, verdict));
			answersAfterPut.put(who.getKey() + " verdict PUT", answerRows());
			forbidden.put(who.getKey() + " verdict DELETE", client.delete(own));
		}
		forbidden.put("teacher A submits", submitTo(teacherA, a, item));
		forbidden.put("the admin submits", submitTo(admin, a, item));
		Map<String, Response> unauthenticated = new LinkedHashMap<>();
		unauthenticated.put("add", add(visitor, a.course(), a.lesson(), a.part()));
		unauthenticated.put("edit", edit(visitor, a.course(), a.lesson(), a.part(), item));
		unauthenticated.put("verdict PUT", visitor.put(own, verdict));
		answersAfterPut.put("the visitor's verdict PUT", answerRows());
		unauthenticated.put("verdict DELETE", visitor.delete(own));
		unauthenticated.put("submit", submitTo(visitor, a, item));
		List<String> itemsAfterRoles = itemSnapshot();
		List<String> answersAfterRoles = answerRows();

		// and teacher A adds, edits and sets a verdict, and "Anna" submits
		Response ownAdd = add(teacherA, a.course(), a.lesson(), a.part());
		Response ownEdit = edit(teacherA, a.course(), a.lesson(), a.part(), item);
		Response ownVerdict = teacherA.put(own, verdict);
		Response ownSubmit = submitTo(anna, a, item);

		// then every foreign response is 404 with no errors, and no item or answer changes
		List<Executable> checks = new ArrayList<>();
		foreign.forEach((name, response) -> {
			checks.add(refused(name, response, 404, "NOT_FOUND"));
			checks.add(() -> assertFalse(response.jsonPath().getMap("$").containsKey("errors"), name));
		});
		checks.add(() -> assertEquals(itemsBefore, itemsAfter, "items after the foreign requests"));
		checks.add(() -> assertEquals(answersBefore, answersAfter, "answers after the foreign requests"));
		// and the roles get 403 and the visitor 401, again with no change
		forbidden.forEach((name, response) -> checks.add(refused(name, response, 403, "FORBIDDEN")));
		unauthenticated.forEach((name, response) -> checks.add(refused(name, response, 401, "UNAUTHENTICATED")));
		checks.add(() -> assertEquals(itemsBefore, itemsAfterRoles, "items after the refused roles"));
		checks.add(() -> assertEquals(answersBefore, answersAfterRoles, "answers after the refused roles"));
		answersAfterPut.forEach((name, rows) -> checks.add(
				() -> assertEquals(answersBefore, rows, "answers after " + name)));
		// and teacher A's own add, edit and verdict and Anna's submit succeed
		checks.add(() -> assertEquals(201, ownAdd.statusCode(), "own add: " + ownAdd.asString()));
		checks.add(() -> assertEquals(200, ownEdit.statusCode(), "own edit: " + ownEdit.asString()));
		checks.add(() -> assertEquals(204, ownVerdict.statusCode(), "own verdict: " + ownVerdict.asString()));
		checks.add(() -> assertEquals(200, ownSubmit.statusCode(), "Anna's submit: " + ownSubmit.asString()));
		assertAll(checks);
	}
}
