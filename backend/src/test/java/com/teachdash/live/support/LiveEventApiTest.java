package com.teachdash.live.support;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.springframework.beans.factory.annotation.Value;

import com.teachdash.items.support.FreeTextPayloads;
import com.teachdash.items.support.GapFillPayloads;
import com.teachdash.live.support.SseStream.Event;
import com.teachdash.live.support.SseStream.Item;
import com.teachdash.media.support.LogCapture;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Base of the live event stream tests: opens streams with the login of a test client and closes them after each test. */
public abstract class LiveEventApiTest extends LiveSessionApiTest {

	protected static final String STUDENT_EVENTS = "/api/student/live-session/events";

	private static final Set<String> ENDED_EVENT_KEYS = Set.of("sessionId", "endedAt");

	private static final JsonMapper MAPPER = JsonMapper.builder().build();

	/** The heartbeat of the test profile. */
	@Value("${teachdash.live.heartbeat}")
	protected Duration heartbeat;

	private final List<SseStream> opened = new ArrayList<>();

	protected static String teacherEvents(Object sessionId) {
		return START + "/" + sessionId + "/events";
	}

	/** Opens a stream with the SESSION cookie of the client and waits for the response headers. */
	protected SseStream stream(TestClient client, String path) {
		return stream(client, path, Map.of());
	}

	protected SseStream stream(TestClient client, String path, Map<String, String> headers) {
		SseStream stream = SseStream.open(port, path, client.cookie("SESSION"), headers);
		opened.add(stream);
		return stream;
	}

	/** The least real time of every "nothing came" window. */
	protected static final Duration QUIET_FLOOR = Duration.ofSeconds(1);

	/** The time a number of heartbeats take, plus the usual bound for scheduling delay. */
	protected Duration heartbeats(int count) {
		return heartbeat.multipliedBy(count).plus(SseStream.WAIT);
	}

	@AfterEach
	void closeStreams() {
		opened.forEach(SseStream::close);
		opened.clear();
	}

	/** A part with one gap-fill item with the gap "went". */
	protected UUID gapFillItem(UUID teacher, UUID lesson, int position) {
		UUID part = createPart(teacher, lesson, "Practice " + position, position);
		return createItem(teacher, part, "gap-fill", GapFillPayloads.json(GapFillPayloads.payload(
				GapFillPayloads.text("I "), GapFillPayloads.gap("went"))), 1);
	}

	/** A part with one free-text item. */
	protected UUID freeTextItem(UUID teacher, UUID lesson, int position, String prompt) {
		UUID part = createPart(teacher, lesson, "Part " + position, position);
		return createItem(teacher, part, "free-text", FreeTextPayloads.json(FreeTextPayloads.payload(prompt)), 1);
	}

	/** The existing answer endpoint, with the body as is. */
	protected static Response submitAnswer(TestClient client, UUID course, UUID lesson, UUID item, String body) {
		return client.put("/api/student/courses/" + course + "/lessons/" + lesson + "/items/" + item + "/answer",
				body);
	}

	/** The body of a gap-fill answer. */
	protected static String gapAnswer(String... values) {
		return MAPPER.writeValueAsString(Map.of("answer", List.of(values)));
	}

	/** The body of a free-text answer. */
	protected static String textAnswer(String text) {
		return MAPPER.writeValueAsString(Map.of("answer", text));
	}

	/** The event is ended with exactly sessionId and endedAt; returns the end time. */
	protected static Instant assertEnded(Event event, UUID session) {
		assertEquals("ended", event.name());
		JsonNode data = event.json();
		assertEquals(ENDED_EVENT_KEYS, keys(data));
		assertEquals(session.toString(), data.get("sessionId").asString());
		return Instant.parse(data.get("endedAt").asString());
	}

	/** The event has the name and exactly studentId in its data; returns the student. */
	protected static UUID studentOf(Event event, String name) {
		assertEquals(name, event.name(), event.data());
		JsonNode data = event.json();
		assertEquals(Set.of("studentId"), keys(data), event.data());
		return UUID.fromString(data.get("studentId").asString());
	}

	/** Reads until the server closes the stream within the bound; the items before the close hold no event. */
	protected void assertClosedWithNoEvent(SseStream stream, Duration within) {
		List<Item> before = stream.awaitClosed(within);
		assertTrue(before.stream().noneMatch(Event.class::isInstance), before.toString());
	}

	/** The items of a quiet window: what is queued, then three more keepalive comments and at least a second of real time. */
	protected List<Item> readQuiet(SseStream stream) {
		return stream.readThroughComments(3, QUIET_FLOOR, heartbeats(3));
	}

	/** Reads for a few heartbeats; no event came and the stream stayed open. */
	protected void assertOpenAndQuiet(SseStream stream) {
		List<Item> items = readQuiet(stream);
		assertTrue(items.stream().noneMatch(Event.class::isInstance), items.toString());
		assertTrue(items.stream().noneMatch(SseStream.Closed.class::isInstance), "the stream was closed");
	}

	/** The 429 or 404 answer of a stream request is a problem+json of the code and has no errors property. */
	protected static JsonNode assertProblemWithoutErrors(SseStream response, int status, String code) {
		assertEquals(status, response.status());
		assertTrue(response.contentType().startsWith("application/problem+json"), response.contentType());
		JsonNode problem = response.problem();
		assertEquals(code, problem.get("code").asString());
		assertFalse(problem.has("errors"));
		return problem;
	}

	protected static String closeLine(LogCapture log, UUID session) throws InterruptedException {
		String prefix = "Live stream closed for session " + session;
		for (int i = 0; i < 100; i++) {
			String line = log.infoMessages("InProcessLiveEventHub").stream()
					.filter(message -> message.startsWith(prefix))
					.findFirst().orElse(null);
			if (line != null) {
				return line;
			}
			Thread.sleep(100);
		}
		return null;
	}
}
