package com.teachdash.live.support;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * One Server-Sent Events request read over HTTP/1.1 on a separate thread. Lines go into a queue, are parsed into
 * events and comments, and every wait has a bounded timeout. Close it in a finally block or a try-with-resources.
 * The heartbeat, an event named {@code ping} with data exactly {@code {}}, is returned as a {@link Comment} item, so
 * the waits for events skip it and the "comments" of the wait methods are heartbeats.
 */
public final class SseStream implements AutoCloseable {

	/** The default bound of every wait. */
	public static final Duration WAIT = Duration.ofSeconds(10);

	private static final JsonMapper JSON = JsonMapper.builder().build();

	/** One item read from the stream. */
	public sealed interface Item permits Event, Comment, Closed {
	}

	/** An event with its name and data. */
	public record Event(
			String name,
			String data) implements Item {

		public JsonNode json() {
			return JSON.readTree(data);
		}
	}

	/**
	 * A heartbeat: a ping event (text {@code ping}) or a comment line (text is the line); terminated is true when an
	 * empty line follows it.
	 */
	public record Comment(
			String text,
			boolean terminated) implements Item {
	}

	/** The server closed the connection. */
	public record Closed() implements Item {
	}

	private static final String END = "\u0000END";

	private final HttpClient client = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).build();

	private final BlockingQueue<String> lines = new LinkedBlockingQueue<>();

	private final List<String> rawLines = new CopyOnWriteArrayList<>();

	private final CompletableFuture<HttpResponse<InputStream>> response = new CompletableFuture<>();

	private final Thread reader;

	private final StringBuilder eventName = new StringBuilder();

	private final StringBuilder eventData = new StringBuilder();

	private boolean hasFields;

	private String pendingComment;

	private boolean closedSeen;

	private volatile InputStream body;

	private volatile boolean presenceVisible;

	private SseStream(
			String url,
			String sessionCookie,
			Map<String, String> headers,
			Duration wait) {
		HttpRequest.Builder request = HttpRequest.newBuilder(URI.create(url))
				.header("Accept", "text/event-stream")
				.GET();
		if (sessionCookie != null) {
			request.header("Cookie", "SESSION=" + sessionCookie);
		}
		headers.forEach(request::header);
		HttpRequest built = request.build();
		reader = new Thread(() -> read(built), "sse-reader");
		reader.setDaemon(true);
		reader.start();
		try {
			response.get(wait.toMillis(), TimeUnit.MILLISECONDS);
		}
		catch (TimeoutException e) {
			close();
			throw new AssertionError("no response headers within " + wait, e);
		}
		catch (Exception e) {
			close();
			throw new AssertionError("the stream request failed: " + e, e);
		}
	}

	/**
	 * By default the stream skips {@code presence-changed} events, so the tests of other events read "no other event" and
	 * "the next event" as before; the presence tests call this to read them.
	 */
	public SseStream showPresence() {
		presenceVisible = true;
		return this;
	}

	/** Opens the stream with the SESSION cookie (null sends none) and waits for the response headers. */
	public static SseStream open(
			int port,
			String path,
			String sessionCookie,
			Map<String, String> headers) {
		return new SseStream("http://localhost:" + port + path, sessionCookie, headers, WAIT);
	}

	private void read(HttpRequest request) {
		try {
			HttpResponse<InputStream> result = client.send(request, HttpResponse.BodyHandlers.ofInputStream());
			body = result.body();
			response.complete(result);
			try (BufferedReader in = new BufferedReader(new InputStreamReader(body, StandardCharsets.UTF_8))) {
				String line;
				while ((line = in.readLine()) != null) {
					rawLines.add(line);
					lines.add(line);
				}
			}
		}
		catch (IOException e) {
			response.completeExceptionally(e);
		}
		catch (InterruptedException e) {
			response.completeExceptionally(e);
			Thread.currentThread().interrupt();
		}
		finally {
			lines.add(END);
		}
	}

	private HttpResponse<InputStream> headers() {
		return response.join();
	}

	public int status() {
		return headers().statusCode();
	}

	/** The first value of the response header, or null. */
	public String header(String name) {
		return headers().headers().firstValue(name).orElse(null);
	}

	public String contentType() {
		return header("Content-Type");
	}

	/** Every line read so far, without line terminators. */
	public List<String> rawLines() {
		return List.copyOf(rawLines);
	}

	/** The next item within the timeout, or null when nothing came. */
	public Item poll(Duration timeout) {
		if (closedSeen) {
			return new Closed();
		}
		long deadline = System.nanoTime() + timeout.toNanos();
		while (true) {
			long left = deadline - System.nanoTime();
			String line;
			try {
				line = lines.poll(Math.max(left, 0), TimeUnit.NANOSECONDS);
			}
			catch (InterruptedException e) {
				Thread.currentThread().interrupt();
				throw new AssertionError("interrupted while reading the stream", e);
			}
			if (line == null) {
				return null;
			}
			Item item = parse(line);
			if (item != null) {
				return item;
			}
		}
	}

	private Item parse(String line) {
		if (END.equals(line)) {
			closedSeen = true;
			if (pendingComment != null) {
				String text = pendingComment;
				pendingComment = null;
				return new Comment(text, false);
			}
			return new Closed();
		}
		if (line.isEmpty()) {
			if (pendingComment != null) {
				String text = pendingComment;
				pendingComment = null;
				return new Comment(text, true);
			}
			if (hasFields) {
				Event event = new Event(eventName.toString(), eventData.toString());
				eventName.setLength(0);
				eventData.setLength(0);
				hasFields = false;
				if ("ping".equals(event.name()) && "{}".equals(event.data())) {
					return new Comment(event.name(), true);
				}
				if (!presenceVisible && "presence-changed".equals(event.name())) {
					return null;
				}
				return event;
			}
			return null;
		}
		Item flushed = null;
		if (pendingComment != null) {
			flushed = new Comment(pendingComment, false);
			pendingComment = null;
		}
		if (line.startsWith(":")) {
			pendingComment = line;
		}
		else if (line.startsWith("event:")) {
			eventName.append(line.substring(6).strip());
			hasFields = true;
		}
		else if (line.startsWith("data:")) {
			if (!eventData.isEmpty()) {
				eventData.append('\n');
			}
			String data = line.substring(5);
			eventData.append(data.startsWith(" ") ? data.substring(1) : data);
			hasFields = true;
		}
		return flushed;
	}

	/** The next event within the timeout, skipping heartbeats; fails when the stream closes or nothing comes. */
	public Event awaitEvent(Duration timeout) {
		long deadline = System.nanoTime() + timeout.toNanos();
		while (true) {
			Item item = poll(Duration.ofNanos(Math.max(deadline - System.nanoTime(), 0)));
			if (item == null) {
				throw new AssertionError("no event within " + timeout + "; lines " + rawLines);
			}
			if (item instanceof Event event) {
				return event;
			}
			if (item instanceof Closed) {
				throw new AssertionError("the stream closed before an event; lines " + rawLines);
			}
		}
	}

	public Event awaitEvent() {
		return awaitEvent(WAIT);
	}

	/** The next event, which must have the given name; heartbeats are skipped. */
	public Event awaitEvent(String name, Duration timeout) {
		Event event = awaitEvent(timeout);
		if (!name.equals(event.name())) {
			throw new AssertionError("expected event " + name + " but got " + event.name() + " " + event.data());
		}
		return event;
	}

	public Event awaitEvent(String name) {
		return awaitEvent(name, WAIT);
	}

	/** Reads until the server closes the stream; returns what came before the close. Fails on a timeout. */
	public List<Item> awaitClosed(Duration timeout) {
		List<Item> seen = new ArrayList<>();
		long deadline = System.nanoTime() + timeout.toNanos();
		while (true) {
			Item item = poll(Duration.ofNanos(Math.max(deadline - System.nanoTime(), 0)));
			if (item == null) {
				throw new AssertionError("the stream was not closed within " + timeout + "; seen " + seen);
			}
			if (item instanceof Closed) {
				return seen;
			}
			seen.add(item);
		}
	}

	public List<Item> awaitClosed() {
		return awaitClosed(WAIT);
	}

	/** Reads items for the whole duration, or until the stream closes (the last item is then Closed). */
	public List<Item> readFor(Duration duration) {
		List<Item> seen = new ArrayList<>();
		long deadline = System.nanoTime() + duration.toNanos();
		while (true) {
			long left = deadline - System.nanoTime();
			if (left <= 0) {
				return seen;
			}
			Item item = poll(Duration.ofNanos(left));
			if (item == null) {
				return seen;
			}
			seen.add(item);
			if (item instanceof Closed) {
				return seen;
			}
		}
	}

	/**
	 * A quiet window: first drains what is already queued (it came before this read began), then reads until the
	 * given number of further heartbeats came and the floor of real time has passed. Returns every item read; the last
	 * is Closed when the stream closed. Fails when the heartbeats did not arrive within the timeout.
	 */
	public List<Item> readThroughComments(int count, Duration floor, Duration timeout) {
		List<Item> seen = new ArrayList<>();
		long start = System.nanoTime();
		long deadline = start + timeout.toNanos();
		long floorEnd = start + floor.toNanos();
		Item queued;
		while ((queued = poll(Duration.ZERO)) != null) {
			seen.add(queued);
			if (queued instanceof Closed) {
				return seen;
			}
		}
		long comments = 0;
		while (comments < count || System.nanoTime() < floorEnd) {
			long limit = comments < count ? deadline : Math.min(deadline, floorEnd);
			Item item = poll(Duration.ofNanos(Math.max(limit - System.nanoTime(), 0)));
			if (item == null) {
				if (comments < count) {
					throw new AssertionError(
							"only " + comments + " of " + count + " comments within " + timeout + "; seen " + seen);
				}
				continue;
			}
			seen.add(item);
			if (item instanceof Closed) {
				return seen;
			}
			if (item instanceof Comment) {
				comments++;
			}
		}
		return seen;
	}

	/** Reads until the given number of heartbeats came, within the timeout; returns every item read. */
	public List<Item> awaitComments(int count, Duration timeout) {
		List<Item> seen = new ArrayList<>();
		long deadline = System.nanoTime() + timeout.toNanos();
		long comments = 0;
		while (comments < count) {
			Item item = poll(Duration.ofNanos(Math.max(deadline - System.nanoTime(), 0)));
			if (item == null) {
				throw new AssertionError("only " + comments + " comments within " + timeout + "; seen " + seen);
			}
			seen.add(item);
			if (item instanceof Closed) {
				throw new AssertionError("the stream closed after " + comments + " comments; seen " + seen);
			}
			if (item instanceof Comment) {
				comments++;
			}
		}
		return seen;
	}

	/** True once the reader has seen the end of the stream and the queue is drained of items. */
	public boolean isClosed() {
		return closedSeen;
	}

	/** The whole body read until the end, for a non-stream (error) response; fails on a timeout. */
	public String bodyText(Duration timeout) {
		awaitClosed(timeout);
		return String.join("\n", rawLines);
	}

	public String bodyText() {
		return bodyText(WAIT);
	}

	/** The body of an error response parsed as JSON. */
	public JsonNode problem() {
		return JSON.readTree(bodyText());
	}

	public boolean isEventStream() {
		return contentType() != null && contentType().startsWith("text/event-stream");
	}

	@Override
	public void close() {
		InputStream open = body;
		if (open != null) {
			try {
				open.close();
			}
			catch (IOException e) {
				// closing a broken stream is not an error
			}
		}
		reader.interrupt();
		client.shutdownNow();
	}
}
