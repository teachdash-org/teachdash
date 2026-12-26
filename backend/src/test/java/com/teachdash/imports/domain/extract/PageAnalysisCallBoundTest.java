package com.teachdash.imports.domain.extract;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

import com.teachdash.imports.support.CropFixtures;
import com.teachdash.imports.support.PageAnalysisTestBase;
import com.teachdash.llm.LlmImage;

/** content-import R12: the bound on the calls of one page, set to 2. */
@TestPropertySource(properties = "teachdash.import.max-calls-per-page=2")
class PageAnalysisCallBoundTest extends PageAnalysisTestBase {

	@Test
	@DisplayName("[content-import/R12-S4] The call bound fails the blocks left over")
	void theCallBoundFailsTheBlocksLeftOver() {
		// given a layout answer after a first answer of prose, and a valid block answer
		Desk a = desk("a@example.com");
		willAnswer("Let me look at the page.");
		willAnswer(layout(
				theoryBlock("0,0,1,0.25"),
				theoryBlock("0,0.25,1,0.25"),
				entry("crossword", "0,0.5,1,0.25"),
				theoryBlock("0,0.75,1,0.25")));
		willAnswer(theory("Done."));

		// when
		Outcome outcome = analyse(a);

		// then
		PageAnalysis result = outcome.result();
		assertCodes(result, null, null, null);
		assertEquals(List.of(
				"0 theory EXTRACTED null",
				"1 theory FAILED CALL_LIMIT",
				"2 null FAILED UNKNOWN_TYPE",
				"3 theory FAILED CALL_LIMIT"), states(result));
		assertFailedBlocksAreEmpty(result);
		assertEquals(3, llm.requests().size());
	}

	@Test
	@DisplayName("[content-import/R12-S7] A continued block is one call")
	void aContinuedBlockIsOneCall() {
		// given two theory blocks in the left half, each continued in the right half beside it
		Desk a = desk("a@example.com");
		willAnswer(layout(
				continuedBlock("0,0,0.5,0.25", "0.5,0,0.5,0.25"),
				continuedBlock("0,0.5,0.5,0.25", "0.5,0.5,0.5,0.25")));
		willAnswer(theory("Done."));
		Calls calls = new Calls();

		// when
		Outcome outcome = analyse(a.teacher(), a.page(), a.course(), calls);

		// then
		PageAnalysis result = outcome.result();
		assertEquals(List.of("0 theory EXTRACTED null", "1 theory FAILED CALL_LIMIT"), states(result));
		assertEquals(2, llm.requests().size());
		List<LlmImage> images = llm.requests().get(1).images();
		assertEquals(1, images.size());
		assertEquals("200x200", CropFixtures.picture(images.get(0).bytes()));
		assertEquals(2, calls.count(), "callback runs");
	}
}
