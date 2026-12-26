package com.teachdash.imports.domain.extract;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.awt.Color;
import java.awt.image.BufferedImage;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import ch.qos.logback.classic.Level;

import com.teachdash.imports.support.CropFixtures;
import com.teachdash.imports.support.PageAnalysisTestBase;
import com.teachdash.llm.LlmImage;
import com.teachdash.llm.LlmRequest;
import com.teachdash.llm.support.LlmLogCapture;

/** content-import R21: a block that goes on elsewhere on the page, on a 400 by 400 page unless a test says else. */
class PageAnalysisContinuedTest extends PageAnalysisTestBase {

	private static final Pattern COUNTS = Pattern
			.compile("ignored continuations (\\d+) dropped by continuations (\\d+)$");

	/**
	 * What one analysis gave: the rectangles of its blocks, the sizes of the images of the block requests, the number of
	 * layout requests, the two counts of its INFO line and that line.
	 */
	private record Run(
			List<String> blocks,
			List<String> images,
			long layoutRequests,
			String counts,
			String line) {

		String shape() {
			return "blocks " + blocks + " images " + images;
		}

		String counted() {
			return shape() + " " + counts;
		}
	}

	private static String shape(List<String> rects, List<String> images) {
		return "blocks " + rects.stream().map(PageAnalysisTestBase::rectText).toList() + " images " + images;
	}

	private static String counted(List<String> rects, List<String> images, int ignored, int dropped) {
		return shape(rects, images) + " ignored " + ignored + " dropped " + dropped;
	}

	/** Analyses the page with these layout entries, a valid theory answer for each. */
	private Run run(Desk desk, String... entries) {
		llm.reset();
		willAnswer(layout(entries));
		for (int i = 1; i <= entries.length; i++) {
			willAnswer(theory("answer " + i));
		}
		Outcome outcome;
		List<String> lines;
		try (LlmLogCapture log = new LlmLogCapture()) {
			outcome = analyse(desk);
			lines = log.messages(Level.INFO, "PageAnalyser")
					.stream()
					.filter(line -> line.startsWith("Page analysis:"))
					.toList();
		}
		List<String> blocks = outcome.failure() != null ? List.of("threw " + outcome.code())
				: outcome.value().blocks().stream().map(block -> rectText(block.rect())).toList();
		List<String> images = llm.requests()
				.stream()
				.filter(PageAnalysisContinuedTest::isBlockRequest)
				.map(request -> request.images()
						.stream()
						.map(image -> CropFixtures.picture(image.bytes()))
						.collect(Collectors.joining("+")))
				.toList();
		long layoutRequests = llm.requests().stream().filter(request -> !isBlockRequest(request)).count();
		return new Run(blocks, images, layoutRequests, countsOf(lines),
				lines.size() == 1 ? lines.get(0) : lines.toString());
	}

	private static boolean isBlockRequest(LlmRequest request) {
		return request.userText().contains("Item type: ");
	}

	/** "ignored n dropped m" of the one "Page analysis:" line; a text that matches no expectation without them. */
	private static String countsOf(List<String> lines) {
		if (lines.size() != 1) {
			return "analysis lines: " + lines;
		}
		Matcher counts = COUNTS.matcher(lines.get(0));
		return counts.find() ? "ignored " + counts.group(1) + " dropped " + counts.group(2)
				: "no counts in: " + lines.get(0);
	}

	/** A block request image at points near the edges and near the border of its parts. */
	private static String picture(LlmRequest request, int[]... points) {
		List<LlmImage> images = request.images();
		return images.size() == 1 ? CropFixtures.picture(images.get(0).bytes(), points) : images.size() + " images";
	}

	@Test
	@DisplayName("[content-import/R21-S1] A continued exercise is one block with one stacked image")
	void aContinuedExerciseIsOneBlockWithOneStackedImage() {
		// given a ru course, a banded page and a gap fill in the lower left that goes on in the upper right
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		UUID course = createCourse(teacher, "Английский язык", "ru", null);
		UUID page = bandedPageOf(teacher);
		String x = "0,0.75,0.5,0.25";
		String y = "0,0.5,0.5,0.25";
		String z = "0.5,0,0.5,0.25";
		willAnswer(layout(
				withContinues(entry("gap-fill", x), rectJson("0.5,0.25,0.5,0.25")),
				theoryBlock(y),
				theoryBlock(z)));
		willAnswer(theory("The oven is hot. Печь горячая."));
		String gapFill = answer(Map.of("pieces", List.of(
				Map.of("text", "Пекарь "),
				Map.of("answers", List.of("спит")),
				Map.of("text", " дома."))), "suggested");
		willAnswer(gapFill);
		willAnswer(theory("The bread is warm. Хлеб тёплый."));
		// spare, not asked for by the right order: a wrong order then fails at the order below, not for want of answers
		willAnswer(gapFill);

		// when
		Outcome outcome = analyse(teacher, page, course, new Calls());

		// then
		PageAnalysis result = outcome.result();
		List<LlmRequest> requests = llm.requests();
		assertAll(
				() -> assertEquals(List.of("theory " + rectText(y), "gap-fill " + rectText(x), "theory " + rectText(z)),
						result.blocks().stream().map(block -> block.type() + " " + rectText(block.rect())).toList()),
				() -> assertEquals("suggested", result.blocks().get(1).answerSource()),
				() -> assertEquals(Map.of("segments", List.of(
						Map.of("type", "text", "text", "Пекарь "),
						Map.of("type", "gap", "answers", List.of("спит")),
						Map.of("type", "text", "text", " дома."))), result.blocks().get(1).payload()),
				() -> assertEquals(Map.of("text", "The oven is hot. Печь горячая."), result.blocks().get(0).payload()),
				() -> assertEquals(Map.of("text", "The bread is warm. Хлеб тёплый."),
						result.blocks().get(2).payload()),
				() -> assertEquals(4, requests.size(), "provider requests"),
				() -> assertEquals("200x200 BLACK BLACK GREEN GREEN", picture(requests.get(2),
						new int[] { 12, 88 }, new int[] { 188, 12 }, new int[] { 12, 112 }, new int[] { 188, 188 })));
	}

	@Test
	@DisplayName("[content-import/R21-S2] Parts of different widths are left-aligned on white")
	void partsOfDifferentWidthsAreLeftAlignedOnWhite() {
		// given the banded page and a block 300 wide that goes on in a part 100 wide, partly over the top
		Desk plain = desk("a@example.com");
		Desk a = new Desk(plain.teacher(), plain.course(), bandedPageOf(plain.teacher()));
		willAnswer(layout(continuedBlock("0,0.75,0.75,0.25", "0.75,-0.25,0.25,0.5")));
		willAnswer(theory("Done."));

		// when
		Outcome outcome = analyse(a);

		// then
		outcome.result();
		assertEquals("300x200 BLACK BLACK BLACK RED RED WHITE WHITE", picture(llm.requests().get(1),
				new int[] { 12, 50 }, new int[] { 288, 50 }, new int[] { 50, 88 }, new int[] { 50, 112 },
				new int[] { 88, 150 }, new int[] { 112, 150 }, new int[] { 288, 188 }));
	}

	@Test
	@DisplayName("[content-import/R21-S3] The stacked image is capped by its pixel count and its longer side, as one")
	void theStackedImageIsCappedAsOne() {
		// given pages with a red upper and a blue lower half, and a block on the upper half that goes on in the
		// lower left quarter
		Desk a = desk("a@example.com");
		int[][] pages = { { 400, 2400 }, { 1200, 6000 }, { 4000, 4000 } };
		int[][] stacks = { { 400, 2400 }, { 800, 4000 }, { 2000, 2000 } };

		// when
		List<String> actual = new ArrayList<>();
		List<String> expected = new ArrayList<>();
		for (int i = 0; i < pages.length; i++) {
			int width = pages[i][0];
			int height = pages[i][1];
			BufferedImage image = CropFixtures.solid(width, height, Color.RED);
			CropFixtures.fill(image, Color.BLUE, 0, height / 2, width, height / 2);
			UUID page = importOf(a.teacher(), CropFixtures.pngOf(image), width, height);
			llm.reset();
			willAnswer(layout(continuedBlock("0,0,1,0.5", "0,0.5,0.5,0.5")));
			willAnswer(theory("Done."));
			Outcome outcome = analyse(new Desk(a.teacher(), a.course(), page));
			int w = stacks[i][0];
			int h = stacks[i][1];
			int[][] points = {
					{ 12, h / 4 }, { w - 13, h / 4 }, { w / 4, h / 2 - 12 },
					{ 12, h * 3 / 4 }, { w / 4, h / 2 + 12 }, { w / 2 - 12, h * 3 / 4 },
					{ w / 2 + 12, h * 3 / 4 }, { w - 13, h - 13 } };
			actual.add(outcome.failure() != null || llm.requests().size() < 2 ? "threw " + outcome.code()
					: picture(llm.requests().get(1), points));
			expected.add(w + "x" + h + " RED RED RED BLUE BLUE BLUE WHITE WHITE");
		}

		// then
		assertEquals(expected, actual);
	}

	@Test
	@DisplayName("[content-import/R21-S4] An unusable continuation is ignored and the block stays")
	void anUnusableContinuationIsIgnoredAndTheBlockStays() {
		// given eight blocks one under another in the left half, with the continuations of the scenario
		Desk a = desk("a@example.com");
		List<String> continuations = List.of(
				"\"over there\"",
				"[0.5,0,0.25,0.125]",
				"{\"x\":0.5,\"y\":0,\"width\":0.25}",
				rectJson("0.5,0,0.075,0.125"),
				rectJson("0.5,0,2.5,0.125"),
				"null",
				rectJson("0,0.75,0.25,0.125"));
		List<String> rects = new ArrayList<>();
		List<String> entries = new ArrayList<>();
		for (int i = 0; i < 8; i++) {
			rects.add("0," + i * 0.125 + ",0.5,0.125");
			String entry = theoryBlock(rects.get(i));
			entries.add(i < continuations.size() ? withContinues(entry, continuations.get(i)) : entry);
		}

		// when
		Run run = run(a, entries.toArray(String[]::new));

		// then
		assertEquals(counted(rects, Collections.nCopies(8, "200x50"), 5, 0), run.counted());
		assertEquals(1, run.layoutRequests(), "layout requests");
		assertFalse(Pattern.compile("rect|x=|\\d\\.\\d").matcher(run.line()).find(), run.line());
	}

	@Test
	@DisplayName("[content-import/R21-S5] A continuation over the whole page is ignored beside other blocks")
	void aContinuationOverTheWholePageIsIgnoredBesideOtherBlocks() {
		// given A and B in the left half and continuations of A over 95% and exactly 90% of the page
		Desk a = desk("a@example.com");
		String top = "0,0,0.5,0.25";
		String bottom = "0,0.5,0.5,0.25";

		// when
		Run beside = run(a, continuedBlock(top, "0,0,1,0.95"), theoryBlock(bottom));
		Run alone = run(a, continuedBlock(top, "0,0,1,0.95"));
		Run exactly = run(a, continuedBlock(top, "0,0,1,0.9"), theoryBlock(bottom));

		// then
		Map<String, String> actual = new LinkedHashMap<>();
		actual.put("a", beside.counted());
		actual.put("b", alone.shape());
		actual.put("c", exactly.counted());
		Map<String, String> expected = new LinkedHashMap<>();
		expected.put("a", counted(List.of(top, bottom), List.of("200x100", "200x100"), 1, 0));
		expected.put("b", shape(List.of(top), List.of("400x480")));
		expected.put("c", counted(List.of(top), List.of("400x460"), 0, 1));
		assertEquals(expected, actual);
	}

	@Test
	@DisplayName("[content-import/R21-S6] Which blocks of a continued page are dropped")
	void whichBlocksOfAContinuedPageAreDropped() {
		// given P in the lower left that goes on in the upper right, listed after the block Q of each case
		Desk a = desk("a@example.com");
		String p = "0,0.75,0.5,0.25";
		String last = continuedBlock(p, "0.5,0,0.5,0.5");
		String onC = "0.5,0,0.5,0.5";
		String halfOnC = "0.5,0.375,0.5,0.25";
		String upper = "0.5,0,0.5,0.25";

		// when
		Map<String, String> actual = new LinkedHashMap<>();
		actual.put("a", run(a, theoryBlock(onC), last).counted());
		actual.put("b", run(a, theoryBlock(halfOnC), last).counted());
		actual.put("c", run(a, continuedBlock(upper, "0,0,0.5,0.25"), last).counted());
		actual.put("d", run(a, continuedBlock(upper, "0,0.75,0.5,0.25"), last).counted());

		// then
		Map<String, String> expected = new LinkedHashMap<>();
		expected.put("a", counted(List.of(p), List.of("200x300"), 0, 1));
		expected.put("b", counted(List.of(p, halfOnC), List.of("200x300", "200x100"), 0, 0));
		expected.put("c", counted(List.of(p, upper), List.of("200x300", "200x200"), 0, 0));
		expected.put("d", counted(List.of(p), List.of("200x300"), 0, 1));
		assertEquals(expected, actual);
	}

	@Test
	@DisplayName("[content-import/R21-S7] A kept continuation grows over a dropped block")
	void aKeptContinuationGrowsOverADroppedBlock() {
		// given continuations over C, the upper right, and blocks that lie on it, on them or on a first rectangle
		Desk a = desk("a@example.com");
		String c = "0.5,0,0.5,0.5";
		String p = "0,0.75,0.5,0.25";
		String q = "0.5,0.25,0.5,0.375";
		String t = "0.5,0.5,0.5,0.125";
		String m = "0,0.5,0.5,0.25";
		String v = "0,0.6875,0.5,0.25";
		String k = "0,0,0.5,0.5";
		String u = "0,0.25,0.5,0.375";
		String wide = "0.375,0.25,0.5,0.3";
		String z = "0.375,0,0.125,0.25";

		// when
		Run first = run(a, continuedBlock(p, c), theoryBlock(q), theoryBlock(t));
		Run second = run(a, continuedBlock(p, c), continuedBlock(m, c), theoryBlock(q));
		Run third = run(a, continuedBlock(p, c), theoryBlock(v));
		Run fourth = run(a, continuedBlock(k, "0,0.3125,0.5,0.5"), theoryBlock(u));
		Run fifth = run(a, continuedBlock(p, c), theoryBlock(wide), theoryBlock(z));

		// then
		Map<String, String> actual = new LinkedHashMap<>();
		actual.put("a", first.counted());
		actual.put("b", second.shape());
		actual.put("c", third.counted());
		actual.put("d", fourth.shape());
		actual.put("e", fifth.shape());
		Map<String, String> expected = new LinkedHashMap<>();
		expected.put("a", counted(List.of(p), List.of("200x350"), 0, 2));
		expected.put("b", shape(List.of(m, p), List.of("200x300", "200x350")));
		expected.put("c", counted(List.of(p), List.of("200x300"), 0, 0));
		expected.put("d", shape(List.of(k), List.of("200x400")));
		expected.put("e", shape(List.of(z, p), List.of("50x100", "250x320")));
		assertEquals(expected, actual);
	}

	@Test
	@DisplayName("[content-import/R21-S10] A broken or cut answer with a continuation is asked for once more")
	void aBrokenOrCutAnswerWithAContinuationIsAskedForOnceMore() {
		// given an answer with a repeated key in a continuation and one cut off inside it
		Desk a = desk("a@example.com");
		String rect = "0,0,0.5,0.25";
		String repeatedKey = layout(withContinues(theoryBlock(rect),
				"{\"x\":0.5,\"x\":0.5,\"y\":0,\"width\":0.5,\"height\":0.25}"));
		String cut = "{\"blocks\":[{\"type\":\"theory\",\"rect\":" + rectJson(rect)
				+ ",\"continues\":{\"x\":0.5,\"y\":0,\"wid";
		String valid = layout(continuedBlock(rect, "0.5,0,0.5,0.25"));
		Map<String, String> broken = new LinkedHashMap<>();
		broken.put("repeated key", repeatedKey);
		broken.put("cut off", cut);

		// when
		Map<String, String> actual = new LinkedHashMap<>();
		broken.forEach((label, answer) -> {
			actual.put(label + ", then valid", summary(a, answer, valid, theory("second")));
			actual.put(label + ", twice", summary(a, answer, answer));
		});

		// then
		Map<String, String> expected = new LinkedHashMap<>();
		broken.keySet().forEach(label -> {
			expected.put(label + ", then valid", "[" + rectText(rect) + " second] null after 2 layout, 3 in all");
			expected.put(label + ", twice", "[] LAYOUT_INVALID after 2 layout, 2 in all");
		});
		assertEquals(expected, actual);
	}

	/** "[rect text, ...] failureCode after n layout, m in all", or what was thrown. */
	private String summary(Desk desk, String... answers) {
		llm.reset();
		for (String answer : answers) {
			willAnswer(answer);
		}
		Outcome outcome = analyse(desk);
		if (outcome.failure() != null) {
			return "threw " + outcome.code();
		}
		List<LlmRequest> sent = llm.requests();
		List<String> blocks = outcome.value()
				.blocks()
				.stream()
				.map(block -> rectText(block.rect()) + " "
						+ (block.payload() == null ? block.failureCode() : block.payload().get("text")))
				.toList();
		return blocks + " " + outcome.value().failureCode() + " after "
				+ sent.stream().filter(request -> !isBlockRequest(request)).count() + " layout, " + sent.size()
				+ " in all";
	}

	@Test
	@DisplayName("[content-import/R21-S11] The layout prompt asks for a continuation")
	void theLayoutPromptAsksForAContinuation() {
		// given a layout answer without blocks
		Desk a = desk("a@example.com");
		willAnswer("{\"blocks\": []}");

		// when
		Outcome outcome = analyse(a);

		// then
		outcome.result();
		LlmRequest request = llm.requests().get(0);
		String all = (request.systemText() + "\n" + request.userText()).replaceAll("\\s+", " ");
		String lower = all.toLowerCase();
		assertAll(
				() -> assertTrue(Pattern.compile(
						"\"continues\": ?\\{[^}]*\"x\"[^}]*\"y\"[^}]*\"width\"[^}]*\"height\"[^}]*}")
						.matcher(all).find(), "the shape with continues: " + all),
				() -> assertTrue(lower.contains("optional"), "optional: " + all),
				() -> assertTrue(lower.contains(
						"only for one exercise or text that goes on in another column of the same page"), all),
				() -> assertTrue(lower.contains("never list the continuation as a block of its own"), all));
	}

	@Test
	@DisplayName("[content-import/R21-S12] A continuation stands for a rectangle that cannot be used")
	void aContinuationStandsForARectangleThatCannotBeUsed() {
		// given a block without a usable rectangle whose continuation is usable, alone and over two other blocks
		Desk a = desk("a@example.com");
		String top = "0,0,0.5,0.25";
		String right = "0.5,0,0.5,0.25";
		String lower = "0.5,0.375,0.5,0.25";
		String tooLow = withContinues(theoryBlock("0,0.95,0.5,0.05"), rectJson(right));
		String without = "{\"type\":\"theory\",\"continues\":" + rectJson(right) + "}";
		String overBoth = "{\"type\":\"theory\",\"continues\":" + rectJson("0.5,0,0.5,0.85") + "}";

		// when
		Map<String, String> actual = new LinkedHashMap<>();
		actual.put("a", run(a, theoryBlock(top), tooLow).counted().replaceAll(" dropped \\d+$", ""));
		actual.put("b", run(a, theoryBlock(top), without).counted().replaceAll(" dropped \\d+$", ""));
		actual.put("c", run(a, theoryBlock(right), theoryBlock(lower), overBoth).counted());

		// then
		Map<String, String> expected = new LinkedHashMap<>();
		String substituted = shape(List.of(top, right), List.of("200x100", "200x100")) + " ignored 0";
		expected.put("a", substituted);
		expected.put("b", substituted);
		expected.put("c", counted(List.of(right, lower), List.of("200x100", "200x100"), 1, 0));
		assertEquals(expected, actual);
	}

	@Test
	@DisplayName("[content-import/R21-S13] A continuation over two other blocks is ignored")
	void aContinuationOverTwoOtherBlocksIsIgnored() {
		// given P in the lower left that goes on over most of the right half, and blocks on that part
		Desk a = desk("a@example.com");
		String p = "0,0.75,0.5,0.25";
		String continued = continuedBlock(p, "0.5,0,0.5,0.85");
		String upper = "0.5,0,0.5,0.25";
		String lower = "0.5,0.375,0.5,0.25";
		String d = "0.375,0,0.5,0.25";
		String e = "0.375,0.375,0.5,0.25";
		String half = "0.25,0.375,0.5,0.25";

		// when
		Map<String, String> actual = new LinkedHashMap<>();
		actual.put("a", run(a, continued, theoryBlock(upper), theoryBlock(lower)).counted());
		actual.put("b", run(a, continued, theoryBlock(upper)).counted());
		actual.put("c", run(a, continued, theoryBlock(upper), theoryBlock(upper)).counted());
		actual.put("d", run(a, continued, theoryBlock(d), theoryBlock(e)).counted());
		actual.put("e", run(a, continued, theoryBlock(upper), theoryBlock(half)).counted());

		// then
		Map<String, String> expected = new LinkedHashMap<>();
		expected.put("a", counted(List.of(p, upper, lower), List.of("200x100", "200x100", "200x100"), 1, 0));
		expected.put("b", counted(List.of(p), List.of("200x440"), 0, 1));
		expected.put("c", counted(List.of(p, upper), List.of("200x100", "200x100"), 1, 0));
		// D and E reach over the middle of the page, so they are separators and P, below them, comes last
		expected.put("d", counted(List.of(d, e, p), List.of("200x100", "200x100", "200x100"), 1, 0));
		// H is a separator above P
		expected.put("e", counted(List.of(half, p), List.of("200x100", "200x440"), 0, 1));
		assertEquals(expected, actual);
	}
}
