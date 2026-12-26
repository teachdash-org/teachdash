package com.teachdash.live.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.BooleanSupplier;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.session.Session;
import org.springframework.session.SessionRepository;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import com.teachdash.accounts.domain.User;
import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.live.domain.LiveEventHub.StreamRequest;
import com.teachdash.live.persistence.LiveSessionRepository;
import com.teachdash.live.persistence.LiveSessionRepository.SessionRow;
import com.teachdash.live.persistence.LiveSessionRepository.StateRow;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** The hub with a mocked database, forcing a reconnect during a state change (live-lesson R8-S8). */
class InProcessLiveEventHubReconnectStateTest {

	private static final Duration BOUND = Duration.ofSeconds(5);

	private static final JsonMapper JSON = JsonMapper.builder().build();

	private final UUID sessionId = UUID.randomUUID();

	private final UUID lessonId = UUID.randomUUID();

	private final UUID teacherId = UUID.randomUUID();

	@RestController
	class Probe {

		private final LiveEventHub hub;

		Probe(LiveEventHub hub) {
			this.hub = hub;
		}

		@GetMapping("/stream")
		SseEmitter stream() {
			return hub.open(new StreamRequest(teacherId, sessionId, lessonId, false, "http-session", 0));
		}
	}

	private record Sent(
			String name,
			JsonNode data) {
	}

	private static List<Sent> events(MvcResult result) throws Exception {
		List<Sent> events = new ArrayList<>();
		String content = result.getResponse().getContentAsString();
		int end = content.lastIndexOf("\n\n");
		String complete = end < 0 ? "" : content.substring(0, end + 2);
		for (String block : complete.split("\n\n")) {
			String name = null;
			String data = null;
			for (String line : block.split("\n")) {
				if (line.startsWith("event:")) {
					name = line.substring("event:".length()).trim();
				}
				else if (line.startsWith("data:")) {
					data = line.substring("data:".length());
				}
			}
			if (name != null && data != null && !("ping".equals(name) && "{}".equals(data))) {
				events.add(new Sent(name, JSON.readTree(data)));
			}
		}
		return events;
	}

	private static List<Sent> eventsOf(MvcResult result) {
		try {
			return events(result);
		}
		catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}

	private static boolean await(BooleanSupplier condition) throws InterruptedException {
		long deadline = System.nanoTime() + BOUND.toNanos();
		while (System.nanoTime() < deadline) {
			if (condition.getAsBoolean()) {
				return true;
			}
			Thread.sleep(20);
		}
		return condition.getAsBoolean();
	}

	private static boolean carries(Sent event, UUID part, UUID item) {
		return part.toString().equals(event.data().path("partId").asString(null))
				&& item.toString().equals(event.data().path("itemId").asString(null));
	}

	@Test
	@DisplayName("[live-lesson/R8-S8] A stream opened while a state change is being sent ends on the latest state")
	void aStreamOpenedDuringAStateChangeEndsOnTheLatestState() throws Exception {
		// given a stored state A read by the first stream, and a publisher of the change to B that is inside the
		// state step of that stream's last-sent state, waiting to read
		UUID partA = UUID.randomUUID();
		UUID itemA = UUID.randomUUID();
		UUID partB = UUID.randomUUID();
		UUID itemB = UUID.randomUUID();
		StateRow stateA = new StateRow(partA, itemA, Instant.now());
		StateRow stateB = new StateRow(partB, itemB, Instant.now());
		AtomicInteger reads = new AtomicInteger();
		CountDownLatch publisherInside = new CountDownLatch(1);
		CountDownLatch publisherGo = new CountDownLatch(1);
		CountDownLatch publisherRead = new CountDownLatch(1);
		AtomicReference<Thread> publisherThread = new AtomicReference<>();
		AtomicBoolean holdParticipants = new AtomicBoolean();
		CountDownLatch newStreamHeld = new CountDownLatch(1);
		CountDownLatch newStreamGo = new CountDownLatch(1);

		Clock clock = Clock.systemUTC();
		LiveSessionProperties properties = new LiveSessionProperties(10, Duration.ofHours(12), Duration.ofHours(1), 50);
		User user = mock(User.class);
		when(user.isActive()).thenReturn(true);
		when(user.getSessionVersion()).thenReturn(0);
		UserRepository users = mock(UserRepository.class);
		when(users.findById(any())).thenReturn(Optional.of(user));
		@SuppressWarnings("unchecked")
		SessionRepository<Session> httpSessions = mock(SessionRepository.class);
		when(httpSessions.findById(any())).thenReturn(mock(Session.class));
		LiveSessionRepository repository = mock(LiveSessionRepository.class);
		when(repository.findById(sessionId)).thenReturn(
				Optional.of(new SessionRow(sessionId, UUID.randomUUID(), lessonId, clock.instant(), null)));
		// read 1: the first stream; read 2: the publisher, blocked, then B; read 3: the new stream, A; later reads: B
		when(repository.findState(sessionId)).thenAnswer(call -> {
			int read = reads.incrementAndGet();
			if (read == 2) {
				publisherThread.set(Thread.currentThread());
				publisherInside.countDown();
				assertTrue(publisherGo.await(BOUND.toMillis(), TimeUnit.MILLISECONDS), "the publisher was not let go");
				publisherRead.countDown();
				return Optional.of(stateB);
			}
			return Optional.of(read <= 3 ? stateA : stateB);
		});
		when(repository.findParticipants(sessionId)).thenAnswer(call -> {
			if (holdParticipants.get()) {
				newStreamHeld.countDown();
				assertTrue(newStreamGo.await(BOUND.toMillis(), TimeUnit.MILLISECONDS), "the new stream was not let go");
			}
			return List.of();
		});
		InProcessLiveEventHub hub = new InProcessLiveEventHub(properties, users, httpSessions, repository, clock);
		hub.start();
		try {
			MockMvc mvc = MockMvcBuilders.standaloneSetup(new Probe(hub)).build();
			MvcResult first = mvc.perform(get("/stream")).andExpect(request().asyncStarted()).andReturn();
			assertTrue(await(() -> !eventsOf(first).isEmpty()), "no state event on the first stream");
			hub.stateChanged(sessionId);
			assertTrue(publisherInside.await(BOUND.toMillis(), TimeUnit.MILLISECONDS), "the publisher did not read");
			// and the first stream closed, so its last-sent state is dropped
			first.getRequest().getAsyncContext().complete();
			assertTrue(await(() -> hub.openStreams(teacherId) == 0), "the first stream did not close");

			// when a new stream opens, reads the stored state A and is held before it sends it, and the publisher
			// then continues and finishes
			holdParticipants.set(true);
			MvcResult second = mvc.perform(get("/stream")).andExpect(request().asyncStarted()).andReturn();
			assertTrue(newStreamHeld.await(BOUND.toMillis(), TimeUnit.MILLISECONDS), "the new stream was not held");
			publisherGo.countDown();
			assertTrue(publisherRead.await(BOUND.toMillis(), TimeUnit.MILLISECONDS), "the publisher did not read");
			// the publisher has finished its publish when it waits for the monitor of the new last-sent state, which
			// the held new stream owns
			assertTrue(await(() -> publisherThread.get().getState() == Thread.State.BLOCKED),
					"the publisher did not reach the new last-sent state");
			newStreamGo.countDown();

			// then the new stream gets state, then state-changed with B, and its last event is B and never A
			assertTrue(await(() -> {
				List<Sent> sent = eventsOf(second);
				return !sent.isEmpty() && carries(sent.get(sent.size() - 1), partB, itemB);
			}), "the new stream did not end on B: " + eventsOf(second).stream().map(Sent::name).toList() + " "
					+ eventsOf(second).stream().map(event -> event.data().path("partId").asString()).toList());
			List<Sent> sent = eventsOf(second);
			assertEquals("state", sent.get(0).name());
			assertTrue(sent.stream().skip(1).allMatch(event -> event.name().equals("state-changed")));
		}
		finally {
			newStreamGo.countDown();
			publisherGo.countDown();
			hub.stop();
		}
	}
}
