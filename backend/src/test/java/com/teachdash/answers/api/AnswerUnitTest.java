package com.teachdash.answers.api;

import static com.teachdash.items.support.ChoicePayloads.option;
import static com.teachdash.items.support.ChoicePayloads.question;
import static com.teachdash.items.support.ChoicePayloads.questionWith;
import static com.teachdash.items.support.LabelPicturesPayloads.picture;
import static com.teachdash.items.support.LabelPicturesPayloads.pictures;
import static com.teachdash.items.support.MatchingPayloads.pair;
import static com.teachdash.items.support.SortPayloads.column;
import static com.teachdash.items.support.TrueFalsePayloads.statement;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.time.Duration;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.answers.support.AnswerUnitApiTest;
import com.teachdash.items.support.ChoicePayloads;
import com.teachdash.items.support.DropdownPayloads;
import com.teachdash.items.support.GapFillPayloads;
import com.teachdash.items.support.LabelPicturesPayloads;
import com.teachdash.items.support.MatchingPayloads;
import com.teachdash.items.support.NumericPayloads;
import com.teachdash.items.support.ReorderPayloads;
import com.teachdash.items.support.SortPayloads;
import com.teachdash.items.support.TrueFalsePayloads;
import com.teachdash.items.support.WordBoxPayloads;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** answers R31: each unit of an item is checked and counted alone, for all ten automatically checked types. */
class AnswerUnitTest extends AnswerUnitApiTest {

	@Test
	@DisplayName("[answers/R31-S1] gap-fill: only what is filled is checked and counted")
	void gapFillOnlyWhatIsFilledIsCheckedAndCounted() {
		// given a Russian gap-fill item with the gaps "кот", "пёс", "дом" and a limit of 5
		Open open = openRussian("gap-fill", "Пропуски",
				GapFillPayloads.json(gapFillPayload(gap("кот"), gap("пёс"), gap("дом"))));
		setMaxAttempts(open.item(), 5);
		TestClient anna = loggedInAs("anna.i@example.com");

		// when the student submits one gap, then two new values, then the last two gaps
		Response firstResponse = put(anna, open, open.item(), "[\"кот\", \"\", \"\"]");
		Response secondResponse = put(anna, open, open.item(), "[\"x\", \"кит\", \"\"]");
		JsonNode afterSecond = storedAnswer(open, open.item());
		Response thirdResponse = put(anna, open, open.item(), "[\"\", \"пёс\", \"дом\"]");
		JsonNode entry = okEntries(studentReads(anna, open.course(), open.lesson()), 1).get(0);

		// then the units are keyed by the gap, and only the filled one is checked and counted
		JsonNode first = ok(firstResponse);
		JsonNode second = ok(secondResponse);
		JsonNode third = ok(thirdResponse);
		assertKeys(first, "0", "1", "2");
		assertUnit(first, "0", "correct", 1, 5, true, List.of("кот"));
		assertUnit(first, "1", null, 0, 5, false, null);
		assertUnit(first, "2", null, 0, 5, false, null);
		// and the second keeps the right gap and counts the second one only
		assertEquals(json("[\"кот\", \"кит\", \"\"]"), afterSecond);
		assertUnit(second, "0", "correct", 1, 5, true, List.of("кот"));
		assertUnit(second, "1", "wrong", 1, 5, false, null);
		assertUnit(second, "2", null, 0, 5, false, null);
		// and the third completes the answer
		assertEquals(json("[\"кот\", \"пёс\", \"дом\"]"), storedAnswer(open, open.item()));
		assertUnit(third, "0", "correct", 1, 5, true, List.of("кот"));
		assertUnit(third, "1", "correct", 2, 5, true, List.of("пёс"));
		assertUnit(third, "2", "correct", 1, 5, true, List.of("дом"));
		assertResult(third, "correct");
		assertComplete(third);
		assertEquals(2, entry.get("attempts").asInt());
	}

	@Test
	@DisplayName("[answers/R31-S2] gap-fill-word-box: the pool gives the limit")
	void wordBoxThePoolGivesTheLimit() {
		// given an English word box item with the gaps "cat", "dog", "fox", the extra word "zebra" and a limit of 5
		Open open = openItem("gap-fill-word-box", "Animals", WordBoxPayloads.json(WordBoxPayloads.payloadWith(
				WordBoxPayloads.segments(WordBoxPayloads.text("A "), WordBoxPayloads.gap("cat"),
						WordBoxPayloads.text(" and a "), WordBoxPayloads.gap("dog"), WordBoxPayloads.text(" and a "),
						WordBoxPayloads.gap("fox")),
				"zebra")));
		setMaxAttempts(open.item(), 5);
		TestClient anna = loggedInAs("anna@example.com");

		// when the student submits one word with a null and a blank gap, then two other gaps
		Response firstResponse = put(anna, open, open.item(), "[\"dog\", null, \"  \"]");
		Response secondResponse = put(anna, open, open.item(), "[null, \"dog\", \"Fox\"]");

		// then the four words of the box give three attempts, and only the first gap is checked
		JsonNode first = ok(firstResponse);
		JsonNode second = ok(secondResponse);
		assertKeys(first, "0", "1", "2");
		assertUnit(first, "0", "wrong", 1, 3, false, null);
		assertUnit(first, "1", null, 0, 3, false, null);
		assertUnit(first, "2", null, 0, 3, false, null);
		// and the second keeps the wrong word and completes the answer
		assertKeys(second, "0", "1", "2");
		assertEquals(json("[\"dog\", \"dog\", \"Fox\"]"), storedAnswer(open, open.item()));
		assertUnit(second, "0", "wrong", 1, 3, false, null);
		assertUnit(second, "1", "correct", 1, 3, true, List.of("dog"));
		assertUnit(second, "2", "correct", 1, 3, true, List.of("fox"));
		assertComplete(second);
		assertResult(second, "wrong");
	}

	@Test
	@DisplayName("[answers/R31-S3] dropdown: a gap with n options has n-1 attempts")
	void dropdownAGapWithNOptionsHasNMinusOneAttempts() {
		// given a Russian dropdown item with a two-option and a three-option gap and a limit of 5
		Open open = openRussian("dropdown", "Глаголы", DropdownPayloads.json(DropdownPayloads.payload(
				DropdownPayloads.text("Она "), DropdownPayloads.gap(1, "был", "была"),
				DropdownPayloads.text(" дома и "), DropdownPayloads.gap(2, "шёл", "шли", "шла"))));
		setMaxAttempts(open.item(), 5);
		TestClient anna = loggedInAs("anna.i@example.com");

		// when the student selects a wrong option in the first gap, then other options in both
		Response firstResponse = put(anna, open, open.item(), "[0, null]");
		Response secondResponse = put(anna, open, open.item(), "[1, 0]");

		// then the first gap has one attempt and is finished, the second is empty
		JsonNode first = ok(firstResponse);
		JsonNode second = ok(secondResponse);
		assertUnit(first, "0", "wrong", 1, 1, true, List.of("была"));
		assertUnit(first, "1", null, 0, 2, false, null);
		// and the second submit keeps the finished gap and counts the other once
		assertEquals(json("[0, 0]"), storedAnswer(open, open.item()));
		assertUnit(second, "0", "wrong", 1, 1, true, List.of("была"));
		assertUnit(second, "1", "wrong", 1, 2, false, null);
	}

	@Test
	@DisplayName("[answers/R31-S4] numeric: the item limit alone counts")
	void numericTheItemLimitAloneCounts() {
		// given an English numeric item with the answers 1 and 2.5 and a limit of 2
		Open open = openItem("numeric", "Numbers", NumericPayloads.json(NumericPayloads.payload(
				NumericPayloads.question("One", "1", "0"), NumericPayloads.question("Two and a half", "2.5", "0"))));
		setMaxAttempts(open.item(), 2);
		TestClient anna = loggedInAs("anna@example.com");

		// when the student submits three answers
		Response firstResponse = put(anna, open, open.item(), "[\"1.0\", \" \"]");
		JsonNode afterFirst = storedAnswer(open, open.item());
		Response secondResponse = put(anna, open, open.item(), "[\"2\", \"3\"]");
		JsonNode afterSecond = storedAnswer(open, open.item());
		Response thirdResponse = put(anna, open, open.item(), "[\"\", \"4\"]");

		// then the limit is the item's, and the blank question is empty
		JsonNode first = ok(firstResponse);
		JsonNode second = ok(secondResponse);
		JsonNode third = ok(thirdResponse);
		assertUnit(first, "0", "correct", 1, 2, true, List.of("1"));
		assertUnit(first, "1", null, 0, 2, false, null);
		assertEquals(json("[\"1.0\", \" \"]"), afterFirst);
		// and the right question keeps its value while the other is counted
		assertEquals(json("[\"1.0\", \"3\"]"), afterSecond);
		assertUnit(second, "0", "correct", 1, 2, true, List.of("1"));
		assertUnit(second, "1", "wrong", 1, 2, false, null);
		// and the second question is finished after its second attempt
		assertEquals(json("[\"1.0\", \"4\"]"), storedAnswer(open, open.item()));
		assertUnit(third, "0", "correct", 1, 2, true, List.of("1"));
		assertUnit(third, "1", "wrong", 2, 2, true, List.of("2.5"));
	}

	@Test
	@DisplayName("[answers/R31-S5] true-false: one attempt, or two with not stated")
	void trueFalseOneAttemptOrTwoWithNotStated() {
		// given Russian true / false items without and with allowNotStated, both with a limit of 5
		Object volga = statement("Волга впадает в Каспийское море.", "true");
		Object oka = statement("Ока длиннее Волги.", "false");
		Open open = openRussian("true-false", "Реки", TrueFalsePayloads.json(TrueFalsePayloads.payload(volga, oka)));
		UUID stated = createItem(open.teacher(), open.part(), "true-false", "Реки и тексты",
				TrueFalsePayloads.json(TrueFalsePayloads.payloadWith(true, volga, oka)), 2, 1);
		setMaxAttempts(open.item(), 5);
		setMaxAttempts(stated, 5);
		TestClient anna = loggedInAs("anna.i@example.com");

		// when the student answers the first statement wrongly and then both statements in each item
		Response plainFirstResponse = put(anna, open, open.item(), "[\"false\", null]");
		Response plainSecondResponse = put(anna, open, open.item(), "[\"true\", \"false\"]");
		Response statedFirstResponse = put(anna, open, stated, "[\"false\", null]");
		Response statedSecondResponse = put(anna, open, stated, "[\"true\", \"false\"]");

		// then without "not stated" the first statement has one attempt and keeps its value
		JsonNode plainFirst = ok(plainFirstResponse);
		JsonNode plainSecond = ok(plainSecondResponse);
		JsonNode statedFirst = ok(statedFirstResponse);
		JsonNode statedSecond = ok(statedSecondResponse);
		assertKeys(plainFirst, "0", "1");
		assertUnit(plainFirst, "0", "wrong", 1, 1, true, List.of("true"));
		assertUnit(plainFirst, "1", null, 0, 1, false, null);
		assertEquals(json("[\"false\", \"false\"]"), storedAnswer(open, open.item()));
		assertUnit(plainSecond, "0", "wrong", 1, 1, true, List.of("true"));
		assertUnit(plainSecond, "1", "correct", 1, 1, true, List.of("false"));
		// and with it there is a second attempt, which is stored and counted
		assertKeys(statedFirst, "0", "1");
		assertUnit(statedFirst, "0", "wrong", 1, 2, false, null);
		assertUnit(statedFirst, "1", null, 0, 2, false, null);
		assertEquals(json("[\"true\", \"false\"]"), storedAnswer(open, stated));
		assertUnit(statedSecond, "0", "correct", 2, 2, true, List.of("true"));
		assertUnit(statedSecond, "1", "correct", 1, 2, true, List.of("false"));
	}

	@Test
	@DisplayName("[answers/R31-S6] matching: the number of rights gives the limit")
	void matchingTheNumberOfRightsGivesTheLimit() {
		// given Russian matching items of three and of two pairs with a limit of 5
		Open open = openRussian("matching", "Столицы", MatchingPayloads.json(MatchingPayloads.payload(
				pair("Россия", "Москва"), pair("Франция", "Париж"), pair("Италия", "Рим"))));
		UUID two = createItem(open.teacher(), open.part(), "matching", "Две столицы",
				MatchingPayloads.json(MatchingPayloads.payload(pair("Россия", "Москва"), pair("Франция", "Париж"))), 2,
				1);
		setMaxAttempts(open.item(), 5);
		setMaxAttempts(two, 5);
		TestClient anna = loggedInAs("anna.i@example.com");

		// when the student matches the first left item wrongly, then every left item still open rightly
		Response threeFirstResponse = put(anna, open, open.item(), "[\"Париж\", null, null]");
		Response threeSecondResponse = put(anna, open, open.item(), "[\"Москва\", \"Париж\", \"Рим\"]");
		Response twoFirstResponse = put(anna, open, two, "[\"Париж\", null]");
		Response twoSecondResponse = put(anna, open, two, "[null, \"Париж\"]");

		// then three pairs give two attempts and the first pair takes the new value
		JsonNode threeFirst = ok(threeFirstResponse);
		JsonNode threeSecond = ok(threeSecondResponse);
		JsonNode twoFirst = ok(twoFirstResponse);
		JsonNode twoSecond = ok(twoSecondResponse);
		assertKeys(threeFirst, "0", "1", "2");
		assertUnit(threeFirst, "0", "wrong", 1, 2, false, null);
		assertUnit(threeFirst, "1", null, 0, 2, false, null);
		assertUnit(threeFirst, "2", null, 0, 2, false, null);
		assertEquals(json("[\"Москва\", \"Париж\", \"Рим\"]"), storedAnswer(open, open.item()));
		assertUnit(threeSecond, "0", "correct", 2, 2, true, List.of("Москва"));
		assertUnit(threeSecond, "1", "correct", 1, 2, true, List.of("Париж"));
		assertUnit(threeSecond, "2", "correct", 1, 2, true, List.of("Рим"));
		// and two pairs give one attempt, so the first pair keeps its value and the second is counted once
		assertKeys(twoFirst, "0", "1");
		assertUnit(twoFirst, "0", "wrong", 1, 1, true, List.of("Москва"));
		assertUnit(twoFirst, "1", null, 0, 1, false, null);
		assertEquals(json("[\"Париж\", \"Париж\"]"), storedAnswer(open, two));
		assertUnit(twoSecond, "0", "wrong", 1, 1, true, List.of("Москва"));
		assertUnit(twoSecond, "1", "correct", 1, 1, true, List.of("Париж"));
	}

	@Test
	@DisplayName("[answers/R31-S44] matching: extra rights count as options, and nothing tells an extra")
	void extraRightsCountAsOptionsAndNothingTellsAnExtra() {
		// given English matching items of two pairs with two extra rights: two alike with a limit of 5, one with 1
		String payload = MatchingPayloads.json(MatchingPayloads.withExtraRights(
				MatchingPayloads.payload(pair("Anna", "chess"), pair("Ben", "swimming")), "cycling", "cooking"));
		Open open = openItem("matching", "Hobbies", payload);
		UUID alike = createItem(open.teacher(), open.part(), "matching", "Hobbies again", payload, 2, 1);
		UUID limited = createItem(open.teacher(), open.part(), "matching", "One try", payload, 3, 1);
		setMaxAttempts(open.item(), 5);
		setMaxAttempts(alike, 5);
		setMaxAttempts(limited, 1);
		TestClient anna = loggedInAs("anna@example.com");

		// when the student gives the first left of the alike items an extra and a right of the other pair, then another
		// extra to the first item, and on the limited item an extra to the first left and then to the second
		Response extraResponse = put(anna, open, open.item(), "[\"cycling\", null]");
		Response rightResponse = put(anna, open, alike, "[\"swimming\", null]");
		Response againResponse = put(anna, open, open.item(), "[\"cooking\", null]");
		Response limitedFirstResponse = put(anna, open, limited, "[\"cycling\", null]");
		Response limitedSecondResponse = put(anna, open, limited, "[null, \"cycling\"]");

		// then the units of the first two responses are equal, three attempts, the first pair open
		JsonNode extra = ok(extraResponse);
		JsonNode right = ok(rightResponse);
		for (JsonNode response : List.of(extra, right)) {
			assertKeys(response, "0", "1");
			assertUnit(response, "0", "wrong", 1, 3, false, null);
			assertUnit(response, "1", null, 0, 3, false, null);
		}
		assertEquals(extra.get("units"), right.get("units"));
		assertEquals(json("[\"swimming\", null]"), storedAnswer(open, alike));
		// and another extra is the second attempt, with the pair still open
		JsonNode again = ok(againResponse);
		assertKeys(again, "0", "1");
		assertUnit(again, "0", "wrong", 2, 3, false, null);
		assertUnit(again, "1", null, 0, 3, false, null);
		assertEquals(json("[\"cooking\", null]"), storedAnswer(open, open.item()));
		// and with a limit of 1 the first pair is used up
		JsonNode limitedFirst = ok(limitedFirstResponse);
		assertKeys(limitedFirst, "0", "1");
		assertUnit(limitedFirst, "0", "wrong", 1, 1, true, List.of("chess"));
		assertUnit(limitedFirst, "1", null, 0, 1, false, null);
		// and the extra it holds is checked for the second pair
		JsonNode limitedSecond = ok(limitedSecondResponse);
		assertKeys(limitedSecond, "0", "1");
		assertUnit(limitedSecond, "0", "wrong", 1, 1, true, List.of("chess"));
		assertUnit(limitedSecond, "1", "wrong", 1, 1, true, List.of("swimming"));
		assertEquals(json("[\"cycling\", \"cycling\"]"), storedAnswer(open, limited));
	}

	@Test
	@DisplayName("[answers/R31-S7] sort: units are words in the student's order, the columns give the limit")
	void sortUnitsAreWordsAndTheColumnsGiveTheLimit() {
		// given English sort items with two and three columns and a limit of 5, "apple" belonging to the first column
		Object fruits = column("Fruits", "apple", "pear");
		Object animals = column("Animals", "cat", "dog");
		Open open = openItem("sort", "Two columns", SortPayloads.json(SortPayloads.payload(fruits, animals)));
		UUID three = createItem(open.teacher(), open.part(), "sort", "Three columns",
				SortPayloads.json(SortPayloads.payload(fruits, animals, column("Colours", "red", "blue"))), 2, 1);
		setMaxAttempts(open.item(), 5);
		setMaxAttempts(three, 5);
		TestClient anna = loggedInAs("anna@example.com");
		Response lesson = read(anna, open.course(), open.lesson());
		List<String> twoWords = lesson.path("parts[0].items[0].content.words");
		List<String> threeWords = lesson.path("parts[0].items[1].content.words");

		// when the student places only "apple" wrongly in each, then every word in its column
		Response twoFirstResponse = put(anna, open, open.item(), "[[], [\"apple\"]]");
		Response twoSecondResponse = put(anna, open, open.item(), "[[\"apple\", \"pear\"], [\"cat\", \"dog\"]]");
		Response threeFirstResponse = put(anna, open, three, "[[], [\"apple\"], []]");
		Response threeSecondResponse = put(anna, open, three,
				"[[\"apple\", \"pear\"], [\"cat\", \"dog\"], [\"red\", \"blue\"]]");

		// then each response lists one unit per word in the order of the student view
		JsonNode twoFirst = ok(twoFirstResponse);
		JsonNode twoSecond = ok(twoSecondResponse);
		JsonNode threeFirst = ok(threeFirstResponse);
		JsonNode threeSecond = ok(threeSecondResponse);
		assertEquals(4, twoWords.size());
		assertEquals(6, threeWords.size());
		for (JsonNode response : List.of(twoFirst, twoSecond)) {
			assertKeys(response, twoWords.toArray(String[]::new));
		}
		for (JsonNode response : List.of(threeFirst, threeSecond)) {
			assertKeys(response, threeWords.toArray(String[]::new));
		}
		// and only "apple" is checked first, with one attempt for two columns and two for three
		assertUnit(twoFirst, "apple", "wrong", 1, 1, true, List.of("Fruits"));
		for (String word : List.of("pear", "cat", "dog")) {
			assertUnit(twoFirst, word, null, 0, 1, false, null);
		}
		assertUnit(threeFirst, "apple", "wrong", 1, 2, false, null);
		for (String word : List.of("pear", "cat", "dog", "red", "blue")) {
			assertUnit(threeFirst, word, null, 0, 2, false, null);
		}
		// and with two columns "apple" stays in the wrong column
		assertEquals(List.of(Set.of("pear"), Set.of("apple", "cat", "dog")), storedColumns(open, open.item()));
		assertUnit(twoSecond, "apple", "wrong", 1, 1, true, List.of("Fruits"));
		assertUnit(twoSecond, "pear", "correct", 1, 1, true, List.of("Fruits"));
		assertUnit(twoSecond, "cat", "correct", 1, 1, true, List.of("Animals"));
		assertUnit(twoSecond, "dog", "correct", 1, 1, true, List.of("Animals"));
		// and with three it moves and has two attempts
		assertEquals(List.of(Set.of("apple", "pear"), Set.of("cat", "dog"), Set.of("red", "blue")),
				storedColumns(open, three));
		assertUnit(threeSecond, "apple", "correct", 2, 2, true, List.of("Fruits"));
		assertUnit(threeSecond, "pear", "correct", 1, 2, true, List.of("Fruits"));
		assertUnit(threeSecond, "cat", "correct", 1, 2, true, List.of("Animals"));
		assertUnit(threeSecond, "dog", "correct", 1, 2, true, List.of("Animals"));
		assertUnit(threeSecond, "red", "correct", 1, 2, true, List.of("Colours"));
		assertUnit(threeSecond, "blue", "correct", 1, 2, true, List.of("Colours"));
	}

	@Test
	@DisplayName("[answers/R31-S8] reorder: a sentence is a unit with the item limit")
	void reorderASentenceIsAUnitWithTheItemLimit() {
		// given a Russian reorder item with two sentences and a limit of 5
		Open open = openRussian("reorder", "Порядок", ReorderPayloads.json(ReorderPayloads.payload("words",
				ReorderPayloads.entry("Я", "люблю", "чай"), ReorderPayloads.entry("Он", "пьёт", "кофе"))));
		setMaxAttempts(open.item(), 5);
		TestClient anna = loggedInAs("anna.i@example.com");

		// when the student submits the first sentence in a wrong order, then both in the right order
		Response firstResponse = put(anna, open, open.item(), "[[\"чай\", \"Я\", \"люблю\"], null]");
		Response secondResponse = put(anna, open, open.item(),
				"[[\"Я\", \"люблю\", \"чай\"], [\"Он\", \"пьёт\", \"кофе\"]]");

		// then only the first sentence is checked
		JsonNode first = ok(firstResponse);
		JsonNode second = ok(secondResponse);
		assertUnit(first, "0", "wrong", 1, 5, false, null);
		assertUnit(first, "1", null, 0, 5, false, null);
		// and then both are right, the first at its second attempt
		assertEquals(json("[[\"Я\", \"люблю\", \"чай\"], [\"Он\", \"пьёт\", \"кофе\"]]"),
				storedAnswer(open, open.item()));
		assertUnit(second, "0", "correct", 2, 5, true, List.of("Я", "люблю", "чай"));
		assertUnit(second, "1", "correct", 1, 5, true, List.of("Он", "пьёт", "кофе"));
	}

	@Test
	@DisplayName("[answers/R31-S9] label-pictures: pick counts the pool, type has no choice")
	void labelPicturesPickCountsThePoolAndTypeHasNoChoice() {
		// given English label pictures items of two pictures and a limit of 5, one "pick" with an extra label and one "type"
		List<Object> two = pictures(picture(LABEL_PICTURE_IDS.get(0), "a bus"),
				picture(LABEL_PICTURE_IDS.get(1), "a taxi"));
		Open open = openItem("label-pictures", "Pick",
				LabelPicturesPayloads.json(LabelPicturesPayloads.payload("pick", two, List.of("a ferry"))));
		UUID typed = createItem(open.teacher(), open.part(), "label-pictures", "Type",
				LabelPicturesPayloads.json(LabelPicturesPayloads.payload("type", two)), 2, 1);
		setMaxAttempts(open.item(), 5);
		setMaxAttempts(typed, 5);
		TestClient anna = loggedInAs("anna@example.com");

		// when the student labels the first picture wrongly, then both
		Response pickFirstResponse = put(anna, open, open.item(), "[\"a ferry\", null]");
		Response pickSecondResponse = put(anna, open, open.item(), "[\"a bus\", \"a taxi\"]");
		Response typeFirstResponse = put(anna, open, typed, "[\"a ferry\", null]");
		Response typeSecondResponse = put(anna, open, typed, "[\"a bus\", \"a taxi\"]");

		// then the pool of three labels gives two attempts, and typing has the item limit
		JsonNode pickFirst = ok(pickFirstResponse);
		JsonNode pickSecond = ok(pickSecondResponse);
		JsonNode typeFirst = ok(typeFirstResponse);
		JsonNode typeSecond = ok(typeSecondResponse);
		assertUnit(pickFirst, "0", "wrong", 1, 2, false, null);
		assertUnit(pickFirst, "1", null, 0, 2, false, null);
		assertUnit(typeFirst, "0", "wrong", 1, 5, false, null);
		assertUnit(typeFirst, "1", null, 0, 5, false, null);
		// and the first picture has two attempts after the second submit
		assertEquals(json("[\"a bus\", \"a taxi\"]"), storedAnswer(open, open.item()));
		assertEquals(json("[\"a bus\", \"a taxi\"]"), storedAnswer(open, typed));
		assertUnit(pickSecond, "0", "correct", 2, 2, true, List.of("a bus"));
		assertUnit(pickSecond, "1", "correct", 1, 2, true, List.of("a taxi"));
		assertUnit(typeSecond, "0", "correct", 2, 5, true, List.of("a bus"));
		assertUnit(typeSecond, "1", "correct", 1, 5, true, List.of("a taxi"));
	}

	@Test
	@DisplayName("[answers/R31-S10] test: one answer gives options minus one, several answers the item limit")
	void testOneAnswerGivesOptionsMinusOne() {
		// given a Russian test item with a three-option, a multiple and a two-option question and a limit of 5
		Open open = openRussian("test", "Тест", ChoicePayloads.json(ChoicePayloads.payload(
				question("Столица России?", option("Москва", true), option("Тверь", false), option("Клин", false)),
				questionWith("Какие реки есть в России?", true, option("Волга", true), option("Ока", true),
						option("Нил", false)),
				question("Зимой идёт снег?", option("да", true), option("нет", false)))));
		setMaxAttempts(open.item(), 5);
		TestClient anna = loggedInAs("anna.i@example.com");

		// when the student answers the first question wrongly and leaves the others
		Response responseResponse = put(anna, open, open.item(), "[[1], null, []]");

		// then each question has its own limit and only the first one has an attempt
		JsonNode response = ok(responseResponse);
		assertKeys(response, "0", "1", "2");
		assertUnit(response, "0", "wrong", 1, 2, false, null);
		assertUnit(response, "1", null, 0, 5, false, null);
		assertUnit(response, "2", null, 0, 1, false, null);
	}

	@Test
	@DisplayName("[answers/R31-S11] test: no option is a value only where no option is right")
	void testNoOptionIsAValueOnlyWhereNoOptionIsRight() {
		// given item "A" with a multiple question without a correct option and item "B" with a correct option
		Open open = openItem("test", "A", ChoicePayloads.json(ChoicePayloads.payload(
				questionWith("Which of these grow on Mars?", true, option("birches", false),
						option("firs", false)))));
		UUID b = createItem(open.teacher(), open.part(), "test", "B", ChoicePayloads.json(ChoicePayloads.payload(
				question("Два плюс два?", option("4", true), option("5", false)))), 2, 1);
		TestClient anna = loggedInAs("anna@example.com");

		// when the student submits no option to both, then null to "A"
		Response firstResponse = put(anna, open, open.item(), "[[]]");
		Response toBResponse = put(anna, open, b, "[[]]");
		List<String> rows = wholeAnswerRows();
		testClock().advance(Duration.ofMinutes(1));
		Response secondResponse = put(anna, open, open.item(), "[null]");

		// then "A" is correct with one attempt and complete
		JsonNode first = ok(firstResponse);
		JsonNode toB = ok(toBResponse);
		JsonNode second = ok(secondResponse);
		assertResult(first, "correct");
		assertComplete(first);
		assertUnit(first, "0", "correct", 1, null, true, List.of());
		// and the second submit changes nothing
		assertEquals(rows, wholeAnswerRows());
		assertResult(second, "correct");
		// and "B" has no result and no row
		assertEquals(json("null"), toB.get("result"));
		assertNull(readAnswer(open.student(), b));
	}

	@Test
	@DisplayName("[answers/R31-S12] Options in another order and a word at another place are equal")
	void optionsInAnotherOrderAndAWordAtAnotherPlaceAreEqual() {
		// given a multiple test answer and a sort answer, each with wrong units at one attempt and no limit
		Open open = openItem("test", "Fruit", ChoicePayloads.json(ChoicePayloads.payload(
				questionWith("Which are fruits?", true, option("apple", true), option("carrot", false),
						option("pear", true)))));
		UUID sort = createItem(open.teacher(), open.part(), "sort", "Sorting", SortPayloads.json(SortPayloads.payload(
				column("Animals", "cat", "dog"), column("Fruits", "apple", "pear"))), 2, 1);
		createUnitAnswer(open.student(), open.item(), "wrong", "[[0, 1]]", "{\"0\": {\"n\": 1, \"ok\": false}}", true,
				1);
		createUnitAnswer(open.student(), sort, "wrong", "[[\"apple\", \"pear\"], []]",
				"{\"apple\": {\"n\": 1, \"ok\": false}, \"pear\": {\"n\": 1, \"ok\": false}}", false, 1);
		List<String> rows = wholeAnswerRows();
		TestClient anna = loggedInAs("anna@example.com");
		testClock().advance(Duration.ofMinutes(1));

		// when the student submits the same options and words in another order, then moves "apple"
		Response optionsResponse = put(anna, open, open.item(), "[[1, 0]]");
		Response wordsResponse = put(anna, open, sort, "[[\"pear\", \"apple\"], []]");
		List<String> rowsAfterReorder = wholeAnswerRows();
		Response movedResponse = put(anna, open, sort, "[[\"pear\"], [\"apple\"]]");

		// then the first two submits change nothing
		JsonNode options = ok(optionsResponse);
		JsonNode words = ok(wordsResponse);
		JsonNode moved = ok(movedResponse);
		assertResult(options, "wrong");
		assertResult(words, "wrong");
		assertEquals(rows, rowsAfterReorder);
		// and the move is checked and counted
		assertEquals(List.of(Set.of("pear"), Set.of("apple")), storedColumns(open, sort));
		assertUnit(moved, "apple", "correct", 2, null, true, List.of("Fruits"));
		assertUnit(moved, "pear", "wrong", 1, null, false, List.of("Fruits"));
	}

	@Test
	@DisplayName("sort: a placed word that a submit leaves out keeps its column and count")
	void sortAWordThatASubmitLeavesOutKeepsItsColumnAndCount() {
		// given a sort item without a limit and a stored answer with "cat" placed rightly and "apple" wrongly
		Open open = openItem("sort", "Sorting", SortPayloads.json(SortPayloads.payload(
				column("Animals", "cat", "dog"), column("Fruits", "apple", "pear"))));
		createUnitAnswer(open.student(), open.item(), "wrong", "[[\"cat\", \"apple\"], []]",
				"{\"cat\": {\"n\": 1, \"ok\": true}, \"apple\": {\"n\": 1, \"ok\": false}}", false, 1);
		TestClient anna = loggedInAs("anna@example.com");
		testClock().advance(Duration.ofMinutes(1));

		// when the student places only "dog", then submits every column empty
		Response placedResponse = put(anna, open, open.item(), "[[\"dog\"], []]");
		List<Set<String>> columnsAfterPlacing = storedColumns(open, open.item());
		List<String> rows = wholeAnswerRows();
		testClock().advance(Duration.ofMinutes(1));
		Response emptyResponse = put(anna, open, open.item(), "[[], []]");

		// then "cat" and "apple" stay where they were, with their counts, and only "dog" is checked
		JsonNode placed = ok(placedResponse);
		assertEquals(List.of(Set.of("cat", "apple", "dog"), Set.of()), columnsAfterPlacing);
		assertUnit(placed, "cat", "correct", 1, null, true, List.of("Animals"));
		assertUnit(placed, "apple", "wrong", 1, null, false, List.of("Fruits"));
		assertUnit(placed, "dog", "correct", 1, null, true, List.of("Animals"));
		assertUnit(placed, "pear", null, 0, null, false, List.of("Fruits"));
		// and the empty submit changes nothing
		ok(emptyResponse);
		assertEquals(rows, wholeAnswerRows());
	}

	@Test
	@DisplayName("label-pictures: drag counts the pool of labels")
	void labelPicturesDragCountsThePoolOfLabels() {
		// given a "drag" item of two pictures with one extra label and a limit of 5
		Open open = openItem("label-pictures", "Drag", LabelPicturesPayloads.json(LabelPicturesPayloads.payload("drag",
				pictures(picture(LABEL_PICTURE_IDS.get(0), "a bus"), picture(LABEL_PICTURE_IDS.get(1), "a taxi")),
				List.of("a ferry"))));
		setMaxAttempts(open.item(), 5);
		TestClient anna = loggedInAs("anna@example.com");

		// when the student labels the first picture wrongly
		Response response = put(anna, open, open.item(), "[\"a ferry\", null]");

		// then the pool of three labels gives two attempts, and the wrong label counts once
		JsonNode submitted = ok(response);
		assertUnit(submitted, "0", "wrong", 1, 2, false, null);
		assertUnit(submitted, "1", null, 0, 2, false, null);
	}

	@Test
	@DisplayName("gap-fill-word-box: a word that fills two gaps is one word of the pool")
	void wordBoxARepeatedWordIsOneWordOfThePool() {
		// given a word box item with the gaps "cat", "cat", "dog", no extra word and a limit of 5
		Open open = openItem("gap-fill-word-box", "Pets", WordBoxPayloads.json(WordBoxPayloads.payload(
				WordBoxPayloads.segments(WordBoxPayloads.text("A "), WordBoxPayloads.gap("cat"),
						WordBoxPayloads.text(" and a "), WordBoxPayloads.gap("cat"),
						WordBoxPayloads.text(" and a "), WordBoxPayloads.gap("dog")))));
		setMaxAttempts(open.item(), 5);
		TestClient anna = loggedInAs("anna@example.com");

		// when the student fills the first gap wrongly
		Response response = put(anna, open, open.item(), "[\"dog\", null, null]");

		// then two distinct words give one attempt
		JsonNode submitted = ok(response);
		assertUnit(submitted, "0", "wrong", 1, 1, true, List.of("cat"));
		assertUnit(submitted, "1", null, 0, 1, false, null);
		assertUnit(submitted, "2", null, 0, 1, false, null);
	}

	@Test
	@DisplayName("gap-fill-word-box: a box of one word still gives one attempt")
	void wordBoxOfOneWordGivesOneAttempt() {
		// given a word box item with the one gap "cat", no extra word and a limit of 5
		Open open = openItem("gap-fill-word-box", "Pets", WordBoxPayloads.json(WordBoxPayloads.payload(
				WordBoxPayloads.segments(WordBoxPayloads.text("A "), WordBoxPayloads.gap("cat")))));
		setMaxAttempts(open.item(), 5);
		TestClient anna = loggedInAs("anna@example.com");

		// when the student fills the gap with another word
		Response response = put(anna, open, open.item(), "[\"dog\"]");

		// then the value is checked and counted once, and the gap is finished
		JsonNode submitted = ok(response);
		assertUnit(submitted, "0", "wrong", 1, 1, true, List.of("cat"));
		assertEquals(1, submitted.get("units").size());
	}

	/** The words of each column of a stored sort answer, whose order inside a column does not matter. */
	private List<Set<String>> storedColumns(Open open, UUID item) {
		List<Set<String>> columns = new ArrayList<>();
		for (JsonNode column : storedAnswer(open, item)) {
			Set<String> words = new HashSet<>();
			column.forEach(word -> words.add(word.asString()));
			columns.add(words);
		}
		return columns;
	}
}
