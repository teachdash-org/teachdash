package com.teachdash.answers.api;

import static com.teachdash.items.support.MatchingPayloads.pair;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import com.teachdash.answers.support.AnswerUnitApiTest;
import com.teachdash.items.support.ChoicePayloads;
import com.teachdash.items.support.DropdownPayloads;
import com.teachdash.items.support.GapFillPayloads;
import com.teachdash.items.support.LabelPicturesPayloads;
import com.teachdash.items.support.MatchingPayloads;
import com.teachdash.items.support.TrueFalsePayloads;
import com.teachdash.items.support.WordBoxPayloads;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** answers R31: what a submit merges into a stored answer, per unit. */
class AnswerUnitSubmitTest extends AnswerUnitApiTest {

	private static final String PAIRS = MatchingPayloads.json(MatchingPayloads.payload(
			pair("Зверь", "ёж"), pair("Дерево", "ёлка"), pair("Здание", "дом")));

	@Test
	@DisplayName("[answers/R31-S14] Finished units ignore a new value while others are checked")
	void finishedUnitsIgnoreANewValue() {
		// given a gap-fill item with a limit of 1, a right first gap, a wrong second and an empty third
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"), gap("dog"), gap("fox"));
		setMaxAttempts(open.item(), 1);
		createUnitAnswer(open.student(), open.item(), "wrong", "[\"cat\", \"cow\", \"\"]",
				"{\"0\": {\"n\": 1, \"ok\": true}, \"1\": {\"n\": 1, \"ok\": false}}", false, 1);
		TestClient anna = loggedInAs("anna@example.com");

		// when the student submits other values for the first two and a value for the third
		Response submitted = put(anna, open, open.item(), "[\"cot\", \"dog\", \"fox\"]");

		// then the finished gaps keep their values and counts, the third is checked and counted
		JsonNode response = ok(submitted);
		assertEquals(json("[\"cat\", \"cow\", \"fox\"]"), storedAnswer(open, open.item()));
		assertEquals(json("{\"0\": {\"n\": 1, \"ok\": true}, \"1\": {\"n\": 1, \"ok\": false}, "
				+ "\"2\": {\"n\": 1, \"ok\": true}}"), readUnitState(open.student(), open.item()).unitAttempts());
		assertUnit(response, "0", "correct", 1, 1, true, List.of("cat"));
		assertUnit(response, "1", "wrong", 1, 1, true, List.of("dog"));
		assertUnit(response, "2", "correct", 1, 1, true, List.of("fox"));
		assertResult(response, "wrong");
		assertComplete(response);
	}

	@Test
	@DisplayName("[answers/R31-S15] Without a limit a wrong unit is checked at every new value")
	void withoutALimitAWrongUnitIsCheckedAtEveryNewValue() {
		// given a three-option dropdown gap with no limit
		Open open = openRussian("dropdown", "Глаголы", DropdownPayloads.json(DropdownPayloads.payload(
				DropdownPayloads.text("Она "), DropdownPayloads.gap(1, "был", "была", "были"))));
		TestClient anna = loggedInAs("anna.i@example.com");

		// when the student submits one wrong option, the other wrong one, then the first again
		List<Response> responses = new ArrayList<>();
		List<JsonNode> stored = new ArrayList<>();
		for (String answer : List.of("[0]", "[2]", "[0]")) {
			responses.add(put(anna, open, open.item(), answer));
			stored.add(storedAnswer(open, open.item()));
		}

		// then every submit is 200, counted and stored, and the accepted answer is given after each check
		for (int i = 0; i < responses.size(); i++) {
			assertUnit(ok(responses.get(i)), "0", "wrong", i + 1, null, false, List.of("была"));
		}
		assertEquals(List.of(json("[0]"), json("[2]"), json("[0]")), stored);
	}

	@Test
	@DisplayName("[answers/R31-S16] The limit below n-1 and a changed limit")
	void theLimitBelowNMinusOneAndAChangedLimit() {
		// given a five-option dropdown gap with a limit of 1, answered wrong
		Open open = openRussian("dropdown", "Глаголы", DropdownPayloads.json(DropdownPayloads.payload(
				DropdownPayloads.text("Она "), DropdownPayloads.gap(0, "шла", "шёл", "шли", "идёт", "иду"))));
		setMaxAttempts(open.item(), 1);
		createUnitAnswer(open.student(), open.item(), "wrong", "[1]", "{\"0\": {\"n\": 1, \"ok\": false}}", true, 1);
		TestClient anna = loggedInAs("anna.i@example.com");
		TestClient teacher = loggedInAs("a@example.com");
		String limit = attemptsPath(open, open.item());
		List<String> rows = wholeAnswerRows();

		// when the student submits another option, A raises the limit, the student submits again, then A lowers it
		Response ignored = put(anna, open, open.item(), "[2]");
		List<String> rowsAfterIgnored = wholeAnswerRows();
		Response raised = teacher.put(limit, "{\"maxAttempts\": 10}");
		Response checked = put(anna, open, open.item(), "[2]");
		JsonNode storedAfterCheck = storedAnswer(open, open.item());
		Response lowered = teacher.put(limit, "{\"maxAttempts\": 2}");
		Response read = studentReads(anna, open.course(), open.lesson());

		// then the first is ignored, the gap being finished
		assertUnit(ok(ignored), "0", "wrong", 1, 1, true, List.of("шла"));
		assertEquals(rows, rowsAfterIgnored);
		// and after the raise the options give four attempts and the value is checked
		raised.then().statusCode(200);
		assertUnit(ok(checked), "0", "wrong", 2, 4, false, null);
		assertEquals(json("[2]"), storedAfterCheck);
		// and after the lowering the gap is finished by the current limit
		lowered.then().statusCode(200);
		assertUnit(okEntries(read, 1).get(0), "0", "wrong", 2, 2, true, List.of("шла"));
	}

	@Test
	@DisplayName("[answers/R31-S17] A matching value of a right pair is refused")
	void aMatchingValueOfARightPairIsRefused() {
		// given a matching answer whose first pair is right
		Open open = openRussian("matching", "Слова", PAIRS);
		createUnitAnswer(open.student(), open.item(), "wrong", "[\"ёж\", null, null]",
				"{\"0\": {\"n\": 1, \"ok\": true}}", false, 1);
		List<String> rows = wholeAnswerRows();
		TestClient anna = loggedInAs("anna.i@example.com");
		testClock().advance(Duration.ofMinutes(1));

		// when the student submits that value for the second left item
		Response submitted = put(anna, open, open.item(), "[null, \"ёж\", null]");

		// then it is refused at the second element and nothing is written
		assertErrors(submitted, errors("answer[1]", "INVALID_FORMAT"));
		assertEquals(rows, wholeAnswerRows());
	}

	@Test
	@DisplayName("[answers/R31-S18] A matching value of a used-up wrong pair is free")
	void aMatchingValueOfAUsedUpWrongPairIsFree() {
		// given a three-pair matching item with a limit of 1 whose first pair holds the right of the second
		Open open = openRussian("matching", "Слова", PAIRS);
		setMaxAttempts(open.item(), 1);
		createUnitAnswer(open.student(), open.item(), "wrong", "[\"ёлка\", null, null]",
				"{\"0\": {\"n\": 1, \"ok\": false}}", false, 1);
		TestClient anna = loggedInAs("anna.i@example.com");

		// when the student submits that value for both, reads, then adds the third pair to the stored answer
		Response both = put(anna, open, open.item(), "[\"ёлка\", \"ёлка\", null]");
		Response read = studentReads(anna, open.course(), open.lesson());
		Response third = put(anna, open, open.item(), "[\"ёлка\", \"ёлка\", \"дом\"]");
		JsonNode storedAfterThird = storedAnswer(open, open.item());
		List<String> rows = wholeAnswerRows();
		// and at last sends a new value for the finished first pair
		Response changed = put(anna, open, open.item(), "[\"ёж\", null, null]");

		// then all are 200, the first pair is finished with its own right and the second is checked
		JsonNode afterBoth = ok(both);
		assertUnit(afterBoth, "0", "wrong", 1, 1, true, List.of("ёж"));
		assertUnit(afterBoth, "1", "correct", 1, 1, true, List.of("ёлка"));
		JsonNode entry = okEntries(read, 1).get(0);
		assertEquals(json("[\"ёлка\", \"ёлка\", null]"), entry.get("answer"));
		assertUnit(entry, "0", "wrong", 1, 1, true, List.of("ёж"));
		assertUnit(entry, "1", "correct", 1, 1, true, List.of("ёлка"));
		// and the value stays twice with its count, and the third pair is taken
		JsonNode afterThird = ok(third);
		assertEquals(json("[\"ёлка\", \"ёлка\", \"дом\"]"), storedAfterThird);
		assertUnit(afterThird, "0", "wrong", 1, 1, true, List.of("ёж"));
		assertUnit(afterThird, "1", "correct", 1, 1, true, List.of("ёлка"));
		assertUnit(afterThird, "2", "correct", 1, 1, true, List.of("дом"));
		// and the finished first pair does not take the new value
		assertUnit(ok(changed), "0", "wrong", 1, 1, true, List.of("ёж"));
		assertEquals(rows, wholeAnswerRows());
	}

	@Test
	@DisplayName("[answers/R31-S19] A value moved from an open wrong pair")
	void aValueMovedFromAnOpenWrongPair() {
		// given a matching item with no limit whose first pair holds the wrong value "дом" with 1 attempt
		Open open = openRussian("matching", "Слова", PAIRS);
		createUnitAnswer(open.student(), open.item(), "wrong", "[\"дом\", null, null]",
				"{\"0\": {\"n\": 1, \"ok\": false}}", false, 1);
		TestClient anna = loggedInAs("anna.i@example.com");

		// when the student submits that value for the second left item
		Response submitted = put(anna, open, open.item(), "[null, \"дом\", null]");

		// then the second pair is checked and counted and the first keeps its value and count
		JsonNode response = ok(submitted);
		assertEquals(json("[\"дом\", \"дом\", null]"), storedAnswer(open, open.item()));
		assertUnit(response, "0", "wrong", 1, null, false, List.of("ёж"));
		assertUnit(response, "1", "wrong", 1, null, false, List.of("ёлка"));
	}

	@Test
	@DisplayName("[answers/R31-S20] The lock of a homework comes before the used-once rule")
	void theLockComesBeforeTheUsedOnceRule() {
		// given a matching item of an "on review" homework whose answer has a right first pair
		Open open = openRussian("matching", "Слова", PAIRS);
		createUnitAnswer(open.student(), open.item(), "wrong", "[\"ёж\", null, null]",
				"{\"0\": {\"n\": 1, \"ok\": true}}", false, 1);
		createHomework(open.teacher(), open.course(), open.student(), null, null, null, "on review",
				Instant.now(clock), open.item());
		List<String> rows = wholeAnswerRows();
		TestClient anna = loggedInAs("anna.i@example.com");
		testClock().advance(Duration.ofMinutes(1));

		// when the student submits that value for the second left item, beside the first and alone
		Response beside = put(anna, open, open.item(), "[\"ёж\", \"ёж\", null]");
		Response alone = put(anna, open, open.item(), "[null, \"ёж\", null]");

		// then both are refused by the lock and nothing changes
		assertLocked(beside);
		assertLocked(alone);
		assertEquals(rows, wholeAnswerRows());
	}

	@Test
	@DisplayName("[answers/R31-S21] A new payload restarts every count")
	void aNewPayloadRestartsEveryCount() {
		// given three gap-fill items with a limit of 3, each answered with a right, a wrong and a used-up gap
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"), gap("dog"), gap("fox"));
		UUID inserted = createGapFillItem(open.teacher(), open.part(), "Inserted", 2, 1, gap("cat"), gap("dog"),
				gap("fox"));
		UUID removed = createGapFillItem(open.teacher(), open.part(), "Removed", 3, 1, gap("cat"), gap("dog"),
				gap("fox"));
		List<UUID> items = List.of(open.item(), inserted, removed);
		for (UUID item : items) {
			setMaxAttempts(item, 3);
			createUnitAnswer(open.student(), item, "wrong", "[\"cat\", \"cow\", \"pig\"]",
					"{\"0\": {\"n\": 1, \"ok\": true}, \"1\": {\"n\": 2, \"ok\": false}, "
							+ "\"2\": {\"n\": 3, \"ok\": false}}",
					true, 3);
		}
		TestClient teacher = loggedInAs("a@example.com");
		TestClient anna = loggedInAs("anna@example.com");
		// and teacher A reorders the gaps of one, inserts a gap first in another and removes the first of the third
		editGapFill(teacher, open, 1, gap("fox"), gap("cat"), gap("dog")).then().statusCode(200);
		editGapFill(teacher, itemOf(open, inserted), 1, gap("emu"), gap("cat"), gap("dog"), gap("fox"))
				.then().statusCode(200);
		editGapFill(teacher, itemOf(open, removed), 1, gap("dog"), gap("fox")).then().statusCode(200);

		// when the student reads and then submits a value for every gap
		Response read = studentReads(anna, open.course(), open.lesson());
		Response reordered = put(anna, open, open.item(), "[\"cat\", \"cow\", \"dog\"]");
		Response longer = put(anna, open, inserted, "[\"cat\", \"cow\", \"pig\", \"fox\"]");
		Response shorter = put(anna, open, removed, "[\"cat\", \"fox\"]");

		// then before the submit the read gives the old answers as changed
		JsonNode entries = okEntries(read, 3);
		for (JsonNode entry : entries) {
			assertEquals(json("[\"cat\", \"cow\", \"pig\"]"), entry.get("answer"));
			assertEquals(json("true"), entry.get("itemChanged"));
		}
		// and after it every gap is checked against the new item with 1 attempt and nothing old is kept
		JsonNode first = ok(reordered);
		assertEquals(json("[\"cat\", \"cow\", \"dog\"]"), storedAnswer(open, open.item()));
		assertUnit(first, "0", "wrong", 1, 3, false, null);
		assertUnit(first, "1", "wrong", 1, 3, false, null);
		assertUnit(first, "2", "correct", 1, 3, true, List.of("dog"));
		assertEquals(json("{\"0\": {\"n\": 1, \"ok\": false}, \"1\": {\"n\": 1, \"ok\": false}, "
				+ "\"2\": {\"n\": 1, \"ok\": true}}"), readUnitState(open.student(), open.item()).unitAttempts());
		JsonNode second = ok(longer);
		assertEquals(json("[\"cat\", \"cow\", \"pig\", \"fox\"]"), storedAnswer(open, inserted));
		assertKeys(second, "0", "1", "2", "3");
		assertUnit(second, "0", "wrong", 1, 3, false, null);
		assertUnit(second, "1", "wrong", 1, 3, false, null);
		assertUnit(second, "2", "wrong", 1, 3, false, null);
		assertUnit(second, "3", "correct", 1, 3, true, List.of("fox"));
		assertEquals(json("{\"0\": {\"n\": 1, \"ok\": false}, \"1\": {\"n\": 1, \"ok\": false}, "
				+ "\"2\": {\"n\": 1, \"ok\": false}, \"3\": {\"n\": 1, \"ok\": true}}"),
				readUnitState(open.student(), inserted).unitAttempts());
		JsonNode third = ok(shorter);
		assertEquals(json("[\"cat\", \"fox\"]"), storedAnswer(open, removed));
		assertKeys(third, "0", "1");
		assertUnit(third, "0", "wrong", 1, 3, false, null);
		assertUnit(third, "1", "correct", 1, 3, true, List.of("fox"));
		assertEquals(json("{\"0\": {\"n\": 1, \"ok\": false}, \"1\": {\"n\": 1, \"ok\": true}}"),
				readUnitState(open.student(), removed).unitAttempts());
		for (UUID item : items) {
			assertEquals(1, storedAttempts(open.student(), item));
		}
	}

	@Test
	@DisplayName("[answers/R31-S22] A save without a new payload keeps the counts")
	void aSaveWithoutANewPayloadKeepsTheCounts() {
		// given a gap-fill answer with a limit of 6, a used-up gap and an open one
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"), gap("dog"));
		setMaxAttempts(open.item(), 6);
		createUnitAnswer(open.student(), open.item(), "wrong", "[\"cow\", \"pig\"]",
				"{\"0\": {\"n\": 6, \"ok\": false}, \"1\": {\"n\": 1, \"ok\": false}}", true, 6);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient anna = loggedInAs("anna@example.com");
		String url = itemUrl(open.course(), open.lesson(), open.part(), open.item());

		// when teacher A saves the title, the hint, the limit unchanged and the same payload, the student submitting both gaps after each
		List<Response> saves = new ArrayList<>();
		List<Response> submits = new ArrayList<>();
		List<JsonNode> answers = new ArrayList<>();
		List<JsonNode> counts = new ArrayList<>();
		saves.add(teacher.patch(url, editBody(itemVersion(open), "Pets", gapFillPayload(gap("cat"), gap("dog")))));
		submitAndRecord(anna, open, "[\"cab\", \"hen\"]", submits, answers, counts);
		saves.add(teacher.put(url + "/hint", "{\"text\": \"Think of pets\"}"));
		submitAndRecord(anna, open, "[\"can\", \"rat\"]", submits, answers, counts);
		saves.add(teacher.put(attemptsPath(open, open.item()), "{\"maxAttempts\": 6}"));
		submitAndRecord(anna, open, "[\"cap\", \"bat\"]", submits, answers, counts);
		saves.add(editGapFill(teacher, open, itemVersion(open), gap("cat"), gap("dog")));
		submitAndRecord(anna, open, "[\"car\", \"owl\"]", submits, answers, counts);

		// then the used-up gap ignores the value every time and the open gap's count goes up by 1 each time
		saves.forEach(save -> save.then().statusCode(200));
		List<String> words = List.of("hen", "rat", "bat", "owl");
		for (int i = 0; i < words.size(); i++) {
			JsonNode response = ok(submits.get(i));
			assertUnit(response, "0", "wrong", 6, 6, true, List.of("cat"));
			assertUnit(response, "1", "wrong", i + 2, 6, false, null);
			assertEquals(json("[\"cow\", \"" + words.get(i) + "\"]"), answers.get(i));
			assertEquals(json("{\"0\": {\"n\": 6, \"ok\": false}, \"1\": {\"n\": " + (i + 2) + ", \"ok\": false}}"),
					counts.get(i));
		}
	}

	@Test
	@DisplayName("[answers/R31-S23] An edit and an empty submit keep the old answer")
	void anEditAndAnEmptySubmitKeepTheOldAnswer() {
		// given a stored gap-fill answer, then an edit of the payload by teacher A
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"), gap("dog"));
		createUnitAnswer(open.student(), open.item(), "wrong", "[\"cow\", \"pig\"]",
				"{\"0\": {\"n\": 1, \"ok\": false}, \"1\": {\"n\": 1, \"ok\": false}}", true, 1);
		editGapFill(loggedInAs("a@example.com"), open, 1, gap("cat"), gap("fox")).then().statusCode(200);
		List<String> rows = wholeAnswerRows();
		Instant submittedAt = readAnswer(open.student(), open.item()).submittedAt();
		TestClient anna = loggedInAs("anna@example.com");
		testClock().advance(Duration.ofMinutes(1));

		// when the student submits two empty gaps and reads
		Response submitted = put(anna, open, open.item(), "[\"\", \"\"]");
		Response read = studentReads(anna, open.course(), open.lesson());

		// then the response has the stored result and time, the row is unchanged and the read says the item changed
		JsonNode response = ok(submitted);
		assertResult(response, "wrong");
		assertEquals(submittedAt, timeOf(submitted));
		assertEquals(rows, wholeAnswerRows());
		assertEquals(json("true"), okEntries(read, 1).get(0).get("itemChanged"));
	}

	@Test
	@DisplayName("[answers/R31-S36] A blank value that the gap accepts is a value")
	void aBlankValueThatTheGapAcceptsIsAValue() {
		// given a gap-fill item with the gaps of a no-break space and "cat", and a limit of 3
		Open open = openItem("gap-fill", "Spaces", GapFillPayloads.json(gapFillPayload(gap("\u00a0"), gap("cat"))));
		setMaxAttempts(open.item(), 3);
		TestClient anna = loggedInAs("anna@example.com");

		// when the student submits the space alone, then "cat" alone
		Response first = put(anna, open, open.item(), "[\"\u00a0\", \"\"]");
		Response second = put(anna, open, open.item(), "[\"\", \"cat\"]");

		// then the first checks and counts the first gap alone
		JsonNode afterFirst = ok(first);
		assertUnit(afterFirst, "0", "correct", 1, 3, true, List.of("\u00a0"));
		assertUnit(afterFirst, "1", null, 0, 3, false, null);
		assertResult(afterFirst, "wrong");
		assertComplete(afterFirst, false);
		// and after the second both values are stored, each counted once
		JsonNode afterSecond = ok(second);
		assertEquals(json("[\"\u00a0\", \"cat\"]"), storedAnswer(open, open.item()));
		assertUnit(afterSecond, "0", "correct", 1, 3, true, List.of("\u00a0"));
		assertUnit(afterSecond, "1", "correct", 1, 3, true, List.of("cat"));
		assertResult(afterSecond, "correct");
		assertComplete(afterSecond);
	}

	@Test
	@DisplayName("[answers/R31-S41] A unit sent empty after a payload edit loses its old value")
	void aUnitSentEmptyAfterAPayloadEditLosesItsOldValue() {
		// given a correct two-gap answer, then an edit of the payload by teacher A
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"), gap("dog"));
		createUnitAnswer(open.student(), open.item(), "correct", "[\"cat\", \"dog\"]",
				"{\"0\": {\"n\": 1, \"ok\": true}, \"1\": {\"n\": 1, \"ok\": true}}", true, 1);
		TestClient teacher = loggedInAs("a@example.com");
		editGapFill(teacher, open, 1, gap("lion"), gap("dog")).then().statusCode(200);
		TestClient anna = loggedInAs("anna@example.com");

		// when the student submits the first gap alone and reads the answers and the progress
		Response submitted = put(anna, open, open.item(), "[\"x\", \"\"]");
		Response read = studentReads(anna, open.course(), open.lesson());
		Response progress = anna.get("/api/student/courses/" + open.course() + "/progress");

		// then the row is of the new item, with the first gap counted once and the old second value gone
		JsonNode response = ok(submitted);
		assertEquals(json("[\"x\", \"\"]"), storedAnswer(open, open.item()));
		assertEquals(json("{\"0\": {\"n\": 1, \"ok\": false}}"),
				readUnitState(open.student(), open.item()).unitAttempts());
		assertUnit(response, "0", "wrong", 1, null, false, List.of("lion"));
		assertUnit(response, "1", null, 0, null, false, List.of("dog"));
		assertResult(response, "wrong");
		// and the answer is not complete
		assertComplete(response, false);
		assertEquals(false, readUnitState(open.student(), open.item()).complete());
		assertComplete(okEntries(read, 1).get(0), false);
		// and the item counts as unanswered
		JsonNode total = ok(progress).get("total");
		assertEquals(1, total.get("unanswered").asInt(), total.toString());
		assertEquals(0, total.get("wrong").asInt(), total.toString());
		assertEquals(0, total.get("correct").asInt(), total.toString());
	}

	@Test
	@DisplayName("[answers/R31-S43] A save that only writes out a default keeps values and counts")
	void aSaveThatOnlyWritesOutADefaultKeepsValuesAndCounts() {
		// given items with a limit of 1 stored without an optional field, one with it stored false, and their answers
		Open open = openItem("gap-fill", "Cats", GapFillPayloads.json(gapFillPayload(gap("cat"), gap("dog"))));
		TestClient teacher = loggedInAs("a@example.com");
		TestClient anna = loggedInAs("anna@example.com");
		List<Executable> cases = new ArrayList<>();
		int position = 1;
		for (boolean unitState : List.of(true, false)) {
			for (DefaultCase fieldCase : defaultCases(teacher)) {
				String name = fieldCase.name() + (unitState ? " with unit state" : " as an old row");
				UUID item = createItem(open.teacher(), open.part(), fieldCase.type(), name,
						GapFillPayloads.json(fieldCase.stored()), ++position, 1);
				setMaxAttempts(item, 1);
				if (unitState) {
					createUnitAnswer(open.student(), item, "wrong", fieldCase.answer(),
							"{\"0\": {\"n\": 1, \"ok\": true}, \"1\": {\"n\": 1, \"ok\": false}}",
							!fieldCase.type().equals("matching"), 1);
				}
				else {
					createOldAnswer(open.student(), item, "wrong", fieldCase.answer(), 1);
				}
				cases.add(named(name, () -> assertDefaultKept(teacher, anna, open, item, fieldCase, unitState)));
			}
		}
		UUID checked = createItem(open.teacher(), open.part(), "gap-fill", "Now without punctuation",
				GapFillPayloads.json(gapFillPayload(gap("cat"), gap("dog"))), ++position, 1);
		setMaxAttempts(checked, 1);
		createUnitAnswer(open.student(), checked, "wrong", "[\"cat\", \"cow\"]",
				"{\"0\": {\"n\": 1, \"ok\": true}, \"1\": {\"n\": 1, \"ok\": false}}", true, 1);

		// when teacher A saves each with a new title and the same content, and the student submits both units
		// then every case keeps its values and counts
		cases.add(named("ignorePunctuation set true", () -> {
			// and a save that sets the flag true is a new payload
			Map<String, Object> saved = with(gapFillPayload(gap("cat"), gap("dog")), "ignorePunctuation", true);
			teacher.patch(itemUrl(open.course(), open.lesson(), open.part(), checked),
					editBody(1, "Saved", saved)).then().statusCode(200);
			assertEquals(json("true"), storedPayload(checked).at("/ignorePunctuation"));
			testClock().advance(Duration.ofMinutes(1));
			JsonNode response = ok(put(anna, open, checked, "[\"cot\", \"dog\"]"));
			assertEquals(json("[\"cot\", \"dog\"]"), storedAnswer(open, checked));
			assertEquals(json("{\"0\": {\"n\": 1, \"ok\": false}, \"1\": {\"n\": 1, \"ok\": true}}"),
					readUnitState(open.student(), checked).unitAttempts());
			assertEquals(List.of(1, 1), attemptsOf(response));
		}));
		assertAll(cases);
	}

	/**
	 * A payload as stored and as saved again, differing only in how one default is written. {@code field} points at
	 * it, and {@code written} is its JSON after the save, null when the save leaves it out. {@code storedNull} says
	 * that the stored payload holds it as {@code null}.
	 */
	private record DefaultCase(
			String name,
			String type,
			Map<String, Object> stored,
			Map<String, Object> saved,
			String field,
			String written,
			String answer,
			String sent,
			String merged,
			boolean storedNull) {
	}

	/** Each case has its own uploaded pictures, so it is built once for every item. */
	private List<DefaultCase> defaultCases(TestClient teacher) {
		List<Object> options = List.of(ChoicePayloads.option("A", true), ChoicePayloads.option("B", false));
		Map<String, Object> noMultiple = ChoicePayloads.payload(ChoicePayloads.question("Q1", options),
				ChoicePayloads.question("Q2", options));
		Map<String, Object> multipleFalse = ChoicePayloads.payload(
				ChoicePayloads.questionWith("Q1", false, options.toArray()),
				ChoicePayloads.questionWith("Q2", false, options.toArray()));
		Object one = TrueFalsePayloads.statement("One", "true");
		Object two = TrueFalsePayloads.statement("Two", "true");
		List<Object> words = WordBoxPayloads.segments(WordBoxPayloads.text("I have a "), WordBoxPayloads.gap("cat"),
				WordBoxPayloads.text(" and a "), WordBoxPayloads.gap("dog"));
		List<UUID> files = LabelPicturesPayloads.uploadImages(teacher, 2);
		List<Object> pictures = LabelPicturesPayloads.pictures(LabelPicturesPayloads.picture(files.get(0), "a"),
				LabelPicturesPayloads.picture(files.get(1), "b"));
		Map<String, Object> gaps = gapFillPayload(gap("cat"), gap("dog"));
		Map<String, Object> gapsFalse = with(gaps, "ignorePunctuation", false);
		// Three pairs, the third left empty: with two and no extra, a wrong second value could only repeat the first.
		Map<String, Object> pairs = MatchingPayloads.payload(MatchingPayloads.pair("Anna", "chess"),
				MatchingPayloads.pair("Ben", "swimming"), MatchingPayloads.pair("Clara", "drawing"));
		return List.of(
				new DefaultCase("unchecked", "test", multipleFalse, with(multipleFalse, "unchecked", false),
						"/unchecked", "false", "[[0], [1]]", "[[1], [0]]", "[[0], [0]]", false),
				new DefaultCase("multiple", "test", with(noMultiple, "unchecked", false),
						with(multipleFalse, "unchecked", false), "/questions/0/multiple", "false", "[[0], [1]]",
						"[[1], [0]]", "[[0], [0]]", false),
				new DefaultCase("allowNotStated", "true-false", TrueFalsePayloads.payload(one, two),
						TrueFalsePayloads.payloadWith(false, one, two), "/allowNotStated", "false",
						"[\"true\", \"false\"]", "[\"false\", \"true\"]", "[\"true\", \"true\"]", false),
				new DefaultCase("extraWords", "gap-fill-word-box", WordBoxPayloads.payload(words),
						WordBoxPayloads.payloadWith(words), "/extraWords", "[]", "[\"cat\", \"cat\"]",
						"[\"dog\", \"dog\"]", "[\"cat\", \"dog\"]", false),
				new DefaultCase("extraLabels", "label-pictures", LabelPicturesPayloads.payload("pick", pictures),
						LabelPicturesPayloads.payload("pick", pictures, List.of()), "/extraLabels", "[]",
						"[\"a\", \"a\"]", "[\"b\", \"b\"]", "[\"a\", \"b\"]", false),
				new DefaultCase("extraRights", "matching", pairs, MatchingPayloads.withExtraRights(pairs),
						"/extraRights", "[]", "[\"chess\", \"drawing\", null]", "[\"drawing\", \"swimming\", null]",
						"[\"chess\", \"swimming\", null]", false),
				new DefaultCase("ignorePunctuation", "gap-fill", gaps, gapsFalse, "/ignorePunctuation", "false",
						"[\"cat\", \"cow\"]", "[\"cot\", \"dog\"]", "[\"cat\", \"dog\"]", false),
				new DefaultCase("ignorePunctuation false left out", "gap-fill", gapsFalse, gaps, "/ignorePunctuation",
						null, "[\"cat\", \"cow\"]", "[\"cot\", \"dog\"]", "[\"cat\", \"dog\"]", false),
				new DefaultCase("ignorePunctuation null left out", "gap-fill", with(gaps, "ignorePunctuation", null),
						gaps,
						"/ignorePunctuation", null, "[\"cat\", \"cow\"]", "[\"cot\", \"dog\"]", "[\"cat\", \"dog\"]",
						true));
	}

	private void assertDefaultKept(
			TestClient teacher,
			TestClient student,
			Open open,
			UUID item,
			DefaultCase fieldCase,
			boolean unitState) {
		if (fieldCase.storedNull()) {
			JsonNode before = storedPayload(item).at(fieldCase.field());
			assertEquals(true, before.isNull(), "the stored payload holds no null: " + before);
		}
		teacher.patch(itemUrl(open.course(), open.lesson(), open.part(), item),
				editBody(1, "Saved", fieldCase.saved())).then().statusCode(200);
		JsonNode written = storedPayload(item).at(fieldCase.field());
		if (fieldCase.written() == null) {
			assertEquals(true, written.isMissingNode(), "the saved payload holds " + written);
		}
		else {
			assertEquals(json(fieldCase.written()), written, "the saved field");
		}
		String row = rowOf(item);
		testClock().advance(Duration.ofMinutes(1));

		JsonNode response = ok(put(student, open, item, fieldCase.sent()));

		if (unitState) {
			assertEquals(row, rowOf(item));
		}
		else {
			assertEquals(json(fieldCase.merged()), storedAnswer(open, item));
			assertEquals(json("{\"0\": {\"n\": 0, \"ok\": true}, \"1\": {\"n\": 1, \"ok\": true}}"),
					readUnitState(open.student(), item).unitAttempts());
			assertEquals(fieldCase.type().equals("matching") ? List.of(0, 1, 0) : List.of(0, 1), attemptsOf(response));
		}
	}

	private static Executable named(String name, Executable check) {
		return () -> {
			try {
				check.execute();
			}
			catch (AssertionError e) {
				throw new AssertionError(name + ": " + e.getMessage(), e);
			}
		};
	}

	private static Map<String, Object> with(Map<String, Object> payload, String field, Object value) {
		Map<String, Object> copy = new LinkedHashMap<>(payload);
		copy.put(field, value);
		return copy;
	}

	private static List<Integer> attemptsOf(JsonNode response) {
		List<Integer> attempts = new ArrayList<>();
		response.get("units").forEach(unit -> attempts.add(unit.get("attempts").asInt()));
		return attempts;
	}

	private String rowOf(UUID item) {
		return jdbc.sql("select row_to_json(a)::text from answers a where item_id = :item")
				.param("item", item)
				.query(String.class)
				.single();
	}

	private static Open itemOf(Open open, UUID item) {
		return new Open(open.teacher(), open.course(), open.lesson(), open.part(), item, open.student());
	}

	private long itemVersion(Open open) {
		return readItem(open.item()).version();
	}

	private void submitAndRecord(
			TestClient student,
			Open open,
			String answerJson,
			List<Response> submits,
			List<JsonNode> answers,
			List<JsonNode> counts) {
		submits.add(put(student, open, open.item(), answerJson));
		answers.add(storedAnswer(open, open.item()));
		counts.add(readUnitState(open.student(), open.item()).unitAttempts());
	}
}
