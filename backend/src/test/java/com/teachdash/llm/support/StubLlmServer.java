package com.teachdash.llm.support;

import java.io.IOException;
import java.io.OutputStream;
import java.io.UncheckedIOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * A provider stand-in on an ephemeral port: it records every request and plays the scripted replies in order; the
 * last reply repeats, and with no script it answers 500.
 */
public final class StubLlmServer implements AutoCloseable {

	private static final JsonMapper MAPPER = JsonMapper.builder().build();

	private final HttpServer server;
	private final ExecutorService executor = Executors.newCachedThreadPool();
	private final Deque<Reply> script = new ArrayDeque<>();
	private final List<Recorded> recorded = new ArrayList<>();
	private Reply last;

	public StubLlmServer() {
		try {
			server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
		server.setExecutor(executor);
		server.createContext("/", this::handle);
		server.start();
	}

	public record Reply(
			int status,
			String contentType,
			String body,
			Duration delay,
			Cut cut) {

		public Reply(int status, String contentType, String body, Duration delay) {
			this(status, contentType, body, delay, null);
		}

		public Reply delayedBy(Duration delay) {
			return new Reply(status, contentType, body, delay, cut);
		}

		/** The headers and the first bytes of the body go out at once, the rest after the hold. */
		public Reply holdingBodyAfter(int sentBytes, Duration hold) {
			return new Reply(status, contentType, body, delay, new Cut(sentBytes, hold));
		}

		/** The headers and the first bytes of the body go out, then the connection ends. */
		public Reply breakingBodyAfter(int sentBytes) {
			return new Reply(status, contentType, body, delay, new Cut(sentBytes, null));
		}

		public static Reply json(int status, String body) {
			return new Reply(status, "application/json", body, Duration.ZERO);
		}

		public static Reply completion(String content, int inputTokens, int outputTokens) {
			return json(200, """
					{"choices":[{"message":{"role":"assistant","content":"%s"}}],\
					"usage":{"prompt_tokens":%d,"completion_tokens":%d}}"""
					.formatted(content, inputTokens, outputTokens));
		}

		/** A 200 answer whose content is the raw JSON fragment (for example null) or absent when null. */
		public static Reply completionWithRawContent(String rawContent, int inputTokens, int outputTokens) {
			String content = rawContent == null ? "" : ",\"content\":" + rawContent;
			return json(200, """
					{"choices":[{"message":{"role":"assistant"%s}}],\
					"usage":{"prompt_tokens":%d,"completion_tokens":%d}}"""
					.formatted(content, inputTokens, outputTokens));
		}

		public static Reply completionWithoutUsage(String content) {
			return json(200, """
					{"choices":[{"message":{"role":"assistant","content":"%s"}}]}""".formatted(content));
		}

		public static Reply completionWithoutCompletionTokens(String content, int inputTokens) {
			return json(200, """
					{"choices":[{"message":{"role":"assistant","content":"%s"}}],\
					"usage":{"prompt_tokens":%d}}""".formatted(content, inputTokens));
		}

		public static Reply status(int status, String body) {
			return json(status, body);
		}
	}

	/** Where the body of a reply stops; a null hold means that the rest is never sent. */
	public record Cut(
			int sentBytes,
			Duration hold) {
	}

	/** A request as the stub saw it; header names are lower case. */
	public record Recorded(
			String method,
			String path,
			Map<String, String> headers,
			String body) {

		public JsonNode json() {
			return MAPPER.readTree(body);
		}
	}

	public StubLlmServer reply(Reply... replies) {
		synchronized (this) {
			script.addAll(List.of(replies));
		}
		return this;
	}

	public String baseUrl() {
		return "http://" + InetAddress.getLoopbackAddress().getHostAddress() + ":" + server.getAddress().getPort();
	}

	public synchronized List<Recorded> requests() {
		return List.copyOf(recorded);
	}

	private void handle(HttpExchange exchange) throws IOException {
		byte[] body = exchange.getRequestBody().readAllBytes();
		Map<String, String> headers = new HashMap<>();
		exchange.getRequestHeaders()
				.forEach((name, values) -> headers.put(name.toLowerCase(), String.join(",", values)));
		Reply reply;
		synchronized (this) {
			recorded.add(new Recorded(
					exchange.getRequestMethod(),
					exchange.getRequestURI().getPath(),
					headers,
					new String(body, StandardCharsets.UTF_8)));
			if (!script.isEmpty()) {
				last = script.poll();
			}
			reply = last == null ? Reply.json(500, "{}") : last;
		}
		try {
			Thread.sleep(reply.delay().toMillis());
			byte[] out = reply.body().getBytes(StandardCharsets.UTF_8);
			exchange.getResponseHeaders().add("Content-Type", reply.contentType());
			exchange.sendResponseHeaders(reply.status(), out.length);
			if (reply.cut() == null) {
				exchange.getResponseBody().write(out);
			}
			else {
				writeCut(exchange.getResponseBody(), out, reply.cut());
			}
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
		}
		catch (IOException e) {
			// the client gave up (a timeout test)
		}
		finally {
			exchange.close();
		}
	}

	private static void writeCut(OutputStream response, byte[] body, Cut cut)
			throws IOException, InterruptedException {
		response.write(body, 0, cut.sentBytes());
		// without the flush the server keeps the headers back
		response.flush();
		if (cut.hold() != null) {
			Thread.sleep(cut.hold().toMillis());
			response.write(body, cut.sentBytes(), body.length - cut.sentBytes());
		}
	}

	@Override
	public void close() {
		server.stop(0);
		executor.shutdownNow();
	}
}
