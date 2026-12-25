package com.teachdash.llm;

import static com.teachdash.llm.support.LlmTestData.FEATURE;
import static com.teachdash.llm.support.LlmTestData.LONGER_THAN_READ_TIMEOUT;
import static com.teachdash.llm.support.LlmTestData.REQUEST_ARRIVES_READ_TIMEOUT;
import static com.teachdash.llm.support.LlmTestData.SHORT_READ_TIMEOUT;
import static com.teachdash.llm.support.LlmTestData.count;
import static com.teachdash.llm.support.LlmTestData.properties;
import static com.teachdash.llm.support.LlmTestData.request;
import static com.teachdash.llm.support.LlmTestData.withReadTimeout;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;

import java.io.IOException;
import java.net.ServerSocket;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import com.teachdash.common.ApiErrorRenderer;
import com.teachdash.llm.support.LlmLogCapture;
import com.teachdash.llm.support.LlmTestData.Attempt;
import com.teachdash.llm.support.StubLlmServer;
import com.teachdash.llm.support.StubLlmServer.Reply;

import io.micrometer.core.instrument.simple.SimpleMeterRegistry;

/** llm R2: error mapping, the retry on a rejected answer and the outcome counts. */
class HttpLlmClientErrorTest {

	private static HttpLlmClient client(StubLlmServer stub, SimpleMeterRegistry registry) {
		return new HttpLlmClient(properties(stub.baseUrl() + "/v1"), registry);
	}

	private static HttpLlmClient client(StubLlmServer stub, SimpleMeterRegistry registry, Duration readTimeout) {
		return new HttpLlmClient(withReadTimeout(properties(stub.baseUrl() + "/v1"), readTimeout), registry);
	}

	private static double tokens(SimpleMeterRegistry registry, String kind) {
		return count(registry, "llm.tokens", "feature", FEATURE, "kind", kind);
	}

	private static double calls(SimpleMeterRegistry registry, String outcome) {
		return count(registry, "llm.calls", "feature", FEATURE, "outcome", outcome);
	}

	@Test
	@DisplayName("[llm/R2-S1] A read timeout is 504 LLM_TIMEOUT")
	void readTimeout() {
		try (StubLlmServer stub = new StubLlmServer()) {
			// given
			stub.reply(Reply.completion("Hello", 1, 1).delayedBy(LONGER_THAN_READ_TIMEOUT));
			HttpLlmClient client = client(stub, new SimpleMeterRegistry(), SHORT_READ_TIMEOUT);

			// when
			Attempt attempt = Attempt.of(client, request());

			// then
			attempt.expectError(HttpStatus.GATEWAY_TIMEOUT, "LLM_TIMEOUT");
		}
	}

	@Test
	@DisplayName("[llm/R2-S2] A 4xx, 429 or 5xx answer is 502 LLM_PROVIDER_ERROR without provider text")
	void providerErrorStatuses() {
		try (StubLlmServer stub = new StubLlmServer()) {
			// given
			String providerBody = "{\"error\":\"provider says: secret detail\"}";
			stub.reply(Reply.status(400, providerBody), Reply.status(401, providerBody),
					Reply.status(429, providerBody), Reply.status(503, providerBody));
			HttpLlmClient client = client(stub, new SimpleMeterRegistry());

			// when
			List<Attempt> attempts = new ArrayList<>();
			for (int i = 0; i < 4; i++) {
				attempts.add(Attempt.of(client, request()));
			}

			// then
			for (Attempt attempt : attempts) {
				attempt.expectError(HttpStatus.BAD_GATEWAY, "LLM_PROVIDER_ERROR");
				assertFalse(String.valueOf(attempt.error().getMessage()).contains("secret detail"));
				assertFalse(ApiErrorRenderer.render(attempt.error()).contains("secret detail"));
			}
			assertEquals(4, stub.requests().size());
		}
	}

	@Test
	@DisplayName("[llm/R2-S3] A refused connection is 502 LLM_PROVIDER_ERROR")
	void refusedConnection() throws IOException {
		// given
		int freePort;
		try (ServerSocket socket = new ServerSocket(0)) {
			freePort = socket.getLocalPort();
		}
		HttpLlmClient client = new HttpLlmClient(properties("http://127.0.0.1:" + freePort + "/v1"),
				new SimpleMeterRegistry());

		// when
		Attempt attempt = Attempt.of(client, request());

		// then
		attempt.expectError(HttpStatus.BAD_GATEWAY, "LLM_PROVIDER_ERROR");
	}

	@Test
	@DisplayName("[llm/R2-S4] A 200 answer without usable content is 502 and its usage is still counted")
	void emptyContentIsProviderErrorAndCounted() {
		try (StubLlmServer stub = new StubLlmServer()) {
			// given
			SimpleMeterRegistry registry = new SimpleMeterRegistry();
			stub.reply(
					Reply.completionWithRawContent(null, 50, 40),
					Reply.completionWithRawContent("null", 50, 40),
					Reply.completionWithRawContent("\"\"", 50, 40),
					Reply.completionWithRawContent("\"   \"", 50, 40));
			HttpLlmClient client = client(stub, registry);

			// when
			List<Attempt> attempts = new ArrayList<>();
			List<Double> inputGrowth = new ArrayList<>();
			List<Double> outputGrowth = new ArrayList<>();
			for (int i = 0; i < 4; i++) {
				double inputBefore = tokens(registry, "input");
				double outputBefore = tokens(registry, "output");
				attempts.add(Attempt.of(client, request()));
				inputGrowth.add(tokens(registry, "input") - inputBefore);
				outputGrowth.add(tokens(registry, "output") - outputBefore);
			}

			// then
			for (int i = 0; i < 4; i++) {
				attempts.get(i).expectError(HttpStatus.BAD_GATEWAY, "LLM_PROVIDER_ERROR");
				assertEquals(50.0, inputGrowth.get(i));
				assertEquals(40.0, outputGrowth.get(i));
			}
		}
	}

	@Test
	@DisplayName("[llm/R2-S5] A 200 answer without usage is 502 LLM_PROVIDER_ERROR")
	void missingUsageIsProviderError() {
		try (StubLlmServer stub = new StubLlmServer()) {
			// given
			stub.reply(Reply.completionWithoutUsage("Hello"), Reply.completionWithoutCompletionTokens("Hello", 50));
			HttpLlmClient client = client(stub, new SimpleMeterRegistry());

			// when
			Attempt withoutUsage = Attempt.of(client, request());
			Attempt withoutCompletionTokens = Attempt.of(client, request());

			// then
			withoutUsage.expectError(HttpStatus.BAD_GATEWAY, "LLM_PROVIDER_ERROR");
			withoutCompletionTokens.expectError(HttpStatus.BAD_GATEWAY, "LLM_PROVIDER_ERROR");
		}
	}

	@Test
	@DisplayName("[llm/R2-S6] A rejected answer is retried once and an accepted retry returns summed tokens")
	void rejectedAnswerIsRetriedOnce() {
		try (StubLlmServer stub = new StubLlmServer()) {
			// given
			stub.reply(Reply.completion("bad", 100, 10), Reply.completion("good", 110, 12));
			HttpLlmClient client = client(stub, new SimpleMeterRegistry());

			// when
			Attempt attempt = Attempt.of(client, request(answer -> answer.equals("good")));

			// then
			LlmResponse response = attempt.expectResponse();
			assertEquals(2, stub.requests().size());
			assertEquals(stub.requests().get(0).body(), stub.requests().get(1).body());
			assertEquals("good", response.answer());
			assertEquals(210, response.inputTokens());
			assertEquals(22, response.outputTokens());
		}
	}

	@Test
	@DisplayName("[llm/R2-S7] Two rejections throw LlmBadAnswerException with the summed tokens")
	void twoRejectionsThrow() {
		try (StubLlmServer stub = new StubLlmServer()) {
			// given
			stub.reply(Reply.completion("bad", 100, 10));
			HttpLlmClient client = client(stub, new SimpleMeterRegistry());

			// when
			Attempt attempt = Attempt.of(client, request(answer -> false));

			// then
			LlmBadAnswerException exception = assertInstanceOf(LlmBadAnswerException.class, attempt.expectError());
			assertEquals(HttpStatus.BAD_GATEWAY, exception.status());
			assertEquals("LLM_BAD_ANSWER", exception.code());
			assertEquals(200, exception.inputTokens());
			assertEquals(20, exception.outputTokens());
			assertEquals(2, stub.requests().size());
			assertFalse(String.valueOf(exception.getMessage()).contains("bad"));
		}
	}

	@Test
	@DisplayName("[llm/R2-S8] A timeout or a provider error is not retried")
	void timeoutAndProviderErrorAreNotRetried() {
		try (StubLlmServer stub = new StubLlmServer()) {
			// given
			stub.reply(Reply.completion("Hello", 1, 1).delayedBy(LONGER_THAN_READ_TIMEOUT),
					Reply.status(503, "{}"));
			HttpLlmClient client = client(stub, new SimpleMeterRegistry(), REQUEST_ARRIVES_READ_TIMEOUT);

			// when
			Attempt timeout = Attempt.of(client, request(answer -> true));
			int afterTimeout = stub.requests().size();
			Attempt providerError = Attempt.of(client, request(answer -> true));
			int afterProviderError = stub.requests().size();

			// then
			timeout.expectError(HttpStatus.GATEWAY_TIMEOUT, "LLM_TIMEOUT");
			providerError.expectError(HttpStatus.BAD_GATEWAY, "LLM_PROVIDER_ERROR");
			assertEquals(1, afterTimeout);
			assertEquals(2, afterProviderError);
		}
	}

	@Test
	@DisplayName("[llm/R2-S9] Each outcome is counted under its own tag")
	void eachOutcomeIsCounted() {
		try (StubLlmServer stub = new StubLlmServer()) {
			// given
			SimpleMeterRegistry registry = new SimpleMeterRegistry();
			stub.reply(
					Reply.completion("fine", 10, 1),
					Reply.completion("bad", 20, 2), Reply.completion("good", 30, 3),
					Reply.completion("late", 1, 1).delayedBy(LONGER_THAN_READ_TIMEOUT),
					Reply.status(503, "{}"),
					Reply.completion("bad", 100, 10), Reply.completion("bad", 100, 10));
			HttpLlmClient client = client(stub, registry, REQUEST_ARRIVES_READ_TIMEOUT);

			// when
			Attempt ok = Attempt.of(client, request());
			Attempt retried = Attempt.of(client, request(answer -> answer.equals("good")));
			Attempt timeout = Attempt.of(client, request());
			Attempt providerError = Attempt.of(client, request());
			double inputBefore = tokens(registry, "input");
			double outputBefore = tokens(registry, "output");
			Attempt badAnswer = Attempt.of(client, request(answer -> false));

			// then
			ok.expectResponse();
			retried.expectResponse();
			timeout.expectError(HttpStatus.GATEWAY_TIMEOUT, "LLM_TIMEOUT");
			providerError.expectError(HttpStatus.BAD_GATEWAY, "LLM_PROVIDER_ERROR");
			badAnswer.expectError(HttpStatus.BAD_GATEWAY, "LLM_BAD_ANSWER");
			assertEquals(2, calls(registry, "ok"));
			assertEquals(1, calls(registry, "timeout"));
			assertEquals(1, calls(registry, "provider_error"));
			assertEquals(1, calls(registry, "bad_answer"));
			assertEquals(200.0, tokens(registry, "input") - inputBefore);
			assertEquals(20.0, tokens(registry, "output") - outputBefore);
		}
	}

	@Test
	@DisplayName("[llm/R2-S10] A 200 answer that is not JSON, or a malformed base URL, is 502 LLM_PROVIDER_ERROR")
	void notJsonAndMalformedUrl() {
		try (StubLlmServer stub = new StubLlmServer(); LlmLogCapture logs = new LlmLogCapture()) {
			// given
			stub.reply(
					new Reply(200, "text/html", "<html>secret page</html>", Duration.ZERO),
					Reply.json(200, "{\"choices\": ["));
			HttpLlmClient client = client(stub, new SimpleMeterRegistry());
			HttpLlmClient malformed = new HttpLlmClient(properties("not a url"), new SimpleMeterRegistry());

			// when
			Attempt html = Attempt.of(client, request());
			int afterHtml = stub.requests().size();
			Attempt truncated = Attempt.of(client, request());
			int afterTruncated = stub.requests().size();
			Attempt badUrl = Attempt.of(malformed, request());

			// then
			html.expectError(HttpStatus.BAD_GATEWAY, "LLM_PROVIDER_ERROR");
			truncated.expectError(HttpStatus.BAD_GATEWAY, "LLM_PROVIDER_ERROR");
			badUrl.expectError(HttpStatus.BAD_GATEWAY, "LLM_PROVIDER_ERROR");
			assertEquals(1, afterHtml);
			assertEquals(2, afterTruncated);
			for (Attempt attempt : List.of(html, truncated, badUrl)) {
				assertFalse(String.valueOf(attempt.error().getMessage()).contains("secret page"));
			}
			for (String line : logs.allMessages()) {
				assertFalse(line.contains("secret page"), line);
			}
		}
	}

	@Test
	@DisplayName("[llm/R2-S11] A timeout on the retry wins over the earlier rejection")
	void timeoutOnRetryWins() {
		try (StubLlmServer stub = new StubLlmServer()) {
			// given
			SimpleMeterRegistry registry = new SimpleMeterRegistry();
			stub.reply(Reply.completion("bad", 100, 10),
					Reply.completion("late", 1, 1).delayedBy(LONGER_THAN_READ_TIMEOUT));
			HttpLlmClient client = client(stub, registry, REQUEST_ARRIVES_READ_TIMEOUT);

			// when
			Attempt attempt = Attempt.of(client, request(answer -> !answer.equals("bad")));

			// then
			attempt.expectError(HttpStatus.GATEWAY_TIMEOUT, "LLM_TIMEOUT");
			assertEquals(2, stub.requests().size());
			assertEquals(1, calls(registry, "timeout"));
			assertEquals(100, tokens(registry, "input"));
			assertEquals(10, tokens(registry, "output"));
		}
	}

	@Test
	@DisplayName("[llm/R2-S12] A body that is too slow is a timeout, a broken one a provider error")
	void slowOrBrokenBody() {
		try (StubLlmServer slow = new StubLlmServer();
				StubLlmServer broken = new StubLlmServer();
				StubLlmServer failing = new StubLlmServer()) {
			// given
			SimpleMeterRegistry registry = new SimpleMeterRegistry();
			slow.reply(Reply.completion("Hello", 1, 1).holdingBodyAfter(10, LONGER_THAN_READ_TIMEOUT));
			broken.reply(Reply.completion("Hello", 1, 1).breakingBodyAfter(10));
			failing.reply(Reply.status(503, "{}").holdingBodyAfter(0, LONGER_THAN_READ_TIMEOUT));
			HttpLlmClient slowClient = client(slow, registry, REQUEST_ARRIVES_READ_TIMEOUT);
			HttpLlmClient brokenClient = client(broken, registry);
			HttpLlmClient failingClient = client(failing, registry, REQUEST_ARRIVES_READ_TIMEOUT);

			// when
			Attempt slowBody = Attempt.of(slowClient, request());
			double timeouts = calls(registry, "timeout");
			Attempt brokenBody = Attempt.of(brokenClient, request());
			Attempt slowErrorBody = Attempt.of(failingClient, request());

			// then
			slowBody.expectError(HttpStatus.GATEWAY_TIMEOUT, "LLM_TIMEOUT");
			assertEquals(1, slow.requests().size());
			assertEquals(1, timeouts);
			brokenBody.expectError(HttpStatus.BAD_GATEWAY, "LLM_PROVIDER_ERROR");
			slowErrorBody.expectError(HttpStatus.BAD_GATEWAY, "LLM_PROVIDER_ERROR");
		}
	}
}
