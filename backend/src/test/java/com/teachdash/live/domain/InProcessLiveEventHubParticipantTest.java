package com.teachdash.live.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.session.Session;
import org.springframework.session.SessionRepository;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import com.teachdash.accounts.domain.User;
import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.live.persistence.LiveSessionRepository;
import com.teachdash.live.persistence.LiveSessionRepository.SessionRow;
import com.teachdash.live.persistence.LiveSessionRepository.StateRow;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The known participants of a teacher stream in races, with a mocked database: the participants are a set the test
 * changes, and a tick runs only when the test asks for it.
 */
class InProcessLiveEventHubParticipantTest {

	private static final Duration BOUND = Duration.ofSeconds(5);

	private static final String REMOVED = "participant-removed";

	private static final JsonMapper JSON = JsonMapper.builder().build();

	private final UUID sessionId = UUID.randomUUID();

	private final Set<UUID> participants = ConcurrentHashMap.newKeySet();

	/** Runs once, inside the next read of the participant ids, after the ids are taken. */
	private final AtomicReference<Runnable> duringRead = new AtomicReference<>();

	/** Runs once, inside the next read of the participant ids, before the ids are taken. */
	private final AtomicReference<Runnable> beforeRead = new AtomicReference<>();

	/** Runs once, inside the next read of the session, after the row is taken. */
	private final AtomicReference<Runnable> afterSessionRead = new AtomicReference<>();

	private final AtomicBoolean userActive = new AtomicBoolean(true);

	private final AtomicBoolean sessionAbsent = new AtomicBoolean();

	private InProcessLiveEventHub hub;

	private MockMvc mvc;

	@BeforeEach
	void setUp() {
		Clock clock = Clock.systemUTC();
		LiveSessionProperties properties = new LiveSessionProperties(10, Duration.ofHours(12), Duration.ofHours(1), 50);
		User user = mock(User.class);
		when(user.isActive()).thenReturn(true);
		when(user.getSessionVersion()).thenReturn(0);
		User deactivated = mock(User.class);
		UserRepository users = mock(UserRepository.class);
		// The state at the time of the read, as a loaded row: a later change does not show in it.
		when(users.findById(any())).thenAnswer(call -> Optional.of(userActive.get() ? user : deactivated));
		@SuppressWarnings("unchecked")
		SessionRepository<Session> httpSessions = mock(SessionRepository.class);
		when(httpSessions.findById(any())).thenReturn(mock(Session.class));
		LiveSessionRepository repository = mock(LiveSessionRepository.class);
		when(repository.findById(any())).thenAnswer(call -> {
			Optional<SessionRow> row = sessionAbsent.get() ? Optional.empty()
					: Optional.of(
							new SessionRow(sessionId, UUID.randomUUID(), UUID.randomUUID(), clock.instant(), null));
			run(afterSessionRead);
			return row;
		});
		when(repository.findState(any())).thenReturn(Optional.of(new StateRow(null, null, null)));
		when(repository.findParticipants(any())).thenAnswer(call -> participants.stream()
				.map(id -> new LiveParticipantResponse(id, "Student"))
				.toList());
		when(repository.findParticipantIds(any())).thenAnswer(call -> {
			run(beforeRead);
			Set<UUID> read = Set.copyOf(participants);
			run(duringRead);
			return read;
		});
		hub = new InProcessLiveEventHub(properties, users, httpSessions, repository, clock);
		hub.start();
		mvc = MockMvcBuilders.standaloneSetup(new InProcessLiveEventHubStateTest.Probe(hub)).build();
	}

	private static void run(AtomicReference<Runnable> once) {
		Runnable hook = once.getAndSet(null);
		if (hook != null) {
			hook.run();
		}
	}

	@AfterEach
	void tearDown() {
		hub.stop();
	}

	private record Sent(
			String name,
			JsonNode data) {
	}

	/** The complete events written so far, pings included. */
	private static List<Sent> written(MvcResult result) {
		String content = new String(result.getResponse().getContentAsByteArray(), StandardCharsets.UTF_8);
		int end = content.lastIndexOf("\n\n");
		List<Sent> events = new ArrayList<>();
		for (String block : (end < 0 ? "" : content.substring(0, end)).split("\n\n")) {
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
			if (name != null && data != null) {
				events.add(new Sent(name, JSON.readTree(data)));
			}
		}
		return events;
	}

	private static List<Sent> named(MvcResult result, String name) {
		return written(result).stream().filter(event -> name.equals(event.name())).toList();
	}

	private static boolean awaitCount(MvcResult result, String name, int count, Duration within)
			throws InterruptedException {
		long deadline = System.nanoTime() + within.toNanos();
		while (named(result, name).size() < count) {
			if (System.nanoTime() > deadline) {
				return false;
			}
			Thread.sleep(10);
		}
		return true;
	}

	/**
	 * Ticks until one more ping is written. A tick is skipped for a stream whose last one still runs, so it is asked for
	 * again; the next ping shows that the tick before it is over.
	 */
	private void tick(MvcResult stream) throws InterruptedException {
		int pings = named(stream, "ping").size();
		long deadline = System.nanoTime() + BOUND.toNanos();
		do {
			assertTrue(System.nanoTime() < deadline, "no ping after a tick: " + written(stream));
			hub.tickNow();
		}
		while (!awaitCount(stream, "ping", pings + 1, Duration.ofMillis(200)));
	}

	private static boolean names(Sent event, UUID student) {
		return student.toString().equals(event.data().path("studentId").asString(null));
	}

	@Test
	@DisplayName("[live-lesson/R17-S5] An add racing a connect or a tick gives no false removal")
	void anAddRacingAConnectOrATickGivesNoFalseRemoval() throws Exception {
		// given a running session and a teacher stream, "X" added after the stream is registered and before its first state is read, and "Y" added while a tick of that stream reads the participants
		UUID x = UUID.randomUUID();
		UUID y = UUID.randomUUID();
		AtomicBoolean yAdded = new AtomicBoolean();
		hub.afterRegistration = () -> {
			participants.add(x);
			hub.participantsAdded(sessionId, List.of(x));
		};
		MvcResult stream = mvc.perform(get("/stream/" + sessionId + "/" + UUID.randomUUID() + "/" + UUID.randomUUID()))
				.andExpect(request().asyncStarted())
				.andReturn();
		assertTrue(awaitCount(stream, "state", 1, BOUND), "no state event");
		duringRead.set(() -> {
			participants.add(y);
			hub.participantsAdded(sessionId, List.of(y));
			yAdded.set(true);
		});

		// when further heartbeat ticks pass, and then "X" is removed from the session
		tick(stream);
		tick(stream);
		tick(stream);
		List<Sent> removedBefore = named(stream, REMOVED);
		participants.remove(x);
		tick(stream);
		boolean told = awaitCount(stream, REMOVED, 1, BOUND);
		tick(stream);
		tick(stream);

		// then no participant-removed named "X" or "Y" before the removal
		assertEquals(List.of(), removedBefore);
		// and "X" is named by the first state, by a participant-added, or both
		boolean inState = named(stream, "state").get(0).data().path("presence").path("participants").toString()
				.contains(x.toString());
		assertTrue(inState || named(stream, "participant-added").stream().anyMatch(event -> names(event, x)),
				written(stream).toString());
		// and after the removal the stream receives exactly one participant-removed, for "X"
		assertTrue(told, "no participant-removed: " + written(stream));
		List<Sent> removed = named(stream, REMOVED);
		assertEquals(1, removed.size(), removed.toString());
		assertTrue(names(removed.get(0), x), removed.toString());
		// and the add of "Y" did run inside a participant read and was announced
		assertTrue(yAdded.get(), "no tick read the participants");
		assertTrue(named(stream, "participant-added").stream().anyMatch(event -> names(event, y)),
				written(stream).toString());
	}

	/** Opens a teacher stream of a session with one participant and waits for its first state. */
	private MvcResult openWithParticipant(UUID student, UUID teacher) throws Exception {
		participants.add(student);
		MvcResult stream = mvc.perform(get("/stream/" + sessionId + "/" + UUID.randomUUID() + "/" + teacher))
				.andExpect(request().asyncStarted())
				.andReturn();
		assertTrue(awaitCount(stream, "state", 1, BOUND), "no state event");
		assertTrue(named(stream, "state").get(0).data().toString().contains(student.toString()));
		return stream;
	}

	private void awaitClosed(UUID teacher, MvcResult stream) throws InterruptedException {
		long deadline = System.nanoTime() + BOUND.toNanos();
		while (hub.openStreams(teacher) > 0) {
			assertTrue(System.nanoTime() < deadline, "the stream stays open: " + written(stream));
			Thread.sleep(10);
		}
	}

	@Test
	@DisplayName("A deactivation that lands during the participant read closes the stream with no participant-removed")
	void aDeactivationDuringTheParticipantReadGivesNoRemoval() throws Exception {
		// given a teacher stream with a participant in its first state
		UUID x = UUID.randomUUID();
		UUID teacher = UUID.randomUUID();
		MvcResult stream = openWithParticipant(x, teacher);
		AtomicBoolean ran = new AtomicBoolean();
		beforeRead.set(() -> {
			participants.remove(x);
			userActive.set(false);
			ran.set(true);
		});

		// when a tick reads the participants as the removal and the deactivation commit
		hub.tickNow();

		// then the stream is closed and no participant-removed was written
		awaitClosed(teacher, stream);
		assertTrue(ran.get(), "no tick read the participants");
		assertEquals(List.of(), named(stream, REMOVED));
	}

	@Test
	@DisplayName("A session deleted right after the session read gives one ended and no participant-removed")
	void aDeletionAfterTheSessionReadGivesOneEndedAndNoRemoval() throws Exception {
		// given a teacher stream with a participant in its first state
		UUID teacher = UUID.randomUUID();
		MvcResult stream = openWithParticipant(UUID.randomUUID(), teacher);
		AtomicBoolean ran = new AtomicBoolean();
		afterSessionRead.set(() -> {
			participants.clear();
			sessionAbsent.set(true);
			ran.set(true);
		});

		// when the delete commits right after a tick has read the running session, and a second tick passes
		tick(stream);
		tick(stream);

		// then the stream gets exactly one ended and no participant-removed
		awaitClosed(teacher, stream);
		assertTrue(ran.get(), "no tick read the session");
		assertEquals(1, named(stream, "ended").size(), written(stream).toString());
		assertEquals(List.of(), named(stream, REMOVED));
	}
}
