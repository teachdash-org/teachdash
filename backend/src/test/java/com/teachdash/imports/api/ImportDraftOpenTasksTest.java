package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.awt.Color;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.imports.support.ImportDraftSaveTestBase;

/** content-import R26: a drafted page is saved with its writing and speaking tasks. */
class ImportDraftOpenTasksTest extends ImportDraftSaveTestBase {

	private static final String FREE = "free-text";

	private static final String VOICE = "voice-recording";

	@Test
	@DisplayName("[content-import/R26-S8] A drafted page saves both types, and a refused task stays an image")
	void aDraftedPageSavesBothTypesAndARefusedTaskStaysAnImage() {
		// given a two-page import: page 1 with five bands of 80 pixels, page 2 with two bands of 200
		Desk a = deskWithPages("a@example.com", bandedPage(400, 80, 5), bandedPage(400, 200, 2));
		// page 1, listed out of reading order: theory, refused writing, writing, refused speaking, read-aloud
		willLayOut(block(VOICE, "0,0.8,1,0.2"), block(VOICE, "0,0.6,1,0.2"), block(FREE, "0,0.4,1,0.2"),
				block("theory", "0,0,1,0.2"), block(FREE, "0,0.2,1,0.2"));
		Map<String, Object> theory = Map.of("text", "The ferry to Heron Island leaves at nine.");
		String writing = "Write a postcard from Heron Island.\n\nWhat did you see there?";
		String reading = "Read the text aloud.";
		String passage = "The ferryman whistles when the fog lifts.";
		willExtract(theory, "page");
		willAnswer(OTHER_TYPE_ANSWER);
		willExtract(Map.of("prompt", writing), "suggested", "Write a postcard.");
		willAnswer(OTHER_TYPE_ANSWER);
		willExtract(Map.of("prompt", reading, "text", passage), "suggested", "Read aloud.");
		// page 2, again listed from the bottom up
		String speaking = "Расскажите о вашей улице.";
		String letter = "Напишите письмо паромщику.";
		willLayOut(block(FREE, "0,0.5,1,0.5"), block(VOICE, "0,0,1,0.5"));
		willExtract(Map.of("prompt", speaking), "suggested", "Расскажите.");
		willExtract(Map.of("prompt", letter), "suggested", "Напишите.");

		// when
		String draft = draftAndRun(a, a.lesson(), 1, 2);

		// then
		assertEquals(List.of("Page 1", "Page 2"), partTitles(a.lesson()), "parts");
		UUID first = partTitled(a.lesson(), "Page 1");
		UUID second = partTitled(a.lesson(), "Page 2");
		assertEquals(List.of("theory", "image", FREE, "image", VOICE), typesOf(first), "page 1");
		assertEquals(List.of(VOICE, FREE), typesOf(second), "page 2");
		List<ItemRow> items = itemsOf(first);
		List<Seen> firstSeen = seen(first);
		List<ItemRow> saved = new ArrayList<>(List.of(items.get(2), items.get(4)));
		saved.addAll(itemsOf(second));
		List<UUID> images = new ArrayList<>();
		assertAll(
				() -> assertEquals(visible("theory", theory), firstSeen.get(0)),
				() -> assertEquals(visible(FREE, Map.of("prompt", writing)), firstSeen.get(2)),
				() -> assertEquals(visible(VOICE,
						Map.of("prompt", reading, "text", passage, "timeLimitSeconds", 120)), firstSeen.get(4)),
				() -> assertEquals(List.of(
						visible(VOICE, Map.of("prompt", speaking, "timeLimitSeconds", 120)),
						visible(FREE, Map.of("prompt", letter))), seen(second)),
				() -> assertEquals(List.of(false, false, false, false),
						saved.stream().map(item -> storedAnswersSuggested(item.id())).toList(), "answersSuggested"),
				() -> {
					assertImage(items.get(1), a.teacher(), 400, 80, Color.GREEN);
					images.add(items.get(1).id());
				},
				() -> {
					assertImage(items.get(3), a.teacher(), 400, 80, Color.BLACK);
					images.add(items.get(3).id());
				});
		assertTrue(isPartHidden(first), "Page 1 is hidden");
		assertTrue(isPartHidden(second), "Page 2 is hidden");
		assertEquals(draftView("done", pageView(1, "done", first, 3, 2, 0, images, null), donePage(2, second, 2)),
				read(a, draft));
	}
}
