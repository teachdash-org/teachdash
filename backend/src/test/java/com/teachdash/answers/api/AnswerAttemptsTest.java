package com.teachdash.answers.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

import com.teachdash.homework.support.StudentHomeworkApiTest;
import com.teachdash.items.support.MoveRequests;
import com.teachdash.support.TestClient;

/** answers R19: the submits are counted, and an attempt limit refuses a further one. */
class AnswerAttemptsTest extends StudentHomeworkApiTest {

	private static final int MAX_BODY = 64 * 1024;

	/** A further gap-fill item in its own open lesson of the course of the fixture. */
	private record Placed(
			UUID lesson,
			UUID part,
			UUID item) {
	}

	private Placed openLesson(Open open, String title, int position) {
		UUID lesson = createLesson(open.teacher(), open.course(), title, position);
		createAccess(open.course(), open.student(), lesson);
		UUID part = createPart(open.teacher(), lesson, title + " part", 1);
		return new Placed(lesson, part, createGapFillItem(open.teacher(), part, title, 1, 1, gap("cat")));
	}

	private static String attemptsPath(Open open, UUID item) {
		return itemUrl(open.course(), open.lesson(), open.part(), item) + "/attempts";
	}

	private static String resetItemPath(Open open, UUID lesson, UUID item) {
		return "/api/teacher/courses/" + open.course() + "/students/" + open.student() + "/lessons/" + lesson
				+ "/items/" + item + "/answer";
	}

	private static String resetLessonPath(Open open, UUID lesson) {
		return "/api/teacher/courses/" + open.course() + "/students/" + open.student() + "/lessons/" + lesson
				+ "/answers";
	}

	/** Stores a wrong answer of the student with the given counter. */
	private void used(UUID student, UUID item, int attempts) {
		createAnswer(student, item, "wrong", "[\"dog\"]");
		setAttempts(student, item, attempts);
	}

	/** Every answer row as the database gives it, all columns. */
	private List<String> answerRows() {
		return jdbc.sql("select row_to_json(a)::text from answers a order by student_id, item_id")
				.query(String.class)
				.list();
	}

	private List<String> answerRowsOf(UUID student) {
		return jdbc.sql("select row_to_json(a)::text from answers a where student_id = :student order by item_id")
				.param("student", student)
				.query(String.class)
				.list();
	}

	private static Executable status(Response response, int status) {
		return () -> assertEquals(status, response.statusCode(), response.asString());
	}

	private static Executable noAttemptsLeft(Response response) {
		return () -> {
			assertEquals(409, response.statusCode(), response.asString());
			JsonNode body = tree(response);
			assertEquals("NO_ATTEMPTS_LEFT", body.get("code").asString(), response.asString());
			assertFalse(body.has("errors"), response.asString());
		};
	}

	private static Executable refused(Response response, int status, String code) {
		return () -> {
			assertEquals(status, response.statusCode(), response.asString());
			assertEquals(code, tree(response).get("code").asString(), response.asString());
		};
	}

	private static Executable attempts(JsonNode entry, String attempts, String maxAttempts) {
		return () -> {
			assertEquals(json(attempts), entry.get("attempts"), entry.toString());
			assertEquals(json(maxAttempts), entry.get("maxAttempts"), entry.toString());
		};
	}

	@Test
	@DisplayName("[answers/R19-S1] Every stored submit is counted, also without a limit, and an edit keeps the count")
	void everyStoredSubmitIsCounted() {
		// given a logged-in student with an open English lesson holding a gap-fill item with no limit, and a second student's answer to it
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID boris = anotherOpenStudent(open, "Boris", "boris@example.com");
		used(boris, open.item(), 9);
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");

		// when the student submits four times, reading after each, teacher A edits the item and reads, and the student submits once more
		List<Response> submits = new ArrayList<>();
		List<JsonNode> reads = new ArrayList<>();
		for (String answer : List.of("dog", "cow", "cat", "hen")) {
			submits.add(submit(student, open.course(), open.lesson(), open.item(), answer));
			reads.add(okEntries(studentReads(student, open.course(), open.lesson()), 1).get(0));
		}
		editGapFill(teacher, open, 1, gap("cat", "kitten")).then().statusCode(200);
		JsonNode results = okEntries(teacherReads(teacher, open.course(), open.student(), open.lesson()), 1).get(0);
		submits.add(submit(student, open.course(), open.lesson(), open.item(), "cat"));
		JsonNode last = okEntries(studentReads(student, open.course(), open.lesson()), 1).get(0);

		// then every submit is 200, the count is 1, 2, 3 and 4 without a limit, 4 for the teacher after the edit and then 5
		List<Executable> checks = new ArrayList<>();
		submits.forEach(response -> checks.add(status(response, 200)));
		for (int i = 0; i < reads.size(); i++) {
			checks.add(attempts(reads.get(i), Integer.toString(i + 1), "null"));
		}
		checks.add(attempts(results, "4", "null"));
		checks.add(attempts(last, "5", "null"));
		checks.add(() -> assertEquals(5, storedAttempts(open.student(), open.item())));
		checks.add(() -> assertEquals(9, storedAttempts(boris, open.item())));
		assertAll(checks);
	}

	@Test
	@DisplayName("[answers/R19-S3] With a limit a correct answer takes no further submit")
	void withALimitACorrectAnswerTakesNoFurtherSubmit() {
		// given English items "One" with a limit of 5 and "Two" without a limit, both accepting "cat" and "kitty", and a second student who answered "One" correctly
		Open open = openGapFill("Anna", "anna@example.com", gap("cat", "kitty"));
		UUID two = createGapFillItem(open.teacher(), open.part(), "Two", 2, 1, gap("cat", "kitty"));
		setMaxAttempts(open.item(), 5);
		UUID boris = anotherOpenStudent(open, "Boris", "boris@example.com");
		createAnswer(boris, open.item(), "correct", "[\"cat\"]");
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");

		// when the student submits "cat" to both, then "kitty", teacher A limits "Two" and the student submits "cat" to it
		Response oneFirst = submit(student, open.course(), open.lesson(), open.item(), "cat");
		Response twoFirst = submit(student, open.course(), open.lesson(), two, "cat");
		Response oneSecond = submit(student, open.course(), open.lesson(), open.item(), "kitty");
		Response twoSecond = submit(student, open.course(), open.lesson(), two, "kitty");
		int twoCount = storedAttempts(open.student(), two);
		Response limit = teacher.put(attemptsPath(open, two), "{\"maxAttempts\": 10}");
		Response twoThird = submit(student, open.course(), open.lesson(), two, "cat");

		// then "One" refuses the second submit, "Two" accepts it and refuses the third
		assertAll(
				status(oneFirst, 200),
				status(twoFirst, 200),
				noAttemptsLeft(oneSecond),
				status(twoSecond, 200),
				() -> assertEquals(2, twoCount),
				status(limit, 200),
				noAttemptsLeft(twoThird),
				() -> assertEquals(1, storedAttempts(open.student(), open.item())),
				() -> assertEquals("correct", readAnswer(open.student(), open.item()).result()),
				() -> assertEquals(2, storedAttempts(open.student(), two)),
				() -> assertEquals("correct", readAnswer(open.student(), two).result()),
				() -> assertEquals(1, storedAttempts(boris, open.item())));
	}

	@Test
	@DisplayName("[answers/R19-S4] The other refusals come before the attempt limit")
	void theOtherRefusalsComeBeforeTheAttemptLimit() {
		// given used-up answers to an open item, one in an on review homework, one then hidden and one in a lesson then closed
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID reviewed = createGapFillItem(open.teacher(), open.part(), "Reviewed", 2, 1, gap("cat"));
		UUID hidden = createGapFillItem(open.teacher(), open.part(), "Hidden", 3, 1, gap("cat"));
		Placed closed = openLesson(open, "Shut", 2);
		for (UUID item : List.of(open.item(), reviewed, hidden, closed.item())) {
			setMaxAttempts(item, 1);
			used(open.student(), item, 1);
		}
		homeworkOf(open.teacher(), open.course(), open.student(), "on review", reviewed);
		hideItem(hidden);
		closeLesson(open.course(), open.student(), closed.lesson());
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");
		List<String> rows = answerRows();
		String valid = answerBody("cat");
		String tooLarge = valid + " ".repeat(MAX_BODY + 1 - valid.getBytes(StandardCharsets.UTF_8).length);

		// when the student submits the large, the invalid and a valid body, then to the other three, and teacher A submits
		Response large = submitRaw(student, open.course(), open.lesson(), open.item(), tooLarge);
		Response invalid = submitRaw(student, open.course(), open.lesson(), open.item(), "{\"answer\": 5}");
		Response used = submit(student, open.course(), open.lesson(), open.item(), "cat");
		Response locked = submit(student, open.course(), open.lesson(), reviewed, "cat");
		Response teacherOnly = submit(student, open.course(), open.lesson(), hidden, "cat");
		Response shut = submit(student, open.course(), closed.lesson(), closed.item(), "cat");
		Response byTeacher = submit(teacher, open.course(), open.lesson(), open.item(), "cat");

		// then each refusal is the one that comes first, and every row is unchanged
		assertAll(
				refused(large, 413, "FILE_TOO_LARGE"),
				refused(invalid, 400, "VALIDATION_FAILED"),
				noAttemptsLeft(used),
				refused(locked, 409, "HOMEWORK_LOCKED"),
				refused(teacherOnly, 404, "NOT_FOUND"),
				refused(shut, 404, "NOT_FOUND"),
				refused(byTeacher, 403, "FORBIDDEN"),
				() -> assertEquals(rows, answerRows()));
	}

	@Test
	@DisplayName("[answers/R19-S5] The current limit counts, not the one at the time of an answer")
	void theCurrentLimitCounts() {
		// given an item with no limit answered wrong twice, a limited neighbour and another student's answer with a higher count
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID neighbour = createGapFillItem(open.teacher(), open.part(), "Dogs", 2, 1, gap("dog"));
		setMaxAttempts(neighbour, 1);
		used(open.student(), open.item(), 2);
		used(open.student(), neighbour, 1);
		UUID boris = anotherOpenStudent(open, "Boris", "boris@example.com");
		used(boris, open.item(), 7);
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");
		String path = attemptsPath(open, open.item());

		// when teacher A sets 2, raises it to 3, lowers it to 1 and clears it, and the student submits after each
		List<Response> writes = new ArrayList<>();
		List<Response> submits = new ArrayList<>();
		List<String> answers = List.of("cow", "hen", "pig", "fox");
		for (Integer limit : java.util.Arrays.asList(2, 3, 1, null)) {
			writes.add(limit == null ? teacher.delete(path) : teacher.put(path, "{\"maxAttempts\": " + limit + "}"));
			submits.add(submit(student, open.course(), open.lesson(), open.item(), answers.get(submits.size())));
		}

		// then the submits are refused, accepted, refused and accepted, and the row ends with 4 attempts
		List<Executable> checks = new ArrayList<>(List.of(
				noAttemptsLeft(submits.get(0)),
				status(submits.get(1), 200),
				noAttemptsLeft(submits.get(2)),
				status(submits.get(3), 200),
				() -> assertEquals(4, storedAttempts(open.student(), open.item()))));
		writes.forEach(response -> checks.add(status(response, 200)));
		checks.add(() -> assertEquals(1, storedAttempts(open.student(), neighbour)));
		checks.add(() -> assertEquals(1, storedMaxAttempts(neighbour)));
		checks.add(() -> assertEquals(7, storedAttempts(boris, open.item())));
		assertAll(checks);
	}

	@Test
	@DisplayName("[answers/R19-S6] Deleting the answer resets the count")
	void deletingTheAnswerResetsTheCount() {
		// given five items, each in its own open lesson, the fifth lesson with a second part: two with no limit answered twice, three with a used-up limit of 1
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		List<Placed> placed = new ArrayList<>();
		placed.add(new Placed(open.lesson(), open.part(), open.item()));
		for (int i = 2; i <= 5; i++) {
			placed.add(openLesson(open, "Lesson " + i, i));
		}
		Placed fifth = placed.get(4);
		UUID secondPart = createPart(open.teacher(), fifth.lesson(), "Second", 2);
		UUID otherLesson = createLesson(open.teacher(), open.course(), "Other", 6);
		createAccess(open.course(), open.student(), otherLesson);
		UUID otherPart = createPart(open.teacher(), otherLesson, "Other part", 1);
		UUID boris = assignedStudent(open.teacher(), open.course(), "Boris", "boris@example.com");
		for (Placed one : placed.subList(0, 2)) {
			used(open.student(), one.item(), 2);
		}
		for (Placed one : placed.subList(2, 5)) {
			setMaxAttempts(one.item(), 1);
			used(open.student(), one.item(), 1);
		}
		for (Placed one : placed.subList(0, 4)) {
			used(boris, one.item(), 3);
		}
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");

		// when two restarts, two resets and a move inside the lesson are followed by submits, then a move to another lesson
		Placed first = placed.get(0);
		Placed second = placed.get(1);
		Placed third = placed.get(2);
		Placed fourth = placed.get(3);
		student.delete(answerPath(open.course(), first.lesson(), first.item())).then().statusCode(204);
		student.delete("/api/student/courses/" + open.course() + "/lessons/" + second.lesson() + "/answers")
				.then()
				.statusCode(204);
		teacher.delete(resetItemPath(open, third.lesson(), third.item())).then().statusCode(204);
		teacher.delete(resetLessonPath(open, fourth.lesson())).then().statusCode(204);
		teacher.post(MoveRequests.path(open.course(), fifth.lesson(), fifth.part(), fifth.item()),
				MoveRequests.targetBody(open.course(), fifth.lesson(), secondPart)).then().statusCode(200);
		List<Response> reset = new ArrayList<>();
		for (Placed one : List.of(first, second, third, fourth)) {
			reset.add(submit(student, open.course(), one.lesson(), one.item(), "cow"));
		}
		Response moved = submit(student, open.course(), fifth.lesson(), fifth.item(), "cow");
		teacher.post(MoveRequests.path(open.course(), fifth.lesson(), secondPart, fifth.item()),
				MoveRequests.targetBody(open.course(), otherLesson, otherPart)).then().statusCode(200);
		Response movedAway = submit(student, open.course(), otherLesson, fifth.item(), "cow");

		// then the first four are 200 with 1 attempt, the fifth is refused inside the lesson and 200 with 1 in another
		List<Executable> checks = new ArrayList<>();
		reset.forEach(response -> checks.add(status(response, 200)));
		for (Placed one : List.of(first, second, third, fourth)) {
			checks.add(() -> assertEquals(1, storedAttempts(open.student(), one.item())));
			checks.add(() -> assertEquals(3, storedAttempts(boris, one.item())));
		}
		checks.add(noAttemptsLeft(moved));
		checks.add(status(movedAway, 200));
		checks.add(() -> assertEquals(1, storedAttempts(open.student(), fifth.item())));
		assertAll(checks);
	}

	@Test
	@DisplayName("[answers/R19-S7] An item to redo in a returned homework takes submits until the homework is sent again")
	void anItemToRedoTakesSubmitsUntilTheHomeworkIsSent() {
		// given a returned homework with "Раз" (used up), "Два" (correct) and "Три" (one wrong of 3), all to redo
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		Open open = openGapFillFor(teacher, "Русский язык", "ru", null, "Анна", "anna@example.com", "Раз",
				gap("раз"));
		UUID one = open.item();
		UUID two = createGapFillItem(teacher, open.part(), "Два", 2, 1, gap("два"));
		UUID three = createGapFillItem(teacher, open.part(), "Три", 3, 1, gap("три"));
		setMaxAttempts(one, 1);
		setMaxAttempts(two, 3);
		setMaxAttempts(three, 3);
		createAnswer(open.student(), one, "wrong", "[\"нет\"]");
		createAnswer(open.student(), two, "correct", "[\"два\"]");
		createAnswer(open.student(), three, "wrong", "[\"нет\"]");
		UUID homework = homeworkOf(teacher, open.course(), open.student(), "returned", one, two, three);
		for (UUID item : List.of(one, two, three)) {
			setItemState(homework, item, "redo");
		}
		// a newer homework of hers without these items, and a newer new one of another student holding "Раз"
		Instant now = Instant.now(clock);
		UUID four = createGapFillItem(teacher, open.part(), "Четыре", 4, 1, gap("четыре"));
		createHomework(teacher, open.course(), open.student(), null, null, null, "new", now.plus(Duration.ofHours(1)),
				four);
		UUID boris = anotherOpenStudent(open, "Борис", "boris@example.com");
		used(boris, one, 4);
		createHomework(teacher, open.course(), boris, null, null, null, "new", now.plus(Duration.ofHours(2)), one);
		List<String> borisRows = answerRowsOf(boris);
		TestClient student = loggedInAs("anna@example.com");

		// when the student reads, submits twice to "Раз" and "Два", tries to restart "Раз" and submits twice, sends and submits
		JsonNode entries = okEntries(studentReads(student, open.course(), open.lesson()), 3);
		JsonNode items = okHomework(readHomework(student, homework)).get("items");
		List<Response> redone = new ArrayList<>();
		redone.add(submit(student, open.course(), open.lesson(), one, "мимо"));
		redone.add(submit(student, open.course(), open.lesson(), one, "мимо"));
		redone.add(submit(student, open.course(), open.lesson(), two, "два"));
		redone.add(submit(student, open.course(), open.lesson(), two, "два"));
		int oneCount = storedAttempts(open.student(), one);
		int twoCount = storedAttempts(open.student(), two);
		List<String> beforeRestart = answerRows();
		Response restart = student.delete(answerPath(open.course(), open.lesson(), one));
		List<String> afterRestart = answerRows();
		Response again = submit(student, open.course(), open.lesson(), one, "мимо");
		int againCount = storedAttempts(open.student(), one);
		Response andAgain = submit(student, open.course(), open.lesson(), one, "мимо");
		int andAgainCount = storedAttempts(open.student(), one);
		assertNoContentBody(sendHomework(student, homework));
		Response sentOne = submit(student, open.course(), open.lesson(), one, "раз");
		Response sentTwo = submit(student, open.course(), open.lesson(), two, "два");

		// then "Раз" shows its accepted answers and marks and "Три" hides both, in both reads
		List<Executable> checks = new ArrayList<>();
		for (JsonNode entry : List.of(entryOf(entries, one), homeworkAnswer(items, one))) {
			checks.add(() -> assertEquals(perGap(new String[] { "раз" }), entry.get("acceptedAnswers")));
			checks.add(() -> assertEquals(strings("wrong"), entry.get("marks")));
		}
		for (JsonNode entry : List.of(entryOf(entries, three), homeworkAnswer(items, three))) {
			checks.add(() -> assertEquals(json("null"), entry.get("acceptedAnswers")));
			checks.add(() -> assertEquals(json("null"), entry.get("marks")));
		}
		// and the submits are 200 with the counter going on, the restart is refused and changes nothing, and locked after the send
		redone.forEach(response -> checks.add(status(response, 200)));
		checks.add(() -> assertEquals(3, oneCount));
		checks.add(() -> assertEquals(3, twoCount));
		checks.add(refused(restart, 409, "RESTART_NOT_ALLOWED"));
		checks.add(() -> assertEquals(beforeRestart, afterRestart));
		checks.add(status(again, 200));
		checks.add(() -> assertEquals(4, againCount));
		checks.add(status(andAgain, 200));
		checks.add(() -> assertEquals(5, andAgainCount));
		checks.add(refused(sentOne, 409, "HOMEWORK_LOCKED"));
		checks.add(refused(sentTwo, 409, "HOMEWORK_LOCKED"));
		checks.add(() -> assertEquals(borisRows, answerRowsOf(boris)));
		checks.add(() -> assertNull(readAnswer(open.student(), four)));
		assertAll(checks);
	}

	/** The answer of the homework item with the id. */
	private static JsonNode homeworkAnswer(JsonNode homeworkItems, UUID item) {
		for (JsonNode candidate : homeworkItems) {
			if (item.toString().equals(candidate.get("id").asString())) {
				return candidate.get("answer");
			}
		}
		throw new IllegalStateException("No homework item " + item);
	}

	@Test
	@DisplayName("[answers/R19-S8] Only a redo item of a returned current homework is exempt")
	void onlyARedoItemOfAReturnedCurrentHomeworkIsExempt() {
		// given used-up answers with a limit of 1: "A" redo on review, "B" todo returned, "C" new, "D" redo returned and newer new, "E" completed
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		List<UUID> items = new ArrayList<>(List.of(open.item()));
		for (int i = 2; i <= 5; i++) {
			items.add(createGapFillItem(open.teacher(), open.part(), "Item " + i, i, 1, gap("cat")));
		}
		for (UUID item : items) {
			setMaxAttempts(item, 1);
			used(open.student(), item, 1);
		}
		Instant now = Instant.now(clock).truncatedTo(ChronoUnit.MILLIS);
		homework(open, "on review", now, items.get(0), "redo");
		UUID returned = homework(open, "returned", now, items.get(1), "todo");
		// "B"'s homework also holds another item to redo
		UUID sibling = createGapFillItem(open.teacher(), open.part(), "Sibling", 6, 1, gap("cat"));
		setMaxAttempts(sibling, 1);
		used(open.student(), sibling, 1);
		addHomeworkItem(returned, sibling, 2, "redo");
		homework(open, "new", now, items.get(2), "todo");
		homework(open, "returned", now.minus(Duration.ofHours(2)), items.get(3), "redo");
		// the newer homework also says redo, so that only its status tells it apart
		homework(open, "new", now.minus(Duration.ofHours(1)), items.get(3), "redo");
		homework(open, "completed", now, items.get(4), "todo");
		// another student has newer returned homeworks with "B" and "C" to redo
		UUID boris = anotherOpenStudent(open, "Boris", "boris@example.com");
		for (UUID item : List.of(items.get(1), items.get(2))) {
			used(boris, item, 1);
			UUID theirs = createHomework(open.teacher(), open.course(), boris, null, null, null, "returned",
					now.plus(Duration.ofHours(1)), item);
			setItemState(theirs, item, "redo");
		}
		TestClient student = loggedInAs("anna@example.com");
		List<String> rows = answerRows();

		// when the student submits to each
		List<Response> responses = items.stream()
				.map(item -> submit(student, open.course(), open.lesson(), item, "cat"))
				.toList();

		// then "A" and "E" are locked, "B", "C" and "D" have no attempts left, and no row changes
		assertAll(
				refused(responses.get(0), 409, "HOMEWORK_LOCKED"),
				noAttemptsLeft(responses.get(1)),
				noAttemptsLeft(responses.get(2)),
				noAttemptsLeft(responses.get(3)),
				refused(responses.get(4), 409, "HOMEWORK_LOCKED"),
				() -> assertEquals(rows, answerRows()));
	}

	private UUID homework(Open open, String status, Instant createdAt, UUID item, String state) {
		UUID id = createHomework(open.teacher(), open.course(), open.student(), null, null, null, status, createdAt,
				item);
		setItemState(id, item, state);
		return id;
	}

	@Test
	@DisplayName("[answers/R19-S13] A verdict and a comment do not touch the count")
	void aVerdictAndACommentDoNotTouchTheCount() {
		// given a used-up wrong answer to an item with a limit of 1
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		setMaxAttempts(open.item(), 1);
		used(open.student(), open.item(), 1);
		Instant submittedAt = readAnswer(open.student(), open.item()).submittedAt().truncatedTo(ChronoUnit.MILLIS);
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");
		String answer = resetItemPath(open, open.lesson(), open.item());

		// when teacher A sends a verdict, puts and removes a comment, and the student submits
		Response verdict = teacher.put(answer + "/verdict",
				"{\"result\": \"correct\", \"submittedAt\": \"" + submittedAt + "\"}");
		Response put = teacher.put(answer + "/comment",
				"{\"text\": \"Try again\", \"submittedAt\": \"" + submittedAt + "\"}");
		int afterPut = storedAttempts(open.student(), open.item());
		Response removed = teacher.delete(answer + "/comment");
		int afterRemove = storedAttempts(open.student(), open.item());
		Response submitted = submit(student, open.course(), open.lesson(), open.item(), "cat");

		// then the verdict is refused, the comment calls are 204, the count stays 1 and the submit is refused
		assertAll(
				refused(verdict, 409, "ANSWER_AUTO_CHECKED"),
				status(put, 204),
				status(removed, 204),
				() -> assertEquals(1, afterPut),
				() -> assertEquals(1, afterRemove),
				noAttemptsLeft(submitted),
				() -> assertEquals(1, storedAttempts(open.student(), open.item())));
	}

	@Test
	@DisplayName("[answers/R19-S14] The count stops at the largest integer")
	void theCountStopsAtTheLargestInteger() {
		// given an item with no limit, a stored answer with 2147483646 attempts and another student's answer
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		used(open.student(), open.item(), Integer.MAX_VALUE - 1);
		UUID boris = anotherOpenStudent(open, "Boris", "boris@example.com");
		used(boris, open.item(), 3);
		TestClient student = loggedInAs("anna@example.com");

		// when the student submits twice
		Response first = submit(student, open.course(), open.lesson(), open.item(), "cat");
		int afterFirst = storedAttempts(open.student(), open.item());
		Response second = submit(student, open.course(), open.lesson(), open.item(), "cow");
		int afterSecond = storedAttempts(open.student(), open.item());

		// then both are 200 and the count is 2147483647 after each
		assertAll(
				status(first, 200),
				() -> assertEquals(Integer.MAX_VALUE, afterFirst),
				status(second, 200),
				() -> assertEquals(Integer.MAX_VALUE, afterSecond),
				() -> assertEquals(3, storedAttempts(boris, open.item())));
	}
}
