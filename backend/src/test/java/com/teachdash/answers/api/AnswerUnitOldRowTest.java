package com.teachdash.answers.api;

import static com.teachdash.answers.support.AnswerUnitApiTest.assertComplete;
import static com.teachdash.answers.support.AnswerUnitApiTest.assertKeys;
import static com.teachdash.answers.support.AnswerUnitApiTest.assertResult;
import static com.teachdash.answers.support.AnswerUnitApiTest.ok;
import static com.teachdash.items.support.ChoicePayloads.option;
import static com.teachdash.items.support.ChoicePayloads.question;
import static com.teachdash.items.support.ChoicePayloads.questionWith;
import static com.teachdash.items.support.SortPayloads.column;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import com.teachdash.homework.support.HomeworkReviewApiTest;
import com.teachdash.items.support.ChoicePayloads;
import com.teachdash.items.support.FreeTextPayloads;
import com.teachdash.items.support.SortPayloads;
import com.teachdash.items.support.UncheckedTestPayloads;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/**
 * answers R31 and R32 on answers stored before unit state (design.md "Data checks" 1): no old value is lost while the
 * payload is the same, and no correct result becomes wrong.
 */
class AnswerUnitOldRowTest extends HomeworkReviewApiTest {

	private static final Duration LATER = Duration.ofMinutes(1);

	private static final String STUDENT = "anna@example.com";

	private UUID gaps(Setup setup, String title, String... accepted) {
		String[][] gaps = Arrays.stream(accepted).map(word -> gap(word)).toArray(String[][]::new);
		int position = (int) countItems(setup.part()) + 1;
		return createGapFillItem(setup.teacher(), setup.part(), title, position, 1, gaps);
	}

	private UUID itemOf(Setup setup, String type, String title, String payloadJson) {
		int position = (int) countItems(setup.part()) + 1;
		return createItem(setup.teacher(), setup.part(), type, title, payloadJson, position, 1);
	}

	/** An old row of the item of the student of the setup. */
	private void old(Setup setup, UUID item, String result, String answerJson, int attempts) {
		createOldAnswer(setup.student(), item, result, answerJson, attempts);
	}

	private UUID redoHomework(Setup setup, UUID... items) {
		UUID homework = homeworkOf(setup.teacher(), setup.course(), setup.student(), "returned", items);
		for (UUID item : items) {
			setItemState(homework, item, "redo");
		}
		return homework;
	}

	/** A change of the item's payload, as a teacher's save makes it. */
	private void editPayload(UUID item, Map<String, Object> payload) {
		jdbc.sql("update items set payload = cast(:payload as jsonb), version = version + 1 where id = :item")
				.param("payload", ChoicePayloads.json(payload))
				.param("item", item)
				.update();
	}

	private static Response put(TestClient student, Setup setup, UUID item, String answerJson) {
		return submitRaw(student, setup.course(), setup.lesson(), item, "{\"answer\": " + answerJson + "}");
	}

	private JsonNode lessonEntries(TestClient student, Setup setup, int size) {
		return okEntries(studentReads(student, setup.course(), setup.lesson()), size);
	}

	private JsonNode teacherEntries(Setup setup, int size) {
		TestClient teacher = loggedInAs("a@example.com");
		return okEntries(teacherReads(teacher, setup.course(), setup.student(), setup.lesson()), size);
	}

	private JsonNode homeworkAnswer(TestClient student, UUID homework, UUID item) {
		for (JsonNode candidate : okHomework(readHomework(student, homework)).get("items")) {
			if (item.toString().equals(candidate.get("id").asString())) {
				return candidate.get("answer");
			}
		}
		throw new IllegalStateException("No homework item " + item);
	}

	private Instant submittedAtOf(Setup setup, UUID item) {
		return readAnswer(setup.student(), item).submittedAt().truncatedTo(ChronoUnit.MILLIS);
	}

	private int attemptsOf(Setup setup, UUID item) {
		return answerColumn(setup, item, "attempts", Integer.class);
	}

	/** One column of the answer as text, "null" for none. */
	private String textOf(Setup setup, UUID item, String columnName) {
		return answerColumn(setup, item, "coalesce(" + columnName + "::text, 'null')", String.class);
	}

	private <T> T answerColumn(Setup setup, UUID item, String expression, Class<T> type) {
		return jdbc.sql("select " + expression + " from answers where student_id = :student and item_id = :item")
				.param("student", setup.student())
				.param("item", item)
				.query(type)
				.single();
	}

	private void assertStored(Setup setup, UUID item, String result, String answerJson, int attempts) {
		assertAll(
				() -> assertEquals(result, readAnswer(setup.student(), item).result(), "result"),
				() -> assertEquals(json(answerJson), answerOf(readAnswer(setup.student(), item)), "answer"),
				() -> assertEquals(attempts, attemptsOf(setup, item), "attempts"));
	}

	private void assertUnitState(Setup setup, UUID item, String unitAttemptsJson, boolean complete) {
		UnitState state = readUnitState(setup.student(), item);
		assertAll(
				() -> assertEquals(json(unitAttemptsJson), state.unitAttempts(), "unit_attempts"),
				() -> assertEquals(complete, state.complete(), "complete"));
	}

	/** The entry's result, attempts and two lists; "null" for a hidden list. */
	private static void assertEntry(JsonNode entry, String result, int attempts, String accepted, String marks) {
		assertAll(
				() -> assertResult(entry, result),
				() -> assertEquals(attempts, entry.get("attempts").asInt(), "attempts of " + entry),
				() -> assertEquals(json(accepted), entry.get("acceptedAnswers"), "acceptedAnswers of " + entry),
				() -> assertEquals(json(marks), entry.get("marks"), "marks of " + entry),
				() -> assertComplete(entry));
	}

	/** The units of a two-gap item "cat", "dog" with a limit of 2 and no counts, as the student sees them. */
	private static void assertCatDogUnits(JsonNode entry, String first, String second) {
		assertKeys(entry, "0", "1");
		assertOldUnit(entry, "0", first, "cat");
		assertOldUnit(entry, "1", second, "dog");
	}

	private static void assertOldUnit(JsonNode entry, String key, String mark, String accepted) {
		boolean right = "correct".equals(mark);
		assertUnit(entry, key, mark, 0, 2, right, right ? List.of(accepted) : null);
	}

	@Test
	@DisplayName("[answers/R31-S24] An answer from before unit state reads as today")
	void anAnswerFromBeforeUnitStateReadsAsToday() {
		// given old rows of two-gap items with a limit of 2: right, wrong, partly filled, 3 attempts, edited, returned
		Setup s = englishSetup();
		List<UUID> items = new ArrayList<>();
		for (String title : List.of("Right", "Wrong", "Partly", "Three", "Edited", "Returned")) {
			UUID item = gaps(s, title, "cat", "dog");
			setMaxAttempts(item, 2);
			items.add(item);
		}
		UUID right = items.get(0);
		UUID wrong = items.get(1);
		UUID partly = items.get(2);
		UUID three = items.get(3);
		UUID edited = items.get(4);
		UUID returned = items.get(5);
		old(s, right, "correct", "[\"cat\", \"dog\"]", 1);
		old(s, wrong, "wrong", "[\"cat\", \"cow\"]", 1);
		old(s, partly, "wrong", "[\"cat\", \"\"]", 1);
		old(s, three, "wrong", "[\"cow\", \"pig\"]", 3);
		old(s, edited, "wrong", "[\"cat\", \"cow\"]", 1);
		old(s, returned, "wrong", "[\"cow\", \"dog\"]", 1);
		editPayload(edited, gapFillPayload(gap("fox"), gap("owl")));
		setComment(s.student(), returned, "Look again", Instant.now(clock));
		UUID homework = homeworkOf(s.teacher(), s.course(), s.student(), "returned", returned);
		List<String> rows = wholeAnswerRows();
		TestClient student = loggedInAs(STUDENT);

		// when the student and the teacher read them
		JsonNode own = lessonEntries(student, s, 6);
		JsonNode inHomework = homeworkAnswer(student, homework, returned);
		JsonNode seen = teacherEntries(s, 6);

		// then each entry has the stored result, attempts and lists by today's rule, is complete, and has units
		String both = "[[\"cat\"], [\"dog\"]]";
		List<Executable> checks = new ArrayList<>();
		checks.add(() -> assertEntry(entryOf(own, right), "correct", 1, both, "[\"correct\", \"correct\"]"));
		checks.add(() -> assertCatDogUnits(entryOf(own, right), "correct", "correct"));
		checks.add(() -> assertEntry(entryOf(own, wrong), "wrong", 1, "null", "null"));
		checks.add(() -> assertCatDogUnits(entryOf(own, wrong), "correct", "wrong"));
		checks.add(() -> assertEntry(entryOf(own, partly), "wrong", 1, "null", "null"));
		checks.add(() -> assertCatDogUnits(entryOf(own, partly), "correct", null));
		checks.add(() -> assertEntry(entryOf(own, three), "wrong", 3, both, "[\"wrong\", \"wrong\"]"));
		checks.add(() -> assertCatDogUnits(entryOf(own, three), "wrong", "wrong"));
		checks.add(() -> assertEntry(entryOf(own, edited), "wrong", 1, "null", "null"));
		checks.add(() -> assertCatDogUnits(entryOf(own, edited), "correct", "wrong"));
		checks.add(() -> assertTrue(entryOf(own, edited).get("itemChanged").asBoolean()));
		checks.add(() -> assertFalse(entryOf(own, right).get("itemChanged").asBoolean()));
		for (JsonNode entry : List.of(entryOf(own, returned), inHomework)) {
			checks.add(() -> assertEntry(entry, "wrong", 1, "null", "null"));
			checks.add(() -> assertCatDogUnits(entry, "wrong", "correct"));
			checks.add(() -> assertEquals("Look again", entry.get("comment").asString()));
		}
		// and the teacher sees every list, and the accepted answer of every unit
		Map<UUID, List<String>> marks = Map.of(
				right, List.of("correct", "correct"),
				wrong, List.of("correct", "wrong"),
				partly, List.of("correct", "wrong"),
				three, List.of("wrong", "wrong"),
				edited, List.of("correct", "wrong"),
				returned, List.of("wrong", "correct"));
		for (UUID item : items) {
			checks.add(() -> {
				JsonNode entry = entryOf(seen, item);
				List<String> expected = marks.get(item);
				String result = item.equals(right) ? "correct" : "wrong";
				int attempts = item.equals(three) ? 3 : 1;
				assertEntry(entry, result, attempts, both,
						"[\"" + expected.get(0) + "\", \"" + expected.get(1) + "\"]");
				assertKeys(entry, "0", "1");
				String first = expected.get(0);
				String second = item.equals(partly) ? null : expected.get(1);
				assertUnit(entry, "0", first, 0, 2, "correct".equals(first), List.of("cat"));
				assertUnit(entry, "1", second, 0, 2, "correct".equals(second), List.of("dog"));
			});
		}
		checks.add(() -> assertEquals(rows, wholeAnswerRows()));
		assertAll(checks);
	}

	@Test
	@DisplayName("[answers/R31-S25] The first submit on an old answer keeps right units")
	void theFirstSubmitOnAnOldAnswerKeepsRightUnits() {
		// given an old wrong row with 3 of 3 attempts, a right, a wrong and an empty gap
		Setup s = englishSetup();
		UUID item = gaps(s, "Animals", "cat", "dog", "fox");
		setMaxAttempts(item, 3);
		old(s, item, "wrong", "[\"cat\", \"cow\", \"\"]", 3);
		TestClient student = loggedInAs(STUDENT);

		// when the student submits new values for the first two and "" for the third
		Response response = put(student, s, item, "[\"cap\", \"pig\", \"\"]");

		// then the first keeps its value with 0 attempts, the second is checked with 1, attempts is 1, complete true
		JsonNode body = ok(response);
		assertAll(
				() -> assertResult(body, "wrong"),
				() -> assertKeys(body, "0", "1", "2"),
				() -> assertUnit(body, "0", "correct", 0, 3, true, List.of("cat")),
				() -> assertUnit(body, "1", "wrong", 1, 3, false, null),
				() -> assertUnit(body, "2", null, 0, 3, false, null),
				() -> assertComplete(body),
				() -> assertStored(s, item, "wrong", "[\"cat\", \"pig\", \"\"]", 1),
				() -> assertUnitState(s, item, "{\"0\": {\"n\": 0, \"ok\": true}, \"1\": {\"n\": 1, \"ok\": false}}",
						true),
				() -> assertEquals(1, entryOf(lessonEntries(student, s, 1), item).get("attempts").asInt()));
	}

	@Test
	@DisplayName("[answers/R31-S27] A redo item opens used-up units and hides their answers")
	void aRedoItemOpensUsedUpUnitsAndHidesTheirAnswers() {
		// given a returned homework with a redo item with a limit of 1, a right gap and a wrong used-up one
		Setup s = englishSetup();
		UUID item = gaps(s, "Animals", "cat", "dog");
		setMaxAttempts(item, 1);
		old(s, item, "wrong", "[\"cat\", \"cow\"]", 1);
		UUID homework = redoHomework(s, item);
		TestClient student = loggedInAs(STUDENT);

		// when the student reads, submits new values for both, sends and reads again
		JsonNode before = entryOf(lessonEntries(student, s, 1), item);
		JsonNode beforeInHomework = homeworkAnswer(student, homework, item);
		testClock().advance(LATER);
		Response submitted = put(student, s, item, "[\"cap\", \"pig\"]");
		Response sent = sendHomework(student, homework);
		JsonNode after = entryOf(lessonEntries(student, s, 1), item);
		JsonNode afterInHomework = homeworkAnswer(student, homework, item);

		// then the wrong gap is open at first, is checked and counted, and the finished units show after the send
		List<Executable> checks = new ArrayList<>();
		for (JsonNode entry : List.of(before, beforeInHomework)) {
			checks.add(() -> assertUnit(entry, "0", "correct", 0, 1, true, List.of("cat")));
			checks.add(() -> assertUnit(entry, "1", "wrong", 0, 1, false, null));
			checks.add(() -> assertEntry(entry, "wrong", 1, "null", "null"));
		}
		checks.add(() -> {
			JsonNode body = ok(submitted);
			assertResult(body, "wrong");
			assertUnit(body, "0", "correct", 0, 1, true, List.of("cat"));
			assertUnit(body, "1", "wrong", 1, 1, false, null);
		});
		checks.add(() -> assertNoContentBody(sent));
		checks.add(() -> assertStored(s, item, "wrong", "[\"cat\", \"pig\"]", 1));
		for (JsonNode entry : List.of(after, afterInHomework)) {
			checks.add(() -> assertUnit(entry, "0", "correct", 0, 1, true, List.of("cat")));
			checks.add(() -> assertUnit(entry, "1", "wrong", 1, 1, true, List.of("dog")));
			checks.add(() -> assertEntry(entry, "wrong", 1, "[[\"cat\"], [\"dog\"]]", "[\"correct\", \"wrong\"]"));
		}
		assertAll(checks);
	}

	@Test
	@DisplayName("[answers/R31-S28] No accepted answer of an open unit reaches the student")
	void noAcceptedAnswerOfAnOpenUnitReachesTheStudent() {
		// given a test item and a three-column sort item with a limit of 3, both in a homework
		Setup s = englishSetup();
		UUID test = itemOf(s, "test", "Quiz", ChoicePayloads.json(ChoicePayloads.payload(
				question("First", option("alpha", true), option("beta", false), option("gamma", false)),
				question("Second", option("delta", true), option("epsilon", false), option("zeta", false)),
				question("Third", option("eta", true), option("theta", false), option("iota", false)))));
		UUID sort = itemOf(s, "sort", "Words", SortPayloads.json(SortPayloads.payload(
				column("Fruit", "apple", "pear"),
				column("Vegetable", "carrot"),
				column("Drink", "milk"))));
		setMaxAttempts(test, 3);
		setMaxAttempts(sort, 3);
		UUID homework = homeworkOf(s.teacher(), s.course(), s.student(), "new", test, sort);
		TestClient student = loggedInAs(STUDENT);

		// when each is answered with a right, a wrong open and an empty unit, then read by the student and teacher
		Response testSubmitted = put(student, s, test, "[[0], [1], null]");
		Response sortSubmitted = put(student, s, sort, "[[\"apple\"], [\"pear\"], []]");
		JsonNode own = lessonEntries(student, s, 2);
		JsonNode testInHomework = homeworkAnswer(student, homework, test);
		JsonNode sortInHomework = homeworkAnswer(student, homework, sort);
		JsonNode seen = teacherEntries(s, 2);

		// then the student sees accepted answers only in finished units, and no entry-level list
		List<Executable> checks = new ArrayList<>();
		List<JsonNode> testViews = new ArrayList<>(List.of(entryOf(own, test), testInHomework));
		List<JsonNode> sortViews = new ArrayList<>(List.of(entryOf(own, sort), sortInHomework));
		checks.add(() -> assertStudentTestUnits(ok(testSubmitted)));
		checks.add(() -> assertStudentSortUnits(ok(sortSubmitted)));
		testViews.forEach(entry -> checks.add(() -> assertStudentTestUnits(entry)));
		sortViews.forEach(entry -> checks.add(() -> assertStudentSortUnits(entry)));
		for (JsonNode entry : List.of(entryOf(own, test), testInHomework, entryOf(own, sort), sortInHomework)) {
			checks.add(() -> assertEquals(json("null"), entry.get("acceptedAnswers"), "accepted of " + entry));
			checks.add(() -> assertEquals(json("null"), entry.get("marks"), "marks of " + entry));
		}
		// and the teacher sees all, with no null element in an entry-level list
		checks.add(() -> {
			JsonNode entry = entryOf(seen, test);
			assertEquals(json("[[\"alpha\"], [\"delta\"], [\"eta\"]]"), entry.get("acceptedAnswers"));
			assertEquals(json("[\"correct\", \"wrong\", \"wrong\"]"), entry.get("marks"));
			assertKeys(entry, "0", "1", "2");
			assertUnit(entry, "0", "correct", 1, 2, true, List.of("alpha"));
			assertUnit(entry, "1", "wrong", 1, 2, false, List.of("delta"));
			assertUnit(entry, "2", null, 0, 2, false, List.of("eta"));
		});
		checks.add(() -> {
			JsonNode entry = entryOf(seen, sort);
			assertEquals(json("[[\"Fruit\"], [\"Fruit\"]]"), entry.get("acceptedAnswers"));
			assertEquals(json("[\"correct\", \"wrong\"]"), entry.get("marks"));
			assertEquals(4, entry.path("units").size(), "units of " + entry);
			assertUnit(entry, "apple", "correct", 1, 2, true, List.of("Fruit"));
			assertUnit(entry, "pear", "wrong", 1, 2, false, List.of("Fruit"));
			assertUnit(entry, "carrot", null, 0, 2, false, List.of("Vegetable"));
			assertUnit(entry, "milk", null, 0, 2, false, List.of("Drink"));
		});
		assertAll(checks);
	}

	private static void assertStudentTestUnits(JsonNode view) {
		assertKeys(view, "0", "1", "2");
		assertUnit(view, "0", "correct", 1, 2, true, List.of("alpha"));
		assertUnit(view, "1", "wrong", 1, 2, false, null);
		assertUnit(view, "2", null, 0, 2, false, null);
	}

	private static void assertStudentSortUnits(JsonNode view) {
		assertEquals(4, view.path("units").size(), "units of " + view);
		assertUnit(view, "apple", "correct", 1, 2, true, List.of("Fruit"));
		assertUnit(view, "pear", "wrong", 1, 2, false, null);
		assertUnit(view, "carrot", null, 0, 2, false, null);
		assertUnit(view, "milk", null, 0, 2, false, null);
	}

	@Test
	@DisplayName("[answers/R31-S29] The kept review survives the next checked unit")
	void theKeptReviewSurvivesTheNextCheckedUnit() {
		// given a wrong two-gap answer with a teacher's comment
		Setup s = englishSetup();
		UUID item = gaps(s, "Animals", "cat", "dog");
		old(s, item, "wrong", "[\"cow\", \"pig\"]", 1);
		Instant answered = submittedAtOf(s, item);
		Instant commented = Instant.now(clock).truncatedTo(ChronoUnit.MILLIS);
		setComment(s.student(), item, "Once more", commented);
		TestClient student = loggedInAs(STUDENT);

		// when the student submits one gap and then the other
		testClock().advance(LATER);
		Response first = put(student, s, item, "[\"cat\", \"\"]");
		testClock().advance(LATER);
		Response second = put(student, s, item, "[\"\", \"dog\"]");
		JsonNode previous = entryOf(lessonEntries(student, s, 1), item).get("previous");

		// then previous still holds the review of the answer from before the first submit
		assertAll(
				() -> first.then().statusCode(200),
				() -> assertResult(ok(second), "correct"),
				() -> assertStored(s, item, "correct", "[\"cat\", \"dog\"]", 1),
				() -> assertEquals("Once more", previous.get("comment").asString()),
				() -> assertEquals(commented, instantOf(previous.get("commentedAt"))),
				() -> assertEquals(answered, instantOf(previous.get("answerSubmittedAt"))),
				// the system's own result is never kept (R21), and the teacher gave no verdict
				() -> assertEquals(json("null"), previous.get("result")),
				() -> assertEquals("null", textOf(s, item, "comment_text")));
	}

	@Test
	@DisplayName("[answers/R31-S35] A redo item of an edited payload with nothing filled in")
	void aRedoItemOfAnEditedPayloadWithNothingFilledIn() {
		// given a redo item with a stored two-gap answer and a comment, then an edit of its payload
		Setup s = englishSetup();
		UUID item = gaps(s, "Animals", "cat", "dog");
		old(s, item, "wrong", "[\"cat\", \"cow\"]", 2);
		setComment(s.student(), item, "Once more", Instant.now(clock));
		redoHomework(s, item);
		editPayload(item, gapFillPayload(gap("fox"), gap("owl")));
		Instant before = submittedAtOf(s, item);
		String snapshot = readAnswer(s.student(), item).snapshot();
		testClock().advance(LATER);
		TestClient student = loggedInAs(STUDENT);

		// when the student submits two empty gaps
		Response response = put(student, s, item, "[\"\", \"\"]");
		JsonNode entry = entryOf(lessonEntries(student, s, 1), item);

		// then the time is new, the answer and counts are unchanged, the comment is kept and the item is changed
		assertAll(
				() -> assertEquals(before.plus(LATER), timeOf(ok(response))),
				() -> assertEquals(before.plus(LATER), submittedAtOf(s, item)),
				() -> assertStored(s, item, "wrong", "[\"cat\", \"cow\"]", 2),
				() -> assertEquals("null", textOf(s, item, "unit_attempts")),
				() -> assertEquals(1, readAnswer(s.student(), item).itemVersion()),
				() -> assertEquals(snapshot, readAnswer(s.student(), item).snapshot()),
				() -> assertEquals("Once more", textOf(s, item, "previous_comment")),
				() -> assertEquals("null", textOf(s, item, "comment_text")),
				() -> assertTrue(entry.get("itemChanged").asBoolean()));
	}

	private static Instant timeOf(JsonNode response) {
		return instantOf(response.get("submittedAt"));
	}

	@Test
	@DisplayName("[answers/R31-S37] An old correct answer stays correct after any submit")
	void anOldCorrectAnswerStaysCorrectAfterAnySubmit() {
		// given old correct answers to items with the gaps (non-breaking space) and "cat", one with a first value ""
		Setup s = englishSetup();
		UUID blank = gaps(s, "Blank", "\u00a0", "cat");
		UUID empty = gaps(s, "Empty", "\u00a0", "cat");
		old(s, blank, "correct", "[\"\u00a0\", \"cat\"]", 1);
		old(s, empty, "correct", "[\"\", \"cat\"]", 1);
		List<String> rows = wholeAnswerRows();
		testClock().advance(LATER);
		TestClient student = loggedInAs(STUDENT);

		// when the student submits other values for both gaps and then two empty ones to each
		List<Response> responses = new ArrayList<>();
		for (UUID item : List.of(blank, empty)) {
			responses.add(put(student, s, item, "[\"cow\", \"pig\"]"));
			responses.add(put(student, s, item, "[\"\", \"\"]"));
		}

		// then every response is correct and complete and both rows are unchanged
		List<Executable> checks = new ArrayList<>();
		responses.forEach(response -> checks.add(() -> {
			JsonNode body = ok(response);
			assertResult(body, "correct");
			assertComplete(body);
		}));
		checks.add(() -> assertEquals(rows, wholeAnswerRows()));
		assertAll(checks);
	}

	@Test
	@DisplayName("[answers/R31-S39] A row with unit state and every unit right becomes correct")
	void aRowWithUnitStateAndEveryUnitRightBecomesCorrect() {
		// given a wrong two-gap row whose unit state has both gaps right, counted 1 and 2
		Setup s = englishSetup();
		UUID item = gaps(s, "Animals", "cat", "dog");
		String units = "{\"0\": {\"n\": 1, \"ok\": true}, \"1\": {\"n\": 2, \"ok\": true}}";
		createUnitAnswer(s.student(), item, "wrong", "[\"cat\", \"dog\"]", units, true, 2);
		Instant before = submittedAtOf(s, item);
		testClock().advance(LATER);
		TestClient student = loggedInAs(STUDENT);

		// when the student submits two empty gaps
		Response response = put(student, s, item, "[\"\", \"\"]");

		// then it is correct with a new time and the same counts
		assertAll(
				() -> assertResult(ok(response), "correct"),
				() -> assertStored(s, item, "correct", "[\"cat\", \"dog\"]", 2),
				() -> assertEquals(before.plus(LATER), submittedAtOf(s, item)),
				() -> assertUnitState(s, item, units, true));
	}

	@Test
	@DisplayName("[answers/R31-S42] An old answer of a redo item hides its lists only while it can be answered")
	void anOldAnswerOfARedoItemHidesItsListsOnlyWhileItCanBeAnswered() {
		// given old redo answers: wrong and used up with a limit, correct with a limit, wrong with no limit
		Setup s = englishSetup();
		UUID used = gaps(s, "Used", "cat", "dog");
		UUID right = gaps(s, "Right", "cat", "dog");
		UUID unlimited = gaps(s, "Unlimited", "cat", "dog");
		setMaxAttempts(used, 1);
		setMaxAttempts(right, 3);
		old(s, used, "wrong", "[\"cat\", \"cow\"]", 1);
		old(s, right, "correct", "[\"cat\", \"dog\"]", 1);
		old(s, unlimited, "wrong", "[\"cat\", \"cow\"]", 2);
		UUID homework = redoHomework(s, used, right, unlimited);
		TestClient student = loggedInAs(STUDENT);

		// when the student reads the answers and the homework
		JsonNode own = lessonEntries(student, s, 3);
		List<JsonNode> usedViews = List.of(entryOf(own, used), homeworkAnswer(student, homework, used));
		List<JsonNode> rightViews = List.of(entryOf(own, right), homeworkAnswer(student, homework, right));
		List<JsonNode> unlimitedViews = List.of(entryOf(own, unlimited),
				homeworkAnswer(student, homework, unlimited));

		// then the first has both lists null and the other two have them
		String both = "[[\"cat\"], [\"dog\"]]";
		List<Executable> checks = new ArrayList<>();
		usedViews.forEach(entry -> {
			checks.add(() -> assertEntry(entry, "wrong", 1, "null", "null"));
			checks.add(() -> assertUnit(entry, "0", "correct", 0, 1, true, List.of("cat")));
			checks.add(() -> assertUnit(entry, "1", "wrong", 0, 1, false, null));
		});
		rightViews.forEach(entry -> checks.add(
				() -> assertEntry(entry, "correct", 1, both, "[\"correct\", \"correct\"]")));
		unlimitedViews.forEach(entry -> checks.add(
				() -> assertEntry(entry, "wrong", 2, both, "[\"correct\", \"wrong\"]")));
		assertAll(checks);
	}

	@Test
	@DisplayName("[answers/R32-S2] An old answer and an answer not checked automatically stay counted")
	void anOldAnswerAndAnAnswerNotCheckedStayCounted() {
		// given an old partly filled row, a free text answer and an unchecked test with an empty question
		Setup s = englishSetup();
		UUID gapFill = gaps(s, "Animals", "cat", "dog");
		UUID essay = itemOf(s, "free-text", "Essay",
				FreeTextPayloads.json(FreeTextPayloads.payload("Describe a day.")));
		UUID test = itemOf(s, "test", "Free day", ChoicePayloads.json(UncheckedTestPayloads.unchecked(
				ChoicePayloads.payload(
						questionWith("Morning", true, option("read", false), option("cook", false)),
						questionWith("Evening", true, option("walk", false), option("paint", false))))));
		old(s, gapFill, "wrong", "[\"cow\", \"\"]", 1);
		createAnswer(s.student(), essay, "unchecked", "\"A long walk\"");
		createAnswer(s.student(), test, "unchecked", "[[0], []]");
		homeworkOf(s.teacher(), s.course(), s.student(), "new", gapFill, essay, test);
		UUID group = insertGroup(s.teacher(), "Morning");
		insertGroupMember(group, s.student());
		TestClient student = loggedInAs(STUDENT);
		TestClient teacher = loggedInAs("a@example.com");

		// when the reads are made, the student fills the filled gap of the old row, and they are made again
		List<Executable> checks = new ArrayList<>(countedChecks(s, student, teacher, group, gapFill, essay, test));
		Response response = put(student, s, gapFill, "[\"cup\", \"\"]");
		checks.add(() -> {
			JsonNode body = ok(response);
			assertResult(body, "wrong");
			assertComplete(body);
		});
		checks.add(() -> assertStored(s, gapFill, "wrong", "[\"cup\", \"\"]", 1));
		checks.add(() -> assertTrue(readUnitState(s.student(), gapFill).complete()));
		checks.addAll(countedChecks(s, student, teacher, group, gapFill, essay, test));

		// then all are complete and counted before and after
		assertAll(checks);
	}

	/** The progress, homework and group reads, made now, as checks that all three answers are complete and counted. */
	private List<Executable> countedChecks(Setup s, TestClient student, TestClient teacher, UUID group, UUID gapFill,
			UUID essay, UUID test) {
		JsonNode own = lessonEntries(student, s, 3);
		JsonNode seen = teacherEntries(s, 3);
		Response ownProgress = student.get("/api/student/courses/" + s.course() + "/progress");
		Response progress = teacher.get(
				"/api/teacher/courses/" + s.course() + "/students/" + s.student() + "/progress");
		Response list = listHomework(student);
		String lessonPath = "/api/teacher/groups/" + group + "/lessons/" + s.lesson();
		Response results = teacher.get(lessonPath + "/results");
		Response members = teacher.get(lessonPath + "/members");

		List<Executable> checks = new ArrayList<>();
		for (UUID item : List.of(gapFill, essay, test)) {
			checks.add(() -> assertComplete(entryOf(own, item)));
			checks.add(() -> assertComplete(entryOf(seen, item)));
		}
		for (Response read : List.of(ownProgress, progress)) {
			checks.add(() -> {
				JsonNode total = tree(read).get("total");
				assertEquals(
						json("{\"answerable\": 3, \"correct\": 0, \"wrong\": 1, \"unchecked\": 2, \"unanswered\": 0}"),
						total, "total of " + read.asString());
			});
		}
		checks.add(() -> assertEquals(3, okList(list, 1).get(0).get("answeredCount").asInt()));
		checks.add(() -> {
			JsonNode items = tree(results).get("items");
			assertEquals(3, items.size(), results.asString());
			for (JsonNode item : items) {
				boolean checked = gapFill.toString().equals(item.get("itemId").asString());
				assertEquals(checked ? 1 : 0, item.get("wrong").asInt(), results.asString());
				assertEquals(checked ? 0 : 1, item.get("unchecked").asInt(), results.asString());
				assertEquals(0, item.get("notAnswered").asInt(), results.asString());
			}
		});
		checks.add(() -> {
			JsonNode member = tree(members).get(0);
			assertEquals(3, member.get("answered").asInt(), members.asString());
			assertEquals(1, member.get("wrong").asInt(), members.asString());
			assertEquals(2, member.get("unchecked").asInt(), members.asString());
		});
		return checks;
	}

	@Test
	@DisplayName("Old row guard, line 'wrong or unchecked, right by today's rules': unchecked becomes correct")
	void anOldUncheckedRowThatIsRightBecomesCorrect() {
		// given an old unchecked row of a gap-fill item whose values are right
		Setup s = englishSetup();
		UUID item = gaps(s, "Animals", "cat", "dog");
		old(s, item, "unchecked", "[\"cat\", \"dog\"]", 2);
		TestClient student = loggedInAs(STUDENT);

		// when the student submits two empty gaps
		Response response = put(student, s, item, "[\"\", \"\"]");

		// then the values are kept, the result is correct and nothing is counted
		assertAll(
				() -> assertResult(ok(response), "correct"),
				() -> assertStored(s, item, "correct", "[\"cat\", \"dog\"]", 2),
				() -> assertUnitState(s, item, "{\"0\": {\"n\": 0, \"ok\": true}, \"1\": {\"n\": 0, \"ok\": true}}",
						true));
	}

	@Test
	@DisplayName("Old row guard, line 'correct, a value no longer accepted': stays correct")
	void anOldCorrectRowWithAValueNoLongerAcceptedStaysCorrect() {
		// given an old correct row holding a value that the item does not accept now
		Setup s = englishSetup();
		UUID item = gaps(s, "Animals", "cat", "dog");
		old(s, item, "correct", "[\"kitty\", \"dog\"]", 1);
		List<String> rows = wholeAnswerRows();
		testClock().advance(LATER);
		TestClient student = loggedInAs(STUDENT);

		// when the student submits other values for both gaps
		Response response = put(student, s, item, "[\"cow\", \"pig\"]");

		// then it is correct and the row is unchanged
		assertAll(
				() -> assertResult(ok(response), "correct"),
				() -> assertEquals(rows, wholeAnswerRows()));
	}

	@Test
	@DisplayName("Old row guard, line 'attempts at the limit': the wrong gap has attempts again, no value is lost")
	void aUsedUpOldRowTakesANewValueInItsWrongGap() {
		// given an old row with 2 of 2 attempts, a right, a wrong and an empty gap
		Setup s = englishSetup();
		UUID item = gaps(s, "Animals", "cat", "dog", "fox");
		setMaxAttempts(item, 2);
		old(s, item, "wrong", "[\"cat\", \"cow\", \"\"]", 2);
		List<String> rows = wholeAnswerRows();
		TestClient student = loggedInAs(STUDENT);

		// when the student submits three empty gaps, and then a new value for the right and the wrong gap
		Response empty = put(student, s, item, "[\"\", \"\", \"\"]");
		List<String> afterEmpty = wholeAnswerRows();
		Response wrongGap = put(student, s, item, "[\"cot\", \"pig\", \"\"]");

		// then the empty submit changes nothing, and the wrong gap alone is checked, counted from 1
		assertAll(
				() -> empty.then().statusCode(200),
				() -> assertEquals(rows, afterEmpty),
				() -> {
					JsonNode body = ok(wrongGap);
					assertResult(body, "wrong");
					assertUnit(body, "0", "correct", 0, 2, true, List.of("cat"));
					assertUnit(body, "1", "wrong", 1, 2, false, null);
					assertUnit(body, "2", null, 0, 2, false, null);
				},
				() -> assertStored(s, item, "wrong", "[\"cat\", \"pig\", \"\"]", 1));
	}

	@Test
	@DisplayName("Old row guard, line 'unchecked test made checked': no units, then checked from 1")
	void anOldUncheckedTestMadeCheckedIsCheckedFromOne() {
		// given an old row of an unchecked test, which the teacher then makes checked
		Setup s = englishSetup();
		Map<String, Object> checked = ChoicePayloads.payload(
				question("Morning", option("read", true), option("cook", false), option("walk", false)));
		UUID item = itemOf(s, "test", "Free day", ChoicePayloads.json(UncheckedTestPayloads.unchecked(
				ChoicePayloads.payload(
						questionWith("Morning", true, option("read", false), option("cook", false))))));
		old(s, item, "unchecked", "[[1]]", 3);
		editPayload(item, checked);
		TestClient student = loggedInAs(STUDENT);

		// when the student reads and then submits
		JsonNode before = entryOf(lessonEntries(student, s, 1), item);
		Response response = put(student, s, item, "[[1]]");

		// then the old answer has no units, and the new one is checked with 1 attempt
		assertAll(
				() -> assertEquals(json("null"), before.get("units"), "units of " + before),
				() -> assertComplete(before),
				() -> {
					JsonNode body = ok(response);
					assertResult(body, "wrong");
					assertUnit(body, "0", "wrong", 1, null, false, List.of("read"));
				},
				() -> assertStored(s, item, "wrong", "[[1]]", 1));
	}

	@Test
	@DisplayName("Old row guard, line 'item edited since': the first submit writes the sent value alone")
	void theFirstSubmitOnAnOldRowOfAnEditedItemWritesTheSentValueAlone() {
		// given an old row with 3 attempts, then an edit of the item's payload
		Setup s = englishSetup();
		UUID item = gaps(s, "Animals", "cat", "dog");
		old(s, item, "wrong", "[\"cat\", \"cow\"]", 3);
		editPayload(item, gapFillPayload(gap("fox"), gap("owl")));
		List<String> rows = wholeAnswerRows();
		TestClient student = loggedInAs(STUDENT);

		// when the student reads, submits two empty gaps, and then fills one
		JsonNode before = entryOf(lessonEntries(student, s, 1), item);
		Response empty = put(student, s, item, "[\"\", \"\"]");
		List<String> afterEmpty = wholeAnswerRows();
		Response response = put(student, s, item, "[\"fox\", \"\"]");

		// then nothing is written before there is something to check, and then only the sent value
		assertAll(
				() -> assertTrue(before.get("itemChanged").asBoolean()),
				() -> empty.then().statusCode(200),
				() -> assertEquals(rows, afterEmpty),
				() -> {
					JsonNode body = ok(response);
					assertResult(body, "wrong");
					assertComplete(body, false);
					assertUnit(body, "0", "correct", 1, null, true, List.of("fox"));
					assertUnit(body, "1", null, 0, null, false, List.of("owl"));
				},
				() -> assertStored(s, item, "wrong", "[\"fox\", \"\"]", 1),
				() -> assertUnitState(s, item, "{\"0\": {\"n\": 1, \"ok\": true}}", false));
	}

	@Test
	@DisplayName("Old row guard, line 'redo item': a submit keeps right gaps and never turns correct into wrong")
	void anOldRedoRowThatIsSubmittedKeepsItsRightGaps() {
		// given old redo rows with a limit of 1: a correct one and a wrong one with an empty gap
		Setup s = englishSetup();
		UUID right = gaps(s, "Right", "cat", "dog");
		UUID partly = gaps(s, "Partly", "cat", "dog");
		setMaxAttempts(right, 1);
		setMaxAttempts(partly, 1);
		old(s, right, "correct", "[\"cat\", \"dog\"]", 1);
		old(s, partly, "wrong", "[\"cat\", \"\"]", 1);
		redoHomework(s, right, partly);
		Instant before = submittedAtOf(s, right);
		testClock().advance(LATER);
		TestClient student = loggedInAs(STUDENT);

		// when the student submits other values to both
		Response first = put(student, s, right, "[\"cow\", \"pig\"]");
		Response second = put(student, s, partly, "[\"cot\", \"dog\"]");

		// then the correct one only gets a new time, and the other keeps "cat" and checks the empty gap
		assertAll(
				() -> assertResult(ok(first), "correct"),
				() -> assertStored(s, right, "correct", "[\"cat\", \"dog\"]", 1),
				() -> assertEquals(before.plus(LATER), submittedAtOf(s, right)),
				() -> assertResult(ok(second), "correct"),
				() -> assertStored(s, partly, "correct", "[\"cat\", \"dog\"]", 1),
				() -> assertUnitState(s, partly, "{\"0\": {\"n\": 0, \"ok\": true}, \"1\": {\"n\": 1, \"ok\": true}}",
						true));
	}

	@Test
	@DisplayName("Old row guard, homework status: rows on review and completed are read and refused unchanged")
	void oldRowsOfAHomeworkOnReviewOrCompletedAreRefusedUnchanged() {
		// given old wrong rows in a homework on review and in a completed one
		Setup s = englishSetup();
		UUID onReview = gaps(s, "On review", "cat", "dog");
		UUID completed = gaps(s, "Completed", "cat", "dog");
		old(s, onReview, "wrong", "[\"cat\", \"cow\"]", 1);
		old(s, completed, "wrong", "[\"cat\", \"cow\"]", 1);
		homeworkOf(s.teacher(), s.course(), s.student(), "on review", onReview);
		homeworkOf(s.teacher(), s.course(), s.student(), "completed", completed);
		List<String> rows = wholeAnswerRows();
		TestClient student = loggedInAs(STUDENT);

		// when the student reads and submits to both
		lessonEntries(student, s, 2);
		Response first = put(student, s, onReview, "[\"cat\", \"dog\"]");
		Response second = put(student, s, completed, "[\"cat\", \"dog\"]");

		// then both are refused and the rows are unchanged
		assertAll(
				() -> assertLocked(first),
				() -> assertLocked(second),
				() -> assertEquals(rows, wholeAnswerRows()));
	}
}
