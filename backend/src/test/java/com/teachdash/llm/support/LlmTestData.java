package com.teachdash.llm.support;

import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.function.Predicate;

import org.springframework.http.HttpStatus;
import org.junit.jupiter.api.Assertions;

import com.teachdash.common.ApiException;
import com.teachdash.llm.LlmClient;
import com.teachdash.llm.LlmImage;
import com.teachdash.llm.LlmProperties;
import com.teachdash.llm.LlmRequest;
import com.teachdash.llm.LlmResponse;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;

/** Test data and small helpers shared by the llm tests. */
public final class LlmTestData {

	public static final String FEATURE = "import";
	/** For a call that expects no timeout: far above a cold first call on a loaded machine. */
	public static final Duration READ_TIMEOUT = Duration.ofSeconds(10);
	/** For a timeout that must happen after the request reached the stub. */
	public static final Duration REQUEST_ARRIVES_READ_TIMEOUT = Duration.ofSeconds(2);
	/** For a timeout that may happen even before the request reached the stub. */
	public static final Duration SHORT_READ_TIMEOUT = Duration.ofMillis(200);
	/** Costs no time: closing the stub ends the wait. */
	public static final Duration LONGER_THAN_READ_TIMEOUT = Duration.ofSeconds(30);

	private LlmTestData() {
	}

	public static LlmProperties properties(String baseUrl) {
		return properties(baseUrl, "test-model", "test-key", "max_tokens");
	}

	public static LlmProperties properties(String baseUrl, String model, String apiKey, String maxTokensField) {
		return properties(baseUrl, model, apiKey, maxTokensField, "", "");
	}

	public static LlmProperties properties(String baseUrl, String model, String apiKey, String maxTokensField,
			String modelTranslation, String modelImport) {
		return new LlmProperties(baseUrl, model, apiKey, Duration.ofSeconds(2), READ_TIMEOUT, maxTokensField,
				modelTranslation, modelImport);
	}

	public static LlmProperties withReadTimeout(LlmProperties properties, Duration readTimeout) {
		return new LlmProperties(properties.baseUrl(), properties.model(), properties.apiKey(),
				properties.connectTimeout(), readTimeout, properties.maxTokensField(), properties.modelTranslation(),
				properties.modelImport());
	}

	public static LlmRequest request() {
		return request(null);
	}

	public static LlmRequest request(Predicate<String> validator) {
		return new LlmRequest(
				"You grade homework.",
				"Grade this.",
				List.of(),
				300,
				FEATURE,
				UUID.randomUUID(),
				validator);
	}

	public static LlmRequest requestWithImages(byte[] first, byte[] second) {
		return new LlmRequest(
				"You grade homework.",
				"Grade this.",
				List.of(new LlmImage(first, "image/png"), new LlmImage(second, "image/jpeg")),
				300,
				FEATURE,
				UUID.randomUUID(),
				null);
	}

	public static LlmRequest requestWithTexts(String systemText, String userText, byte[] image,
			Predicate<String> validator) {
		return new LlmRequest(
				systemText,
				userText,
				List.of(new LlmImage(image, "image/png")),
				300,
				FEATURE,
				UUID.randomUUID(),
				validator);
	}

	/** The value of a counter with the tags (name, value pairs), or 0 when there is none. */
	public static double count(MeterRegistry registry, String name, String... tags) {
		Counter counter = registry.find(name).tags(tags).counter();
		return counter == null ? 0 : counter.count();
	}

	/** The outcome of one call, kept so that a missing behaviour fails at the assertion and not in the when step. */
	public record Attempt(
			LlmResponse response,
			ApiException error) {

		public static Attempt of(LlmClient client, LlmRequest request) {
			try {
				return new Attempt(client.complete(request), null);
			}
			catch (ApiException e) {
				return new Attempt(null, e);
			}
		}

		public LlmResponse expectResponse() {
			if (error != null) {
				Assertions.fail("expected an answer but got " + error.status() + " " + error.code());
			}
			return response;
		}

		public ApiException expectError() {
			if (error == null) {
				Assertions.fail("expected an error but got the answer " + response);
			}
			return error;
		}

		public void expectError(HttpStatus status, String code) {
			ApiException e = expectError();
			Assertions.assertEquals(status, e.status());
			Assertions.assertEquals(code, e.code());
		}
	}
}
