package com.teachdash.imports.domain.extract;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

import com.teachdash.imports.support.PageAnalysisTestBase;

/** content-import R13: two blocks at most and 600 tokens for the layout. */
@TestPropertySource(properties = {
		"teachdash.import.max-blocks=2",
		"teachdash.import.layout-max-output-tokens=600" })
class PageAnalysisConfiguredLimitsTest extends PageAnalysisTestBase {

	@Test
	@DisplayName("[content-import/R13-S8] Configured block and token limits take effect")
	void configuredBlockAndTokenLimitsTakeEffect() {
		// given three theory blocks one under another, the lowest listed first
		Desk a = desk("a@example.com");
		willAnswer(layout(
				theoryBlock("0,0.5,1,0.25"),
				theoryBlock("0,0.25,1,0.25"),
				theoryBlock("0,0,1,0.25")));
		willAnswer(theory("answer 1"));
		willAnswer(theory("answer 2"));
		willAnswer(theory("answer 3"));

		// when
		Outcome outcome = analyse(a);

		// then
		PageAnalysis result = outcome.result();
		assertEquals(600, llm.requests().get(0).maxOutputTokens());
		assertEquals(List.of(rectText("0,0.25,1,0.25"), rectText("0,0.5,1,0.25")),
				result.blocks().stream().map(block -> rectText(block.rect())).toList());
		assertEquals(3, llm.requests().size());
	}
}
