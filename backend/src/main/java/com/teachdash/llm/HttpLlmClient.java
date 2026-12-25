package com.teachdash.llm;

import java.io.IOException;
import java.net.SocketTimeoutException;
import java.net.http.HttpClient;
import java.net.http.HttpTimeoutException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.client.ResourceAccessException;

import com.teachdash.common.ApiException;

import io.micrometer.core.instrument.MeterRegistry;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Calls an OpenAI-compatible chat completions endpoint; no provider text reaches errors or logs. */
@Component
public class HttpLlmClient implements LlmClient {

	private static final Logger log = LoggerFactory.getLogger(HttpLlmClient.class);

	private final LlmProperties properties;
	private final MeterRegistry meters;
	private final JsonMapper mapper = JsonMapper.builder().build();
	private final RestClient restClient;

	public HttpLlmClient(LlmProperties properties, MeterRegistry meters) {
		this.properties = properties;
		this.meters = meters;
		HttpClient httpClient = HttpClient.newBuilder()
				.version(HttpClient.Version.HTTP_1_1)
				.connectTimeout(properties.connectTimeout())
				.build();
		JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(httpClient);
		factory.setReadTimeout(properties.readTimeout());
		this.restClient = RestClient.builder().requestFactory(factory).build();
	}

	@Override
	public LlmResponse complete(LlmRequest request) {
		String feature = request.feature() == null ? "unknown" : request.feature();
		if (!properties.configured(request.feature())) {
			meters.counter("llm.calls", "feature", feature, "outcome", "unavailable").increment();
			throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "LLM_UNAVAILABLE");
		}
		String outcome = "provider_error";
		try {
			LlmResponse response = attempt(request, feature);
			outcome = "ok";
			return response;
		}
		catch (LlmBadAnswerException e) {
			outcome = "bad_answer";
			log.warn("LLM call failed: outcome={} status=- exception={}", outcome, e.getClass().getName());
			throw e;
		}
		catch (LlmFailure failure) {
			outcome = failure.timeout ? "timeout" : "provider_error";
			log.warn("LLM call failed: outcome={} status={} exception={}", outcome, failure.httpStatus,
					failure.exceptionClass);
			HttpStatus status = failure.timeout ? HttpStatus.GATEWAY_TIMEOUT : HttpStatus.BAD_GATEWAY;
			String code = failure.timeout ? "LLM_TIMEOUT" : "LLM_PROVIDER_ERROR";
			throw failure.answered
					? new LlmAnsweredException(status, code, failure.inputTokens, failure.outputTokens)
					: new ApiException(status, code);
		}
		finally {
			meters.counter("llm.calls", "feature", feature, "outcome", outcome).increment();
		}
	}

	private LlmResponse attempt(LlmRequest request, String feature) {
		Reported first = send(request, feature);
		if (accepted(request, first)) {
			return new LlmResponse(first.answer, first.inputTokens, first.outputTokens);
		}
		Reported second;
		try {
			second = send(request, feature);
		}
		catch (LlmFailure failure) {
			failure.addTokens(first.inputTokens, first.outputTokens);
			throw failure;
		}
		int input = cappedSum(first.inputTokens, second.inputTokens);
		int output = cappedSum(first.outputTokens, second.outputTokens);
		if (accepted(request, second)) {
			return new LlmResponse(second.answer, input, output);
		}
		throw new LlmBadAnswerException(input, output);
	}

	private static int cappedSum(int a, int b) {
		return (int) Math.min((long) a + b, Integer.MAX_VALUE);
	}

	private static boolean accepted(LlmRequest request, Reported reported) {
		if (request.validator() == null) {
			return true;
		}
		try {
			return request.validator().test(reported.answer);
		}
		catch (RuntimeException e) {
			return false;
		}
	}

	private Reported send(LlmRequest request, String feature) {
		String body = body(request);
		String text;
		long startNanos = System.nanoTime();
		try {
			text = restClient.post()
					.uri(properties.baseUrl().replaceFirst("/$", "") + "/chat/completions")
					.contentType(MediaType.APPLICATION_JSON)
					.headers(headers -> headers.setBearerAuth(properties.apiKey()))
					.body(body)
					.retrieve()
					.body(String.class);
		}
		catch (RestClientResponseException e) {
			throw new LlmFailure(false, e.getStatusCode().value(), e);
		}
		catch (ResourceAccessException e) {
			throw new LlmFailure(isTimeout(e), null, e);
		}
		catch (RestClientException e) {
			throw new LlmFailure(reachedReadTimeout(startNanos), null, e);
		}
		catch (IllegalArgumentException e) {
			throw new LlmFailure(false, null, e);
		}
		try {
			JsonNode root = mapper.readTree(text == null ? "" : text);
			JsonNode usage = root.path("usage");
			JsonNode promptTokens = usage.path("prompt_tokens");
			JsonNode completionTokens = usage.path("completion_tokens");
			if (!promptTokens.canConvertToInt()
					|| !completionTokens.canConvertToInt()
					|| !promptTokens.isIntegralNumber()
					|| !completionTokens.isIntegralNumber()
					|| promptTokens.asInt() < 0
					|| completionTokens.asInt() < 0) {
				throw new LlmFailure(false, 200, new IllegalStateException());
			}
			int input = promptTokens.asInt();
			int output = completionTokens.asInt();
			meters.counter("llm.tokens", "feature", feature, "kind", "input").increment(input);
			meters.counter("llm.tokens", "feature", feature, "kind", "output").increment(output);
			JsonNode content = root.path("choices").path(0).path("message").path("content");
			if (!content.isString() || content.asString().isBlank()) {
				LlmFailure failure = new LlmFailure(false, 200, new IllegalStateException());
				failure.addTokens(input, output);
				throw failure;
			}
			return new Reported(content.asString(), input, output);
		}
		catch (JacksonException e) {
			throw new LlmFailure(false, 200, e);
		}
	}

	// A read timeout after the headers has no exception type of its own, only the elapsed time tells it.
	private boolean reachedReadTimeout(long startNanos) {
		Duration elapsed = Duration.ofNanos(System.nanoTime() - startNanos);
		return elapsed.toMillis() >= properties.readTimeout().toMillis();
	}

	private String body(LlmRequest request) {
		List<Object> parts = new ArrayList<>();
		parts.add(Map.of("type", "text", "text", request.userText()));
		for (LlmImage image : request.images()) {
			String url = "data:" + image.mediaType() + ";base64,"
					+ Base64.getEncoder().encodeToString(image.bytes());
			parts.add(Map.of("type", "image_url", "image_url", Map.of("url", url)));
		}
		Map<String, Object> body = new LinkedHashMap<>();
		body.put("model", properties.modelFor(request.feature()));
		body.put(properties.maxTokensField(), request.maxOutputTokens());
		body.put("messages", List.of(
				Map.of("role", "system", "content", request.systemText()),
				Map.of("role", "user", "content", parts)));
		return mapper.writeValueAsString(body);
	}

	private static boolean isTimeout(ResourceAccessException e) {
		for (Throwable cause = e.getCause(); cause != null; cause = cause.getCause()) {
			if (cause instanceof SocketTimeoutException || cause instanceof HttpTimeoutException) {
				return true;
			}
		}
		return false;
	}

	private record Reported(
			String answer,
			int inputTokens,
			int outputTokens) {
	}

	private static final class LlmFailure extends RuntimeException {

		private final boolean timeout;
		private final String httpStatus;
		private final String exceptionClass;
		/** Whether an attempt got a provider answer, and the tokens of such attempts. */
		private boolean answered;
		private int inputTokens;
		private int outputTokens;

		LlmFailure(boolean timeout, Integer httpStatus, Throwable cause) {
			super(null, null, false, false);
			this.timeout = timeout;
			this.httpStatus = httpStatus == null ? "-" : String.valueOf(httpStatus);
			this.exceptionClass = cause.getClass().getName();
		}

		void addTokens(int input, int output) {
			answered = true;
			inputTokens = cappedSum(inputTokens, input);
			outputTokens = cappedSum(outputTokens, output);
		}
	}
}
