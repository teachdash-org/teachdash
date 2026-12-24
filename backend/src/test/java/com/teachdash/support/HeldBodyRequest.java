package com.teachdash.support;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.locks.LockSupport;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * A JSON request over a raw socket whose body arrives in two parts: the headers and the first bytes at once, the rest
 * when the test sends it. {@link #awaitServerReading()} returns once a server thread is blocked reading that body.
 */
public final class HeldBodyRequest implements AutoCloseable {

	private static final int FIRST_PART = 10;

	private static final Duration LIMIT = Duration.ofSeconds(20);

	private static final Duration POLL = Duration.ofMillis(10);

	private static final JsonMapper MAPPER = JsonMapper.builder().build();

	/** The status and the JSON body of the response. */
	public record Result(
			int status,
			JsonNode body) {

		/** The status, then the code if any and "errors" if the body has that property. */
		public String outcome() {
			String code = body.has("code") ? " " + body.get("code").asString() : "";
			return status + code + (body.has("errors") ? " errors" : "");
		}
	}

	private final Socket socket = new Socket();

	private final byte[] body;

	private final String controller;

	/** Threads that were already reading a body in this controller before this request was sent. */
	private final Set<Long> readersBefore;

	/**
	 * Sends the headers, with the session and CSRF cookies of the client and the whole length of the body, and the
	 * first bytes of the body. The controller is the fully qualified name of the class that handles the request.
	 */
	public HeldBodyRequest(int port, TestClient client, String method, String path, String body, String controller)
			throws IOException {
		this.body = body.getBytes(StandardCharsets.UTF_8);
		this.controller = controller;
		this.readersBefore = readers();
		String xsrf = client.cookie("XSRF-TOKEN");
		String head = method + " " + path + " HTTP/1.1\r\n"
				+ "Host: localhost:" + port + "\r\n"
				+ "Content-Type: application/json\r\n"
				+ "Content-Length: " + this.body.length + "\r\n"
				+ "Cookie: SESSION=" + client.cookie("SESSION") + "; XSRF-TOKEN=" + xsrf + "\r\n"
				+ "X-XSRF-TOKEN: " + xsrf + "\r\n"
				+ "Connection: close\r\n\r\n";
		try {
			socket.connect(new InetSocketAddress("localhost", port), (int) LIMIT.toMillis());
			socket.setSoTimeout((int) LIMIT.toMillis());
			OutputStream out = socket.getOutputStream();
			out.write(head.getBytes(StandardCharsets.ISO_8859_1));
			out.write(this.body, 0, FIRST_PART);
			out.flush();
		}
		catch (IOException e) {
			socket.close();
			throw e;
		}
	}

	/** Waits until a new server thread is inside readNBytes called from com.teachdash for this controller. */
	public void awaitServerReading() {
		long deadline = System.nanoTime() + LIMIT.toNanos();
		while (System.nanoTime() < deadline) {
			Set<Long> readers = readers();
			readers.removeAll(readersBefore);
			if (!readers.isEmpty()) {
				return;
			}
			LockSupport.parkNanos(POLL.toNanos());
		}
		throw new AssertionError("no server thread was reading the body in " + controller + " within " + LIMIT);
	}

	private Set<Long> readers() {
		Set<Long> readers = new HashSet<>();
		for (Map.Entry<Thread, StackTraceElement[]> thread : Thread.getAllStackTraces().entrySet()) {
			StackTraceElement[] stack = thread.getValue();
			boolean reading = Arrays.stream(stack).anyMatch(frame -> "readNBytes".equals(frame.getMethodName()));
			boolean ours = Arrays.stream(stack).anyMatch(frame -> frame.getClassName().equals(controller));
			if (reading && ours) {
				readers.add(thread.getKey().threadId());
			}
		}
		return readers;
	}

	/** Sends the rest of the body and reads the response. */
	public Result finish() throws IOException {
		OutputStream out = socket.getOutputStream();
		out.write(body, FIRST_PART, body.length - FIRST_PART);
		out.flush();
		return read(socket.getInputStream());
	}

	private static Result read(InputStream in) throws IOException {
		String response = new String(in.readAllBytes(), StandardCharsets.ISO_8859_1);
		int end = response.indexOf("\r\n\r\n");
		if (end < 0) {
			throw new AssertionError("no complete response: " + response);
		}
		String headers = response.substring(0, end).toLowerCase(Locale.ROOT);
		int status = Integer.parseInt(headers.substring(9, 12));
		String content = response.substring(end + 4);
		if (headers.contains("transfer-encoding: chunked")) {
			content = dechunk(content);
		}
		byte[] bytes = content.getBytes(StandardCharsets.ISO_8859_1);
		JsonNode json = bytes.length == 0 ? MAPPER.createObjectNode() : MAPPER.readTree(bytes);
		return new Result(status, json);
	}

	private static String dechunk(String chunked) {
		ByteArrayOutputStream out = new ByteArrayOutputStream();
		int at = 0;
		while (true) {
			int lineEnd = chunked.indexOf("\r\n", at);
			int length = Integer.parseInt(chunked.substring(at, lineEnd).trim(), 16);
			if (length == 0) {
				return out.toString(StandardCharsets.ISO_8859_1);
			}
			out.writeBytes(chunked.substring(lineEnd + 2, lineEnd + 2 + length).getBytes(StandardCharsets.ISO_8859_1));
			at = lineEnd + 2 + length + 2;
		}
	}

	@Override
	public void close() throws IOException {
		socket.close();
	}
}
