package com.teachdash.answers.api;

import static com.teachdash.items.support.ChoicePayloads.option;
import static com.teachdash.items.support.ChoicePayloads.questionWith;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

import com.teachdash.answers.support.AnswerUnitApiTest;
import com.teachdash.answers.support.UnfinishedAnswers;
import com.teachdash.answers.support.UnfinishedAnswers.Row;
import com.teachdash.items.support.ChoicePayloads;
import com.teachdash.items.support.DropdownPayloads;
import com.teachdash.items.support.GapFillPayloads;
import com.teachdash.items.support.NumericPayloads;
import com.teachdash.items.support.ReorderPayloads;
import com.teachdash.items.support.SortPayloads;
import com.teachdash.items.support.UncheckedTestPayloads;
import com.teachdash.items.support.WordBoxPayloads;
import com.teachdash.support.TestClient;

/** answers R2 and R25: what a submit does to the unfinished answer of the item. */
class UnfinishedAnswerSubmitTest extends AnswerUnitApiTest {

	private static final String FREE_TEXT_PAYLOAD = "{\"prompt\":\"Write about your day\"}";

	private UnfinishedAnswers unfinished() {
		return new UnfinishedAnswers(jdbc, clock);
	}

	private UUID item(Open open, String type, String payloadJson, int position) {
		return createItem(open.teacher(), open.part(), type, "Item " + position, payloadJson, position, 1);
	}

	private void editPayload(UUID item, String payloadJson) {
		jdbc.sql("update items set payload = cast(:payload as jsonb), version = version + 1 where id = :item")
				.param("payload", payloadJson)
				.param("item", item)
				.update();
	}

	private void editTitle(UUID item) {
		jdbc.sql("update items set title = 'Renamed', version = version + 1 where id = :item")
				.param("item", item)
				.update();
	}

	private static String gapFill(String[]... gaps) {
		return GapFillPayloads.json(gapFillPayload(gaps));
	}

	private static Executable status(Response response, int status) {
		return () -> assertEquals(status, response.statusCode(), response.asString());
	}

	/** The row of the student for the item holds exactly the value. */
	private Executable rowHolds(UUID student, UUID item, String answerJson) {
		return () -> {
			Row row = unfinished().row(student, item);
			assertNotNull(row, "no unfinished row of item " + item);
			assertEquals(json(answerJson), json(row.answer()), "row of item " + item);
		};
	}

	private Executable noRow(UUID student, UUID item) {
		return () -> assertNull(unfinished().row(student, item), "unfinished row of item " + item);
	}

	/** The row, taken before the action, is still the same in every column. */
	private Executable rowUnchanged(Row before) {
		return () -> assertEquals(before, unfinished().row(before.studentId(), before.itemId()),
				"unfinished row of item " + before.itemId());
	}

	/** Another student with access to the lesson and an unfinished row of the item. */
	private Row otherStudentsRow(Open open, UUID student, UUID item, String answerJson) {
		unfinished().insert(student, item, answerJson);
		return unfinished().row(student, item);
	}

	private Executable answerHolds(UUID student, UUID item, String answerJson) {
		return () -> {
			AnswerRow row = readAnswer(student, item);
			assertNotNull(row, "no answer of item " + item);
			assertEquals(json(answerJson), answerOf(row), "answer of item " + item);
		};
	}

	@Test
	@DisplayName("[answers/R2-S19] A submit takes the checked and the empty units out and keeps the rest")
	void aSubmitTakesTheCheckedAndTheEmptyUnitsOutAndKeepsTheRest() {
		// given a three-gap gap-fill item with no answer and an unfinished row ["кот", "до", " "]
		Open open = openRussian("gap-fill", "Кот", gapFill(gap("кот"), gap("дом"), gap("лес")));
		unfinished().insert(open.student(), open.item(), "[\"кот\", \"до\", \" \"]");
		UUID boris = anotherOpenStudent(open, "Борис", "boris@example.com");
		Row borisRow = otherStudentsRow(open, boris, open.item(), "[\"сон\", \"сад\", \"сук\"]");
		TestClient anna = loggedInAs("anna.i@example.com");

		// when the student submits ["кот", "", ""]
		Response submitted = put(anna, open, open.item(), "[\"кот\", \"\", \"\"]");

		// then it is 200, the unfinished row holds ["", "до", ""], and the stored answer counts gap one only
		assertAll(
				status(submitted, 200),
				rowHolds(open.student(), open.item(), "[\"\", \"до\", \"\"]"),
				rowUnchanged(borisRow),
				answerHolds(open.student(), open.item(), "[\"кот\", \"\", \"\"]"),
				() -> assertEquals(json("{\"0\": {\"n\": 1, \"ok\": true}}"),
						readUnitState(open.student(), open.item()).unitAttempts()));
	}

	@Test
	@DisplayName("[answers/R2-S20] A unit that is finished or equals the stored one leaves the row")
	void aUnitThatIsFinishedOrEqualsTheStoredOneLeavesTheRow() {
		// given a three-gap item with maxAttempts 3 whose gap one is used up wrongly, gap two stored "дым" with one attempt, and an unfinished row ["x", "дым", "но"]
		Open open = openRussian("gap-fill", "Кот", gapFill(gap("кот"), gap("дом"), gap("лес")));
		setMaxAttempts(open.item(), 3);
		createUnitAnswer(open.student(), open.item(), "wrong", "[\"кит\", \"дым\", \"\"]",
				"{\"0\": {\"n\": 3, \"ok\": false}, \"1\": {\"n\": 1, \"ok\": false}}", false, 3);
		unfinished().insert(open.student(), open.item(), "[\"x\", \"дым\", \"но\"]");
		List<String> answers = wholeAnswerRows();
		TestClient anna = loggedInAs("anna.i@example.com");
		testClock().advance(Duration.ofMinutes(1));

		// when the student submits ["", "", ""]
		Response submitted = put(anna, open, open.item(), "[\"\", \"\", \"\"]");

		// then it is 200 and writes nothing, and the row holds ["", "", "но"]
		assertAll(
				status(submitted, 200),
				() -> assertEquals(answers, wholeAnswerRows()),
				rowHolds(open.student(), open.item(), "[\"\", \"\", \"но\"]"));
	}

	@Test
	@DisplayName("[answers/R2-S21] When nothing is left the row goes, also on a submit that writes nothing")
	void whenNothingIsLeftTheRowGoesAlsoOnASubmitThatWritesNothing() {
		// given a gap-fill item with a stored answer ["cat"] and an unfinished row ["cat"] created directly
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		createUnitAnswer(open.student(), open.item(), "correct", "[\"cat\"]", "{\"0\": {\"n\": 1, \"ok\": true}}",
				true, 1);
		unfinished().insert(open.student(), open.item(), "[\"cat\"]");
		UUID boris = anotherOpenStudent(open, "Boris", "boris@example.com");
		Row borisRow = otherStudentsRow(open, boris, open.item(), "[\"dog\"]");
		List<String> answers = wholeAnswerRows();
		TestClient anna = loggedInAs("anna@example.com");
		testClock().advance(Duration.ofMinutes(1));

		// when the student submits ["cat"]
		Response submitted = put(anna, open, open.item(), "[\"cat\"]");

		// then it is 200, nothing is counted and no unfinished row remains
		assertAll(
				status(submitted, 200),
				() -> assertEquals(answers, wholeAnswerRows()),
				noRow(open.student(), open.item()),
				rowUnchanged(borisRow));
	}

	@Test
	@DisplayName("[answers/R2-S22] A value the type could not read in another unit stays")
	void aValueTheTypeCouldNotReadInAnotherUnitStays() {
		// given a numeric item with two questions and an unfinished row ["5", "-"]
		Open open = openItem("numeric", "Numbers", NumericPayloads.json(NumericPayloads.payload(
				NumericPayloads.question("One?", "5", "0"), NumericPayloads.question("Two?", "7", "0"))));
		unfinished().insert(open.student(), open.item(), "[\"5\", \"-\"]");
		TestClient anna = loggedInAs("anna@example.com");

		// when the student submits ["5", null]
		Response submitted = put(anna, open, open.item(), "[\"5\", null]");

		// then it is 200, gap one is checked, and the row holds [null, "-"]
		assertAll(
				status(submitted, 200),
				() -> assertEquals(json("{\"0\": {\"n\": 1, \"ok\": true}}"),
						readUnitState(open.student(), open.item()).unitAttempts()),
				rowHolds(open.student(), open.item(), "[null, \"-\"]"));
	}

	@Test
	@DisplayName("[answers/R2-S23] Each type compares its units on the raw value and empties them in its own form")
	void eachTypeComparesItsUnitsOnTheRawValueAndEmptiesThemInItsOwnForm() {
		// given items of the types dropdown, true-false, matching, gap-fill-word-box, reorder, label-pictures, test and sort, each with no answer and an unfinished row filling two units (for sort two words)
		Open open = openItem("dropdown", "Verbs", DropdownPayloads.json(DropdownPayloads.payload(
				DropdownPayloads.text("He "), DropdownPayloads.gap(0, "goes", "go"),
				DropdownPayloads.text(" and she "), DropdownPayloads.gap(1, "sit", "sits"))));
		UUID trueFalse = item(open, "true-false", allTypePayloads().get("true-false"), 2);
		UUID matching = item(open, "matching", allTypePayloads().get("matching"), 3);
		UUID wordBox = item(open, "gap-fill-word-box", WordBoxPayloads.json(WordBoxPayloads.payload(
				WordBoxPayloads.text("She "), WordBoxPayloads.gap("walks"), WordBoxPayloads.text(" and "),
				WordBoxPayloads.gap("swims"), WordBoxPayloads.text("."))), 4);
		UUID reorder = item(open, "reorder", ReorderPayloads.json(ReorderPayloads.payload("words",
				ReorderPayloads.entry("one", "two"), ReorderPayloads.entry("three", "four"))), 5);
		UUID pictures = item(open, "label-pictures", allTypePayloads().get("label-pictures"), 6);
		UUID test = item(open, "test", ChoicePayloads.json(ChoicePayloads.payload(
				ChoicePayloads.question("One?", ChoicePayloads.optionsOf("a", "b")),
				ChoicePayloads.question("Two?", ChoicePayloads.optionsOf("c", "d")))), 7);
		UUID sort = item(open, "sort", SortPayloads.json(SortPayloads.payload(
				SortPayloads.column("Fruit", "apple", "pear"), SortPayloads.column("Colour", "red", "blue"))), 8);
		String first = "\"" + LABEL_PICTURE_LABELS.get(0) + "\"";
		String second = "\"" + LABEL_PICTURE_LABELS.get(1) + "\"";
		record Case(
				UUID item,
				String row,
				String sent,
				String rest) {
		}
		List<Case> cases = List.of(
				new Case(open.item(), "[0, 1]", "[0, null]", "[null, 1]"),
				new Case(trueFalse, "[\"false\", \"true\"]", "[\"false\", null]", "[null, \"true\"]"),
				new Case(matching, "[\"kitten\", \"puppy\"]", "[\"kitten\", null]", "[null, \"puppy\"]"),
				new Case(wordBox, "[\"walks\", \"swims\"]", "[\"walks\", null]", "[null, \"swims\"]"),
				new Case(reorder, "[[\"one\", \"two\"], [\"three\", \"four\"]]", "[[\"one\", \"two\"], null]",
						"[null, [\"three\", \"four\"]]"),
				new Case(pictures, "[" + first + ", " + second + ", null]", "[" + first + ", null, null]",
						"[null, " + second + ", null]"),
				new Case(test, "[[0], [1]]", "[[0], null]", "[null, [1]]"),
				new Case(sort, "[[\"apple\"], [\"red\"]]", "[[\"apple\"], []]", "[[], [\"red\"]]"));
		cases.forEach(c -> unfinished().insert(open.student(), c.item(), c.row()));
		TestClient anna = loggedInAs("anna@example.com");

		// when the student submits one of the two to each
		List<Response> responses = new ArrayList<>();
		cases.forEach(c -> responses.add(put(anna, open, c.item(), c.sent())));

		// then each row holds only the other unit: the submitted one is null in the first seven, and for sort the word is out of its column while the columns stay
		List<Executable> checks = new ArrayList<>();
		for (int i = 0; i < cases.size(); i++) {
			Case c = cases.get(i);
			checks.add(status(responses.get(i), 200));
			checks.add(answerHolds(open.student(), c.item(), c.sent()));
			checks.add(rowHolds(open.student(), c.item(), c.rest()));
		}
		assertAll(checks);
	}

	@Test
	@DisplayName("[answers/R2-S24] A test selection in another order differs and an empty selection is a value")
	void aTestSelectionInAnotherOrderDiffersAndAnEmptySelectionIsAValue() {
		// given a test item with two questions, the first multiple with one right option and the second with none, a stored wrong answer [[0, 1], null] and an unfinished row [[1, 0], []]
		Open open = openItem("test", "Quiz", ChoicePayloads.json(ChoicePayloads.payload(
				questionWith("One?", true, option("a", true), option("b", false)),
				questionWith("Two?", false, option("c", false), option("d", false)))));
		createUnitAnswer(open.student(), open.item(), "wrong", "[[0, 1], null]",
				"{\"0\": {\"n\": 1, \"ok\": false}}", false, 1);
		unfinished().insert(open.student(), open.item(), "[[1, 0], []]");
		List<String> answers = wholeAnswerRows();
		Row before = unfinished().row(open.student(), open.item());
		TestClient anna = loggedInAs("anna@example.com");
		testClock().advance(Duration.ofMinutes(1));

		// when the student submits [[0, 1], null], and then [[0, 1], []]
		Response first = put(anna, open, open.item(), "[[0, 1], null]");
		List<String> answersAfterFirst = wholeAnswerRows();
		Row rowAfterFirst = unfinished().row(open.student(), open.item());
		Response second = put(anna, open, open.item(), "[[0, 1], []]");

		// then the first submit writes nothing and the row is unchanged; the second checks question two and the row holds [[1, 0], null]
		assertAll(
				status(first, 200),
				() -> assertEquals(answers, answersAfterFirst),
				() -> assertEquals(before, rowAfterFirst),
				status(second, 200),
				answerHolds(open.student(), open.item(), "[[0, 1], []]"),
				() -> assertEquals(1,
						readUnitState(open.student(), open.item()).unitAttempts().path("1").path("n").asInt()),
				rowHolds(open.student(), open.item(), "[[1, 0], null]"));
	}

	@Test
	@DisplayName("[answers/R2-S25] A value of the wrong shape is kept whole")
	void aValueOfTheWrongShapeIsKeptWhole() {
		// given a two-gap item with no answer and an unfinished row ["a"]
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"), gap("dog"));
		unfinished().insert(open.student(), open.item(), "[\"a\"]");
		Row before = unfinished().row(open.student(), open.item());
		TestClient anna = loggedInAs("anna@example.com");
		testClock().advance(Duration.ofMinutes(1));

		// when the student submits ["x", ""]
		Response submitted = put(anna, open, open.item(), "[\"x\", \"\"]");

		// then it is 200 and the unfinished row is unchanged
		assertAll(
				status(submitted, 200),
				answerHolds(open.student(), open.item(), "[\"x\", \"\"]"),
				() -> assertEquals(before, unfinished().row(open.student(), open.item())));
	}

	@Test
	@DisplayName("[answers/R2-S26] A row for other content that equals the sent value goes")
	void aRowForOtherContentThatEqualsTheSentValueGoes() {
		// given a two-gap item with no answer and an unfinished row ["a", "b"] saved before a payload edit
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"), gap("dog"));
		unfinished().insert(open.student(), open.item(), "[\"a\", \"b\"]");
		editPayload(open.item(), gapFill(gap("cow"), gap("hen")));
		TestClient anna = loggedInAs("anna@example.com");

		// when the student submits ["a", "b"]
		Response submitted = put(anna, open, open.item(), "[\"a\", \"b\"]");

		// then it is 200 and no unfinished row remains
		assertAll(
				status(submitted, 200),
				noRow(open.student(), open.item()));
	}

	@Test
	@DisplayName("[answers/R2-S27] A submit of an item not checked automatically deletes the row")
	void aSubmitOfAnItemNotCheckedAutomaticallyDeletesTheRow() {
		// given unfinished rows of a free-text item ("old") and an unchecked test
		Open open = openItem("free-text", "Day", FREE_TEXT_PAYLOAD);
		UUID test = item(open, "test",
				ChoicePayloads.json(UncheckedTestPayloads.unchecked(UncheckedTestPayloads.freeDayEnglish())), 2);
		unfinished().insert(open.student(), open.item(), "\"old\"");
		unfinished().insert(open.student(), test, "[[1]]");
		UUID boris = anotherOpenStudent(open, "Boris", "boris@example.com");
		Row borisText = otherStudentsRow(open, boris, open.item(), "\"mine\"");
		Row borisTest = otherStudentsRow(open, boris, test, "[[0]]");
		TestClient anna = loggedInAs("anna@example.com");

		// when the student submits "new text" and a selection
		Response text = put(anna, open, open.item(), "\"new text\"");
		Response selection = put(anna, open, test, "[[0]]");

		// then both are 200 and no unfinished row remains
		assertAll(
				status(text, 200),
				status(selection, 200),
				noRow(open.student(), open.item()),
				noRow(open.student(), test),
				rowUnchanged(borisText),
				rowUnchanged(borisTest));
	}

	@Test
	@DisplayName("[answers/R2-S28] A refused submit keeps the row")
	void aRefusedSubmitKeepsTheRow() {
		// given a gap-fill item with an unfinished row, one locked by homework with a row and one of a closed lesson with a row
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID locked = createGapFillItem(open.teacher(), open.part(), "Locked", 2, 1, gap("cat"));
		createHomework(open.teacher(), open.course(), open.student(), null, null, null, "on review",
				java.time.Instant.now(clock), locked);
		UUID shutLesson = createLesson(open.teacher(), open.course(), "Shut", 2);
		UUID shut = createGapFillItem(open.teacher(), createPart(open.teacher(), shutLesson, "Shut part", 1), "Shut",
				1, 1, gap("cat"));
		for (UUID item : List.of(open.item(), locked, shut)) {
			unfinished().insert(open.student(), item, "[\"ca\"]");
		}
		List<Row> rows = unfinished().all();
		TestClient anna = loggedInAs("anna@example.com");
		String valid = body("[\"cat\"]");
		String over = valid + " ".repeat(65537 - valid.length());

		// when the student submits a body over 64 KiB, an invalid value and a valid value to the first, the second and the third
		Response tooLarge = submitRaw(anna, open.course(), open.lesson(), open.item(), over);
		Response invalid = put(anna, open, open.item(), "5");
		Response lockedSubmit = put(anna, open, locked, "[\"cat\"]");
		Response closed = submitRaw(anna, open.course(), shutLesson, shut, valid);

		// then the responses are 413, 400, 409 and 404 and every row is unchanged
		assertAll(
				status(tooLarge, 413),
				status(invalid, 400),
				status(lockedSubmit, 409),
				status(closed, 404),
				() -> assertEquals(rows, unfinished().all()));
	}

	@Test
	@DisplayName("[answers/R2-S29] A title-only edit does not count as other content")
	void aTitleOnlyEditDoesNotCountAsOtherContent() {
		// given a two-gap item with an unfinished row ["a", "b"] saved before its title was edited
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"), gap("dog"));
		unfinished().insert(open.student(), open.item(), "[\"a\", \"b\"]");
		editTitle(open.item());
		TestClient anna = loggedInAs("anna@example.com");

		// when the student submits ["a", ""]
		Response submitted = put(anna, open, open.item(), "[\"a\", \"\"]");

		// then the row holds ["", "b"]
		assertAll(
				status(submitted, 200),
				rowHolds(open.student(), open.item(), "[\"\", \"b\"]"));
	}

	@Test
	@DisplayName("[answers/R2-S30] A submit that writes the answer keeps a row saved for other content, of unknown content")
	void aSubmitThatWritesTheAnswerKeepsARowSavedForOtherContentOfUnknownContent() {
		// given a two-gap item with no answer and an unfinished row ["a", "b"] saved before a payload edit
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"), gap("dog"));
		unfinished().insert(open.student(), open.item(), "[\"a\", \"b\"]");
		// and another student's row for that item, saved before the edit too
		UUID boris = anotherOpenStudent(open, "Boris", "boris@example.com");
		Row borisRow = otherStudentsRow(open, boris, open.item(), "[\"m\", \"n\"]");
		editPayload(open.item(), gapFill(gap("cow"), gap("hen")));
		// and a used-up redo item of a returned homework with a stored answer for its present payload and a row ["a", "b"], not equal to it, saved before that payload
		UUID redo = createGapFillItem(open.teacher(), open.part(), "Redo", 2, 1, gap("cat"), gap("dog"));
		unfinished().insert(open.student(), redo, "[\"a\", \"b\"]");
		editPayload(redo, gapFill(gap("cow"), gap("hen")));
		setMaxAttempts(redo, 1);
		createUnitAnswer(open.student(), redo, "wrong", "[\"k\", \"l\"]",
				"{\"0\": {\"n\": 1, \"ok\": false}, \"1\": {\"n\": 1, \"ok\": false}}", true, 1);
		UUID homework = createHomework(open.teacher(), open.course(), open.student(), null, null, null, "returned",
				java.time.Instant.now(clock), redo);
		setItemState(homework, redo, "redo");
		java.time.Instant redoSubmittedAt = readAnswer(open.student(), redo).submittedAt();
		TestClient anna = loggedInAs("anna@example.com");
		testClock().advance(Duration.ofMinutes(1));

		// when the student submits ["x", ""] to the first and the stored value again to the second, then ["y", ""] to the first, reads the unfinished answers, and saves ["", "c"] to the first
		Response first = put(anna, open, open.item(), "[\"x\", \"\"]");
		AnswerRow afterFirst = readAnswer(open.student(), open.item());
		Response again = put(anna, open, redo, "[\"k\", \"l\"]");
		Response third = put(anna, open, open.item(), "[\"y\", \"\"]");
		Response read = anna.get(UnfinishedAnswers.studentReadPath(open.course(), open.lesson()));
		Row firstBeforeSave = unfinished().row(open.student(), open.item());
		Row redoBeforeSave = unfinished().row(open.student(), redo);
		Response saved = anna.put(UnfinishedAnswers.itemPath(open.course(), open.lesson(), open.item()),
				body("[\"\", \"c\"]"));

		// then every submit is 200 and writes the answer
		// and before the save both rows hold their values with no item payload and the read returns them with itemChanged true
		// and after the save the first row holds ["", "c"] with the present payload
		// and the other student's row is unchanged, with the payload it was saved for
		assertAll(
				status(first, 200),
				() -> assertEquals(json("[\"x\", \"\"]"), answerOf(afterFirst)),
				status(again, 200),
				() -> assertNotEquals(redoSubmittedAt, readAnswer(open.student(), redo).submittedAt()),
				status(third, 200),
				answerHolds(open.student(), open.item(), "[\"y\", \"\"]"),
				() -> assertUnknownContent(firstBeforeSave),
				() -> assertUnknownContent(redoBeforeSave),
				() -> assertChangedEntries(read, open.item(), redo),
				status(saved, 204),
				rowHolds(open.student(), open.item(), "[\"\", \"c\"]"),
				() -> assertEquals(storedPayload(open.item()),
						json(unfinished().row(open.student(), open.item()).itemPayload())),
				rowUnchanged(borisRow));
	}

	private static void assertUnknownContent(Row row) {
		assertNotNull(row, "no unfinished row");
		assertEquals(json("[\"a\", \"b\"]"), json(row.answer()));
		assertNull(row.itemPayload(), "item payload of the row");
	}

	/** The read has exactly the two items, each with the value ["a", "b"] and itemChanged true. */
	private static void assertChangedEntries(Response read, UUID first, UUID second) {
		assertEquals(200, read.statusCode(), read.asString());
		JsonNode entries = tree(read);
		assertEquals(2, entries.size(), read.asString());
		List<String> items = new ArrayList<>();
		for (JsonNode entry : entries) {
			items.add(entry.get("itemId").asString());
			assertEquals(json("[\"a\", \"b\"]"), entry.get("answer"));
			assertEquals(json("true"), entry.get("itemChanged"));
		}
		assertEquals(java.util.Set.of(first.toString(), second.toString()), java.util.Set.copyOf(items));
	}

	@Test
	@DisplayName("[answers/R2-S31] A submit that writes nothing keeps a row saved for other content")
	void aSubmitThatWritesNothingKeepsARowSavedForOtherContent() {
		// given a two-gap item with no answer and an unfinished row ["a", "b"] saved before a payload edit
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"), gap("dog"));
		unfinished().insert(open.student(), open.item(), "[\"a\", \"b\"]");
		Row before = unfinished().row(open.student(), open.item());
		editPayload(open.item(), gapFill(gap("cow"), gap("hen")));
		TestClient anna = loggedInAs("anna@example.com");
		testClock().advance(Duration.ofMinutes(1));

		// when the student submits ["", ""]
		Response submitted = put(anna, open, open.item(), "[\"\", \"\"]");

		// then it is 200, no answer is stored and the unfinished row is unchanged, with the payload it was saved for
		assertAll(
				() -> assertNothingStored(submitted),
				() -> assertEquals(0, countAnswers()),
				() -> assertEquals(before, unfinished().row(open.student(), open.item())));
	}

	@Test
	@DisplayName("[answers/R2-S32] An answer to other content takes no unit out of the row")
	void anAnswerToOtherContentTakesNoUnitOutOfTheRow() {
		// given a two-gap item with maxAttempts 1 and a wrong answer ["a", "x"] with both attempts used, its gaps then edited, and an unfinished row ["a", "b"] saved for the present payload
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"), gap("dog"));
		setMaxAttempts(open.item(), 1);
		TestClient anna = loggedInAs("anna@example.com");
		put(anna, open, open.item(), "[\"a\", \"x\"]").then().statusCode(200);
		editPayload(open.item(), gapFill(gap("cow"), gap("hen")));
		unfinished().insert(open.student(), open.item(), "[\"a\", \"b\"]");
		Row before = unfinished().row(open.student(), open.item());
		List<String> answers = wholeAnswerRows();
		testClock().advance(Duration.ofMinutes(1));

		// when the student submits ["", ""]
		Response submitted = put(anna, open, open.item(), "[\"\", \"\"]");

		// then it is 200, and the stored answer and the unfinished row are unchanged
		assertAll(
				status(submitted, 200),
				() -> assertEquals(1, answers.size()),
				() -> assertEquals(answers, wholeAnswerRows()),
				rowUnchanged(before));
	}

	@Test
	@DisplayName("[answers/R2-S33] A used-up unit of a redo item is not finished and stays in the row")
	void aUsedUpUnitOfARedoItemIsNotFinishedAndStaysInTheRow() {
		// given a two-gap item with maxAttempts 1 and the state redo in a returned homework, a wrong answer ["x", "y"] with both attempts used, and an unfinished row ["a", "b"] of the same content
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"), gap("dog"));
		setMaxAttempts(open.item(), 1);
		TestClient anna = loggedInAs("anna@example.com");
		put(anna, open, open.item(), "[\"x\", \"y\"]").then().statusCode(200);
		UUID homework = createHomework(open.teacher(), open.course(), open.student(), null, null, null, "returned",
				java.time.Instant.now(clock), open.item());
		setItemState(homework, open.item(), "redo");
		unfinished().insert(open.student(), open.item(), "[\"a\", \"b\"]");
		int attempts = storedAttempts(open.student(), open.item());
		testClock().advance(Duration.ofMinutes(1));

		// when the student submits ["x", "y"] again
		Response submitted = put(anna, open, open.item(), "[\"x\", \"y\"]");

		// then it is 200, no attempt is counted and the unfinished row still holds ["a", "b"]
		assertAll(
				status(submitted, 200),
				() -> assertEquals(1, attempts),
				() -> assertEquals(attempts, storedAttempts(open.student(), open.item())),
				rowHolds(open.student(), open.item(), "[\"a\", \"b\"]"));
	}
}
