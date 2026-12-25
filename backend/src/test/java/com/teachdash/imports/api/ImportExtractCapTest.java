package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Future;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

import io.restassured.response.Response;

import com.teachdash.common.ApiException;
import com.teachdash.imports.support.HeldProvider;
import com.teachdash.imports.support.ImportExtractApiTest;
import com.teachdash.imports.support.ImportFixtures;
import com.teachdash.llm.domain.LlmLimitProperties;
import com.teachdash.support.FakeLlmClient;
import com.teachdash.support.TestClient;

/** content-import R8-S4, at a global cap of 2 so that one place that is not freed is seen. */
@TestPropertySource(properties = "teachdash.import.extract-max-concurrent=2")
class ImportExtractCapTest extends ImportExtractApiTest {

	/** The daily tokens of the tier free. */
	private static final long FREE_TIER_TOKENS = 200_000;

	@MockitoSpyBean
	private FakeLlmClient spiedProvider;

	@Autowired
	private LlmLimitProperties limits;

	private static Future<Response> send(HeldProvider provider, Scene scene) {
		TestClient client = scene.client().snapshot();
		String path = scene.path();
		String body = scene.body();
		return provider.send(() -> client.post(path, body));
	}

	/** The outcomes the scenario names, one after another. */
	private List<String> outcomesOfTheScenario(HeldProvider provider, Scene a, UUID cut, UUID noBytes) {
		List<String> actual = new ArrayList<>();
		llm.willFail(new ApiException(HttpStatus.GATEWAY_TIMEOUT, "LLM_TIMEOUT"));
		actual.add(outcome(a.extract()));
		llm.willFail(new ApiException(HttpStatus.BAD_GATEWAY, "LLM_PROVIDER_ERROR"));
		actual.add(outcome(a.extract()));
		willAnswer("prose");
		willAnswer("prose");
		actual.add(outcome(a.extract()));
		willAnswer("{\"status\":\"empty\"}");
		actual.add(outcome(a.extract()));
		actual.add(outcome(a.extract(cut, FULL)));
		actual.add(outcome(a.extract(a.importId(), "0,0,0.05,1")));
		actual.add(outcome(a.extract(noBytes, FULL)));
		provider.failNext(new IllegalStateException("unexpected"));
		actual.add(outcome(a.extract()));
		return actual;
	}

	/** The other ways an extraction can end after it took its places. */
	private List<String> otherOutcomes(Scene a, UUID filler) {
		List<String> actual = new ArrayList<>();
		willAnswer(theory("text"));
		actual.add(outcome(a.extract()));
		willAnswer("{\"status\":\"other_type\"}");
		actual.add(outcome(a.extract()));
		willAnswer(theory("   "));
		actual.add(outcome(a.extract()));
		llm.willFail(new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "LLM_UNAVAILABLE"));
		actual.add(outcome(a.extract()));
		UUID own = insertUsage(a.teacherId(), FREE_TIER_TOKENS);
		actual.add(outcome(a.extract()));
		deleteUsage(own);
		UUID all = insertUsage(filler, limits.globalDailyTokens());
		actual.add(outcome(a.extract()));
		deleteUsage(all);
		return actual;
	}

	@Test
	@DisplayName("[content-import/R8-S4] Every outcome frees the places of the extraction")
	void everyOutcomeFreesThePlacesOfTheExtraction() {
		// given a cap of 2, teacher A with a readable page, a cut page and an import without bytes, and teacher B
		Scene a = scene("a@example.com");
		testPlans().set(a.teacherId(), "free");
		UUID cut = cutImportOf(a.teacherId());
		ImportRow noBytes = createImport(a.teacherId(), ImportFixtures.png(300, 200), "image/png", 300, 200);
		try {
			Files.delete(importRoot().resolve(noBytes.storageKey()));
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
		Scene b = scene("b@example.com");
		UUID filler = createTeacher("filler@example.com", "teacher-pass-1");

		// when
		List<String> sequential;
		List<String> others;
		boolean bothHeld;
		Response third;
		Response ofB;
		List<String> held;
		boolean oneHeld;
		List<String> besideOne;
		List<String> othersBesideOne;
		boolean secondHeld;
		Response thirdAgain;
		Response ofBAgain;
		List<String> heldAgain;
		boolean fullWithBoth;
		Response overCapBesideOne;
		Response ofBFreed;
		boolean oneMoreHeld;
		Response thirdAfterCap;
		List<String> lastHeld;
		try (HeldProvider provider = new HeldProvider(spiedProvider)) {
			sequential = outcomesOfTheScenario(provider, a, cut, noBytes.id());
			others = otherOutcomes(a, filler);
			provider.hold(2);
			Future<Response> first = send(provider, a);
			Future<Response> second = send(provider, a);
			bothHeld = provider.awaitHeld(2);
			third = a.extract();
			ofB = b.extract();
			llm.reset();
			willAnswer(theory("text"));
			willAnswer(theory("text"));
			provider.release();
			held = List.of(outcome(HeldProvider.answerOf(first)), outcome(HeldProvider.answerOf(second)));

			// the same beside one open extraction: a place freed twice would be seen as one too many afterwards
			llm.reset();
			provider.hold(1);
			Future<Response> open = send(provider, a);
			oneHeld = provider.awaitHeld(1);
			besideOne = outcomesOfTheScenario(provider, a, cut, noBytes.id());
			othersBesideOne = otherOutcomes(a, filler);
			provider.holdMore(1);
			Future<Response> other = send(provider, a);
			secondHeld = provider.awaitHeld(1);
			thirdAgain = a.extract();
			ofBAgain = b.extract();
			llm.reset();
			willAnswer(theory("text"));
			willAnswer(theory("text"));
			provider.release();
			heldAgain = List.of(outcome(HeldProvider.answerOf(open)), outcome(HeldProvider.answerOf(other)));

			// a refusal by the cap, beside an open extraction of the same teacher, gives back one place and no more
			llm.reset();
			provider.hold(1);
			Future<Response> mine = send(provider, a);
			boolean mineHeld = provider.awaitHeld(1);
			provider.hold(1);
			Future<Response> theirs = send(provider, b);
			fullWithBoth = mineHeld && provider.awaitHeld(1);
			overCapBesideOne = a.extract();
			willAnswer(theory("text"));
			provider.releaseLatest();
			ofBFreed = HeldProvider.answerOf(theirs);
			provider.hold(1);
			Future<Response> mineToo = send(provider, a);
			oneMoreHeld = provider.awaitHeld(1);
			thirdAfterCap = a.extract();
			willAnswer(theory("text"));
			willAnswer(theory("text"));
			provider.release();
			lastHeld = List.of(outcome(HeldProvider.answerOf(mine)), outcome(HeldProvider.answerOf(mineToo)));
		}

		// then
		List<String> named = List.of("504 LLM_TIMEOUT", "502 LLM_PROVIDER_ERROR", "422 EXTRACTION_INVALID",
				"422 NOTHING_RECOGNISED", "422 PAGE_UNREADABLE", "400 VALIDATION_FAILED [rect.width:INVALID_FORMAT]",
				"404 NOT_FOUND", "500 INTERNAL_ERROR");
		List<String> further = List.of("200", "422 NOT_THIS_TYPE", "422 EXTRACTION_INVALID", "503 LLM_UNAVAILABLE",
				"429 LLM_LIMIT_REACHED", "503 LLM_BUDGET_EXHAUSTED");
		assertEquals(named, sequential);
		assertEquals(further, others);
		assertTrue(bothHeld, "two provider calls never started");
		assertEquals("429 RATE_LIMITED", outcome(third));
		assertEquals("503 LLM_UNAVAILABLE", outcome(ofB));
		assertEquals(List.of("200", "200"), held);
		assertTrue(oneHeld, "the provider call never started");
		assertEquals(named, besideOne);
		assertEquals(further, othersBesideOne);
		assertTrue(secondHeld, "the second provider call never started");
		assertEquals("429 RATE_LIMITED", outcome(thirdAgain));
		assertEquals("503 LLM_UNAVAILABLE", outcome(ofBAgain));
		assertEquals(List.of("200", "200"), heldAgain);
		assertTrue(fullWithBoth, "the cap was not filled");
		assertEquals("503 LLM_UNAVAILABLE", outcome(overCapBesideOne));
		assertEquals("200", outcome(ofBFreed), ofBFreed.asString());
		assertTrue(oneMoreHeld, "the second provider call never started");
		assertEquals("429 RATE_LIMITED", outcome(thirdAfterCap));
		assertEquals(List.of("200", "200"), lastHeld);
	}
}
