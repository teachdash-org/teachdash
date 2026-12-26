package com.teachdash.imports.domain.extract;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;

import com.teachdash.common.ApiException;
import com.teachdash.imports.domain.ImportService;
import com.teachdash.imports.support.ImportFixtures;
import com.teachdash.imports.support.PageAnalysisTestBase;
import com.teachdash.llm.domain.LlmLimitProperties;

/** content-import R12: each block on its own, the stop rules and the callback. */
class PageAnalysisBlocksTest extends PageAnalysisTestBase {

	/** The daily tokens of the tier free. */
	private static final long FREE_TIER_TOKENS = 200_000;

	@Autowired
	private LlmLimitProperties limits;

	@Autowired
	private ImportService imports;

	private static ApiException timeout() {
		return new ApiException(HttpStatus.GATEWAY_TIMEOUT, "LLM_TIMEOUT");
	}

	private static ApiException providerError() {
		return new ApiException(HttpStatus.BAD_GATEWAY, "LLM_PROVIDER_ERROR");
	}

	private static ApiException unavailable() {
		return new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "LLM_UNAVAILABLE");
	}

	/** theory, theory, a type with no extractor, theory: one under another. */
	private static String fourBlocks() {
		return layout(
				theoryBlock("0,0,1,0.25"),
				theoryBlock("0,0.25,1,0.25"),
				entry("crossword", "0,0.5,1,0.25"),
				theoryBlock("0,0.75,1,0.25"));
	}

	@Test
	@DisplayName("[content-import/R12-S1] A failed block leaves the others")
	void aFailedBlockLeavesTheOthers() {
		// given seven theory blocks and their answers in order
		Desk a = desk("a@example.com");
		List<String> entries = new ArrayList<>();
		for (int i = 0; i < 7; i++) {
			entries.add(theoryBlock("0," + i * 0.125 + ",1,0.125"));
		}
		willAnswer(layout(entries.toArray(String[]::new)));
		willAnswer("{\"status\":\"empty\"}");
		willAnswer("{\"status\":\"other_type\"}");
		willAnswer("I cannot read this.");
		willAnswer("I cannot read this.");
		willAnswer(theory("   "));
		llm.willFail(timeout());
		llm.willFail(providerError());
		willAnswer(theory("The last one."));

		// when
		Calls calls = new Calls();
		Outcome outcome = analyse(a.teacher(), a.page(), a.course(), calls);

		// then
		PageAnalysis result = outcome.result();
		assertCodes(result, null, null, null);
		assertEquals(List.of(
				"0 theory FAILED NOTHING_RECOGNISED",
				"1 theory FAILED NOT_THIS_TYPE",
				"2 theory FAILED EXTRACTION_INVALID",
				"3 theory FAILED EXTRACTION_INVALID",
				"4 theory FAILED LLM_TIMEOUT",
				"5 theory FAILED LLM_PROVIDER_ERROR",
				"6 theory EXTRACTED null"), states(result));
		assertFailedBlocksAreEmpty(result);
		assertEquals(Map.of("text", "The last one."), result.blocks().get(6).payload());
		assertEquals(9, llm.requests().size());
		// the layout and the seven blocks; the resend is no run of its own
		assertEquals(8, calls.count());
	}

	@Test
	@DisplayName("[content-import/R12-S2] A limit or missing configuration at the layout call stops with no blocks")
	void aLimitOrMissingConfigurationAtTheLayoutCallStopsWithNoBlocks() {
		// given A at the daily limit, B under it with all users at the global cap, and C
		Desk a = desk("a@example.com");
		Desk b = desk("b@example.com");
		Desk c = desk("c@example.com");
		UUID other = createTeacher("d@example.com", "teacher-pass-1");
		testPlans().set(a.teacher(), "free");
		insertUsage(a.teacher(), FREE_TIER_TOKENS);
		UUID filler = insertUsage(other, limits.globalDailyTokens() - FREE_TIER_TOKENS);
		Calls calls = new Calls();

		// when
		willAnswer(layout(theoryBlock("0,0,1,0.25")));
		Outcome ofA = analyse(a.teacher(), a.page(), a.course(), calls);
		Outcome ofB = analyse(b.teacher(), b.page(), b.course(), calls);
		int requestsAtLimits = llm.requests().size();
		deleteUsage(filler);
		llm.reset();
		llm.willFail(unavailable());
		Outcome ofC = analyse(c.teacher(), c.page(), c.course(), calls);

		// then
		assertNoBlocks(ofA.result(), "LLM_LIMIT_REACHED", null, null);
		assertNoBlocks(ofB.result(), "LLM_BUDGET_EXHAUSTED", null, null);
		assertNoBlocks(ofC.result(), "LLM_UNAVAILABLE", null, null);
		assertEquals(0, requestsAtLimits);
		assertEquals(0, calls.count());
	}

	@Test
	@DisplayName("[content-import/R12-S3] A stop in the middle keeps the blocks done and fails the rest")
	void aStopInTheMiddleKeepsTheBlocksDoneAndFailsTheRest() {
		// given four blocks and, for each analysis, what stops it after block 0
		Desk a = desk("a@example.com");
		Desk b = desk("b@example.com");
		Desk c = desk("c@example.com");
		UUID other = createTeacher("d@example.com", "teacher-pass-1");
		testPlans().set(a.teacher(), "free");
		List<UUID> filler = new ArrayList<>();

		// when
		List<Outcome> outcomes = new ArrayList<>();
		List<Integer> requests = new ArrayList<>();
		List<Calls> runs = List.of(new Calls(), new Calls(), new Calls());
		// the second run of the callback is the one after block 0
		willAnswer(fourBlocks());
		willAnswer(theory("Done."));
		outcomes.add(analyse(a.teacher(), a.page(), a.course(),
				runs.get(0).at(2, () -> insertUsage(a.teacher(), FREE_TIER_TOKENS))));
		requests.add(llm.requests().size());
		llm.reset();
		willAnswer(fourBlocks());
		willAnswer(theory("Done."));
		outcomes.add(analyse(b.teacher(), b.page(), b.course(),
				runs.get(1).at(2, () -> filler.add(insertUsage(other, limits.globalDailyTokens())))));
		requests.add(llm.requests().size());
		filler.forEach(this::deleteUsage);
		llm.reset();
		willAnswer(fourBlocks());
		willAnswer(theory("Done."));
		llm.willFail(unavailable());
		outcomes.add(analyse(c.teacher(), c.page(), c.course(), runs.get(2)));
		requests.add(llm.requests().size());

		// then
		List<String> codes = List.of("LLM_LIMIT_REACHED", "LLM_BUDGET_EXHAUSTED", "LLM_UNAVAILABLE");
		for (int i = 0; i < 3; i++) {
			PageAnalysis result = outcomes.get(i).result();
			String code = codes.get(i);
			assertCodes(result, code, null, null);
			assertEquals(List.of(
					"0 theory EXTRACTED null",
					"1 theory FAILED " + code,
					"2 null FAILED UNKNOWN_TYPE",
					"3 theory FAILED " + code), states(result));
			assertFailedBlocksAreEmpty(result);
			assertEquals(Map.of("text", "Done."), result.blocks().get(0).payload());
		}
		// the layout and block 0; in the third also block 1, never block 3
		assertEquals(List.of(2, 2, 3), requests);
		// the layout and block 0; a block that stops the analysis adds no run
		assertEquals(List.of(2, 2, 2), runs.stream().map(Calls::count).toList());
	}

	@Test
	@DisplayName("[content-import/R12-S5] The callback runs after every call sent to the provider, and its exception "
			+ "ends the analysis")
	void theCallbackRunsAfterEveryCallAndItsExceptionEndsTheAnalysis() {
		// given blocks with a valid answer, a timeout and a twice rejected answer, and throwing callbacks
		Desk a = desk("a@example.com");
		Runnable script = () -> {
			llm.reset();
			willAnswer(fourBlocks());
			willAnswer(theory("Done."));
			llm.willFail(timeout());
			willAnswer("I cannot read this.");
			willAnswer("I cannot read this.");
		};

		// when
		script.run();
		Calls counted = new Calls();
		Outcome first = analyse(a.teacher(), a.page(), a.course(), counted);
		llm.reset();
		llm.willFail(timeout());
		Calls countedAtLayout = new Calls();
		Outcome second = analyse(a.teacher(), a.page(), a.course(), countedAtLayout);

		record Thrown(
				String label,
				int run,
				RuntimeException exception,
				Outcome outcome,
				int requests) {
		}
		List<Thrown> thrown = new ArrayList<>();
		for (int run : List.of(1, 2)) {
			for (RuntimeException exception : List.of(timeout(), new IllegalArgumentException("lease lost"))) {
				script.run();
				Outcome outcome = analyse(a.teacher(), a.page(), a.course(), new Calls().at(run, () -> {
					throw exception;
				}));
				thrown.add(new Thrown("run " + run + " " + exception.getClass().getSimpleName(), run, exception,
						outcome, llm.requests().size()));
			}
		}

		// then
		assertEquals(List.of(
				"0 theory EXTRACTED null",
				"1 theory FAILED LLM_TIMEOUT",
				"2 null FAILED UNKNOWN_TYPE",
				"3 theory FAILED EXTRACTION_INVALID"), states(first.result()));
		assertEquals(4, counted.count());
		assertNoBlocks(second.result(), null, "LAYOUT_INVALID", "LLM_TIMEOUT");
		assertEquals(1, countedAtLayout.count());
		for (Thrown each : thrown) {
			assertSame(each.exception(), each.outcome().failure(), each.label() + ": " + each.outcome().code());
			assertNull(each.outcome().value(), each.label());
			assertEquals(each.run(), each.requests(), each.label());
		}
	}

	@Test
	@DisplayName("[content-import/R12-S6] A page that cannot be read ends the analysis with its code")
	void aPageThatCannotBeReadEndsTheAnalysisWithItsCode() {
		// given a cut PNG, an import without its bytes and one that the callback deletes
		Desk a = desk("a@example.com");
		UUID cut = cutImportOf(a.teacher());
		ImportRow noBytes = createImport(a.teacher(), ImportFixtures.png(300, 200), "image/png", 300, 200);
		try {
			Files.delete(importRoot().resolve(noBytes.storageKey()));
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}

		// when
		willAnswer(layout(theoryBlock("0,0,1,0.25")));
		Outcome ofCut = analyse(a.teacher(), cut, a.course(), new Calls());
		int cutRequests = llm.requests().size();
		llm.reset();
		willAnswer(layout(theoryBlock("0,0,1,0.25")));
		Outcome ofNoBytes = analyse(a.teacher(), noBytes.id(), a.course(), new Calls());
		int noBytesRequests = llm.requests().size();
		llm.reset();
		willAnswer(layout(theoryBlock("0,0,1,0.25"), theoryBlock("0,0.5,1,0.25")));
		willAnswer(theory("one"));
		willAnswer(theory("two"));
		Outcome ofDeleted = analyse(a.teacher(), a.page(), a.course(),
				new Calls().at(1, () -> imports.delete(a.teacher(), a.page())));
		int deletedRequests = llm.requests().size();

		// then
		assertEquals("PAGE_UNREADABLE", ofCut.code());
		assertEquals(0, cutRequests);
		assertEquals("NOT_FOUND", ofNoBytes.code());
		assertEquals(0, noBytesRequests);
		assertEquals("NOT_FOUND", ofDeleted.code());
		assertEquals(1, deletedRequests);
	}
}
