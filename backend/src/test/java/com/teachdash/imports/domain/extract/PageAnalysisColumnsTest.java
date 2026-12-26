package com.teachdash.imports.domain.extract;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.imports.support.PageAnalysisTestBase;

/**
 * content-import R20: the reading order by columns, on a 400 by 400 page. The block calls answer "answer n" in the order
 * they are made, so an expected list also says in which order the block requests were sent.
 */
class PageAnalysisColumnsTest extends PageAnalysisTestBase {

	@Test
	@DisplayName("[content-import/R20-S1] Two columns are read one after the other")
	void twoColumnsAreReadOneAfterTheOther() {
		// given a 2 by 2 grid, listed row by row from the right
		Desk a = desk("a@example.com");
		String r1 = "0.5,0,0.5,0.25";
		String l1 = "0,0,0.5,0.25";
		String r2 = "0.5,0.5,0.5,0.25";
		String l2 = "0,0.5,0.5,0.25";

		// when
		List<String> actual = theoryBlocksOf(a, List.of(r1, l1, r2, l2));

		// then
		assertEquals(expectedBlocks(l1, l2, r1, r2), actual);
	}

	@Test
	@DisplayName("[content-import/R20-S2] A full-width block separates two column bands")
	void aFullWidthBlockSeparatesTwoColumnBands() {
		// given two blocks per column above a full-width one and one per column below it
		Desk a = desk("a@example.com");
		String d = "0.5,0.625,0.5,0.25";
		String b2 = "0.5,0.1875,0.5,0.125";
		String c = "0,0.625,0.5,0.25";
		String h = "0,0.375,1,0.125";
		String b1 = "0.5,0,0.5,0.125";
		String a2 = "0,0.1875,0.5,0.125";
		String a1 = "0,0,0.5,0.125";

		// when
		List<String> actual = theoryBlocksOf(a, List.of(d, b2, c, h, b1, a2, a1));

		// then
		assertEquals(expectedBlocks(a1, a2, b1, b2, h, c, d), actual);
	}

	@Test
	@DisplayName("[content-import/R20-S3] Where a separator begins and which side the middle belongs to")
	void whereASeparatorBeginsAndWhichSideTheMiddleBelongsTo() {
		// given two left blocks, a right one and, listed first, a block M around the middle
		Desk a = desk("a@example.com");
		String l1 = "0,0,0.25,0.125";
		String l2 = "0,0.5,0.25,0.125";
		String r1 = "0.5,0,0.25,0.125";
		String across = "0.4475,0.25,0.105,0.125";
		String edges = "0.45,0.25,0.1,0.125";
		String fromLeft = "0.25,0.25,0.3,0.125";
		String toRight = "0.45,0.25,0.25,0.125";

		// when
		Map<String, List<String>> actual = new LinkedHashMap<>();
		actual.put("a", theoryBlocksOf(a, List.of(across, l1, l2, r1)));
		actual.put("b", theoryBlocksOf(a, List.of(edges, l1, l2, r1)));
		actual.put("c", theoryBlocksOf(a, List.of(fromLeft, l1, l2, r1)));
		actual.put("d", theoryBlocksOf(a, List.of(toRight, l1, l2, r1)));

		// then
		Map<String, List<String>> expected = new LinkedHashMap<>();
		expected.put("a", expectedBlocks(l1, r1, across, l2));
		expected.put("b", expectedBlocks(l1, l2, r1, edges));
		expected.put("c", expectedBlocks(l1, fromLeft, l2, r1));
		expected.put("d", expectedBlocks(l1, l2, r1, toRight));
		assertEquals(expected, actual);
	}

	@Test
	@DisplayName("[content-import/R20-S4] A block belongs to its band by its centre, separators go by top edge")
	void aBlockBelongsToItsBandByItsCentre() {
		// given a heading with a block level with its top edge and one reaching into it, and two separators
		// with one top edge
		Desk a = desk("a@example.com");
		String h = "0,0.25,1,0.125";
		String r = "0.5,0.125,0.5,0.25";
		String q = "0,0,0.5,0.3";
		String t = "0.4,0,0.6,0.25";
		String s = "0,0,0.6,0.25";

		// when
		Map<String, List<String>> actual = new LinkedHashMap<>();
		actual.put("a", theoryBlocksOf(a, List.of(h, r, q)));
		actual.put("b", theoryBlocksOf(a, List.of(t, s)));

		// then
		Map<String, List<String>> expected = new LinkedHashMap<>();
		expected.put("a", expectedBlocks(q, h, r));
		expected.put("b", expectedBlocks(s, t));
		assertEquals(expected, actual);
	}

	@Test
	@DisplayName("[content-import/R20-S5] A box beside a wider box keeps its place")
	void aBoxBesideAWiderBoxKeepsItsPlace() {
		// given a narrow box N beside a wide one W, on either side and level with its edges
		Desk a = desk("a@example.com");
		String wide = "0.3,0.25,0.7,0.25";
		String below = "0,0.5,1,0.25";
		String narrow = "0,0.25,0.3,0.25";
		String above = "0,0,1,0.25";
		String wideLeft = "0,0.25,0.7,0.25";
		String narrowRight = "0.7,0.25,0.3,0.25";
		String low = "0.3,0.25,0.7,0.125";
		String atBottom = "0,0.25,0.25,0.25";
		String atTop = "0,0.125,0.25,0.25";
		String underBottom = "0,0.2525,0.25,0.25";

		// when
		Map<String, List<String>> actual = new LinkedHashMap<>();
		actual.put("a", theoryBlocksOf(a, List.of(wide, below, narrow, above)));
		actual.put("b", theoryBlocksOf(a, List.of(wideLeft, below, narrowRight, above)));
		actual.put("c", theoryBlocksOf(a, List.of(low, atBottom)));
		actual.put("d", theoryBlocksOf(a, List.of(wide, atTop)));
		actual.put("e", theoryBlocksOf(a, List.of(low, underBottom)));

		// then
		Map<String, List<String>> expected = new LinkedHashMap<>();
		expected.put("a", expectedBlocks(above, narrow, wide, below));
		expected.put("b", expectedBlocks(above, wideLeft, narrowRight, below));
		expected.put("c", expectedBlocks(atBottom, low));
		expected.put("d", expectedBlocks(atTop, wide));
		expected.put("e", expectedBlocks(low, underBottom));
		assertEquals(expected, actual);
	}
}
