package com.teachdash.live.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.BooleanSupplier;
import java.util.stream.IntStream;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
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
import com.teachdash.support.MutableClock;

import jakarta.servlet.Filter;
import jakarta.servlet.ServletOutputStream;
import jakarta.servlet.WriteListener;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpServletResponseWrapper;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The hub with a mocked database: the stored state is a value the test changes, and a stream is read from the body of a
 * MockMvc response (design decisions 4 and 7, D15, D16).
 */
class InProcessLiveEventHubStateTest {

	private static final Duration BOUND = Duration.ofSeconds(5);

	private static final JsonMapper JSON = JsonMapper.builder().build();

	private final UUID sessionId = UUID.randomUUID();

	private final UUID lessonId = UUID.randomUUID();

	private final UUID teacherId = UUID.randomUUID();

	private final AtomicReference<StateRow> stored = new AtomicReference<>(new StateRow(null, null, null));

	private final AtomicBoolean failNextRead = new AtomicBoolean();

	private InProcessLiveEventHub hub;

	private MockMvc mvc;

	@BeforeEach
	void setUp() {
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
		LiveSessionRepository liveSessions = mock(LiveSessionRepository.class);
		when(liveSessions.findById(any())).thenAnswer(call -> Optional
				.of(new SessionRow(call.getArgument(0), UUID.randomUUID(), lessonId, clock.instant(), null)));
		when(liveSessions.findState(any())).thenAnswer(call -> {
			if (failNextRead.getAndSet(false)) {
				throw new IllegalStateException("the read failed");
			}
			return Optional.of(stored.get());
		});
		hub = new InProcessLiveEventHub(properties, users, httpSessions, liveSessions, clock);
		hub.start();
		mvc = MockMvcBuilders.standaloneSetup(new Probe(hub)).build();
	}

	@AfterEach
	void tearDown() {
		hub.stop();
	}

	@RestController
	static class Probe {

		private final LiveEventHub hub;

		Probe(LiveEventHub hub) {
			this.hub = hub;
		}

		@GetMapping("/stream/{sessionId}/{lessonId}/{userId}")
		SseEmitter stream(
				@org.springframework.web.bind.annotation.PathVariable UUID sessionId,
				@org.springframework.web.bind.annotation.PathVariable UUID lessonId,
				@org.springframework.web.bind.annotation.PathVariable UUID userId) {
			return hub.open(new StreamRequest(userId, sessionId, lessonId, false, "http-session", 0));
		}
	}

	private record Sent(
			String name,
			JsonNode data) {
	}

	private MvcResult open() throws Exception {
		return open(sessionId);
	}

	private MvcResult open(UUID session) throws Exception {
		return mvc.perform(get("/stream/" + session + "/" + lessonId + "/" + teacherId))
				.andExpect(request().asyncStarted())
				.andReturn();
	}

	/** The events written so far; heartbeats (ping with data {}), comments and a block still being written are skipped. */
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

	private static String names(List<Sent> events) {
		return events.stream().map(Sent::name).toList().toString();
	}

	@Test
	@DisplayName("[live-lesson/hub] The first state comes before any state-changed and carries the stored state")
	void theFirstStateComesBeforeAnyStateChanged() throws Exception {
		// given a stored state that changes right after each stream is opened, over many streams
		for (int round = 0; round < 20; round++) {
			// an own session per round: a late task of the last round cannot publish into this round's stream
			UUID roundSession = UUID.randomUUID();
			UUID firstPart = UUID.randomUUID();
			UUID firstItem = UUID.randomUUID();
			UUID laterPart = UUID.randomUUID();
			UUID laterItem = UUID.randomUUID();
			stored.set(new StateRow(firstPart, firstItem, Instant.now()));

			// when the stream is opened and the change is published at once
			MvcResult stream = open(roundSession);
			stored.set(new StateRow(laterPart, laterItem, Instant.now()));
			hub.stateChanged(roundSession);

			// then the first event is state, and the last event carries the later stored state
			assertTrue(await(() -> {
				try {
					List<Sent> sent = events(stream);
					return !sent.isEmpty() && carries(sent.get(sent.size() - 1), laterPart, laterItem);
				}
				catch (Exception e) {
					throw new IllegalStateException(e);
				}
			}), "no event with the later state: " + names(events(stream)));
			List<Sent> sent = events(stream);
			assertEquals("state", sent.get(0).name(), names(sent));
			assertTrue(sent.stream().skip(1).allMatch(event -> event.name().equals("state-changed")), names(sent));
			assertTrue(sent.size() <= 2, names(sent));
		}
	}

	@Test
	@DisplayName("[live-lesson/hub] A publish that finds the state already sent sends nothing, a stale one included")
	void aStalePublishSendsNothing() throws Exception {
		// given an open stream whose first state was read with the stored state A
		UUID partA = UUID.randomUUID();
		UUID itemA = UUID.randomUUID();
		stored.set(new StateRow(partA, itemA, Instant.now()));
		MvcResult stream = open();
		assertTrue(await(() -> !eventsOf(stream).isEmpty()), "no state event");

		// when the state is changed to B and published, then to C and published, then the publish of B arrives late
		UUID partB = UUID.randomUUID();
		UUID itemB = UUID.randomUUID();
		stored.set(new StateRow(partB, itemB, Instant.now()));
		hub.stateChanged(sessionId);
		assertTrue(await(() -> eventsOf(stream).size() >= 2), "no event for B");
		UUID partC = UUID.randomUUID();
		stored.set(new StateRow(partC, null, Instant.now()));
		hub.stateChanged(sessionId);
		assertTrue(await(() -> eventsOf(stream).size() >= 3), "no event for C");
		hub.stateChanged(sessionId);
		// and a later change D, so that the late publish has been handled once D arrives
		UUID partD = UUID.randomUUID();
		stored.set(new StateRow(partD, null, Instant.now()));
		hub.stateChanged(sessionId);

		// then the events are state, then one state-changed each for B, C and D: the late publish sent C only once
		assertTrue(await(() -> eventsOf(stream).size() >= 4), "no event for D");
		List<Sent> sent = events(stream);
		assertEquals(List.of("state", "state-changed", "state-changed", "state-changed"),
				sent.stream().map(Sent::name).toList(), names(sent));
		assertTrue(carries(sent.get(0), partA, itemA), sent.get(0).data().toString());
		assertTrue(carries(sent.get(1), partB, itemB), sent.get(1).data().toString());
		assertEquals(partC.toString(), sent.get(2).data().get("partId").asString());
		assertTrue(sent.get(2).data().get("itemId").isNull());
		assertEquals(partD.toString(), sent.get(3).data().get("partId").asString());
	}

	private static List<Sent> eventsOf(MvcResult result) {
		try {
			return events(result);
		}
		catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}

	@Test
	@DisplayName("[live-lesson/hub] A stream whose first state read fails is closed without a state, and a new stream gets its state")
	void aFailedFirstStateReadClosesTheStream() throws Exception {
		// given a stored state and a first read that fails once
		UUID part = UUID.randomUUID();
		UUID item = UUID.randomUUID();
		stored.set(new StateRow(part, item, Instant.now()));
		failNextRead.set(true);

		// when a stream is opened
		MvcResult failed = open();

		// then the server closes it with no state event
		failed.getAsyncResult(BOUND.toMillis());
		assertTrue(events(failed).isEmpty(), names(events(failed)));

		// and a second stream of the same session gets its state
		MvcResult second = open();
		assertTrue(await(() -> !eventsOf(second).isEmpty()), "no state event on the second stream");
		List<Sent> sent = events(second);
		assertEquals("state", sent.get(0).name(), names(sent));
		assertTrue(carries(sent.get(0), part, item), sent.get(0).data().toString());
	}

	/** A hub on its own mocked database whose participant read counts a latch down, after the presence read. */
	private InProcessLiveEventHub hubWithParticipantLatch(CountDownLatch participantsRead) {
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
		when(repository.findState(sessionId)).thenReturn(Optional.of(new StateRow(null, null, null)));
		when(repository.findParticipants(sessionId)).thenAnswer(call -> {
			participantsRead.countDown();
			return List.of();
		});
		InProcessLiveEventHub own = new InProcessLiveEventHub(properties, users, httpSessions, repository, clock);
		own.start();
		return own;
	}

	@Test
	@DisplayName("[live-lesson/hub] The first state of a teacher stream reads the teacher as connected when a publish drains it right after the registration (FR2, D29)")
	void theTeachersFirstStateCountsTheTeacherWhenAPublishRunsRightAfterTheRegistration() throws Exception {
		// given a hub whose hook publishes to the new stream right after it is registered, and waits until the
		// first state has read the presence (the participant read follows the teacher read)
		CountDownLatch participantsRead = new CountDownLatch(1);
		InProcessLiveEventHub own = hubWithParticipantLatch(participantsRead);
		try {
			own.afterRegistration = () -> {
				own.publish(sessionId, LiveEventHub.Audience.TEACHERS, "marker", Map.of("k", 1));
				try {
					assertTrue(participantsRead.await(BOUND.toMillis(), TimeUnit.MILLISECONDS),
							"the first state did not read the presence");
				}
				catch (InterruptedException e) {
					Thread.currentThread().interrupt();
					throw new IllegalStateException(e);
				}
			};
			MockMvc ownMvc = MockMvcBuilders.standaloneSetup(new Probe(own)).build();

			// when the teacher opens a stream
			MvcResult result = ownMvc.perform(get("/stream/" + sessionId + "/" + lessonId + "/" + teacherId))
					.andExpect(request().asyncStarted())
					.andReturn();

			// then the first state reads the teacher as connected
			assertTrue(await(() -> !eventsOf(result).isEmpty()), "no state event");
			Sent first = events(result).get(0);
			assertEquals("state", first.name(), names(events(result)));
			assertTrue(first.data().path("presence").path("teacherConnected").asBoolean(false),
					first.data().toString());
		}
		finally {
			own.stop();
		}
	}

	@Test
	@DisplayName("[live-lesson/hub] A stream counted before a stop and a start of the hub is closed, so no kept stream is missing from the presence (FR3, D33)")
	void aStreamCountedBeforeAStopAndStartIsClosedNotKeptUncounted() throws Exception {
		// given a hub that is stopped and started again after the presence of a new stream is counted and before the
		// stream is registered
		InProcessLiveEventHub own = hubWithParticipantLatch(new CountDownLatch(1));
		try {
			own.afterPresenceCounted = () -> {
				own.afterPresenceCounted = () -> {
				};
				own.stop();
				own.start();
			};
			MockMvc ownMvc = MockMvcBuilders.standaloneSetup(new Probe(own)).build();

			// when the teacher's open goes on
			ownMvc.perform(get("/stream/" + sessionId + "/" + lessonId + "/" + teacherId))
					.andExpect(request().asyncStarted());

			// then the stream is closed, so no stream that is open reads the teacher as disconnected
			assertEquals(0, own.openStreams(teacherId));
		}
		finally {
			own.stop();
		}
	}

	@Test
	@DisplayName("[live-lesson/hub] The stream that open() closes after a stop and a start gets no first state, which would read its own teacher as disconnected (FR3, D36)")
	void aStreamClosedAfterAStopAndStartGetsNoFirstState() throws Exception {
		// given a hub whose participant read counts a latch of 2 down, one for each first state that reads the presence
		CountDownLatch participantsRead = new CountDownLatch(2);
		InProcessLiveEventHub own = hubWithParticipantLatch(participantsRead);
		try {
			MockMvc ownMvc = MockMvcBuilders.standaloneSetup(new Probe(own)).build();
			// and, after a stop and a start between the count and the registration of the stream, another teacher's
			// stream that is open in the new generation, so the session still has open streams, and whose first
			// state has been written
			own.afterPresenceCounted = () -> {
				own.afterPresenceCounted = () -> {
				};
				own.stop();
				own.start();
				try {
					ownMvc.perform(get("/stream/" + sessionId + "/" + lessonId + "/" + UUID.randomUUID()))
							.andExpect(request().asyncStarted());
					long deadline = System.nanoTime() + BOUND.toNanos();
					while (participantsRead.getCount() > 1 && System.nanoTime() < deadline) {
						Thread.sleep(5);
					}
				}
				catch (Exception e) {
					throw new IllegalStateException(e);
				}
			};

			// when the teacher's open goes on and closes its stream
			MvcResult result = ownMvc.perform(get("/stream/" + sessionId + "/" + lessonId + "/" + teacherId))
					.andExpect(request().asyncStarted())
					.andReturn();

			// then the closed stream's first state did not read the presence and none was written to it
			assertEquals(1, participantsRead.getCount(), "the other stream's first state did not read the presence");
			assertFalse(participantsRead.await(500, TimeUnit.MILLISECONDS),
					"the first state of the closed stream read the presence");
			assertTrue(events(result).stream().noneMatch(event -> "state".equals(event.name())),
					"the closed stream was sent a state");
		}
		finally {
			own.stop();
		}
	}

	@Test
	@DisplayName("[live-lesson/hub] A stream that a stop and a start close after its registration, while another stream of the session is open, gets no first state (FR3, D36, #1056)")
	void aStreamClosedAfterItsRegistrationGetsNoFirstState() throws Exception {
		// given a hub whose participant read counts a latch of 2 down, one for each first state that reads the presence
		CountDownLatch participantsRead = new CountDownLatch(2);
		InProcessLiveEventHub own = hubWithParticipantLatch(participantsRead);
		try {
			assertTrue(await(() -> own.presenceChecksCompleted() >= 1), "the tick at start did not run");
			MockMvc ownMvc = MockMvcBuilders.standaloneSetup(new Probe(own)).build();
			AtomicLong unreadAfterTheOtherStream = new AtomicLong(-1);
			// and, after a stop and a start right after the registration of the stream, another teacher's stream that is
			// open in the new generation, so the session has open streams, and whose first state has read the presence
			own.afterRegistration = () -> {
				own.afterRegistration = () -> {
				};
				own.stop();
				own.start();
				try {
					ownMvc.perform(get("/stream/" + sessionId + "/" + lessonId + "/" + UUID.randomUUID()))
							.andExpect(request().asyncStarted());
					await(() -> participantsRead.getCount() <= 1);
				}
				catch (Exception e) {
					throw new IllegalStateException(e);
				}
				// taken before the closed stream's queue is drained
				unreadAfterTheOtherStream.set(participantsRead.getCount());
			};

			// when the teacher's open goes on and drains the queue of its closed stream
			MvcResult result = openOn(ownMvc);

			// then only the other stream's first state read the presence, and no state was written to the closed stream
			assertEquals(1, unreadAfterTheOtherStream.get(),
					"the other stream's first state did not read the presence");
			assertFalse(participantsRead.await(500, TimeUnit.MILLISECONDS),
					"the first state of the closed stream read the presence");
			assertTrue(events(result).stream().noneMatch(event -> "state".equals(event.name())),
					"the closed stream was sent a state");
		}
		finally {
			own.stop();
		}
	}

	@Test
	@DisplayName("[live-lesson/hub] Closing a stream of an older hub generation does not take the count of the same user's stream in the new generation (FR3, D34)")
	void aStreamOfAnOlderGenerationTakesNoCountOffTheNewOne() throws Exception {
		// given a hub on a clock the test moves, and a teacher stream counted before a stop and a start
		MutableClock clock = new MutableClock();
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
		when(repository.findState(sessionId)).thenReturn(Optional.of(new StateRow(null, null, null)));
		InProcessLiveEventHub own = new InProcessLiveEventHub(properties, users, httpSessions, repository, clock);
		own.start();
		try {
			MockMvc ownMvc = MockMvcBuilders.standaloneSetup(new Probe(own)).build();
			String path = "/stream/" + sessionId + "/" + lessonId + "/" + teacherId;
			// and, in the new generation, a second stream of the same teacher
			own.afterPresenceCounted = () -> {
				own.afterPresenceCounted = () -> {
				};
				own.stop();
				own.start();
				try {
					ownMvc.perform(get(path)).andExpect(request().asyncStarted());
				}
				catch (Exception e) {
					throw new IllegalStateException(e);
				}
			};

			// when the older open goes on; its generation is stopped, so its stream is closed without being registered
			ownMvc.perform(get(path)).andExpect(request().asyncStarted());

			// then the teacher still reads as connected after the grace, with the new stream open
			assertEquals(1, own.openStreams(teacherId));
			clock.advance(Duration.ofMinutes(1));
			assertTrue(own.teacherConnected(sessionId), "the older stream took the count of the new stream");
		}
		finally {
			own.stop();
		}
	}

	@Test
	@DisplayName("[live-lesson/hub] A stream whose hub stopped and started between the count and the registration is never registered, so an event published then gets it no first state (FR3, #1056)")
	void aStreamOfAStoppedGenerationIsNeverRegistered() throws Exception {
		// given a hub that is stopped and started again after the presence of a new stream is counted, and a hook that,
		// right after a registration, publishes an event and gives a first state time to read the presence
		CountDownLatch participantsRead = new CountDownLatch(1);
		InProcessLiveEventHub own = hubWithParticipantLatch(participantsRead);
		try {
			own.afterPresenceCounted = () -> {
				own.afterPresenceCounted = () -> {
				};
				own.stop();
				own.start();
			};
			own.afterRegistration = () -> {
				own.publish(sessionId, LiveEventHub.Audience.TEACHERS, "marker", Map.of("k", 1));
				try {
					participantsRead.await(1, TimeUnit.SECONDS);
				}
				catch (InterruptedException e) {
					Thread.currentThread().interrupt();
					throw new IllegalStateException(e);
				}
			};
			MockMvc ownMvc = MockMvcBuilders.standaloneSetup(new Probe(own)).build();

			// when the teacher's open goes on
			MvcResult result = openOn(ownMvc);

			// then no first state is ever read for the stream, its response is complete, and it gets neither a state nor
			// the event
			assertFalse(participantsRead.await(500, TimeUnit.MILLISECONDS),
					"the first state of a stream of a stopped generation read the presence");
			result.getAsyncResult(BOUND.toMillis());
			assertTrue(events(result).isEmpty(), names(events(result)));
			assertEquals(0, own.openStreams(teacherId));
		}
		finally {
			own.stop();
		}
	}

	private MvcResult openOn(MockMvc target) throws Exception {
		return target.perform(get("/stream/" + sessionId + "/" + lessonId + "/" + teacherId))
				.andExpect(request().asyncStarted())
				.andReturn();
	}

	/** While armed, holds the next read of the stored state until released, far longer than a publishing loop takes. */
	private static final class HeldRead implements Runnable {

		final AtomicBoolean armed = new AtomicBoolean();

		final CountDownLatch entered = new CountDownLatch(1);

		final CountDownLatch release = new CountDownLatch(1);

		final AtomicBoolean returned = new AtomicBoolean();

		@Override
		public void run() {
			if (!armed.getAndSet(false)) {
				return;
			}
			entered.countDown();
			try {
				release.await(30, TimeUnit.SECONDS);
			}
			catch (InterruptedException e) {
				Thread.currentThread().interrupt();
				throw new IllegalStateException(e);
			}
			returned.set(true);
		}
	}

	private void publishNumbered(InProcessLiveEventHub own, String type, int number) {
		own.publish(sessionId, LiveEventHub.Audience.TEACHERS, type, Map.of("n", number));
	}

	@Test
	@DisplayName("[live-lesson/R20-S1] One event too many closes that stream alone")
	void oneEventTooManyClosesThatStreamAlone() throws Exception {
		// given two streams of one user on one session: one that receives, and one whose first state is still being
		// read, with 64 events published to the session and waiting on it
		HeldRead heldRead = new HeldRead();
		InProcessLiveEventHub own = hubWithStateRead(heldRead);
		try {
			assertTrue(await(() -> own.presenceChecksCompleted() >= 1), "the tick at start did not run");
			MockMvc ownMvc = MockMvcBuilders.standaloneSetup(new Probe(own)).build();
			MvcResult receiving = openOn(ownMvc);
			assertTrue(await(() -> !eventsOf(receiving).isEmpty()), "no state on the receiving stream");
			heldRead.armed.set(true);
			MvcResult held = openOn(ownMvc);
			assertTrue(heldRead.entered.await(BOUND.toMillis(), TimeUnit.MILLISECONDS), "the read was not begun");
			for (int i = 1; i <= 64; i++) {
				publishNumbered(own, "marker", i);
				int expected = i + 1;
				assertTrue(await(() -> eventsOf(receiving).size() >= expected), "event " + i + " not received");
			}
			assertEquals(2, own.openStreams(teacherId), "the held stream closed before the 65th event");

			// when one more event is published
			publishNumbered(own, "marker", 65);

			// then, with the read still held, that stream alone is closed, with nothing sent to it
			assertEquals(1, own.openStreams(teacherId));
			held.getAsyncResult(BOUND.toMillis());
			assertTrue(events(held).isEmpty(), names(events(held)));
			assertFalse(heldRead.returned.get(), "the held read has returned");
			// and the other stream has all 65 events and stays open
			assertTrue(await(() -> eventsOf(receiving).size() >= 66), names(eventsOf(receiving)));
			assertEquals(IntStream.rangeClosed(1, 65).boxed().toList(),
					events(receiving).stream().skip(1).map(event -> event.data().path("n").asInt()).toList());
			publishNumbered(own, "after", 66);
			assertTrue(await(() -> eventsOf(receiving).stream().anyMatch(event -> "after".equals(event.name()))),
					"the other stream was closed");
		}
		finally {
			heldRead.release.countDown();
			own.stop();
		}
	}

	@Test
	@DisplayName("[live-lesson/R20-S2] A new stream starts from the current state")
	void aNewStreamStartsFromTheCurrentState() throws Exception {
		// given a stream closed because it fell too far behind, and a follow state set after that stream was opened
		HeldRead heldRead = new HeldRead();
		InProcessLiveEventHub own = hubWithStateRead(heldRead);
		try {
			assertTrue(await(() -> own.presenceChecksCompleted() >= 1), "the tick at start did not run");
			MockMvc ownMvc = MockMvcBuilders.standaloneSetup(new Probe(own)).build();
			heldRead.armed.set(true);
			openOn(ownMvc);
			assertTrue(heldRead.entered.await(BOUND.toMillis(), TimeUnit.MILLISECONDS), "the read was not begun");
			for (int i = 1; i <= 65; i++) {
				publishNumbered(own, "dropped", i);
			}
			assertEquals(0, own.openStreams(teacherId), "the stream was not closed");
			heldRead.release.countDown();
			UUID part = UUID.randomUUID();
			UUID item = UUID.randomUUID();
			stored.set(new StateRow(part, item, Instant.now()));

			// when the same user opens a new stream and another event is published
			MvcResult next = openOn(ownMvc);
			publishNumbered(own, "after", 66);

			// then the new stream gets the current state and then the new event, and no dropped one
			assertTrue(await(() -> eventsOf(next).stream().anyMatch(event -> "after".equals(event.name()))),
					names(eventsOf(next)));
			List<Sent> sent = events(next);
			assertEquals(List.of("state", "after"), sent.stream().map(Sent::name).toList(), names(sent));
			assertTrue(carries(sent.get(0), part, item), sent.get(0).data().toString());
		}
		finally {
			heldRead.release.countDown();
			own.stop();
		}
	}

	@Test
	@DisplayName("[live-lesson/R20-S3] A blocked write does not hold the publisher back")
	void aBlockedWriteDoesNotHoldThePublisherBack() throws Exception {
		// given an open stream on which the write of an event is blocked, and 64 events waiting on it
		CountDownLatch writing = new CountDownLatch(1);
		CountDownLatch release = new CountDownLatch(1);
		InProcessLiveEventHub own = hubWithStateRead(() -> {
		});
		Thread publisher = null;
		try {
			assertTrue(await(() -> own.presenceChecksCompleted() >= 1), "the tick at start did not run");
			MockMvc ownMvc = MockMvcBuilders.standaloneSetup(new Probe(own))
					.addFilters(holdingContentWrite(writing, release))
					.build();
			MvcResult stream = openOn(ownMvc);
			own.contentChanged(sessionId);
			assertTrue(writing.await(BOUND.toMillis(), TimeUnit.MILLISECONDS), "no write is blocked");
			for (int i = 1; i <= 64; i++) {
				publishNumbered(own, "marker", i);
			}
			assertEquals(1, own.openStreams(teacherId), "the stream closed before the 65th event");

			// when one more event is published
			publisher = Thread.ofPlatform().start(() -> publishNumbered(own, "marker", 65));

			// then, with the write still blocked, the publish has returned and the stream is no longer counted; the
			// wait is shorter than the BOUND after which the blocked write goes on by itself
			assertTrue(publisher.join(Duration.ofSeconds(2)), "the publisher waits for the blocked write");
			assertEquals(0, own.openStreams(teacherId));
			assertFalse(stream.getResponse().getContentAsString().contains("content-changed"),
					"the write is no longer blocked");
			// and once the write finishes, the response is complete, with no ended and none of the 65 events
			release.countDown();
			stream.getAsyncResult(BOUND.toMillis());
			assertEquals(List.of("state", "content-changed"), events(stream).stream().map(Sent::name).toList(),
					names(events(stream)));
		}
		finally {
			release.countDown();
			if (publisher != null) {
				publisher.join(BOUND);
			}
			own.stop();
		}
	}

	/** Blocks the first write of a content-changed until released, so the stream cannot be written to meanwhile. */
	private static Filter holdingContentWrite(CountDownLatch writing, CountDownLatch release) {
		return (request, response, chain) -> chain.doFilter(request,
				new HttpServletResponseWrapper((HttpServletResponse) response) {

					@Override
					public ServletOutputStream getOutputStream() throws IOException {
						ServletOutputStream out = super.getOutputStream();
						return new ServletOutputStream() {

							@Override
							public void write(int b) throws IOException {
								out.write(b);
							}

							@Override
							public void write(byte[] bytes, int offset, int length) throws IOException {
								if (writing.getCount() > 0 && new String(bytes, offset, length, StandardCharsets.UTF_8)
										.contains("content-changed")) {
									writing.countDown();
									awaitLatch(release);
								}
								out.write(bytes, offset, length);
							}

							@Override
							public void flush() throws IOException {
								out.flush();
							}

							@Override
							public boolean isReady() {
								return out.isReady();
							}

							@Override
							public void setWriteListener(WriteListener listener) {
								out.setWriteListener(listener);
							}
						};
					}
				});
	}

	private static void awaitLatch(CountDownLatch latch) {
		try {
			latch.await(BOUND.toMillis(), TimeUnit.MILLISECONDS);
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			throw new IllegalStateException(e);
		}
	}

	@Test
	@DisplayName("[live-lesson/R19-S10] Changes close together give one queued event and the last is followed by one")
	void changesCloseTogetherGiveOneQueuedEventAndTheLastIsFollowedByOne() throws Exception {
		// given an open stream of an active session that cannot be written to: its first state is held at the read
		CountDownLatch firstState = new CountDownLatch(1);
		CountDownLatch writing = new CountDownLatch(1);
		CountDownLatch release = new CountDownLatch(1);
		InProcessLiveEventHub own = hubWithStateRead(() -> awaitLatch(firstState));
		try {
			MockMvc ownMvc = MockMvcBuilders.standaloneSetup(new Probe(own))
					.addFilters(holdingContentWrite(writing, release))
					.build();
			MvcResult stream = ownMvc.perform(get("/stream/" + sessionId + "/" + lessonId + "/" + teacherId))
					.andExpect(request().asyncStarted())
					.andReturn();

			// when twenty changes are announced, the stream becomes writable, one more change is announced while the
			// write of the queued content-changed is in progress, that write finishes and another event is published
			for (int i = 0; i < 20; i++) {
				own.contentChanged(sessionId);
			}
			firstState.countDown();
			boolean writeStarted = writing.await(BOUND.toMillis(), TimeUnit.MILLISECONDS);
			own.contentChanged(sessionId);
			release.countDown();
			own.publish(sessionId, LiveEventHub.Audience.TEACHERS, "marker", Map.of("k", 1));

			// then before the other event the stream receives exactly two content-changed
			assertTrue(await(() -> eventsOf(stream).stream().anyMatch(event -> "marker".equals(event.name()))),
					"no marker: " + names(eventsOf(stream)));
			List<Sent> sent = events(stream);
			List<String> before = sent.stream()
					.takeWhile(event -> !"marker".equals(event.name()))
					.map(event -> event.name())
					.toList();
			assertEquals(List.of("state", "content-changed", "content-changed"), before, names(sent));
			assertTrue(sent.stream()
					.filter(event -> "content-changed".equals(event.name()))
					.allMatch(event -> "{}".equals(event.data().toString())), names(sent));
			assertTrue(writeStarted, "the write of the queued content-changed was never in progress");
		}
		finally {
			firstState.countDown();
			release.countDown();
			own.stop();
		}
	}

	/** A hub on its own mocked database that runs the hook before each read of the stored state. */
	private InProcessLiveEventHub hubWithStateRead(Runnable beforeRead) {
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
		when(repository.findState(sessionId)).thenAnswer(call -> {
			beforeRead.run();
			return Optional.of(stored.get());
		});
		InProcessLiveEventHub own = new InProcessLiveEventHub(properties, users, httpSessions, repository, clock);
		own.start();
		return own;
	}
}
