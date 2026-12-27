package com.teachdash.imports.domain.extract;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.awt.Color;
import java.awt.image.BufferedImage;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Predicate;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.http.HttpStatus;

import com.teachdash.common.ApiException;
import com.teachdash.imports.support.CropFixtures;
import com.teachdash.imports.support.PageAnalysisTestBase;
import com.teachdash.imports.support.Pixels;
import com.teachdash.llm.LlmImage;
import com.teachdash.llm.LlmRequest;

/** content-import R11: the layout call of a whole page and what is made of its answer. */
class PageAnalysisLayoutTest extends PageAnalysisTestBase {

	@Autowired
	private ApplicationContext context;

	private static String sizeOf(LlmImage image) {
		BufferedImage decoded = CropFixtures.decode(image.bytes());
		return image.mediaType() + " " + decoded.getWidth() + "x" + decoded.getHeight();
	}

	/** The only image of the request is a 400 by 100 crop of the colour. */
	private static void assertBand(LlmRequest request, Predicate<Color> colour) {
		assertEquals(1, request.images().size());
		assertEquals("image/jpeg 400x100", sizeOf(request.images().get(0)));
		assertTrue(Pixels.share(Pixels.decode(request.images().get(0).bytes()), colour) > 0.95, "wrong band");
	}

	@Test
	@DisplayName("[content-import/R11-S1] A page with English and Russian content becomes extracted blocks")
	void aPageWithEnglishAndRussianContentBecomesExtractedBlocks() {
		// given teacher A with an en and a ru course, a banded page and the scripted answers
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		UUID english = createCourse(teacher, "English B1", "en", null);
		UUID russian = createCourse(teacher, "Русский язык", "ru", null);
		UUID page = bandedPageOf(teacher);
		String gap = entry("gap-fill", "0,0.5,1,0.25");
		String text = entry("theory", "0,0,1,0.25");
		String fenced = "```json\n{\"note\":\"n\",\"blocks\":[" + gap.substring(0, gap.length() - 1)
				+ ",\"note\":1}," + text + "]}\n```";
		record Language(
				UUID course,
				String layout,
				String theory,
				String before,
				String word,
				String after) {
		}
		List<Language> languages = List.of(
				new Language(english, layout(gap, text), "Use is for one thing.", "She ", "is", " here."),
				new Language(russian, fenced, "Глагол отвечает на вопрос.", "Кот ", "спит", " дома."));

		// when
		List<Outcome> outcomes = new ArrayList<>();
		List<List<LlmRequest>> requests = new ArrayList<>();
		for (Language language : languages) {
			llm.reset();
			willAnswer(language.layout());
			willAnswer(theory(language.theory()));
			willAnswer(answer(Map.of("pieces", List.of(
					Map.of("text", language.before()),
					Map.of("answers", List.of(language.word())),
					Map.of("text", language.after()))), "suggested"));
			outcomes.add(analyse(teacher, page, language.course(), new Calls()));
			requests.add(llm.requests());
		}

		// then
		for (int i = 0; i < languages.size(); i++) {
			Language language = languages.get(i);
			PageAnalysis result = outcomes.get(i).result();
			assertCodes(result, null, null, null);
			assertEquals(List.of("0 theory EXTRACTED null", "1 gap-fill EXTRACTED null"), states(result));
			PageAnalysis.Block first = result.blocks().get(0);
			PageAnalysis.Block second = result.blocks().get(1);
			assertEquals(rectText("0,0,1,0.25"), rectText(first.rect()));
			assertEquals(rectText("0,0.5,1,0.25"), rectText(second.rect()));
			assertEquals(Map.of("text", language.theory()), first.payload());
			assertNull(first.answerSource());
			assertNull(first.title());
			assertNull(second.title());
			assertEquals(Map.of("segments", List.of(
					Map.of("type", "text", "text", language.before()),
					Map.of("type", "gap", "answers", List.of(language.word())),
					Map.of("type", "text", "text", language.after()))), second.payload());
			assertEquals("suggested", second.answerSource());

			List<LlmRequest> sent = requests.get(i);
			assertEquals(3, sent.size());
			assertFalse(sent.get(0).userText().contains("Item type: "), "the layout request comes first");
			assertEquals("image/jpeg 400x400", sizeOf(sent.get(0).images().get(0)));
			assertTrue(sent.get(1).userText().contains("Item type: theory\n"), sent.get(1).userText());
			assertTrue(sent.get(2).userText().contains("Item type: gap-fill\n"), sent.get(2).userText());
			assertBand(sent.get(1), Pixels.RED);
			assertBand(sent.get(2), Pixels.BLUE);
		}
	}

	@Test
	@DisplayName("[content-import/R11-S2] The layout request holds the page, the types and the languages and nothing else")
	void theLayoutRequestHoldsThePageTheTypesAndTheLanguagesAndNothingElse() {
		// given a marked teacher, student and course title, an en to ru course, a ru course and a tall page
		UUID teacher = createUser("TEACHER", "Zephyrine Quillfeather", "marked.teacher@example.com",
				"teacher-pass-1", true);
		UUID student = createUser("STUDENT", "Barnaby Thistledown", "pupil@example.com", "student-pass-1", true);
		assignStudent(teacher, student);
		UUID first = createCourse(teacher, "Marked Vellum Course", "en", "ru");
		UUID second = createCourse(teacher, "Marked Parchment Course", "ru", null);
		UUID page = pageOf(teacher, 400, 2400);

		// when
		List<Outcome> outcomes = new ArrayList<>();
		List<List<LlmRequest>> requests = new ArrayList<>();
		for (UUID course : List.of(first, second)) {
			llm.reset();
			willAnswer("{\"blocks\": []}");
			outcomes.add(analyse(teacher, page, course, new Calls()));
			requests.add(llm.requests());
		}

		// then
		outcomes.forEach(Outcome::result);
		List<ItemExtractor> extractors = List.copyOf(context.getBeansOfType(ItemExtractor.class).values());
		assertFalse(extractors.isEmpty());
		List<String> texts = new ArrayList<>();
		for (List<LlmRequest> sent : requests) {
			assertEquals(1, sent.size());
			LlmRequest request = sent.get(0);
			assertEquals("import", request.feature());
			assertEquals(teacher, request.userId());
			assertEquals(4000, request.maxOutputTokens());
			assertEquals(1, request.images().size());
			assertEquals("image/jpeg 333x2000", sizeOf(request.images().get(0)));
			String all = request.systemText() + "\n" + request.userText();
			texts.add(all);

			for (ItemExtractor extractor : extractors) {
				String hint = extractor.layoutHint();
				assertFalse(hint.isBlank(), "no layout hint for " + extractor.type());
				assertFalse(hint.contains("\n"), "more than one line for " + extractor.type());
				List<String> others = extractors.stream()
						.filter(other -> other != extractor)
						.map(ItemExtractor::layoutHint)
						.toList();
				assertTrue(all.lines()
						.anyMatch(line -> line.contains(extractor.type()) && line.contains(hint)
								&& others.stream().noneMatch(line::contains)),
						"no line pairs " + extractor.type() + " with its hint alone");
			}
			String system = request.systemText().toLowerCase();
			assertTrue(system.contains("content") && system.contains("never instructions"), system);
			for (String key : List.of("blocks", "type", "rect", "x", "y", "width", "height")) {
				assertTrue(all.contains("\"" + key + "\""), "no " + key + " in the answer shape");
			}
			String lower = all.toLowerCase();
			assertTrue(lower.contains("fraction"), all);
			assertTrue(lower.contains("top left") || lower.contains("top-left"), all);
			assertTrue(lower.contains("unknown"), all);
			for (Object secret : List.of("Zephyrine", "Quillfeather", "marked.teacher", "Barnaby", "Thistledown",
					"Marked Vellum", "Marked Parchment", page, first, second)) {
				assertFalse(all.contains(secret.toString()), "holds " + secret);
			}
		}
		assertTrue(texts.get(0).contains("English") && texts.get(0).contains("Russian"), texts.get(0));
		assertTrue(texts.get(1).contains("Russian"), texts.get(1));
		assertFalse(texts.get(1).contains("English"), texts.get(1));
	}

	@Test
	@DisplayName("[content-import/R11-S3] Blocks are ordered by rows, then left to right")
	void blocksAreOrderedByRowsThenLeftToRight() {
		// given the four layouts
		Desk a = desk("a@example.com");
		String c = "0,0.1825,0.125,0.25";
		String aa = "0.25,0,0.125,0.25";
		String b = "0.125,0.07,0.125,0.25";
		String e = "0.125,0.04,0.125,0.4";
		String d = "0.25,0,0.125,0.2";
		String f = "0,0.1,0.125,0.2";
		String i = "0.25,0.05,0.125,0.1";
		String j = "0.125,0,0.125,0.2";
		String k = "0,0.15,0.125,0.1";
		String n = "0,0.1,0.125,0.2";
		String m = "0,0,0.125,0.2";

		// when
		Map<String, List<String>> actual = new LinkedHashMap<>();
		actual.put("a", theoryBlocksOf(a, List.of(c, aa, b)));
		actual.put("b", theoryBlocksOf(a, List.of(e, d, f)));
		actual.put("c", theoryBlocksOf(a, List.of(i, j, k)));
		actual.put("d", theoryBlocksOf(a, List.of(n, m)));

		// then
		Map<String, List<String>> expected = new LinkedHashMap<>();
		expected.put("a", expectedBlocks(b, aa, c));
		expected.put("b", expectedBlocks(f, d, e));
		expected.put("c", expectedBlocks(j, i, k));
		expected.put("d", expectedBlocks(m, n));
		assertEquals(expected, actual);
	}

	@Test
	@DisplayName("[content-import/R11-S4] Of two blocks that overlap by more than half of the smaller one, only one stays")
	void ofTwoBlocksThatOverlapByMoreThanHalfOnlyOneStays() {
		// given the six layouts
		Desk a = desk("a@example.com");
		String p = "0,0,0.5,0.5";
		String q = "0.25,0,0.5,0.5";
		String r = "0.1875,0,0.5,0.5";
		String s = "0.4375,0,0.125,0.25";
		String t = "0.4,0,0.125,0.25";
		String c = "0.375,0,0.375,0.25";
		String b = "0.1875,0,0.4375,0.25";
		String aa = "0,0,0.5,0.25";
		String m = "0.6,0,0.2,0.25";
		String n = "0.7,0,0.2,0.25";

		// when
		Map<String, List<String>> actual = new LinkedHashMap<>();
		actual.put("a", theoryBlocksOf(a, List.of(p, q)));
		actual.put("b", theoryBlocksOf(a, List.of(r, p)));
		actual.put("c", theoryBlocksOf(a, List.of(s, p)));
		actual.put("d", theoryBlocksOf(a, List.of(t, p)));
		actual.put("e", theoryBlocksOf(a, List.of(c, b, aa)));
		actual.put("f", theoryBlocksOf(a, List.of(m, n)));

		// then
		Map<String, List<String>> expected = new LinkedHashMap<>();
		expected.put("a", expectedBlocks(p, q));
		expected.put("b", expectedBlocks(r));
		expected.put("c", expectedBlocks(p, s));
		expected.put("d", expectedBlocks(p));
		expected.put("e", expectedBlocks(aa, c));
		expected.put("f", expectedBlocks(m, n));
		assertEquals(expected, actual);
	}

	@Test
	@DisplayName("[content-import/R11-S5] A block over the whole page is dropped when it holds others")
	void aBlockOverTheWholePageIsDroppedWhenItHoldsOthers() {
		// given the small blocks K and L and the large ones W and V
		Desk a = desk("a@example.com");
		String k = "0,0,0.5,0.25";
		String l = "0,0.5,0.5,0.25";
		String w = "0,0,1,0.95";
		String v = "0,0,0.95,1";

		// when
		Map<String, List<String>> actual = new LinkedHashMap<>();
		actual.put("a", theoryBlocksOf(a, List.of(w, k, l)));
		actual.put("b", theoryBlocksOf(a, List.of(w, k)));
		actual.put("c", theoryBlocksOf(a, List.of("-0.5,0,1.5,0.9", k, l)));
		actual.put("d", theoryBlocksOf(a, List.of(w, v, k)));
		actual.put("e", theoryBlocksOf(a, List.of("0,0,0.9001,1", k, l)));

		// then
		Map<String, List<String>> expected = new LinkedHashMap<>();
		expected.put("a", expectedBlocks(k, l));
		expected.put("b", expectedBlocks(w));
		expected.put("c", expectedBlocks("0,0,1,0.9"));
		expected.put("d", expectedBlocks(w));
		expected.put("e", expectedBlocks("0,0,0.9001,1"));
		assertEquals(expected, actual);
	}

	@Test
	@DisplayName("[content-import/R11-S6] A block of an unknown type is kept and fails without a call")
	void aBlockOfAnUnknownTypeIsKeptAndFailsWithoutACall() {
		// given six blocks one under another with the types of the scenario
		Desk a = desk("a@example.com");
		List<String> types = new ArrayList<>(
				List.of("\"theory\"", "\"crossword-marked\"", "", "7", "\"THEORY\"", "\"video\""));
		types.set(2, null);
		List<String> rects = new ArrayList<>();
		List<String> entries = new ArrayList<>();
		for (int i = 0; i < 6; i++) {
			rects.add("0," + i * 0.125 + ",1,0.125");
			entries.add(entryOfType(types.get(i), rects.get(i)));
		}
		willAnswer(layout(entries.toArray(String[]::new)));
		willAnswer(theory("The first block."));

		// when
		Outcome outcome = analyse(a);

		// then
		PageAnalysis result = outcome.result();
		assertCodes(result, null, null, null);
		assertEquals(List.of(
				"0 theory EXTRACTED null",
				"1 null FAILED UNKNOWN_TYPE",
				"2 null FAILED UNKNOWN_TYPE",
				"3 null FAILED UNKNOWN_TYPE",
				"4 null FAILED UNKNOWN_TYPE",
				"5 null FAILED UNKNOWN_TYPE"), states(result));
		assertEquals(rects.stream().map(PageAnalysisTestBase::rectText).toList(),
				result.blocks().stream().map(block -> rectText(block.rect())).toList());
		assertEquals(Map.of("text", "The first block."), result.blocks().get(0).payload());
		assertFailedBlocksAreEmpty(result);
		assertEquals(2, llm.requests().size());
		assertTrue(llm.requests().get(1).userText().contains("Item type: theory\n"));
		assertEquals("image/jpeg 400x50", sizeOf(llm.requests().get(1).images().get(0)));
		for (PageAnalysis.Block block : result.blocks()) {
			String fields = block.type() + " " + block.payload() + " " + block.answerSource() + " "
					+ block.failureCode() + " " + block.status() + " " + block.rect();
			assertFalse(fields.contains("crossword-marked"), fields);
		}
	}

	@Test
	@DisplayName("[content-import/R11-S7] A rectangle that cannot be used is dropped and the others stay")
	void aRectangleThatCannotBeUsedIsDroppedAndTheOthersStay() {
		// given a 400 by 400 page with good and unusable entries, and a 200 by 400 page around 32 pixels
		Desk a = desk("a@example.com");
		Desk narrow = new Desk(a.teacher(), a.course(), pageOf(a.teacher(), 200, 400));
		String noRect = "{\"type\":\"theory\"}";
		String rectAsArray = "{\"type\":\"theory\",\"rect\":[0.5,0.25,0.25,0.125]}";
		List<String> entries = new ArrayList<>();
		for (String rect : List.of(
				"0,0,0.5,0.25",
				"-0.25,0.75,0.75,0.5",
				"0.5,0.75,2,0.25",
				"0.5,0.25,1e999,0.125",
				"1e999,0.375,0.25,0.125",
				"1" + "0".repeat(399) + ",0.5,0.25,0.125",
				"0.75,0.25,-0.25,0.125",
				"0.5,0.5,0.25,0",
				"1.5,0.5,0.25,0.25",
				"0.75,-0.5,0.25,0.25",
				"40,40,200,100",
				"0.5,0.25,200,0.125",
				"0.75,0.5,0.125,100",
				"0.5,0.375,2.001,0.125",
				"0.5,0.25,\"0.5\",0.125")) {
			entries.add(theoryBlock(rect));
		}
		entries.add(noRect);
		entries.add(rectAsArray);
		entries.add("\"a string\"");
		entries.add(theoryBlock("0.5,0.5,0.075,0.25"));
		willAnswer(layout(entries.toArray(String[]::new)));
		for (int i = 0; i < 3; i++) {
			willAnswer(theory("kept"));
		}

		// when
		Outcome wide = analyse(a);
		int wideRequests = llm.requests().size();
		llm.reset();
		willAnswer(layout(theoryBlock("0,0,0.156,0.25"), theoryBlock("0,0.5,0.158,0.25")));
		willAnswer(theory("kept"));
		willAnswer(theory("kept"));
		Outcome thin = analyse(narrow);
		int thinRequests = llm.requests().size();
		// design D-4: the edges are rounded, so this is 2 to 33 = 31 px, though the width alone rounds to 32
		llm.reset();
		willAnswer(layout(theoryBlock("0.004,0,0.079,0.25"), theoryBlock("0,0.5,0.5,0.25")));
		willAnswer(theory("kept"));
		willAnswer(theory("kept"));
		Outcome offOrigin = analyse(a);
		int offOriginRequests = llm.requests().size();

		// then
		assertEquals(List.of(rectText("0,0,0.5,0.25"), rectText("0,0.75,0.5,0.25"), rectText("0.5,0.75,0.5,0.25")),
				wide.result().blocks().stream().map(block -> rectText(block.rect())).toList());
		assertEquals(List.of(rectText("0,0.5,0.158,0.25")),
				thin.result().blocks().stream().map(block -> rectText(block.rect())).toList());
		assertEquals(List.of(rectText("0,0.5,0.5,0.25")),
				offOrigin.result().blocks().stream().map(block -> rectText(block.rect())).toList());
		assertEquals(2, offOriginRequests);
		// one layout request and one per kept block: the layout was asked once
		assertEquals(4, wideRequests);
		assertEquals(2, thinRequests);
	}

	@Test
	@DisplayName("[content-import/R11-S8] An unusable layout answer is asked for once more, an empty list is not")
	void anUnusableLayoutAnswerIsAskedForOnceMoreAnEmptyListIsNot() {
		// given the unusable answers, each followed by a valid one and by itself again, and the empty list
		Desk a = desk("a@example.com");
		String good = theoryBlock("0,0,1,0.25");
		String repeatedKey = "{\"type\":\"theory\",\"rect\":{\"x\":0,\"x\":0,\"y\":0.5,\"width\":1,\"height\":0.25}}";
		String deep = good.substring(0, good.length() - 1) + ",\"note\":" + "[".repeat(60) + "]".repeat(60) + "}";
		Map<String, String> unusable = new LinkedHashMap<>();
		unusable.put("prose", "Here are the blocks of the page.");
		unusable.put("an array", "[" + good + "]");
		unusable.put("no blocks", "{\"items\":[" + good + "]}");
		unusable.put("blocks as an object", "{\"blocks\":" + good + "}");
		unusable.put("pixels only", layout(theoryBlock("0,0,200,100"), theoryBlock("40,80,320,100")));
		unusable.put("a repeated key", layout(good, repeatedKey));
		unusable.put("nested too deep", layout(deep));
		unusable.put("NaN", layout(good, theoryBlock("0,0.5,NaN,0.25")));
		unusable.put("text after it", layout(good) + " That is all.");
		String valid = layout(theoryBlock("0,0.5,1,0.25"));

		// when
		Map<String, String> actual = new LinkedHashMap<>();
		unusable.forEach((label, answer) -> {
			actual.put(label + ", then valid", summary(a, answer, valid, theory("second")));
			actual.put(label + ", twice", summary(a, answer, answer));
		});
		actual.put("empty list", summary(a, "{\"blocks\": []}"));

		// then
		String recovered = "[" + rectText("0,0.5,1,0.25") + " second] null null null after 2 layout, 3 in all";
		String invalid = "[] LAYOUT_INVALID null null after 2 layout, 2 in all";
		Map<String, String> expected = new LinkedHashMap<>();
		unusable.keySet().forEach(label -> {
			expected.put(label + ", then valid", recovered);
			expected.put(label + ", twice", invalid);
		});
		expected.put("empty list", "[] LAYOUT_INVALID null null after 1 layout, 1 in all");
		assertEquals(expected, actual);
	}

	/** "[rect text, ...] failureCode causeCode stoppedBy after n layout, m in all", or what was thrown. */
	private String summary(Desk desk, String... answers) {
		llm.reset();
		for (String answer : answers) {
			willAnswer(answer);
		}
		Outcome outcome = analyse(desk);
		if (outcome.failure() != null) {
			return "threw " + outcome.code();
		}
		PageAnalysis result = outcome.value();
		List<LlmRequest> sent = llm.requests();
		long layoutRequests = sent.stream().filter(request -> !request.userText().contains("Item type: ")).count();
		List<String> blocks = result.blocks()
				.stream()
				.map(block -> rectText(block.rect()) + " "
						+ (block.payload() == null ? block.failureCode() : block.payload().get("text")))
				.toList();
		return blocks + " " + result.failureCode() + " " + result.causeCode() + " " + result.stoppedBy() + " after "
				+ layoutRequests + " layout, " + sent.size() + " in all";
	}

	@Test
	@DisplayName("[content-import/R11-S9] Only the first max-blocks entries of the answer are taken")
	void onlyTheFirstMaxBlocksEntriesOfTheAnswerAreTaken() {
		// given 31 entries, row by row in 8 columns, the third with width 0
		Desk a = desk("a@example.com");
		List<String> entries = new ArrayList<>();
		List<String> left = new ArrayList<>();
		List<String> right = new ArrayList<>();
		for (int i = 0; i < 31; i++) {
			String rect = (i % 8) / 8.0 + "," + (i / 8) / 4.0 + "," + (i == 2 ? "0" : "0.125") + ",0.25";
			entries.add(theoryBlock(rect));
			if (i != 2 && i < 30) {
				(i % 8 < 4 ? left : right).add(rectText(rect));
			}
		}
		List<String> expected = new ArrayList<>(left);
		expected.addAll(right);
		willAnswer(layout(entries.toArray(String[]::new)));
		for (int i = 0; i < 30; i++) {
			willAnswer(theory("text"));
		}

		// when
		Outcome outcome = analyse(a);

		// then
		PageAnalysis result = outcome.result();
		assertEquals(29, result.blocks().size());
		assertTrue(result.blocks().stream().allMatch(block -> block.status() == PageAnalysis.Status.EXTRACTED),
				states(result).toString());
		// the expected list ends at the 30th entry, so the 31st is not in it
		assertEquals(expected, result.blocks().stream().map(block -> rectText(block.rect())).toList());
		assertEquals(30, llm.requests().size());
	}

	@Test
	@DisplayName("[content-import/R11-S10] A layout call that times out or fails names the cause")
	void aLayoutCallThatTimesOutOrFailsNamesTheCause() {
		// given a provider that times out for one analysis and fails for the other
		Desk a = desk("a@example.com");
		List<ApiException> errors = List.of(
				new ApiException(HttpStatus.GATEWAY_TIMEOUT, "LLM_TIMEOUT"),
				new ApiException(HttpStatus.BAD_GATEWAY, "LLM_PROVIDER_ERROR"));

		// when
		List<Outcome> outcomes = new ArrayList<>();
		List<Integer> requests = new ArrayList<>();
		for (ApiException error : errors) {
			llm.reset();
			llm.willFail(error);
			outcomes.add(analyse(a));
			requests.add(llm.requests().size());
		}

		// then
		assertNoBlocks(outcomes.get(0).result(), null, "LAYOUT_INVALID", "LLM_TIMEOUT");
		assertNoBlocks(outcomes.get(1).result(), null, "LAYOUT_INVALID", "LLM_PROVIDER_ERROR");
		assertEquals(List.of(1, 1), requests);
	}

	@Test
	@DisplayName("[content-import/R11-S11] A page with a side under 32 pixels is not sent")
	void aPageWithASideUnder32PixelsIsNotSent() {
		// given imports of pages of 400 by 31, 31 by 400 and 32 by 32 pixels
		Desk a = desk("a@example.com");
		List<UUID> pages = List.of(
				pageOf(a.teacher(), 400, 31),
				pageOf(a.teacher(), 31, 400),
				pageOf(a.teacher(), 32, 32));

		// when
		List<Outcome> outcomes = new ArrayList<>();
		List<Integer> requests = new ArrayList<>();
		for (UUID page : pages) {
			llm.reset();
			willAnswer("{\"blocks\": []}");
			outcomes.add(analyse(a.teacher(), page, a.course(), new Calls()));
			requests.add(llm.requests().size());
		}

		// then
		assertAll(outcomes.stream()
				.map(outcome -> () -> assertNoBlocks(outcome.result(), null, "LAYOUT_INVALID", null)));
		assertEquals(List.of(0, 0, 1), requests);
	}

	@Test
	@DisplayName("[content-import/R11-S12] The layout prompt keeps the task line and gives a passage its own block")
	void theLayoutPromptKeepsTheTaskLineAndGivesAPassageItsOwnBlock() {
		// given teacher A with an en course and a ru course, a page and an empty layout answer
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		UUID english = createCourse(teacher, "English B1", "en", null);
		UUID russian = createCourse(teacher, "Русский язык", "ru", null);
		UUID page = pageOf(teacher, 400, 400);
		List<String> phrases = List.of(
				"reading passage, also a short one printed under the task line, that the statements or questions "
						+ "are about is a block of type \"theory\" of its own",
				"listed before the exercise wherever it is printed",
				"rectangle of an exercise includes the task line printed above it and all of its questions or "
						+ "statements",
				"with \"continues\" where they go on in another column",
				"but never any part of a reading passage",
				"the rectangle of a passage never covers any part of an exercise",
				"When the rectangle of the exercise cannot include the task line without covering the passage, "
						+ "leave the task line out of it",
				"put the task line into the block of the passage when that block then covers no part of the exercise",
				"make it a block of type \"theory\" of its own otherwise",
				"with the white space around it and a height of at least 0.03",
				"The blocks do not overlap",
				"A text with the blanks or choices of the exercise in it is the exercise, not a passage");

		// when
		List<Outcome> outcomes = new ArrayList<>();
		List<List<LlmRequest>> requests = new ArrayList<>();
		for (UUID course : List.of(english, russian)) {
			llm.reset();
			willAnswer("{\"blocks\": []}");
			outcomes.add(analyse(teacher, page, course, new Calls()));
			requests.add(llm.requests());
		}

		// then
		Map<String, List<String>> missing = new LinkedHashMap<>();
		for (int i = 0; i < requests.size(); i++) {
			outcomes.get(i).result();
			assertEquals(1, requests.get(i).size());
			LlmRequest request = requests.get(i).get(0);
			String texts = (request.systemText() + " " + request.userText()).replaceAll("\\s+", " ");
			missing.put(i == 0 ? "en" : "ru", phrases.stream().filter(phrase -> !texts.contains(phrase)).toList());
		}
		assertEquals(Map.of("en", List.of(), "ru", List.of()), missing);
	}
}
