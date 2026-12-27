package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.awt.Color;
import java.awt.image.BufferedImage;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import com.teachdash.imports.domain.extract.PageAnalysis;
import com.teachdash.imports.support.CropFixtures;
import com.teachdash.imports.support.ImportDraftSaveTestBase;
import com.teachdash.llm.LlmRequest;

/** content-import R34 and R35: a drafted page keeps its pictures as images. */
class ImportDraftPicturesTest extends ImportDraftSaveTestBase {

	private static final String FREE = "free-text";

	/** design.md "The picture variant of the open tasks": the sentence a task without a kept picture keeps. */
	private static final String REFUSES_PICTURE = "Answer \"other_type\" when the task needs a picture, that is, it "
			+ "speaks about, points to or cannot be done without a printed photo, drawing, map, diagram, chart or "
			+ "graph, also when that picture is not in the region; when in doubt about this, answer \"other_type\".";

	private static final String PLACES_START = "Pictures of the page lie at these places of the region";

	private static String picture(String rect) {
		return block("picture", rect);
	}

	/** A white page of 400 by 400 pixels with these rectangles filled, in order. */
	private static byte[] page(Object... fills) {
		BufferedImage image = CropFixtures.solid(400, 400, Color.WHITE);
		for (int i = 0; i < fills.length; i += 5) {
			CropFixtures.fill(image, (Color) fills[i], (int) fills[i + 1], (int) fills[i + 2], (int) fills[i + 3],
					(int) fills[i + 4]);
		}
		return CropFixtures.jpegOf(image);
	}

	// ----- R34-S6 and S7

	/** The grey of the picture in cell i. */
	private static int grey(int cell) {
		return 30 + 10 * cell;
	}

	/** A page with a grey square of 40 pixels in each of the first 20 cells of 50 by 100. */
	private static byte[] cellPage() {
		List<Object> fills = new ArrayList<>();
		for (int cell = 0; cell < 20; cell++) {
			fills.addAll(List.of(new Color(grey(cell), grey(cell), grey(cell)), cell % 8 * 50 + 5,
					cell / 8 * 100 + 20, 40, 40));
		}
		return page(fills.toArray());
	}

	private static String cellEntry(String type, int cell, double dx, double dy, double width, double height) {
		return block(type, (cell % 8 / 8.0 + dx) + "," + (cell / 8 / 4.0 + dy) + "," + width + "," + height);
	}

	/** The cells of the first 30 theory entries in R20 order: the left half row by row, then the right one. */
	private static List<Integer> cellsInOrder() {
		List<Integer> cells = new ArrayList<>();
		for (int half = 0; half < 2; half++) {
			for (int row = 0; row < 4; row++) {
				for (int column = half * 4; column < half * 4 + 4; column++) {
					if (row * 8 + column < 30) {
						cells.add(row * 8 + column);
					}
				}
			}
		}
		return cells;
	}

	/** The text of a theory item, or "image n" for the square of cell n. */
	private String cellItem(ItemRow item) {
		if (!"image".equals(item.type())) {
			return item.type() + " " + payloadOf(item).get("text");
		}
		UUID mediaId = UUID.fromString((String) payloadOf(item).get("mediaId"));
		String key = mediaRows().stream().filter(row -> row.id().equals(mediaId)).findFirst().orElseThrow()
				.storageKey();
		BufferedImage image = CropFixtures.decode(mediaBytes(key));
		int level = new Color(image.getRGB(image.getWidth() / 2, image.getHeight() / 2)).getRed();
		return "image " + Math.round((level - 30) / 10.0) + " " + image.getWidth() + "x" + image.getHeight();
	}

	@Test
	@DisplayName("[content-import/R34-S6] Pictures do not count in max-blocks, cost no call and fit in the part")
	void picturesDoNotCountInMaxBlocksCostNoCallAndFitInThePart() {
		// given 20 pictures, one inside each of the first 20 cells, listed before 31 theory entries
		Desk a = deskWithPages("a@example.com", cellPage());
		List<String> entries = new ArrayList<>();
		for (int cell = 0; cell < 20; cell++) {
			entries.add(cellEntry("picture", cell, 0.0125, 0.05, 0.1, 0.1));
		}
		for (int cell = 0; cell < 31; cell++) {
			entries.add(cellEntry("theory", cell, 0, 0, 0.125, 0.25));
		}
		willLayOut(entries.toArray(String[]::new));
		cellsInOrder().forEach(cell -> willExtractTheory("Cell " + cell + "."));
		willExtractTheory("Cell 30.");

		// when
		String draft = draftAndRun(a, a.lesson(), 1);

		// then
		List<String> expected = new ArrayList<>();
		for (int cell : cellsInOrder()) {
			if (cell < 20) {
				expected.add("image " + cell + " 40x40");
			}
			expected.add("theory Cell " + cell + ".");
		}
		assertAll(
				() -> assertEquals(31, provider.requests().size(), "provider requests"),
				() -> assertEquals(expected, itemsOf(partTitled(a.lesson(), "Page 1")).stream()
						.map(this::cellItem)
						.toList(), "items"),
				() -> assertFalse(itemsOf(partTitled(a.lesson(), "Page 1")).stream()
						.anyMatch(item -> item.payload().contains("Cell 30.")), "the 31st entry"),
				() -> assertEquals(draftView("done",
						donePage(1, partTitled(a.lesson(), "Page 1"), 50)), read(a, draft)),
				() -> assertEquals(20, mediaRows().size(), "media rows"));
	}

	/** 20 pictures of 40 by 40 pixels below F, the i-th at {(i mod 7) / 8, 0.5 + (i div 7) / 8}. */
	private static String lowPicture(int i) {
		return picture((i % 7 / 8.0) + "," + (0.5 + i / 7 / 8.0) + ",0.1,0.1");
	}

	private static String[] layoutOfR34S7(List<String> pictures) {
		List<String> entries = new ArrayList<>(
				List.of(block(FREE, "0,0,0.5,0.25"), block("theory", "0,0.25,0.5,0.25"), picture("0.05,0.05,0.1,0.1")));
		entries.addAll(pictures);
		return entries.toArray(String[]::new);
	}

	/** The sizes of the stored images of the items, "-" for an item that is none. */
	private List<String> sizes(List<ItemRow> items) {
		return items.stream().map(item -> "image".equals(item.type()) ? storedPicture(item) : "-").toList();
	}

	@Test
	@DisplayName("[content-import/R34-S7] With more than 20 pictures one image of the page goes first and nothing is lost")
	void withMoreThan20PicturesOneImageOfThePageGoesFirstAndNothingIsLost() {
		// given a two-page draft: page 1 has 21 pictures, page 2 has 21 usable rectangles of 20 pictures
		byte[] bands = bandedPage(400, 100, 4);
		Desk a = deskWithPages("a@example.com", bands, bands);
		List<String> first = new ArrayList<>();
		for (int i = 0; i < 20; i++) {
			first.add(lowPicture(i));
		}
		List<String> second = new ArrayList<>(first.subList(0, 17));
		second.add(lowPicture(0));
		second.add(withContinues(picture("0.375,0.75,0.1,0.1"), rectJson("0.5,0.75,0.1,0.1")));
		String task = "Write three lines about the harbour.";
		willLayOut(layoutOfR34S7(first));
		willExtract(Map.of("prompt", task), "suggested");
		willAnswer(EMPTY_ANSWER);
		willLayOut(layoutOfR34S7(second));
		willExtract(Map.of("prompt", task), "suggested");
		willAnswer(EMPTY_ANSWER);

		// when both pages are drafted, and a page of 21 pictures and nothing else is analysed
		String draft = draftAndRun(a, a.lesson(), 1, 2);
		List<LlmRequest> requests = provider.requests();
		llm.reset();
		String[] alone = new String[21];
		for (int i = 0; i < alone.length; i++) {
			alone[i] = lowPicture(i);
		}
		willLayOut(alone);
		PageAnalysis analysed = analyser.analyse(a.teacher(), a.importId(), 1, a.course(), () -> {
		});

		// then page 1 is the page image, the task and the image of F
		List<Executable> checks = new ArrayList<>();
		checks.add(() -> assertEquals(List.of("image", FREE, "image"), typesOf(partTitled(a.lesson(), "Page 1")),
				"page 1"));
		checks.add(() -> {
			List<ItemRow> items = itemsOf(partTitled(a.lesson(), "Page 1"));
			assertEquals("400x400 RED GREEN BLUE BLACK", storedPicture(items.get(0), new int[] { 200, 50 },
					new int[] { 200, 150 }, new int[] { 200, 250 }, new int[] { 200, 350 }), "the page image");
			assertEquals("200x100 GREEN", storedPicture(items.get(2), new int[] { 100, 50 }), "the image of F");
		});
		checks.add(() -> {
			List<String> page2 = new ArrayList<>(List.of("image", FREE));
			page2.addAll(java.util.Collections.nCopies(20, "image"));
			assertEquals(page2, typesOf(partTitled(a.lesson(), "Page 2")), "page 2");
		});
		checks.add(() -> {
			// the picture on W, W, the image of F and the 19 other pictures
			List<String> sizes = new ArrayList<>(List.of("40x40", "-", "200x100"));
			sizes.addAll(java.util.Collections.nCopies(19, "40x40"));
			assertEquals(sizes, sizes(itemsOf(partTitled(a.lesson(), "Page 2"))), "images of page 2");
		});
		checks.add(() -> {
			UUID one = partTitled(a.lesson(), "Page 1");
			UUID two = partTitled(a.lesson(), "Page 2");
			assertEquals(draftView("done",
					pageView(1, "done", one, 1, 2, 0,
							List.of(itemsOf(one).get(0).id(), itemsOf(one).get(2).id()), null),
					pageView(2, "done", two, 21, 1, 0, List.of(itemsOf(two).get(2).id()), null)), read(a, draft));
		});
		// 2 of page 1 and 21 of page 2
		checks.add(() -> assertEquals(23, mediaRows().size(), "media rows"));
		checks.add(() -> assertEquals(23, mediaFiles().size(), "media files"));
		// the second request is the one of W on page 1
		checks.add(() -> {
			String text = requests.get(1).userText().replaceAll("\\s+", " ");
			assertTrue(text.startsWith("Item type: " + FREE), text);
			assertTrue(text.contains(REFUSES_PICTURE), "the usual refusal: " + text);
			assertFalse(text.contains(PLACES_START), "no picture place: " + text);
		});
		checks.add(() -> assertEquals(List.of("FAILED PICTURE_LIMIT 0.0,0.0,1.0,1.0"), analysed.blocks()
				.stream()
				.map(block -> block.status().name() + " " + block.failureCode() + " " + block.rect().x() + ","
						+ block.rect().y() + "," + block.rect().width() + "," + block.rect().height())
				.toList(), "blocks of the page of pictures"));
		checks.add(() -> assertEquals(null, analysed.failureCode(), "failureCode of the page of pictures"));
		assertAll(checks);
	}

	// ----- R35

	private void assertPicture(ItemRow item, UUID teacher, int width, int height, Color colour) {
		assertImage(item, teacher, width, height, colour);
		assertFalse(storedAnswersSuggested(item.id()), "answersSuggested");
	}

	@Test
	@DisplayName("[content-import/R35-S1] A drafted page keeps a picture above and one inside an exercise, "
			+ "in English and Russian")
	void aDraftedPageKeepsAPictureAboveAndOneInsideAnExercise() {
		// given an en and a ru course, each with a lesson and a page of four bands
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		var client = loggedInAs("a@example.com");
		UUID english = createCourse(teacher, "English B1", "en", "en");
		UUID russian = createCourse(teacher, "Русский A2", "ru", null);
		Desk en = new Desk(teacher, client, english, newLesson(teacher, english),
				readyImport(teacher, bandedPage(400, 100, 4)));
		Desk ru = new Desk(teacher, client, russian, newLesson(teacher, russian),
				readyImport(teacher, bandedPage(400, 100, 4)));
		String[] layout = { block("gap-fill", "0,0.5,1,0.5"), picture("0,0.25,0.5,0.25"),
				block("theory", "0,0,1,0.25"), picture("0.5,0.75,0.25,0.25") };
		Map<String, Object> russianGaps = Map.of("pieces", List.of(Map.of("text", "Пекарь печёт "),
				Map.of("answers", List.of("хлеб")), Map.of("text", " каждое утро.")));
		Map<String, Object> russianStored = Map.of("segments", List.of(
				Map.of("type", "text", "text", "Пекарь печёт "), Map.of("type", "gap", "answers", List.of("хлеб")),
				Map.of("type", "text", "text", " каждое утро.")));

		// when
		willLayOut(layout);
		willExtractTheory((String) BAKERY_THEORY.get("text"));
		willExtract(BAKERY_GAPS, "suggested");
		String enDraft = draftAndRun(en, en.lesson(), 1);
		int enRequests = provider.requests().size();
		willLayOut(layout);
		willExtractTheory((String) RUSSIAN_THEORY.get("text"));
		willExtract(russianGaps, "suggested");
		String ruDraft = draftAndRun(ru, ru.lesson(), 1);
		int ruRequests = provider.requests().size() - enRequests;

		// then
		List<Executable> checks = new ArrayList<>();
		checks.add(() -> assertEquals("3 3", enRequests + " " + ruRequests, "provider requests of each draft"));
		keptPage(checks, en, enDraft, BAKERY_THEORY, BAKERY_GAPS_STORED);
		keptPage(checks, ru, ruDraft, RUSSIAN_THEORY, russianStored);
		assertAll(checks);
	}

	private void keptPage(List<Executable> checks, Desk desk, String draft, Map<String, Object> theory,
			Map<String, Object> gaps) {
		checks.add(() -> assertEquals(List.of("Page 1"), partTitles(desk.lesson()), "parts"));
		checks.add(() -> assertTrue(isPartHidden(partTitled(desk.lesson(), "Page 1")), "hidden"));
		checks.add(() -> assertEquals(List.of("theory", "image", "image", "gap-fill"),
				typesOf(partTitled(desk.lesson(), "Page 1")), "items"));
		checks.add(() -> {
			List<Seen> seen = seen(partTitled(desk.lesson(), "Page 1"));
			assertEquals(visible("theory", theory), seen.get(0));
			assertEquals(visible("gap-fill", gaps), seen.get(3));
		});
		checks.add(() -> assertPicture(itemsOf(partTitled(desk.lesson(), "Page 1")).get(1), desk.teacher(), 200,
				100, Color.GREEN));
		checks.add(() -> assertPicture(itemsOf(partTitled(desk.lesson(), "Page 1")).get(2), desk.teacher(), 100,
				100, Color.BLACK));
		checks.add(() -> assertEquals(draftView("done", donePage(1, partTitled(desk.lesson(), "Page 1"), 4)),
				read(desk, draft)));
	}

	@Test
	@DisplayName("[content-import/R35-S2] A picture inside a block that becomes an image is not saved apart")
	void aPictureInsideABlockThatBecomesAnImageIsNotSavedApart() {
		// given page 1: U and its continuation, F, and P1 to P4; page 2: T, G, P5 and P6; each area of its own colour;
		// and another teacher's page of a theory block on a failed one and a voice-recording task on another, each
		// pair with a picture inside both
		byte[] one = page(
				Color.RED, 0, 0, 200, 100,
				Color.BLUE, 200, 0, 200, 100,
				Color.GREEN, 0, 200, 200, 100,
				Color.MAGENTA, 110, 200, 100, 36,
				Color.YELLOW, 111, 260, 100, 36);
		byte[] two = page(
				Color.GREEN, 0, 120, 200, 200,
				Color.CYAN, 0, 0, 200, 120,
				Color.BLUE, 20, 140, 80, 40,
				Color.RED, 120, 176, 60, 40);
		Desk a = deskWithPages("a@example.com", one, two);
		willLayOut(withContinues(block("unknown", "0,0,0.5,0.25"), rectJson("0.5,0,0.5,0.25")),
				block("theory", "0,0.5,0.5,0.25"), picture("0.05,0.05,0.1,0.1"), picture("0.6,0.05,0.1,0.1"),
				picture("0.275,0.5,0.25,0.09"), picture("0.2775,0.65,0.25,0.09"));
		willAnswer(EMPTY_ANSWER);
		willLayOut(block(FREE, "0,0,0.5,0.5"), block("theory", "0,0.3,0.5,0.5"), picture("0.05,0.35,0.2,0.1"),
				picture("0.3,0.44,0.15,0.1"));
		willExtract(Map.of("prompt", "Describe the two squares."), "suggested");
		willAnswer(EMPTY_ANSWER);
		Desk b = deskWithPages("b@example.com", page(
				Color.GREEN, 0, 120, 200, 200,
				Color.CYAN, 0, 0, 200, 120,
				Color.MAGENTA, 200, 120, 200, 200,
				Color.YELLOW, 200, 0, 200, 120,
				Color.BLUE, 20, 140, 80, 40,
				Color.RED, 220, 140, 80, 40));
		String spoken = "Say what the red square covers.";

		// when
		String draft = draftAndRun(a, a.lesson(), 1, 2);
		int rows = mediaRows().size();
		int files = mediaFiles().size();
		willLayOut(block("theory", "0,0,0.5,0.5"), block("theory", "0,0.3,0.5,0.5"),
				block("voice-recording", "0.5,0,0.5,0.5"), block("theory", "0.5,0.3,0.5,0.5"),
				picture("0.05,0.35,0.2,0.1"), picture("0.55,0.35,0.2,0.1"));
		willExtractTheory("The wall is blue.");
		willAnswer(EMPTY_ANSWER);
		willExtract(Map.of("prompt", spoken), "suggested");
		willAnswer(EMPTY_ANSWER);
		String other = draftAndRun(b, b.lesson(), 1);

		// then
		assertAll(
				() -> assertEquals(List.of("image", "image", "image"), typesOf(partTitled(a.lesson(), "Page 1")),
						"page 1"),
				() -> {
					List<ItemRow> items = itemsOf(partTitled(a.lesson(), "Page 1"));
					assertEquals("200x200 RED BLUE", storedPicture(items.get(0), new int[] { 100, 50 },
							new int[] { 100, 150 }), "U");
					assertEquals("100x36 YELLOW", storedPicture(items.get(1), new int[] { 50, 18 }), "P4");
					assertEquals("200x100 GREEN YELLOW", storedPicture(items.get(2), new int[] { 20, 50 },
							new int[] { 150, 78 }), "F");
				},
				() -> assertEquals(List.of("image", FREE, "image"), typesOf(partTitled(a.lesson(), "Page 2")),
						"page 2"),
				() -> {
					List<ItemRow> items = itemsOf(partTitled(a.lesson(), "Page 2"));
					assertEquals("80x40 BLUE", storedPicture(items.get(0), new int[] { 40, 20 }), "P5");
					assertEquals("200x200 GREEN BLUE RED", storedPicture(items.get(2), new int[] { 10, 10 },
							new int[] { 60, 40 }, new int[] { 150, 76 }), "G with P5 and P6");
				},
				() -> {
					UUID first = partTitled(a.lesson(), "Page 1");
					UUID second = partTitled(a.lesson(), "Page 2");
					assertEquals(draftView("done",
							pageView(1, "done", first, 1, 2, 0,
									List.of(itemsOf(first).get(0).id(), itemsOf(first).get(2).id()), null),
							pageView(2, "done", second, 2, 1, 0, List.of(itemsOf(second).get(2).id()), null)),
							read(a, draft));
				},
				() -> assertEquals(5, rows, "media rows"),
				() -> assertEquals(5, files, "media files"),
				() -> assertEquals(List.of("theory", "image", "image", "voice-recording", "image"),
						typesOf(partTitled(b.lesson(), "Page 1")), "beside a drafted theory and voice-recording"),
				() -> {
					List<ItemRow> items = itemsOf(partTitled(b.lesson(), "Page 1"));
					assertEquals("200x200 GREEN BLUE", storedPicture(items.get(1), new int[] { 10, 10 },
							new int[] { 60, 40 }), "the failed block under the theory");
					assertEquals("80x40 RED", storedPicture(items.get(2), new int[] { 40, 20 }),
							"the picture of the voice-recording task");
					assertEquals("200x200 MAGENTA RED", storedPicture(items.get(4), new int[] { 10, 10 },
							new int[] { 60, 40 }), "the failed block under the task");
				},
				() -> {
					UUID part = partTitled(b.lesson(), "Page 1");
					assertEquals(draftView("done", pageView(1, "done", part, 3, 2, 0,
							List.of(itemsOf(part).get(1).id(), itemsOf(part).get(4).id()), null)), read(b, other));
				},
				() -> assertEquals(rows + 3, mediaRows().size(), "media rows of both"),
				() -> assertEquals(files + 3, mediaFiles().size(), "media files of both"));
	}

	@Test
	@DisplayName("[content-import/R35-S7] A drafted picture task stands behind its picture, and a refused one stays one "
			+ "image")
	void aDraftedPictureTaskStandsBehindItsPictureAndARefusedOneStaysOneImage() {
		// given two pages of one free-text block with a picture inside it; page 1 answers ok, page 2 other_type
		byte[] scanned = page(Color.RED, 0, 0, 400, 200, Color.GREEN, 100, 100, 200, 80);
		Desk a = deskWithPages("a@example.com", scanned, scanned);
		String[] layout = { block(FREE, "0,0,1,0.5"), picture("0.25,0.25,0.5,0.2") };
		String task = "What is on the green sign?";
		willLayOut(layout);
		willExtract(Map.of("prompt", task), "suggested");
		willLayOut(layout);
		willAnswer(OTHER_TYPE_ANSWER);

		// when
		String draft = draftAndRun(a, a.lesson(), 1, 2);

		// then
		assertAll(
				() -> assertEquals(List.of("image", FREE), typesOf(partTitled(a.lesson(), "Page 1")), "page 1"),
				() -> assertPicture(itemsOf(partTitled(a.lesson(), "Page 1")).get(0), a.teacher(), 200, 80,
						Color.GREEN),
				() -> assertEquals(visible(FREE, Map.of("prompt", task)),
						seen(partTitled(a.lesson(), "Page 1")).get(1)),
				() -> assertEquals(List.of("image"), typesOf(partTitled(a.lesson(), "Page 2")), "page 2"),
				() -> assertEquals("400x200 RED GREEN",
						storedPicture(itemsOf(partTitled(a.lesson(), "Page 2")).get(0), new int[] { 20, 20 },
								new int[] { 200, 140 })),
				() -> {
					UUID second = partTitled(a.lesson(), "Page 2");
					assertEquals(draftView("done", donePage(1, partTitled(a.lesson(), "Page 1"), 2),
							pageView(2, "done", second, 0, 1, 0, List.of(itemsOf(second).get(0).id()), null)),
							read(a, draft));
				});
	}
}
