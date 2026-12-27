package com.teachdash.imports.domain.extract;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.IntStream;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.beans.factory.annotation.Autowired;

import ch.qos.logback.classic.Level;

import com.teachdash.imports.domain.CropRect;
import com.teachdash.imports.domain.ImportCropService;
import com.teachdash.imports.support.CropFixtures;
import com.teachdash.imports.support.PageAnalysisTestBase;
import com.teachdash.llm.LlmImage;
import com.teachdash.llm.LlmRequest;
import com.teachdash.llm.support.LlmLogCapture;

/** content-import R34: the pictures of a page among its blocks, on a 400 by 400 page. */
class PageAnalysisPicturesTest extends PageAnalysisTestBase {

	@Autowired
	private ImportCropService cropper;

	/** What one analysis gave: its outcome, the requests, the runs of the callback and its INFO lines. */
	private record Run(
			Outcome outcome,
			List<LlmRequest> requests,
			int calls,
			List<String> lines) {

		List<PageAnalysis.Block> blocks() {
			return outcome.result().blocks();
		}

		List<String> placed() {
			return blocks().stream().map(PageAnalysisTestBase::placed).toList();
		}

		long layoutRequests() {
			return requests.stream().filter(request -> !request.userText().contains("Item type: ")).count();
		}
	}

	/** Analyses the page: the layout answer, asked for {@code layouts} times, and a theory answer for each text. */
	private Run run(Desk desk, int layouts, List<String> entries, String... texts) {
		llm.reset();
		for (int i = 0; i < layouts; i++) {
			willAnswer(layout(entries.toArray(String[]::new)));
		}
		for (String text : texts) {
			willAnswer(theory(text));
		}
		Calls calls = new Calls();
		Outcome outcome;
		List<String> lines;
		try (LlmLogCapture log = new LlmLogCapture()) {
			outcome = analyse(desk.teacher(), desk.page(), desk.course(), calls);
			lines = log.messages(Level.INFO, "PageAnalyser")
					.stream()
					.filter(line -> line.startsWith("Page analysis:"))
					.toList();
		}
		return new Run(outcome, llm.requests(), calls.count(), lines);
	}

	private static String theoryAt(String rect) {
		return "theory EXTRACTED " + rectText(rect);
	}

	private static String pictureAt(String rect) {
		return "picture PICTURE " + rectText(rect);
	}

	/** All that a block holds but its index, which counts the pictures before it. */
	private static String whole(PageAnalysis.Block block) {
		return placed(block) + " continues=" + (block.continues() == null ? null : rectText(block.continues()))
				+ " payload=" + block.payload() + " answerSource=" + block.answerSource() + " failureCode="
				+ block.failureCode() + " title=" + block.title();
	}

	private static String wholeTheory(String rect, String continues, String text) {
		return theoryAt(rect) + " continues=" + (continues == null ? null : rectText(continues)) + " payload="
				+ Map.of("text", text) + " answerSource=null failureCode=null title=null";
	}

	private static String wholePicture(String rect) {
		return pictureAt(rect) + " continues=null payload=null answerSource=null failureCode=null title=null";
	}

	private static List<String> wholeOf(Run run, String type) {
		return run.blocks()
				.stream()
				.filter(block -> type.equals(block.type()))
				.map(PageAnalysisPicturesTest::whole)
				.toList();
	}

	@Test
	@DisplayName("[content-import/R34-S1] Listed pictures never change the other blocks")
	void listedPicturesNeverChangeTheOtherBlocks() {
		// given theory blocks A, B and the continued C, and the pictures S, K, L and M
		Desk a = desk("a@example.com");
		String blockA = "0,0,0.5,0.25";
		String blockB = "0.5,0,0.5,0.25";
		String blockC = "0,0.5,0.5,0.25";
		String onward = "0.5,0.5,0.5,0.25";
		String s = "0.25,0.25,0.5,0.25";
		String k = "0.5,0.5,0.5,0.25";
		String l = "0,0,0.5,0.2";
		String m = "0,0,1,1";
		List<String> others = List.of(theoryBlock(blockA), theoryBlock(blockB), continuedBlock(blockC, onward));
		List<String> three = new ArrayList<>(List.of(pictureBlock(s), pictureBlock(k), pictureBlock(l)));
		three.addAll(others);
		List<String> one = new ArrayList<>(List.of(pictureBlock(m)));
		one.addAll(others);

		// when the page is analysed with no picture, with S, K and L, and with M alone
		Run none = run(a, 1, others, "A", "C", "B");
		Run some = run(a, 1, three, "A", "C", "B");
		Run over = run(a, 1, one, "A", "C", "B");

		// then
		List<String> theories = List.of(
				wholeTheory(blockA, null, "A"),
				wholeTheory(blockC, onward, "C"),
				wholeTheory(blockB, null, "B"));
		List<Executable> checks = new ArrayList<>();
		Map<String, Run> runs = new LinkedHashMap<>();
		runs.put("no picture", none);
		runs.put("S, K and L", some);
		runs.put("M", over);
		runs.forEach((name, run) -> {
			checks.add(() -> assertEquals(theories, wholeOf(run, "theory"), name + ": the other blocks"));
			checks.add(() -> assertEquals(4, run.requests().size(), name + ": provider requests"));
			checks.add(() -> assertEquals(4, run.calls(), name + ": runs of the callback"));
		});
		checks.add(() -> assertEquals(List.of(pictureAt(l), theoryAt(blockA), pictureAt(s), pictureAt(k),
				theoryAt(blockC), theoryAt(blockB)), some.placed(), "order with S, K and L"));
		checks.add(() -> assertEquals(List.of(pictureAt(m), theoryAt(blockA), theoryAt(blockC), theoryAt(blockB)),
				over.placed(), "order with M"));
		checks.add(() -> assertEquals(List.of(wholePicture(l), wholePicture(s), wholePicture(k)),
				wholeOf(some, "picture"), "the pictures S, K and L"));
		checks.add(() -> assertEquals(List.of(wholePicture(m)), wholeOf(over, "picture"), "the picture M"));
		checks.add(() -> assertEquals(IntStream.range(0, 6).boxed().toList(),
				some.blocks().stream().map(PageAnalysis.Block::index).toList(), "indexes"));
		assertAll(checks);
	}

	/** One named case: the layout entries, how many of them are theory blocks and the expected order. */
	private record Order(
			List<String> entries,
			int theories,
			List<String> expected) {
	}

	/**
	 * A case of theory blocks and pictures; {@code order} names them by their keys. A block rectangle may be
	 * "rect+continues".
	 */
	private static Order order(Map<String, String> blocks, Map<String, String> pictures, String order) {
		List<String> entries = new ArrayList<>(pictures.values().stream().map(PageAnalysisTestBase::pictureBlock)
				.toList());
		blocks.values().forEach(rect -> entries.add(rect.contains("+")
				? continuedBlock(rect.substring(0, rect.indexOf('+')), rect.substring(rect.indexOf('+') + 1))
				: theoryBlock(rect)));
		List<String> expected = Arrays.stream(order.split(" "))
				.map(name -> pictures.containsKey(name) ? pictureAt(pictures.get(name))
						: theoryAt(blocks.get(name).split("\\+")[0]))
				.toList();
		return new Order(entries, blocks.size(), expected);
	}

	private void assertOrders(Desk desk, Map<String, Order> cases) {
		Map<String, Run> runs = new LinkedHashMap<>();
		cases.forEach((label, order) -> runs.put(label, run(desk, 1, order.entries(),
				IntStream.range(0, order.theories()).mapToObj(i -> "text " + i).toArray(String[]::new))));

		assertAll(cases.keySet()
				.stream()
				.map(label -> () -> assertEquals(cases.get(label).expected(), runs.get(label).placed(), label)));
	}

	private static Map<String, String> named(String... namesAndRects) {
		Map<String, String> named = new LinkedHashMap<>();
		for (int i = 0; i < namesAndRects.length; i += 2) {
			named.put(namesAndRects[i], namesAndRects[i + 1]);
		}
		return named;
	}

	@Test
	@DisplayName("[content-import/R34-S2] A picture on or over a block stands directly before the first such block")
	void aPictureOnOrOverABlockStandsDirectlyBeforeTheFirstSuchBlock() {
		// given the blocks A and B and one picture P, at the places (a) to (g)
		Desk a = desk("a@example.com");
		Map<String, String> blocks = named("A", "0,0,0.5,0.25", "B", "0,0.5,0.5,0.25");
		Map<String, Order> cases = new LinkedHashMap<>();
		cases.put("a inside B", order(blocks, named("P", "0.125,0.5625,0.125,0.125"), "A P B"));
		cases.put("b 80% on A", order(blocks, named("P", "0.25,0.15,0.25,0.125"), "P A B"));
		cases.put("c half on A", order(blocks, named("P", "0.25,0.1875,0.25,0.125"), "A P B"));
		cases.put("d over all of B", order(blocks, named("P", "0,0.375,0.75,0.5"), "A P B"));
		cases.put("e over both", order(blocks, named("P", "0,0,0.75,0.75"), "P A B"));
		cases.put("f on the continuation of B", order(
				named("A", "0,0,0.5,0.25", "B", "0,0.5,0.5,0.25+0.5,0,0.5,0.25"),
				named("P", "0.625,0.0625,0.125,0.125"), "A P B"));
		// exactly half of B on P is not over half: P goes by its column, after B
		cases.put("g half of B on it", order(blocks, named("P", "0,0.625,0.5,0.375"), "A B P"));

		// when each is analysed, then
		assertOrders(a, cases);
	}

	@Test
	@DisplayName("[content-import/R34-S3] A picture on no block is placed by its side of the page")
	void aPictureOnNoBlockIsPlacedByItsSideOfThePage() {
		// given the blocks and pictures of (a) to (k)
		Desk a = desk("a@example.com");
		Map<String, String> four = named("L1", "0,0,0.5,0.25", "L2", "0,0.5,0.5,0.25", "R1", "0.5,0.25,0.5,0.25",
				"R2", "0.5,0.75,0.5,0.25");
		Map<String, Order> cases = new LinkedHashMap<>();
		cases.put("a", order(four, named("P", "0.625,0.0625,0.25,0.125"), "L1 L2 P R1 R2"));
		cases.put("b", order(four, named("P", "0.125,0.8125,0.25,0.125"), "L1 L2 P R1 R2"));
		cases.put("c", order(four, named("Q", "0.8125,0.05,0.125,0.125", "P", "0.625,0.0625,0.125,0.125"),
				"L1 L2 P Q R1 R2"));
		cases.put("d", order(four, named("P", "0.25,0.3,0.5,0.1"), "L1 P L2 R1 R2"));
		cases.put("e", order(
				named("L1", "0,0,0.5,0.25", "L2", "0,0.375,0.5,0.25", "L3", "0,0.75,0.5,0.25"),
				named("P1", "0.625,0.025,0.25,0.2", "P2", "0.625,0.4,0.25,0.2", "P3", "0.625,0.775,0.25,0.2"),
				"P1 L1 P2 L2 P3 L3"));
		cases.put("f", order(named("L1", "0,0,0.5,0.25", "H", "0,0.875,1,0.125"),
				named("P", "0.625,0.025,0.25,0.2"), "P L1 H"));
		cases.put("g", order(
				named("L1", "0,0,0.5,0.25", "R1", "0.5,0,0.5,0.25", "H", "0,0.375,1,0.125", "L2",
						"0,0.5625,0.5,0.25"),
				named("P", "0.125,0.2625,0.25,0.1", "V", "0.625,0.6,0.25,0.1"), "L1 P R1 H V L2"));
		cases.put("h", order(named("A", "0,0,0.6,0.5", "N", "0,0.625,0.6,0.25"),
				named("P", "0.65,0.3,0.3,0.2"), "P A N"));
		cases.put("i", order(named("A", "0,0,0.5,0.5", "R", "0.5,0.25,0.5,0.5"),
				named("P", "0.125,0.6,0.25,0.2", "Q", "0.625,0.05,0.25,0.15"), "A P Q R"));
		cases.put("j", order(named("A", "0,0,1,0.25", "C", "0,0.375,1,0.25"),
				named("P", "0.3,0.75,0.4,0.2", "Q", "0.3,0.26,0.4,0.1"), "A Q C P"));
		// 32 pixels wide with its centre exactly in the middle: in the right column
		cases.put("k", order(four, named("P", "0.46,0.0625,0.08,0.125"), "L1 L2 P R1 R2"));

		// when each is analysed, then
		assertOrders(a, cases);
	}

	@Test
	@DisplayName("[content-import/R34-S4] Pictures that repeat each other, unusable ones and a continued one")
	void picturesThatRepeatEachOtherUnusableOnesAndAContinuedOne() {
		// given a block T, a picture Q and the entries of (a) to (f)
		Desk a = desk("a@example.com");
		String t = "0,0,0.5,0.25";
		String q = "0,0.5,0.25,0.25";
		String ninety = "0.025,0.5,0.25,0.25";
		String lessThanNinety = "0.0275,0.5,0.25,0.25";
		String first = "0.5,0.5,0.25,0.25";
		String second = "0.75,0.75,0.25,0.25";
		String narrow = "0,0.5,0.075,0.25";
		Map<String, List<String>> entries = new LinkedHashMap<>();
		entries.put("a", List.of(pictureBlock(q), pictureBlock(ninety)));
		entries.put("b", List.of(pictureBlock(q), pictureBlock(lessThanNinety)));
		entries.put("c", List.of(pictureBlock(q), pictureBlock(q)));
		entries.put("d", List.of(withContinues(pictureBlock(first), rectJson(second))));
		entries.put("e", List.of(pictureBlock(narrow), pictureBlock("1e999,0.5,0.25,0.25"),
				withContinues(pictureBlock(narrow), rectJson(first))));
		entries.put("f", List.of(pictureBlock("0.025,0.525,0.2,0.2"), pictureBlock(q)));
		Map<String, List<String>> pictures = new LinkedHashMap<>();
		pictures.put("a", List.of(q));
		pictures.put("b", List.of(q, lessThanNinety));
		pictures.put("c", List.of(q));
		pictures.put("d", List.of(first, second));
		pictures.put("e", List.of(first));
		pictures.put("f", List.of(q));

		// when each is analysed, the log output being captured
		Map<String, Run> runs = new LinkedHashMap<>();
		entries.forEach((label, listed) -> {
			List<String> all = new ArrayList<>(List.of(theoryBlock(t)));
			all.addAll(listed);
			runs.put(label, run(a, 1, all, "T"));
		});

		// then
		List<Executable> checks = new ArrayList<>();
		runs.forEach((label, run) -> {
			List<String> expected = new ArrayList<>(List.of(wholeTheory(t, null, "T")));
			pictures.get(label).forEach(rect -> expected.add(wholePicture(rect)));
			checks.add(() -> assertEquals(expected, run.blocks().stream().map(PageAnalysisPicturesTest::whole)
					.toList(), label + ": blocks"));
			checks.add(() -> assertEquals(1, run.layoutRequests(), label + ": layout requests"));
			checks.add(() -> assertEquals(List.of(true), run.lines()
					.stream()
					.map(line -> Pattern.compile("ignored continuations 0\\b").matcher(line).find())
					.toList(), label + ": " + run.lines()));
		});
		assertAll(checks);
	}

	@Test
	@DisplayName("[content-import/R34-S5] A page of pictures only")
	void aPageOfPicturesOnly() {
		// given layout answers of pictures only, (a) to (f), and (g) with an unusable theory entry beside a large one
		Desk a = desk("a@example.com");
		String large = "0,0,1,0.9025";
		String small = "0,0.92,0.25,0.08";
		Map<String, List<String>> pictures = new LinkedHashMap<>();
		pictures.put("a", List.of(large));
		pictures.put("b", List.of("0,0,1,0.9"));
		pictures.put("c", List.of("0.25,0.25,0.5,0.5"));
		pictures.put("d", List.of("0,0,0.5,0.5", "0.5,0,0.5,0.5", "0,0.5,0.5,0.5", "0.5,0.5,0.5,0.5"));
		pictures.put("e", List.of(large, small));
		pictures.put("f", List.of("0,0.5,0.075,0.25"));

		// when each is analysed, the answers of (f) and (g) given twice
		Map<String, Run> runs = new LinkedHashMap<>();
		pictures.forEach((label, rects) -> runs.put(label, run(a, label.equals("f") ? 2 : 1,
				rects.stream().map(PageAnalysisTestBase::pictureBlock).toList())));
		runs.put("g", run(a, 2, List.of(theoryBlock("0,0,0.075,0.25"), pictureBlock(large))));

		// then
		Map<String, List<String>> kept = Map.of(
				"a", List.of(wholePicture(large)),
				"e", List.of(wholePicture(large), wholePicture(small)));
		List<Executable> checks = new ArrayList<>();
		runs.forEach((label, run) -> {
			checks.add(() -> assertEquals(kept.getOrDefault(label, List.of()),
					run.blocks().stream().map(PageAnalysisPicturesTest::whole).toList(), label + ": blocks"));
			checks.add(() -> assertCodes(run.outcome().result(), null,
					kept.containsKey(label) ? null : "LAYOUT_INVALID", null));
			checks.add(() -> assertEquals(label.equals("f") || label.equals("g") ? 2 : 1, run.requests().size(),
					label + ": provider requests"));
		});
		assertAll(checks);
	}

	@Test
	@DisplayName("[content-import/R34-S11] Logs and string forms of an analysis with pictures hold no content")
	void logsAndStringFormsOfAnAnalysisWithPicturesHoldNoContent() {
		// given a noise page with a theory block and two pictures, and marked strings in the answers
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		UUID course = createCourse(teacher, "English B1", "en", null);
		UUID page = importOf(teacher, CropFixtures.pngOf(CropFixtures.noise(400, 400)), 400, 400);
		String drafted = "MARKED-DRAFT-3c9e";
		String caption = "MARKED-CAPTION-7b1a";
		String first = pictureBlock("0,0.5,0.4,0.2");
		first = first.substring(0, first.length() - 1) + ",\"note\":\"" + caption + "\"}";
		willAnswer(layout(theoryBlock("0,0,1,0.25"), first, pictureBlock("0.5,0.5,0.4,0.2")));
		willAnswer(theory(drafted));

		// when the page is analysed, the log output being captured
		Outcome outcome;
		List<String> logged;
		List<String> lines;
		try (LlmLogCapture log = new LlmLogCapture()) {
			outcome = analyse(teacher, page, course, new Calls());
			logged = log.allMessages();
			lines = log.messages(Level.INFO, "PageAnalyser")
					.stream()
					.filter(line -> line.startsWith("Page analysis:"))
					.toList();
		}

		// then
		List<byte[]> images = new ArrayList<>();
		llm.requests().forEach(request -> request.images().stream().map(LlmImage::bytes).forEach(images::add));
		images.add(cropper.cut(teacher, page, 1, new CropRect(0, 0.5, 0.4, 0.2)));
		images.add(cropper.cut(teacher, page, 1, new CropRect(0.5, 0.5, 0.4, 0.2)));
		List<String> secrets = new ArrayList<>(List.of(drafted, caption));
		for (byte[] bytes : images) {
			byte[] middle = Arrays.copyOfRange(bytes, bytes.length / 2, bytes.length / 2 + 24);
			secrets.add(HexFormat.of().formatHex(middle));
			secrets.add(HexFormat.of().withUpperCase().formatHex(middle));
			String base64 = Base64.getEncoder().encodeToString(bytes);
			secrets.add(base64.substring(base64.length() / 2, base64.length() / 2 + 40));
			secrets.add(Base64.getEncoder().encodeToString(middle));
		}
		List<String> places = new ArrayList<>(logged);
		places.add(outcome.result().toString());
		outcome.result().blocks().forEach(block -> places.add(block.toString()));
		List<Executable> checks = new ArrayList<>();
		checks.add(() -> assertEquals(1, lines.size(), "INFO lines: " + lines));
		for (String count : List.of("blocks 3", "extracted 1", "pictures 2", "left out 0")) {
			checks.add(() -> assertEquals(List.of(true), lines.stream()
					.map(line -> Pattern.compile("\\b" + count + "\\b").matcher(line).find())
					.toList(), count + " not in " + lines));
		}
		for (String secret : secrets) {
			checks.add(() -> assertFalse(places.stream().anyMatch(place -> place.contains(secret)),
					"leaked: " + secret));
		}
		assertAll(checks);
	}
}
