package com.teachdash.items.api;

import static com.teachdash.items.support.MatchingPayloads.EMOJI;
import static com.teachdash.items.support.MatchingPayloads.json;
import static com.teachdash.items.support.MatchingPayloads.numberedPairs;
import static com.teachdash.items.support.MatchingPayloads.pair;
import static com.teachdash.items.support.MatchingPayloads.payload;
import static com.teachdash.items.support.MatchingPayloads.withExtraRights;
import static com.teachdash.support.EchoCheck.assertNoEcho;
import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.IntStream;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;

/** item-matching R4: extra right options. */
class MatchingExtraRightsTest extends ItemApiTest {

	private static final String TWO_PAIRS = "[{\"left\": \"a\", \"right\": \"b\"}, {\"left\": \"c\", \"right\": \"d\"}]";

	private static Map<String, Object> english(String... extraRights) {
		return withExtraRights(
				payload(pair("Anna", "chess"), pair("Ben", "swimming"), pair("Clara", "drawing")), extraRights);
	}

	private static Map<String, Object> russian(String... extraRights) {
		return withExtraRights(
				payload(pair("Анна", "шахматы"), pair("Борис", "плавание"), pair("Вера", "рисование")), extraRights);
	}

	private static Map<String, Object> twoPairs(String... extraRights) {
		return withExtraRights(payload(pair("a", "b"), pair("c", "d")), extraRights);
	}

	private Response add(Setup setup, Object payload) {
		return setup.client().post(setup.items(), body("matching", payload));
	}

	private Response addExtras(Setup setup, String extraRightsJson) {
		return setup.client().post(setup.items(),
				rawBody("matching", "{\"pairs\": " + TWO_PAIRS + ", \"extraRights\": " + extraRightsJson + "}"));
	}

	private void assertCreated(Response response, Map<String, Object> sent) {
		response.then().statusCode(201).body("payload", equalTo(sent));
		assertStoredPayload(UUID.fromString(response.path("id")), json(sent));
	}

	@Test
	@DisplayName("[item-matching/R4-S1] Extra rights are added and listed exactly, in English and Russian")
	void extraRightsAreAddedAndListedExactly() {
		// given teacher A with a part in "English B1" (en, en) and a part in "Литература 9 класс" (ru, no target)
		var english = teacherWithPart();
		UUID course = createCourse(english.teacher(), "Литература 9 класс", "ru", null);
		UUID lesson = createLesson(english.teacher(), course, "Падежи", 1);
		var russian = new Setup(english.teacher(), course, lesson,
				createPart(english.teacher(), lesson, "Разминка", 1), english.client());

		// when teacher A adds two items to each part and lists the items
		var first = english("cycling", "cooking");
		var second = english("Chess", " chess", "chess ", "Anna");
		var third = russian("бег", "пение");
		var fourth = withExtraRights(payload(pair("a", "ёж"), pair("b", "ёлка")), "еж", "Ёж", "елка");
		var firstResponse = add(english, first);
		var secondResponse = add(english, second);
		var thirdResponse = add(russian, third);
		var fourthResponse = add(russian, fourth);
		var englishList = english.client().get(english.items());
		var russianList = russian.client().get(russian.items());

		// then the four responses are 201 and each payload, as answered and stored, equals the sent one
		assertCreated(firstResponse, first);
		assertCreated(secondResponse, second);
		assertCreated(thirdResponse, third);
		assertCreated(fourthResponse, fourth);
		// and each payload is listed exactly
		englishList.then().statusCode(200).body("payload", equalTo(List.of(first, second)));
		russianList.then().statusCode(200).body("payload", equalTo(List.of(third, fourth)));
	}

	@Test
	@DisplayName("[item-matching/R4-S2] Missing, null and empty extra rights mean none, and an edit adds, replaces and removes them")
	void missingNullAndEmptyExtraRightsMeanNone() {
		// given teacher A with a part
		var setup = teacherWithPart();
		var none = payload(pair("a", "b"), pair("c", "d"));
		Map<String, Object> nullExtras = new LinkedHashMap<>(none);
		nullExtras.put("extraRights", null);
		var emptyExtras = twoPairs();

		// when teacher A adds three items
		var withNone = add(setup, none);
		var withNull = add(setup, nullExtras);
		var withEmpty = add(setup, emptyExtras);

		// then the adds are 201 and the payloads have no extraRights for (a) and (b) and [] for (c)
		assertCreated(withNone, none);
		assertCreated(withNull, none);
		assertCreated(withEmpty, emptyExtras);

		// when teacher A edits item (a) three times
		String item = setup.items() + "/" + withNone.path("id");
		var added = twoPairs("cycling");
		var replaced = twoPairs("пение", "cooking");
		var first = setup.client().patch(item, Map.of("version", 1, "payload", added));
		var second = setup.client().patch(item, Map.of("version", 2, "payload", replaced));
		var third = setup.client().patch(item, Map.of("version", 3, "payload", none));

		// then the edits are 200 with the versions 2, 3 and 4 and the payload exactly as sent
		first.then().statusCode(200).body("version", equalTo(2)).body("payload", equalTo(added));
		second.then().statusCode(200).body("version", equalTo(3)).body("payload", equalTo(replaced));
		third.then().statusCode(200).body("version", equalTo(4)).body("payload", equalTo(none));
		assertStoredPayload(UUID.fromString(withNone.path("id")), json(none));
	}

	@Test
	@DisplayName("[item-matching/R4-S3] Ten extra rights of 500 units are accepted, eleven or 501 units are refused")
	void tenExtraRightsOf500UnitsAreAccepted() {
		// given teacher A with a part, and payloads with two valid pairs
		var setup = teacherWithPart();
		List<String> ten = new ArrayList<>(IntStream.range(0, 9).mapToObj(i -> "я".repeat(499) + i).toList());
		ten.add(EMOJI.repeat(250));
		String[] eleven = IntStream.range(0, 11).mapToObj(i -> "zq-extra-" + i).toArray(String[]::new);

		// when teacher A adds the five items
		var accepted = twoPairs(ten.toArray(String[]::new));
		var atLimit = add(setup, accepted);
		var tooMany = add(setup, twoPairs(eleven));
		var longSecond = add(setup, twoPairs("cycling", "a".repeat(501)));
		var longCyrillic = add(setup, twoPairs("я".repeat(501)));
		var longEmoji = add(setup, twoPairs(EMOJI.repeat(251)));

		// then (a) is 201 with the payload exactly as sent
		assertCreated(atLimit, accepted);
		// and the others are 400 with the listed errors, without the sent text
		expectValidation(tooMany, error("payload.extraRights", "TOO_LONG"));
		expectValidation(longSecond, error("payload.extraRights[1]", "TOO_LONG"));
		expectValidation(longCyrillic, error("payload.extraRights[0]", "TOO_LONG"));
		expectValidation(longEmoji, error("payload.extraRights[0]", "TOO_LONG"));
		assertNoEcho(tooMany, "zq-extra");
		assertNoEcho(longSecond, "aaaaaaaaaa", "cycling");
		assertNoEcho(longCyrillic, "яяяяяяяяяя");
		assertNoEcho(longEmoji, EMOJI.repeat(5));
		// and the part has only item (a)
		assertEquals(1, countItems(setup.part()));
		assertStoredPayload(UUID.fromString(atLimit.path("id")), json(accepted));
	}

	@Test
	@DisplayName("[item-matching/R4-S4] A null, blank or wrongly typed extra right is refused")
	void aNullBlankOrWronglyTypedExtraRightIsRefused() {
		// given teacher A with a part, and payloads with two valid pairs
		var setup = teacherWithPart();

		// when teacher A adds the nine items
		var blanks = addExtras(setup, "[\"cycling\", null, \"\", \"  \", \"\\n\\t\"]");
		var string = addExtras(setup, "\"cycling\"");
		var object = addExtras(setup, "{}");
		var number = addExtras(setup, "[5]");
		var bool = addExtras(setup, "[\"cycling\", true]");
		var array = addExtras(setup, "[[\"Привет\"]]");
		var objectElement = addExtras(setup, "[{}]");
		var nul = addExtras(setup, "[\"a\\u0000b\"]");
		var surrogate = addExtras(setup, "[\"y\\ud800z\"]");

		// then all are 400 with exactly the listed errors
		expectValidation(
				blanks,
				error("payload.extraRights[1]", "REQUIRED"),
				error("payload.extraRights[2]", "REQUIRED"),
				error("payload.extraRights[3]", "REQUIRED"),
				error("payload.extraRights[4]", "REQUIRED"));
		expectValidation(string, error("payload.extraRights", "INVALID_TYPE"));
		expectValidation(object, error("payload.extraRights", "INVALID_TYPE"));
		expectValidation(number, error("payload.extraRights[0]", "INVALID_TYPE"));
		expectValidation(bool, error("payload.extraRights[1]", "INVALID_TYPE"));
		expectValidation(array, error("payload.extraRights[0]", "INVALID_TYPE"));
		expectValidation(objectElement, error("payload.extraRights[0]", "INVALID_TYPE"));
		expectValidation(nul, error("payload", "INVALID_FORMAT"));
		expectValidation(surrogate, error("payload", "INVALID_FORMAT"));
		// and no body holds a sent value
		assertNoEcho(blanks, "cycling");
		assertNoEcho(string, "cycling");
		assertNoEcho(object, "{}");
		assertNoEcho(number, "5");
		assertNoEcho(bool, "cycling", "true");
		assertNoEcho(array, "Привет");
		assertNoEcho(objectElement, "{}");
		assertNoEcho(nul, "a\\u0000b", "a\u0000b");
		assertNoEcho(surrogate, "y\\ud800z", "\\uD800", "\\ud800", "\\UD800", "\uFFFD");
		// and the part has no item
		assertEquals(0, countItems(setup.part()));
	}

	@Test
	@DisplayName("[item-matching/R4-S5] An extra right equal to a right or to an earlier extra is refused at the extra")
	void aRepeatedExtraRightIsRefusedAtTheExtra() {
		// given teacher A with a part
		var setup = teacherWithPart();

		// when teacher A adds the four items
		var equalToRight = add(setup, english("chess"));
		var thrice = add(setup, english("cycling", "cycling", "cycling"));
		var russianRight = add(setup, russian("бег", "рисование"));
		var yo = add(setup, withExtraRights(payload(pair("a", "ёж"), pair("b", "ель")), "еж", "ёж"));

		// then all are 400 with INVALID_FORMAT exactly at the listed extras
		expectValidation(equalToRight, error("payload.extraRights[0]", "INVALID_FORMAT"));
		expectValidation(
				thrice,
				error("payload.extraRights[1]", "INVALID_FORMAT"),
				error("payload.extraRights[2]", "INVALID_FORMAT"));
		expectValidation(russianRight, error("payload.extraRights[1]", "INVALID_FORMAT"));
		expectValidation(yo, error("payload.extraRights[1]", "INVALID_FORMAT"));
		// and the part has no item
		assertEquals(0, countItems(setup.part()));
	}

	@Test
	@DisplayName("[item-matching/R4-S6] Types are checked first, then the counts, then pair and extra errors together")
	void typesThenCountsThenPairAndExtraErrors() {
		// given teacher A with a part, a blank pair and a text of 501 letters
		var setup = teacherWithPart();
		var blankPair = pair("", "z");
		String t = "a".repeat(501);
		String[] elevenDistinct = IntStream.range(0, 11).mapToObj(i -> "x" + i).toArray(String[]::new);
		String[] elevenEmpty = IntStream.range(0, 11).mapToObj(i -> "").toArray(String[]::new);

		// when teacher A adds the six items
		var together = add(setup, withExtraRights(payload(pair("go", "a"), pair("go", "b")), "a", "", "x", "x"));
		var longValues = add(setup, withExtraRights(payload(pair("c", t), pair("d", "e")), t, t));
		var bothCounts = add(setup, withExtraRights(payload(numberedPairs(26)), elevenDistinct));
		var countFirst = add(setup, withExtraRights(payload(blankPair, pair("a", "b")), elevenEmpty));
		var tooShort = add(setup, withExtraRights(payload(blankPair), ""));
		Map<String, Object> wrongType = new LinkedHashMap<>(payload(numberedPairs(26)));
		wrongType.put("extraRights", List.of(5));
		var typeFirst = add(setup, wrongType);

		// then all are 400 with exactly the listed errors
		expectValidation(
				together,
				error("payload.extraRights[0]", "INVALID_FORMAT"),
				error("payload.extraRights[1]", "REQUIRED"),
				error("payload.extraRights[3]", "INVALID_FORMAT"),
				error("payload.pairs[1].left", "INVALID_FORMAT"));
		expectValidation(
				longValues,
				error("payload.extraRights[0]", "TOO_LONG"),
				error("payload.extraRights[1]", "TOO_LONG"),
				error("payload.pairs[0].right", "TOO_LONG"));
		expectValidation(
				bothCounts,
				error("payload.extraRights", "TOO_LONG"),
				error("payload.pairs", "TOO_LONG"));
		expectValidation(countFirst, error("payload.extraRights", "TOO_LONG"));
		expectValidation(tooShort, error("payload.pairs", "TOO_SHORT"));
		expectValidation(typeFirst, error("payload.extraRights[0]", "INVALID_TYPE"));
		// and the part has no item
		assertEquals(0, countItems(setup.part()));
	}
}
