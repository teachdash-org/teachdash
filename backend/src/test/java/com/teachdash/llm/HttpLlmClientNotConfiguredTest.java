package com.teachdash.llm;

import static com.teachdash.llm.support.LlmTestData.FEATURE;
import static com.teachdash.llm.support.LlmTestData.LONGER_THAN_READ_TIMEOUT;
import static com.teachdash.llm.support.LlmTestData.REQUEST_ARRIVES_READ_TIMEOUT;
import static com.teachdash.llm.support.LlmTestData.count;
import static com.teachdash.llm.support.LlmTestData.properties;
import static com.teachdash.llm.support.LlmTestData.request;
import static com.teachdash.llm.support.LlmTestData.requestWithTexts;
import static com.teachdash.llm.support.LlmTestData.withReadTimeout;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.List;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import com.teachdash.llm.support.LlmLogCapture;
import com.teachdash.llm.support.LlmTestData.Attempt;
import com.teachdash.llm.support.StubLlmServer;
import com.teachdash.llm.support.StubLlmServer.Reply;

import ch.qos.logback.classic.Level;
import io.micrometer.core.instrument.Meter;
import io.micrometer.core.instrument.Tag;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;

/** llm R3-S1 (not configured) and R3-S4 (nothing sensitive in logs or metric tags). */
class HttpLlmClientNotConfiguredTest {

	/** The error line names the exception class by its simple name, for example SocketTimeoutException. */
	private static final String EXCEPTION_CLASS_NAME = "(?s).*\\b[A-Z]\\w*Exception\\b.*";

	@Test
	@DisplayName("[llm/R3-S1] A blank base URL, model or key answers LLM_UNAVAILABLE without a request")
	void blankSettingAnswersUnavailable() {
		try (StubLlmServer stub = new StubLlmServer()) {
			// given
			stub.reply(Reply.completion("Hello", 1, 1));
			String url = stub.baseUrl() + "/v1";
			List<LlmProperties> blanks = List.of(
					properties("", "test-model", "test-key", "max_tokens"),
					properties(url, " ", "test-key", "max_tokens"),
					properties(url, "test-model", "", "max_tokens"));
			List<SimpleMeterRegistry> registries = List.of(
					new SimpleMeterRegistry(), new SimpleMeterRegistry(), new SimpleMeterRegistry());

			// when
			List<Attempt> attempts = List.of(
					Attempt.of(new HttpLlmClient(blanks.get(0), registries.get(0)), request()),
					Attempt.of(new HttpLlmClient(blanks.get(1), registries.get(1)), request()),
					Attempt.of(new HttpLlmClient(blanks.get(2), registries.get(2)), request()));

			// then
			for (int i = 0; i < 3; i++) {
				attempts.get(i).expectError(HttpStatus.SERVICE_UNAVAILABLE, "LLM_UNAVAILABLE");
				assertEquals(1, count(registries.get(i), "llm.calls", "feature", FEATURE, "outcome", "unavailable"));
			}
			assertTrue(stub.requests().isEmpty());
		}
	}

	@Test
	@DisplayName("[llm/R3-S4] No log line or metric tag carries the prompt, images, answer, key or provider body")
	void nothingSensitiveInLogsOrTags() {
		try (StubLlmServer stub = new StubLlmServer(); LlmLogCapture logs = new LlmLogCapture()) {
			// given
			byte[] image = "IMAGE-BYTES-RECOGNISABLE".getBytes(StandardCharsets.UTF_8);
			String imageBase64 = Base64.getEncoder().encodeToString(image);
			SimpleMeterRegistry registry = new SimpleMeterRegistry();
			HttpLlmClient client = new HttpLlmClient(withReadTimeout(
					properties(stub.baseUrl() + "/v1", "test-model", "key-secret-3", "max_tokens"),
					REQUEST_ARRIVES_READ_TIMEOUT), registry);
			HttpLlmClient notConfigured = new HttpLlmClient(
					properties("", "test-model", "key-secret-3", "max_tokens"), registry);
			stub.reply(
					Reply.completion("answer-secret-4", 10, 1),
					Reply.status(503, "{\"error\":\"body-secret-5\"}"),
					Reply.completion("late", 1, 1).delayedBy(LONGER_THAN_READ_TIMEOUT),
					new Reply(200, "text/html", "<html>body-secret-5</html>", Duration.ZERO),
					Reply.completion("answer-secret-4", 10, 1),
					Reply.completion("answer-secret-4", 10, 1));

			// when
			Attempt ok = Attempt.of(client, requestWithTexts("sys-secret-1", "user-secret-2", image, null));
			Attempt unavailable503 = Attempt.of(client, requestWithTexts("sys-secret-1", "user-secret-2", image, null));
			int afterOk = logs.messages(Level.WARN, "HttpLlmClient").size();
			Attempt timeout = Attempt.of(client, requestWithTexts("sys-secret-1", "user-secret-2", image, null));
			List<String> afterTimeout = logs.messages(Level.WARN, "HttpLlmClient");
			Attempt notJson = Attempt.of(client, requestWithTexts("sys-secret-1", "user-secret-2", image, null));
			Attempt rejected = Attempt.of(client,
					requestWithTexts("sys-secret-1", "user-secret-2", image, answer -> false));
			Attempt unconfigured = Attempt.of(notConfigured,
					requestWithTexts("sys-secret-1", "user-secret-2", image, null));

			// then
			ok.expectResponse();
			unavailable503.expectError(HttpStatus.BAD_GATEWAY, "LLM_PROVIDER_ERROR");
			timeout.expectError(HttpStatus.GATEWAY_TIMEOUT, "LLM_TIMEOUT");
			notJson.expectError(HttpStatus.BAD_GATEWAY, "LLM_PROVIDER_ERROR");
			rejected.expectError(HttpStatus.BAD_GATEWAY, "LLM_BAD_ANSWER");
			unconfigured.expectError(HttpStatus.SERVICE_UNAVAILABLE, "LLM_UNAVAILABLE");
			assertEquals(1, afterOk);
			assertTrue(afterOk < afterTimeout.size());
			String error503 = logs.messages(Level.WARN, "HttpLlmClient").get(0);
			assertTrue(error503.contains("provider_error"));
			assertTrue(error503.contains("503"));
			assertTrue(error503.matches(EXCEPTION_CLASS_NAME), error503);
			String timeoutLine = afterTimeout.get(afterTimeout.size() - 1);
			assertTrue(timeoutLine.contains("timeout"));
			assertTrue(timeoutLine.matches(EXCEPTION_CLASS_NAME), timeoutLine);
			List<String> forbidden = List.of("sys-secret-1", "user-secret-2", "IMAGE-BYTES-RECOGNISABLE",
					imageBase64, "key-secret-3", "answer-secret-4", "body-secret-5");
			for (String line : logs.allMessages()) {
				for (String secret : forbidden) {
					assertFalse(line.contains(secret), line);
				}
			}
			for (Meter meter : registry.getMeters()) {
				for (Tag tag : meter.getId().getTags()) {
					for (String secret : forbidden) {
						assertFalse(tag.getValue().contains(secret), tag.toString());
					}
				}
			}
		}
	}
}
