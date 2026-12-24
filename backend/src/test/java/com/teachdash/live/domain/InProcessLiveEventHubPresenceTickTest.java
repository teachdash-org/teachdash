package com.teachdash.live.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Supplier;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.session.Session;
import org.springframework.session.SessionRepository;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import com.teachdash.accounts.domain.User;
import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.live.domain.LiveEventHub.StreamRequest;
import com.teachdash.live.persistence.LiveSessionRepository;
import com.teachdash.live.persistence.LiveSessionRepository.SessionRow;

/**
 * The presence tick of the hub with a mocked database and a clock the test moves (design decisions 5 and 12): the sweep
 * of sessions with no stream, the retry after a database failure, and one participant query per session.
 */
class InProcessLiveEventHubPresenceTickTest {

	private static final Duration MAX_DURATION = Duration.ofHours(12);

	private static final Instant START = Instant.parse("2026-01-01T10:00:00Z");

	private final UUID sessionId = UUID.randomUUID();

	private final UUID lessonId = UUID.randomUUID();

	private final AtomicReference<Instant> now = new AtomicReference<>(START);

	private final AtomicReference<Optional<SessionRow>> row = new AtomicReference<>();

	/**
	 * What the repository answers for this test's session; a test changes these instead of stubbing the mock again.
	 * The mock is stubbed only before the first stream is opened: the writer thread of a stream calls the mock at any
	 * moment, and a call from it between {@code doAnswer(...).when(mock)} and the method call takes the pending stub.
	 */
	private final AtomicReference<Supplier<Optional<SessionRow>>> sessionRead = new AtomicReference<>(row::get);

	private final AtomicReference<Supplier<Set<UUID>>> participantRead = new AtomicReference<>(Set::of);

	private LiveSessionRepository liveSessions;

	private InProcessLiveEventHub hub;

	private MockMvc mvc;

	@BeforeEach
	void setUp() {
		Clock clock = new Clock() {
			@Override
			public ZoneId getZone() {
				return ZoneOffset.UTC;
			}

			@Override
			public Clock withZone(ZoneId zone) {
				return this;
			}

			@Override
			public Instant instant() {
				return now.get();
			}
		};
		LiveSessionProperties properties = new LiveSessionProperties(10, MAX_DURATION, Duration.ofHours(1), 50);
		User user = mock(User.class);
		when(user.isActive()).thenReturn(true);
		when(user.getSessionVersion()).thenReturn(0);
		UserRepository users = mock(UserRepository.class);
		when(users.findById(any())).thenReturn(Optional.of(user));
		@SuppressWarnings("unchecked")
		SessionRepository<Session> httpSessions = mock(SessionRepository.class);
		when(httpSessions.findById(any())).thenReturn(mock(Session.class));
		liveSessions = mock(LiveSessionRepository.class);
		row.set(Optional.of(new SessionRow(sessionId, UUID.randomUUID(), lessonId, START, null)));
		when(liveSessions.findById(sessionId)).thenAnswer(call -> sessionRead.get().get());
		when(liveSessions.findParticipantIds(sessionId)).thenAnswer(call -> participantRead.get().get());
		when(liveSessions.findState(sessionId)).thenReturn(Optional.empty());
		when(liveSessions.isParticipant(any(), any())).thenReturn(true);
		hub = new InProcessLiveEventHub(properties, users, httpSessions, liveSessions, clock);
		hub.start();
		awaitFirstScheduledTick();
		mvc = MockMvcBuilders.standaloneSetup(new Probe(hub)).build();
	}

	/**
	 * The scheduler runs its first tick at once on its own thread, and the next one an hour later. The test waits for
	 * the first one, and for the presence check that tick queues, so that nothing runs in the background while the test
	 * stubs the mocks and counts completed checks.
	 */
	private void awaitFirstScheduledTick() {
		ThreadPoolTaskScheduler scheduler = hub.scheduler;
		long deadline = System.nanoTime() + Duration.ofSeconds(10).toNanos();
		while (scheduler.getScheduledThreadPoolExecutor().getCompletedTaskCount() < 1
				|| hub.presenceChecksCompleted() < 1) {
			if (System.nanoTime() > deadline) {
				throw new IllegalStateException("the first scheduled tick did not finish");
			}
			try {
				Thread.sleep(5);
			}
			catch (InterruptedException e) {
				Thread.currentThread().interrupt();
				throw new IllegalStateException(e);
			}
		}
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

		@GetMapping("/stream/{sessionId}/{lessonId}/{userId}/{student}")
		SseEmitter stream(
				@PathVariable UUID sessionId,
				@PathVariable UUID lessonId,
				@PathVariable UUID userId,
				@PathVariable boolean student) {
			return hub.open(new StreamRequest(userId, sessionId, lessonId, student, "http-session", 0));
		}
	}

	/** Opens a stream and closes it at once, which starts the grace of the user. */
	private void connectAndDisconnect(UUID userId, boolean student) throws Exception {
		MvcResult result = mvc.perform(get("/stream/" + sessionId + "/" + lessonId + "/" + userId + "/" + student))
				.andExpect(request().asyncStarted())
				.andReturn();
		result.getRequest().getAsyncContext().complete();
	}

	private void tick() throws Exception {
		hub.presenceTick();
	}

	private void pass(Duration time) {
		now.set(now.get().plus(time));
	}

	@Test
	@DisplayName("the sweep drops the entries of an ended session with no stream, inside the grace and with no event")
	void sweepDropsEndedSession() throws Exception {
		UUID student = UUID.randomUUID();
		connectAndDisconnect(student, true);
		assertEquals(Set.of(student), hub.connectedStudents(sessionId));
		row.set(Optional.of(new SessionRow(sessionId, UUID.randomUUID(), lessonId, START, START)));

		tick();

		assertTrue(hub.connectedStudents(sessionId).isEmpty());
		verify(liveSessions, never()).findParticipantIds(any());
	}

	@Test
	@DisplayName("the sweep drops the entries of an expired session")
	void sweepDropsExpiredSession() throws Exception {
		UUID student = UUID.randomUUID();
		row.set(Optional.of(new SessionRow(sessionId, UUID.randomUUID(), lessonId,
				START.minus(MAX_DURATION).plusSeconds(5), null)));
		connectAndDisconnect(student, true);
		pass(Duration.ofSeconds(6));
		assertEquals(Set.of(student), hub.connectedStudents(sessionId));

		tick();

		assertTrue(hub.connectedStudents(sessionId).isEmpty());
	}

	@Test
	@DisplayName("the sweep drops the entries of a deleted session")
	void sweepDropsDeletedSession() throws Exception {
		UUID student = UUID.randomUUID();
		connectAndDisconnect(student, true);
		row.set(Optional.empty());

		tick();

		assertTrue(hub.connectedStudents(sessionId).isEmpty());
	}

	@Test
	@DisplayName("the sweep keeps the entries of a running session and retries after a database failure")
	void sweepRetriesAfterFailure() throws Exception {
		UUID student = UUID.randomUUID();
		connectAndDisconnect(student, true);

		tick();
		assertEquals(Set.of(student), hub.connectedStudents(sessionId));

		sessionRead.set(() -> {
			throw new IllegalStateException("database down");
		});
		tick();
		assertEquals(Set.of(student), hub.connectedStudents(sessionId));

		sessionRead.set(row::get);
		row.set(Optional.empty());
		tick();
		assertTrue(hub.connectedStudents(sessionId).isEmpty());
	}

	@Test
	@DisplayName("a failed participant check keeps the entry and the next tick asks again")
	void participantCheckRetries() throws Exception {
		UUID student = UUID.randomUUID();
		connectAndDisconnect(student, true);
		pass(Duration.ofSeconds(11));
		participantRead.set(() -> {
			throw new IllegalStateException("database down");
		});

		tick();
		verify(liveSessions, times(1)).findParticipantIds(sessionId);

		participantRead.set(() -> Set.of(student));
		tick();
		verify(liveSessions, times(2)).findParticipantIds(sessionId);

		tick();
		verify(liveSessions, times(2)).findParticipantIds(sessionId);
	}

	@Test
	@DisplayName("the participants of a session are read once for all its students past the grace, and not for a teacher")
	void oneParticipantQueryPerSession() throws Exception {
		UUID first = UUID.randomUUID();
		UUID second = UUID.randomUUID();
		UUID teacher = UUID.randomUUID();
		participantRead.set(() -> Set.of(first, second));
		connectAndDisconnect(first, true);
		connectAndDisconnect(second, true);
		connectAndDisconnect(teacher, false);
		pass(Duration.ofSeconds(11));

		tick();

		verify(liveSessions, times(1)).findParticipantIds(sessionId);
		verify(liveSessions, never()).isParticipant(sessionId, first);
		assertTrue(hub.connectedStudents(sessionId).isEmpty());
		assertFalse(hub.teacherConnected(sessionId));
	}

	@Test
	@DisplayName("a reconnect after the grace but before the tick announces connected and the tick sends no stale false")
	void reconnectAfterExpiredGraceAnnounces() throws Exception {
		UUID student = UUID.randomUUID();
		participantRead.set(() -> Set.of(student));
		MvcResult teacher = open(UUID.randomUUID(), false);
		connectAndDisconnect(student, true);
		awaitCount(teacher, "\"connected\":true", 1);
		pass(Duration.ofSeconds(11));
		assertTrue(hub.connectedStudents(sessionId).isEmpty());

		open(student, true);

		awaitCount(teacher, "\"connected\":true", 2);
		assertEquals(Set.of(student), hub.connectedStudents(sessionId));
		hub.presenceTick();
		UUID marker = UUID.randomUUID();
		open(marker, true);
		awaitCount(teacher, "\"connected\":true", 3);
		assertEquals(0, count(teacher, "\"connected\":false"));
		assertEquals(Set.of(student, marker), hub.connectedStudents(sessionId));
	}

	@Test
	@DisplayName("ending the session drops the presence entries with no tick")
	void sessionEndDropsEntries() throws Exception {
		UUID student = UUID.randomUUID();
		connectAndDisconnect(student, true);
		assertEquals(Set.of(student), hub.connectedStudents(sessionId));

		hub.sessionEnded(sessionId, now.get());

		assertTrue(hub.connectedStudents(sessionId).isEmpty());
	}

	private MvcResult open(UUID userId, boolean student) throws Exception {
		return mvc.perform(get("/stream/" + sessionId + "/" + lessonId + "/" + userId + "/" + student))
				.andExpect(request().asyncStarted())
				.andReturn();
	}

	private int count(MvcResult result, String text) throws Exception {
		String content = result.getResponse().getContentAsString();
		return content.split(java.util.regex.Pattern.quote(text), -1).length - 1;
	}

	private void awaitCount(MvcResult result, String text, int expected) throws Exception {
		long deadline = System.nanoTime() + Duration.ofSeconds(10).toNanos();
		while (count(result, text) < expected) {
			if (System.nanoTime() > deadline) {
				throw new IllegalStateException("expected " + expected + " of " + text);
			}
			Thread.sleep(5);
		}
	}

	@Test
	@DisplayName("a presence query that hangs stalls only the presence check: keepalives go on and no second check starts (FR1, D28)")
	void hangingPresenceQueryDoesNotStallKeepalives() throws Exception {
		// given a hub with a short heartbeat, a student of session S in grace and a database that hangs on S
		LiveSessionProperties fast = new LiveSessionProperties(10, MAX_DURATION, Duration.ofMillis(100), 50);
		User user = mock(User.class);
		when(user.isActive()).thenReturn(true);
		when(user.getSessionVersion()).thenReturn(0);
		UserRepository users = mock(UserRepository.class);
		when(users.findById(any())).thenReturn(Optional.of(user));
		@SuppressWarnings("unchecked")
		SessionRepository<Session> httpSessions = mock(SessionRepository.class);
		when(httpSessions.findById(any())).thenReturn(mock(Session.class));
		UUID other = UUID.randomUUID();
		CountDownLatch release = new CountDownLatch(1);
		AtomicInteger checks = new AtomicInteger();
		LiveSessionRepository repository = mock(LiveSessionRepository.class);
		when(repository.findById(sessionId)).thenAnswer(call -> {
			if (!onPresenceThread()) {
				return row.get();
			}
			checks.incrementAndGet();
			release.await(30, TimeUnit.SECONDS);
			return row.get();
		});
		when(repository.findById(other))
				.thenReturn(Optional.of(new SessionRow(other, UUID.randomUUID(), lessonId, START, null)));
		when(repository.findState(any())).thenReturn(Optional.empty());
		when(repository.isParticipant(any(), any())).thenReturn(true);
		InProcessLiveEventHub own = new InProcessLiveEventHub(fast, users, httpSessions, repository,
				Clock.fixed(START, ZoneOffset.UTC));
		own.start();
		try {
			MockMvc ownMvc = MockMvcBuilders.standaloneSetup(new Probe(own)).build();
			MvcResult student = ownMvc.perform(get("/stream/" + sessionId + "/" + lessonId + "/"
					+ UUID.randomUUID() + "/true")).andExpect(request().asyncStarted()).andReturn();
			student.getRequest().getAsyncContext().complete();

			// when a stream of another session is open while the presence check of S hangs
			MvcResult watcher = ownMvc.perform(get("/stream/" + other + "/" + lessonId + "/"
					+ UUID.randomUUID() + "/false")).andExpect(request().asyncStarted()).andReturn();

			// then its keepalives keep coming, several ticks pass, and the hung check was started once
			awaitCount(watcher, ":keepalive", 4);
			assertEquals(1, checks.get());

			// and once the database answers, the guard is clear and a later tick checks again
			release.countDown();
			long deadline = System.nanoTime() + Duration.ofSeconds(10).toNanos();
			while (checks.get() < 2 && System.nanoTime() < deadline) {
				Thread.sleep(10);
			}
			assertTrue(checks.get() >= 2, "no later presence check, checks: " + checks.get());
		}
		finally {
			release.countDown();
			own.stop();
		}
	}

	@Test
	@DisplayName("a presence check hung across stop and start does not clear the guard of the new generation (F16, D31)")
	void oldHungCheckDoesNotClearTheNewGuard() throws Exception {
		// given a hub whose first presence check hangs, is stopped and started again, and whose second check hangs too
		LiveSessionProperties fast = new LiveSessionProperties(10, MAX_DURATION, Duration.ofMillis(100), 50);
		User user = mock(User.class);
		when(user.isActive()).thenReturn(true);
		when(user.getSessionVersion()).thenReturn(0);
		UserRepository users = mock(UserRepository.class);
		when(users.findById(any())).thenReturn(Optional.of(user));
		@SuppressWarnings("unchecked")
		SessionRepository<Session> httpSessions = mock(SessionRepository.class);
		when(httpSessions.findById(any())).thenReturn(mock(Session.class));
		CountDownLatch releaseOld = new CountDownLatch(1);
		CountDownLatch releaseNew = new CountDownLatch(1);
		AtomicInteger checks = new AtomicInteger();
		LiveSessionRepository repository = mock(LiveSessionRepository.class);
		UUID other = UUID.randomUUID();
		when(repository.findById(other))
				.thenReturn(Optional.of(new SessionRow(other, UUID.randomUUID(), lessonId, START, null)));
		when(repository.findById(sessionId)).thenAnswer(call -> {
			if (!onPresenceThread()) {
				return row.get();
			}
			int number = checks.incrementAndGet();
			if (number == 1) {
				awaitIgnoringInterrupts(releaseOld);
			}
			else if (number == 2) {
				releaseNew.await(30, TimeUnit.SECONDS);
			}
			return row.get();
		});
		when(repository.findState(any())).thenReturn(Optional.empty());
		when(repository.isParticipant(any(), any())).thenReturn(true);
		InProcessLiveEventHub own = new InProcessLiveEventHub(fast, users, httpSessions, repository,
				Clock.fixed(START, ZoneOffset.UTC));
		own.start();
		try {
			MockMvc ownMvc = MockMvcBuilders.standaloneSetup(new Probe(own)).build();
			openAndClose(ownMvc);
			awaitChecks(checks, 1);
			own.stop();
			own.start();
			openAndClose(ownMvc);
			awaitChecks(checks, 2);

			MvcResult watcher = ownMvc.perform(get("/stream/" + other + "/" + lessonId + "/"
					+ UUID.randomUUID() + "/false")).andExpect(request().asyncStarted()).andReturn();

			// when the old check finishes while the new one still hangs
			releaseOld.countDown();
			awaitChecksCompleted(own, 1);

			// and ticks go on after that (each tick starts a presence check before it writes its keepalives)
			int keepalives = count(watcher, ":keepalive");
			awaitCount(watcher, ":keepalive", keepalives + 3);

			// then no further check starts, since the new generation's guard is still held
			assertEquals(2, checks.get());
		}
		finally {
			releaseOld.countDown();
			releaseNew.countDown();
			own.stop();
		}
	}

	/** The per-stream tick check also reads the session row, on another thread. */
	private static boolean onPresenceThread() {
		return Thread.currentThread().getName().startsWith("live-event-hub-");
	}

	private static void awaitChecksCompleted(InProcessLiveEventHub hub, long expected) throws Exception {
		long deadline = System.nanoTime() + Duration.ofSeconds(10).toNanos();
		while (hub.presenceChecksCompleted() < expected && System.nanoTime() < deadline) {
			Thread.sleep(10);
		}
		assertTrue(hub.presenceChecksCompleted() >= expected, "completed: " + hub.presenceChecksCompleted());
	}

	/** A blocked database driver does not react to the interrupt of the scheduler's shutdown. */
	private static void awaitIgnoringInterrupts(CountDownLatch latch) {
		long deadline = System.nanoTime() + Duration.ofSeconds(30).toNanos();
		while (latch.getCount() > 0 && System.nanoTime() < deadline) {
			try {
				latch.await(100, TimeUnit.MILLISECONDS);
			}
			catch (InterruptedException e) {
				// keeps waiting, as a driver stuck in socket I/O does
			}
		}
	}

	private void openAndClose(MockMvc ownMvc) throws Exception {
		MvcResult student = ownMvc.perform(get("/stream/" + sessionId + "/" + lessonId + "/"
				+ UUID.randomUUID() + "/true")).andExpect(request().asyncStarted()).andReturn();
		student.getRequest().getAsyncContext().complete();
	}

	private void awaitChecks(AtomicInteger checks, int expected) throws Exception {
		long deadline = System.nanoTime() + Duration.ofSeconds(10).toNanos();
		while (checks.get() < expected && System.nanoTime() < deadline) {
			Thread.sleep(10);
		}
		assertTrue(checks.get() >= expected, "checks: " + checks.get());
	}

	@Test
	@DisplayName("D24: an Error from the presence check does not stop the later checks")
	void anErrorFromThePresenceCheckLeavesTheGuardFree() throws Exception {
		connectAndDisconnect(UUID.randomUUID(), true);
		AtomicInteger lookups = new AtomicInteger();
		sessionRead.set(() -> {
			if (lookups.getAndIncrement() == 0) {
				throw new AssertionError("an Error, not an Exception");
			}
			return row.get();
		});
		long before = hub.presenceChecksCompleted();

		hub.tickNow();
		awaitChecksCompleted(hub, before + 1);
		hub.tickNow();
		awaitChecksCompleted(hub, before + 2);

		assertTrue(lookups.get() >= 2, "lookups: " + lookups.get());
	}
}
