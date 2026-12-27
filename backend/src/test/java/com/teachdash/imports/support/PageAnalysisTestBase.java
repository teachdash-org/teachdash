package com.teachdash.imports.support;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.awt.Color;
import java.awt.image.BufferedImage;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;

import org.opentest4j.AssertionFailedError;
import org.springframework.beans.factory.annotation.Autowired;

import com.teachdash.common.ApiException;
import com.teachdash.imports.domain.CropRect;
import com.teachdash.imports.domain.extract.PageAnalyser;
import com.teachdash.imports.domain.extract.PageAnalysis;

/**
 * Base of the page analysis tests (content-import R11 to R13): layout answers, the callback recorder, pages of chosen
 * sizes, a page with a colour per band and the captured outcome of an analysis.
 */
public abstract class PageAnalysisTestBase extends ImportExtractApiTest {

	protected static final List<Color> BANDS = List.of(Color.RED, Color.GREEN, Color.BLUE, Color.BLACK);

	@Autowired
	protected PageAnalyser analyser;

	/** A teacher with an en course and an import of a 400 by 400 page. */
	public record Desk(
			UUID teacher,
			UUID course,
			UUID page) {
	}

	protected Desk desk(String email) {
		UUID teacher = createTeacher(email, "teacher-pass-1");
		return new Desk(teacher, createCourse(teacher, "English B1", "en", null), pageOf(teacher, 400, 400));
	}

	protected UUID pageOf(UUID teacher, int width, int height) {
		return importOf(teacher, ImportFixtures.png(width, height), width, height);
	}

	/** A 400 by 400 page with four horizontal bands of 100 pixels, coloured as {@link #BANDS}. */
	protected UUID bandedPageOf(UUID teacher) {
		BufferedImage image = CropFixtures.solid(400, 400, Color.WHITE);
		for (int i = 0; i < BANDS.size(); i++) {
			CropFixtures.fill(image, BANDS.get(i), 0, i * 100, 400, 100);
		}
		return importOf(teacher, CropFixtures.pngOf(image), 400, 400);
	}

	/** A layout entry; the rectangle is "x,y,width,height", written into the JSON exactly as given. */
	protected static String entry(String type, String rect) {
		return entryOfType("\"" + type + "\"", rect);
	}

	protected static String theoryBlock(String rect) {
		return entry("theory", rect);
	}

	/** A picture entry of the layout answer (content-import R34). */
	protected static String pictureBlock(String rect) {
		return entry("picture", rect);
	}

	/** As {@link #entry}, with the JSON of the type as given; null leaves the type out. */
	protected static String entryOfType(String typeJson, String rect) {
		String[] r = rect.split(",");
		return "{" + (typeJson == null ? "" : "\"type\":" + typeJson + ",") + "\"rect\":{\"x\":" + r[0] + ",\"y\":"
				+ r[1] + ",\"width\":" + r[2] + ",\"height\":" + r[3] + "}}";
	}

	/** A theory entry with a {@code continues}; both rectangles are "x,y,width,height". */
	protected static String continuedBlock(String rect, String continues) {
		return withContinues(theoryBlock(rect), rectJson(continues));
	}

	/** The entry with this JSON as its {@code continues}, written exactly as given. */
	protected static String withContinues(String entry, String continuesJson) {
		return entry.substring(0, entry.length() - 1) + ",\"continues\":" + continuesJson + "}";
	}

	protected static String rectJson(String rect) {
		String[] r = rect.split(",");
		return "{\"x\":" + r[0] + ",\"y\":" + r[1] + ",\"width\":" + r[2] + ",\"height\":" + r[3] + "}";
	}

	protected static String layout(String... entries) {
		return "{\"blocks\":[" + String.join(",", entries) + "]}";
	}

	/** Counts the runs of the callback and runs an action at a chosen run. */
	public static final class Calls implements Runnable {

		private final Map<Integer, Runnable> actions = new HashMap<>();
		private int count;

		public Calls at(int run, Runnable action) {
			actions.put(run, action);
			return this;
		}

		@Override
		public void run() {
			count++;
			actions.getOrDefault(count, () -> {
			}).run();
		}

		public int count() {
			return count;
		}
	}

	/** What an analysis gave: a result, or the exception it threw. */
	public record Outcome(
			PageAnalysis value,
			RuntimeException failure) {

		/** The result; a failure of the analysis is shown with its trace. */
		public PageAnalysis result() {
			if (failure != null) {
				throw new AssertionFailedError("expected a result, got " + code(), failure);
			}
			return value;
		}

		/** The code of a refusal, the text of any other exception, or "a result". */
		public String code() {
			if (failure == null) {
				return "a result";
			}
			return failure instanceof ApiException refusal ? refusal.code() : failure.toString();
		}
	}

	protected static Outcome capture(Supplier<PageAnalysis> analysis) {
		try {
			return new Outcome(analysis.get(), null);
		}
		catch (RuntimeException e) {
			return new Outcome(null, e);
		}
	}

	protected Outcome analyse(UUID teacher, UUID importId, UUID course, Runnable afterCall) {
		return capture(() -> analyser.analyse(teacher, importId, 1, course, afterCall));
	}

	protected Outcome analyse(Desk desk) {
		return analyse(desk.teacher(), desk.page(), desk.course(), new Calls());
	}

	/** "x,y,width,height" rounded to six places. */
	protected static String rectText(double x, double y, double width, double height) {
		return round(x) + "," + round(y) + "," + round(width) + "," + round(height);
	}

	protected static String rectText(CropRect rect) {
		return rectText(rect.x(), rect.y(), rect.width(), rect.height());
	}

	/** The expected {@link #rectText} of a rectangle written "x,y,width,height". */
	protected static String rectText(String rect) {
		String[] r = rect.split(",");
		return rectText(Double.parseDouble(r[0]), Double.parseDouble(r[1]), Double.parseDouble(r[2]),
				Double.parseDouble(r[3]));
	}

	private static double round(double value) {
		return Math.round(value * 1e6) / 1e6;
	}

	/**
	 * Analyses the page with a layout of theory blocks at these rectangles, the block calls answering "answer 1",
	 * "answer 2" and so on in the order they are made. Gives each block as "index rect text", or what was thrown.
	 */
	protected List<String> theoryBlocksOf(Desk desk, List<String> rects) {
		llm.reset();
		willAnswer(layout(rects.stream().map(PageAnalysisTestBase::theoryBlock).toArray(String[]::new)));
		for (int i = 1; i <= rects.size(); i++) {
			willAnswer(theory("answer " + i));
		}
		Outcome outcome = analyse(desk);
		if (outcome.failure() != null) {
			return List.of("threw " + outcome.code());
		}
		return outcome.value()
				.blocks()
				.stream()
				.map(block -> block.index() + " " + rectText(block.rect()) + " "
						+ (block.payload() == null ? block.failureCode() : block.payload().get("text")))
				.toList();
	}

	/** The expected {@link #theoryBlocksOf} of blocks at these rectangles, in index order. */
	protected static List<String> expectedBlocks(String... rects) {
		List<String> expected = new ArrayList<>();
		for (int i = 0; i < rects.length; i++) {
			expected.add(i + " " + rectText(rects[i]) + " answer " + (i + 1));
		}
		return expected;
	}

	/** The result has no blocks and these codes. */
	protected static void assertNoBlocks(PageAnalysis result, String stoppedBy, String failureCode, String causeCode) {
		assertEquals(List.of(), result.blocks());
		assertCodes(result, stoppedBy, failureCode, causeCode);
	}

	protected static void assertCodes(PageAnalysis result, String stoppedBy, String failureCode, String causeCode) {
		assertEquals(stoppedBy, result.stoppedBy(), "stoppedBy");
		assertEquals(failureCode, result.failureCode(), "failureCode");
		assertEquals(causeCode, result.causeCode(), "causeCode");
	}

	/** The block as "type STATUS rect"; the status by name, so that tests of a new status compile without it. */
	protected static String placed(PageAnalysis.Block block) {
		return block.type() + " " + block.status().name() + " " + rectText(block.rect());
	}

	/** Each block as "index type status failureCode". */
	protected static List<String> states(PageAnalysis result) {
		return result.blocks()
				.stream()
				.map(block -> block.index() + " " + block.type() + " " + block.status() + " " + block.failureCode())
				.toList();
	}

	/** No block that failed has a payload or an answer source. */
	protected static void assertFailedBlocksAreEmpty(PageAnalysis result) {
		for (PageAnalysis.Block block : result.blocks()) {
			if (block.status() == PageAnalysis.Status.FAILED) {
				assertEquals(null, block.payload(), "payload of block " + block.index());
				assertEquals(null, block.answerSource(), "answerSource of block " + block.index());
			}
		}
	}
}
