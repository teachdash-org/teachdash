package com.teachdash.imports.domain.extract;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.test.context.TestPropertySource;

import ch.qos.logback.classic.Level;

import com.teachdash.imports.support.PageAnalysisTestBase;
import com.teachdash.llm.support.LlmLogCapture;

/** content-import R34: the places of a part of 50 items, with as many blocks allowed. */
@TestPropertySource(properties = "teachdash.import.max-blocks=50")
class PageAnalysisPictureLimitTest extends PageAnalysisTestBase {

	private static final Pattern PICTURE_COUNTS = Pattern.compile("\\bpictures (\\d+) left out (\\d+)\\b");

	/** The rectangle of a cell of 50 by 50 pixels, or of a picture inside it. */
	private static String cell(int column, int row, double side) {
		return column / 8.0 + "," + row / 8.0 + "," + side + "," + side;
	}

	private static String picture(int column, int row) {
		return pictureBlock(cell(column, row, 0.1));
	}

	/** Unknown entries in the first cells, row by row in 8 columns, after the pictures. */
	private static String[] entries(int unknown, String... pictures) {
		List<String> entries = new ArrayList<>(List.of(pictures));
		for (int i = 0; i < unknown; i++) {
			entries.add(entry("unknown", cell(i % 8, i / 8, 0.125)));
		}
		return entries.toArray(String[]::new);
	}

	private static String unknownAt(int column, int row) {
		return "null FAILED " + rectText(cell(column, row, 0.125)) + " UNKNOWN_TYPE";
	}

	private static String pictureAt(int column, int row) {
		return "picture PICTURE " + rectText(cell(column, row, 0.1)) + " null";
	}

	private static String pageImage() {
		return "null FAILED " + rectText("0,0,1,1") + " PICTURE_LIMIT";
	}

	/** The blocks of the first cells in reading order, the left half row by row and then the right one. */
	private static List<String> inOrder(int unknown) {
		List<String> ordered = new ArrayList<>();
		for (int half = 0; half < 2; half++) {
			for (int row = 0; row < 7; row++) {
				for (int column = half * 4; column < half * 4 + 4; column++) {
					if (row * 8 + column < unknown) {
						ordered.add(unknownAt(column, row));
					}
				}
			}
		}
		return ordered;
	}

	private static List<String> pageImageThen(int unknown) {
		List<String> blocks = new ArrayList<>(List.of(pageImage()));
		blocks.addAll(inOrder(unknown));
		return blocks;
	}

	/** The blocks and "pictures n left out m" of the INFO line of one analysis. */
	private record Run(
			Outcome outcome,
			List<String> counts) {

		List<String> blocks() {
			return outcome.result()
					.blocks()
					.stream()
					.map(block -> placed(block) + " " + block.failureCode())
					.toList();
		}
	}

	private Run run(Desk desk, String[] entries) {
		llm.reset();
		willAnswer(layout(entries));
		try (LlmLogCapture log = new LlmLogCapture()) {
			Outcome outcome = analyse(desk);
			List<String> counts = log.messages(Level.INFO, "PageAnalyser")
					.stream()
					.filter(line -> line.startsWith("Page analysis:"))
					.map(line -> {
						Matcher found = PICTURE_COUNTS.matcher(line);
						return found.find() ? found.group() : "no counts in: " + line;
					})
					.toList();
			return new Run(outcome, counts);
		}
	}

	@Test
	@DisplayName("[content-import/R34-S8] Pictures that have no place in the part of 50 give one image of the page")
	void picturesThatHaveNoPlaceInThePartOf50GiveOneImageOfThePage() {
		// given unknown entries and pictures in their cells, (a) to (d)
		Desk a = desk("a@example.com");
		Map<String, String[]> cases = new LinkedHashMap<>();
		cases.put("a", entries(48, picture(0, 0), picture(0, 0), picture(4, 0)));
		cases.put("b", entries(48, picture(0, 0), picture(1, 0), picture(4, 0)));
		cases.put("c", entries(50, picture(0, 0)));
		cases.put("d", entries(50));

		// when each is analysed, the log output being captured
		Map<String, Run> runs = new LinkedHashMap<>();
		cases.forEach((label, entries) -> runs.put(label, run(a, entries)));

		// then each picture of (a) stands directly before its cell
		List<String> both = inOrder(48);
		both.add(both.indexOf(unknownAt(4, 0)), pictureAt(4, 0));
		both.add(0, pictureAt(0, 0));
		List<Executable> checks = new ArrayList<>();
		checks.add(() -> assertEquals(both, runs.get("a").blocks(), "a"));
		checks.add(() -> assertEquals(List.of("pictures 2 left out 0"), runs.get("a").counts(), "a"));
		checks.add(() -> assertEquals(pageImageThen(48), runs.get("b").blocks(), "b"));
		checks.add(() -> assertEquals(List.of("pictures 0 left out 3"), runs.get("b").counts(), "b"));
		checks.add(() -> assertEquals(pageImageThen(49), runs.get("c").blocks(), "c"));
		checks.add(() -> assertEquals(List.of("pictures 0 left out 1"), runs.get("c").counts(), "c"));
		checks.add(() -> assertEquals(inOrder(50), runs.get("d").blocks(), "d"));
		assertAll(checks);
	}
}
