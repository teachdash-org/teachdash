package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.imports.support.ImportDraftSaveTestBase;

import io.restassured.response.Response;

/** items R15: what a page draft, a manual add and a region draft store in {@code answersSuggested}. */
class ImportSuggestedAnswersTest extends ImportDraftSaveTestBase {

	private static String itemsPath(Desk desk, UUID part) {
		return "/api/teacher/courses/" + desk.course() + "/lessons/" + desk.lesson() + "/parts/" + part + "/items";
	}

	/** The type and the flag of each listed item, as "type flag". */
	private static List<String> listedFlags(Response listed) {
		List<Map<String, Object>> items = listed.jsonPath().getList("$");
		return items.stream().map(item -> item.get("type") + " " + answersSuggestedIn(item)).toList();
	}

	private List<Boolean> storedFlags(UUID part) {
		return itemsOf(part).stream().map(item -> storedAnswersSuggested(item.id())).toList();
	}

	@Test
	@DisplayName("[items/R15-S1] A page draft sets it for each block")
	void aPageDraftSetsTheFlagForEachBlock() {
		// given teacher A with an English course and a ready import of a page of a gap fill, a true or false, a theory and a second gap fill
		Desk a = desk("a@example.com", 1);
		willLayOut(block("gap-fill", "0,0,1,0.25"), block("true-false", "0,0.25,1,0.25"),
				block("theory", "0,0.5,1,0.25"), block("gap-fill", "0,0.75,1,0.25"));
		willExtract(BAKERY_GAPS, "suggested");
		willExtract(BAKERY_STATEMENTS, "page");
		willExtract(BAKERY_THEORY, "page");
		// no gap: the item rules refuse it, so the block becomes an image
		willExtract(Map.of("pieces", List.of(Map.of("text", "The shop is closed."))), "suggested");

		// when the draft runs and teacher A lists the items of "Page 1"
		draftAndRun(a, a.lesson(), 1);
		UUID part = partTitled(a.lesson(), "Page 1");
		Response listed = a.client().get(itemsPath(a, part));

		// then the items are gap-fill, true-false, theory and image with true, false, false and false, stored too
		assertEquals("200", status(listed), listed.asString());
		assertEquals(5, provider.requests().size(), "provider requests");
		assertAll(
				() -> assertEquals(List.of("gap-fill true", "true-false false", "theory false", "image false"),
						listedFlags(listed), listed.asString()),
				() -> assertEquals(List.of(true, false, false, false), storedFlags(part), "stored"));
	}

	@Test
	@DisplayName("[items/R15-S2] A Russian page keeps the two sources apart")
	void aRussianPageKeepsTheSourcesApart() {
		// given teacher A with a Russian course and a ready import of a page with a matching, a gap fill and a theory block
		Desk en = desk("a@example.com", 1);
		UUID course = createCourse(en.teacher(), "Пекарня", "ru", null);
		Desk a = new Desk(en.teacher(), en.client(), course, newLesson(en.teacher(), course), en.importId());
		Map<String, Object> gaps = Map.of("pieces", List.of(
				Map.of("text", "Пекарь печёт "),
				Map.of("answers", List.of("хлеб")),
				Map.of("text", " по утрам.")));
		Map<String, Object> theory = Map.of("text", "Пекарь встаёт рано.");
		willLayOut(block("matching", "0,0,1,0.34"), block("gap-fill", "0,0.34,1,0.33"),
				block("theory", "0,0.67,1,0.33"));
		willExtract(RUSSIAN_PAIRS, "suggested");
		willExtract(gaps, "page");
		willExtract(theory, "page");

		// when the draft runs and teacher A lists the items
		draftAndRun(a, a.lesson(), 1);
		UUID part = partTitled(a.lesson(), "Page 1");
		Response listed = a.client().get(itemsPath(a, part));

		// then the matching item is true, the other two false, and the Cyrillic payloads are stored as answered
		assertEquals("200", status(listed), listed.asString());
		Map<String, Object> gapsStored = Map.of("segments", List.of(
				Map.of("type", "text", "text", "Пекарь печёт "),
				Map.of("type", "gap", "answers", List.of("хлеб")),
				Map.of("type", "text", "text", " по утрам.")));
		assertAll(
				() -> assertEquals(List.of("matching true", "gap-fill false", "theory false"), listedFlags(listed),
						listed.asString()),
				() -> assertEquals(List.of(true, false, false), storedFlags(part), "stored"),
				() -> assertEquals(List.of(visible("matching", RUSSIAN_PAIRS), visible("gap-fill", gapsStored),
						visible("theory", theory)), seen(part)));
	}

	@Test
	@DisplayName("[items/R15-S3] Joined and cut accepted answers keep the flag")
	void joinedAndCutAnswersKeepTheFlag() {
		// given teacher A with an English page of one gap-fill block
		Desk a = desk("a@example.com", 1);
		willLayOut(block("gap-fill", "0,0,1,1"));
		willExtract(Map.of("pieces", List.of(
				Map.of("text", "I "),
				Map.of("answers", List.of("can't", "can\u2019t", "cannot", "could not", "can not", "am unable to",
						"may not")),
				Map.of("text", " go."))), "suggested");

		// when the draft runs
		draftAndRun(a, a.lesson(), 1);
		UUID part = partTitled(a.lesson(), "Page 1");
		Response listed = a.client().get(itemsPath(a, part));

		// then the stored gap has exactly the five joined and cut answers and the item is flagged
		assertEquals("200", status(listed), listed.asString());
		List<Map<?, ?>> segments = (List<Map<?, ?>>) (List<?>) payloadOf(itemsOf(part).get(0)).get("segments");
		assertAll(
				() -> assertEquals(List.of("can't", "cannot", "could not", "can not", "am unable to"),
						segments.get(1).get("answers")),
				() -> assertEquals(List.of("gap-fill true"), listedFlags(listed), listed.asString()),
				() -> assertEquals(List.of(true), storedFlags(part), "stored"));
	}

	@Test
	@DisplayName("[items/R15-S4] An item added by hand or from a region draft is false, and a sent value is ignored")
	void anItemAddedByHandOrFromARegionDraftIsFalse() {
		// given teacher A with a part and a ready import with a page
		Desk a = desk("a@example.com", 1);
		UUID part = createPart(a.teacher(), a.lesson(), "Exercises", 1);
		Map<String, Object> payload = BAKERY_GAPS_STORED;
		willExtract(BAKERY_GAPS, "suggested");

		// when teacher A adds a gap fill by hand, adds a region draft and edits the first item, each with the sent true
		Response byHand = a.client().post(itemsPath(a, part),
				Map.of("type", "gap-fill", "payload", payload, "answersSuggested", true));
		Response region = a.client().post(IMPORTS + "/" + a.importId() + "/pages/1/extract",
				"{\"courseId\":\"" + a.course() + "\",\"rect\":{\"x\":0,\"y\":0,\"width\":1,\"height\":1},"
						+ "\"type\":\"gap-fill\"}");
		assertEquals("200", status(region), region.asString());
		assertEquals("suggested", region.jsonPath().getString("answerSource"));
		Response fromRegion = a.client().post(itemsPath(a, part),
				Map.of("type", "gap-fill", "payload", region.jsonPath().getMap("payload"), "answersSuggested", true));
		String firstId = byHand.jsonPath().getString("id");
		Response edited = a.client().patch(itemsPath(a, part) + "/" + firstId,
				Map.of("version", 1, "payload", payload, "answersSuggested", true));

		// then both adds are 201 and the edit is 200, each false, and both stored flags are false
		assertAll(
				() -> assertEquals("201 false", status(byHand) + " " + answersSuggestedIn(byHand.jsonPath().getMap("")),
						"by hand: " + byHand.asString()),
				() -> assertEquals("201 false",
						status(fromRegion) + " " + answersSuggestedIn(fromRegion.jsonPath().getMap("")),
						"from the region: " + fromRegion.asString()),
				() -> assertEquals("200 false", status(edited) + " " + answersSuggestedIn(edited.jsonPath().getMap("")),
						"edit: " + edited.asString()),
				() -> assertEquals(List.of(false, false), storedFlags(part), "stored"));
	}
}
