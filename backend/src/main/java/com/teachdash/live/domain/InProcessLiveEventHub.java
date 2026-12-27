package com.teachdash.live.domain;

import java.time.Clock;
import java.time.Instant;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.Queue;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.Semaphore;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.context.SmartLifecycle;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.session.SessionRepository;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import com.teachdash.accounts.domain.User;
import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.common.ApiException;
import com.teachdash.live.persistence.LiveSessionRepository;
import com.teachdash.live.persistence.LiveSessionRepository.SessionRow;

import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;

/**
 * Streams of one process: a map of session id to open streams. Writes to a client run on virtual threads, one at a
 * time per stream, so a stalled client holds only its own thread. As a {@link SmartLifecycle} with the default phase
 * it stops before the web server's graceful shutdown, so open streams do not hold the shutdown wait.
 */
@Component
class InProcessLiveEventHub implements LiveEventHub, SmartLifecycle {

	private static final Logger log = LoggerFactory.getLogger(InProcessLiveEventHub.class);

	private final LiveSessionProperties properties;

	private final UserRepository users;

	private final SessionRepository<?> httpSessions;

	private final LiveSessionRepository liveSessions;

	private final Clock clock;

	private final LiveDraftStore drafts;

	volatile ThreadPoolTaskScheduler scheduler;

	private static final int MAX_QUEUED_PER_STREAM = 64;

	private static final Duration DRAFT_DRAIN_PERIOD = Duration.ofMillis(250);

	private static final Duration DRAFT_IDLE = Duration.ofMinutes(30);

	private volatile ExecutorService writers;

	private final Semaphore tickChecks = new Semaphore(4);

	private final Map<UUID, Slots> slots = new ConcurrentHashMap<>();

	private final Map<UUID, List<Stream>> streams = new ConcurrentHashMap<>();

	private final Map<UUID, LastSent> lastSent = new ConcurrentHashMap<>();

	/** The current start of the hub; a stop ends it and a start replaces it. */
	private volatile Generation generation = new Generation();

	private final AtomicLong presenceChecksCompleted = new AtomicLong();

	/** Runs right after a stream is registered; a seam for tests, nothing in the application sets it. */
	volatile Runnable afterRegistration = () -> {
	};

	/** Runs after the presence of a new stream is counted and before it is registered; a seam for tests. */
	volatile Runnable afterPresenceCounted = () -> {
	};

	/**
	 * Guards {@link #presence}, and the registration of a stream against the stop flag. Taken before a bin of
	 * {@link #streams}, never inside one; separate from the monitors of {@link LastSent}, and never held across a
	 * database call.
	 */
	private final Object presenceLock = new Object();

	/** Entries by session, then by user, so a read or a first state touches one session only. */
	private final Map<UUID, Map<UUID, Presence>> presence = new HashMap<>();

	/** The default only serves tests that build the hub by hand; the property always wins in the application. */
	@Value("${teachdash.live.presence-grace}")
	private Duration presenceGrace = Duration.ofSeconds(10);

	InProcessLiveEventHub(
			LiveSessionProperties properties,
			UserRepository users,
			SessionRepository<?> httpSessions,
			LiveSessionRepository liveSessions,
			Clock clock) {
		this(properties, users, httpSessions, liveSessions, clock, new LiveDraftStore());
	}

	@Autowired
	InProcessLiveEventHub(
			LiveSessionProperties properties,
			UserRepository users,
			SessionRepository<?> httpSessions,
			LiveSessionRepository liveSessions,
			Clock clock,
			LiveDraftStore drafts) {
		this.drafts = drafts;
		this.properties = properties;
		this.users = users;
		this.httpSessions = httpSessions;
		this.liveSessions = liveSessions;
		this.clock = clock;
	}

	/** Also runs again after a stop, because Spring's test context cache pauses and restarts idle contexts. */
	@Override
	@PostConstruct
	public void start() {
		ThreadPoolTaskScheduler next = new ThreadPoolTaskScheduler();
		next.setThreadNamePrefix("live-event-hub-");
		next.setPoolSize(4);
		next.setRemoveOnCancelPolicy(true);
		next.initialize();
		writers = Executors.newVirtualThreadPerTaskExecutor();
		scheduler = next;
		generation = new Generation();
		next.scheduleWithFixedDelay(this::tick, properties.heartbeat());
		next.scheduleWithFixedDelay(this::drainDrafts, DRAFT_DRAIN_PERIOD);
	}

	@Override
	public boolean isRunning() {
		return !generation.stopped.get();
	}

	/** Completes every open stream with nothing more: the session is not ended, clients reconnect. */
	@Override
	public void stop() {
		// Under the lock that open() registers under, so no stream is registered after the loop below has started.
		synchronized (presenceLock) {
			if (!generation.stopped.compareAndSet(false, true)) {
				return;
			}
		}
		scheduler.shutdown();
		writers.shutdownNow();
		for (List<Stream> open : List.copyOf(streams.values())) {
			for (Stream stream : open) {
				close(stream, CloseReason.HUB_STOPPED);
			}
		}
		synchronized (presenceLock) {
			presence.clear();
		}
		log.info("Live event hub stopped");
	}

	@PreDestroy
	void destroy() {
		stop();
	}

	@Override
	public SseEmitter open(StreamRequest request) {
		reserve(request.userId());
		Stream stream = null;
		try {
			SseEmitter emitter = new SseEmitter(properties.maxDuration().plus(properties.heartbeat()).toMillis());
			stream = new Stream(request, emitter);
			Stream opened = stream;
			emitter.onTimeout(() -> {
				opened.timedOut = true;
				emitter.complete();
			});
			emitter.onCompletion(() -> release(opened, opened.timedOut ? CloseReason.TIMEOUT : CloseReason.COMPLETED));
			emitter.onError(error -> release(opened, CloseReason.ERROR));
			// Queued before registration so no event can be queued ahead of the first state.
			opened.queue.add(() -> sendFirstState(opened));
			// Counted before the stream is visible, so no first state can read the caller as offline; a failure
			// below releases the stream, which takes the count back.
			connectPresence(opened);
			afterPresenceCounted.run();
			boolean registered;
			// stop() sets its flag under this lock, so its loop sees this stream, or the stream is never registered.
			synchronized (presenceLock) {
				registered = !opened.generation.stopped.get();
				if (registered) {
					streams.compute(request.sessionId(), (id, open) -> {
						List<Stream> list = open == null ? new CopyOnWriteArrayList<>() : open;
						list.add(opened);
						return list;
					});
				}
			}
			if (!registered) {
				// The hub stopped, and maybe started again, after the count: no event may reach this stream.
				close(opened, CloseReason.HUB_STOPPED);
				return emitter;
			}
			afterRegistration.run();
			if (opened.released.get()) {
				removeEntry(opened);
			}
			drain(opened);
			log.info("Live stream opened for session {}, user {}", request.sessionId(), request.userId());
			return emitter;
		}
		catch (RuntimeException e) {
			if (stream != null) {
				release(stream, CloseReason.OPEN_FAILED);
			}
			else {
				unreserve(request.userId());
			}
			throw new IllegalStateException("The live stream could not be opened", e);
		}
	}

	@Override
	public void publish(UUID sessionId, Audience audience, String type, Object payload) {
		for (Stream stream : streams.getOrDefault(sessionId, List.of())) {
			if (audience == Audience.ALL || (audience == Audience.STUDENTS) == stream.request.student()) {
				submit(stream, () -> write(stream, SseEmitter.event()
						.name(type)
						.data(payload, MediaType.APPLICATION_JSON)));
			}
		}
	}

	/** Runs a publish task unless the hub is stopped; a task refused while stopping is dropped, clients reconnect. */
	private void dispatch(Runnable task) {
		ThreadPoolTaskScheduler current = scheduler;
		if (current == null || generation.stopped.get()) {
			return;
		}
		try {
			current.execute(task);
		}
		catch (RejectedExecutionException e) {
			log.debug("Live event dropped: the hub is stopping");
		}
	}

	@Override
	public void publishToUser(UUID sessionId, UUID userId, String type, Object payload) {
		for (Stream stream : streams.getOrDefault(sessionId, List.of())) {
			if (stream.request.userId().equals(userId)) {
				submit(stream, () -> write(stream, SseEmitter.event()
						.name(type)
						.data(payload, MediaType.APPLICATION_JSON)));
			}
		}
	}

	@Override
	public void answerSaved(UUID studentId, UUID lessonId, UUID itemId) {
		dispatch(() -> {
			try {
				Instant cutoff = clock.instant().minus(properties.maxDuration());
				liveSessions.findActiveSessionIdForParticipant(studentId, lessonId, cutoff)
						.ifPresent(sessionId -> {
							publish(sessionId, Audience.TEACHERS, "answer-saved",
									new LiveAnswerSaved(studentId, itemId));
							publishToUser(sessionId, studentId, "answer-updated", new LiveAnswerUpdated(itemId));
						});
			}
			catch (Exception e) {
				log.warn("Live answer event failed for lesson {}: {}", lessonId, e.getClass().getSimpleName());
			}
			dropDraft(studentId, lessonId, itemId);
		});
	}

	@Override
	public void answerReset(UUID studentId, UUID lessonId, UUID itemId) {
		dispatch(() -> dropDraft(studentId, lessonId, itemId));
	}

	/** The student's answer was stored or deleted: the draft of the item is dropped and the teacher told. */
	private void dropDraft(UUID studentId, UUID lessonId, UUID itemId) {
		try {
			Instant cutoff = clock.instant().minus(properties.maxDuration());
			liveSessions.findActiveSessionIdForParticipant(studentId, lessonId, cutoff).ifPresent(sessionId -> {
				if (drafts.drop(sessionId, studentId, itemId)) {
					publish(sessionId, Audience.TEACHERS, "draft-changed", new LiveDraftChanged(studentId, itemId));
				}
			});
		}
		catch (Exception e) {
			log.warn("Live draft drop failed for lesson {}: {}", lessonId, e.getClass().getSimpleName());
		}
	}

	@Override
	public void answerUpdated(UUID studentId, UUID lessonId, UUID itemId) {
		tellChange("answer-saved", studentId, lessonId, itemId, true);
	}

	@Override
	public void unfinishedChanged(UUID studentId, UUID lessonId, UUID itemId, boolean tellStudent) {
		tellChange("unfinished-changed", studentId, lessonId, itemId, tellStudent);
	}

	/** The student is never told about an item that is not visible to them. */
	private void tellChange(String teacherEvent, UUID studentId, UUID lessonId, UUID itemId, boolean tellStudent) {
		dispatch(() -> {
			try {
				Instant cutoff = clock.instant().minus(properties.maxDuration());
				liveSessions.findActiveSessionIdForParticipant(studentId, lessonId, cutoff)
						.ifPresent(sessionId -> {
							publish(sessionId, Audience.TEACHERS, teacherEvent,
									new LiveAnswerSaved(studentId, itemId));
							if (tellStudent && !liveSessions.isTeacherOnlyItem(itemId)) {
								publishToUser(sessionId, studentId, "answer-updated", new LiveAnswerUpdated(itemId));
							}
						});
			}
			catch (Exception e) {
				log.warn("Live answer event failed for lesson {}: {}", lessonId, e.getClass().getSimpleName());
			}
		});
	}

	@Override
	public void draftChanged(UUID sessionId, UUID studentId, UUID itemId) {
		sendDraftEvent(sessionId, studentId, itemId, true);
	}

	@Override
	public void draftDropped(UUID sessionId, UUID studentId, UUID itemId) {
		sendDraftEvent(sessionId, studentId, itemId, false);
	}

	/** A change still queued when its draft is dropped is not sent: the drop has sent its own event. */
	private void sendDraftEvent(UUID sessionId, UUID studentId, UUID itemId, boolean onlyIfHeld) {
		dispatch(() -> {
			try {
				Runnable send = () -> publish(sessionId, Audience.TEACHERS, "draft-changed",
						new LiveDraftChanged(studentId, itemId));
				if (onlyIfHeld) {
					drafts.ifHeld(sessionId, studentId, itemId, send);
				}
				else {
					send.run();
				}
			}
			catch (Exception e) {
				log.warn("Live draft event failed for session {}: {}", sessionId, e.getClass().getSimpleName());
			}
		});
	}

	@Override
	public void stateChanged(UUID sessionId) {
		dispatch(() -> sendStateIfChanged(sessionId));
	}

	/** The state step of {@link #stateChanged}, on the calling thread; a failure is logged, not thrown. */
	private void sendStateIfChanged(UUID sessionId) {
		try {
			LastSent last = lastSentOfOpen(sessionId);
			boolean retry = false;
			while (last != null) {
				synchronized (last) {
					LiveFollowState state = readState(sessionId);
					if (retry || !state.equals(last.state)) {
						last.state = state;
						publishStateChanged(sessionId, state);
					}
				}
				LastSent current = lastSent.get(sessionId);
				if (current == last) {
					return;
				}
				last = current;
				retry = true;
			}
		}
		catch (Exception e) {
			log.warn("Live state event failed for session {}: {}", sessionId, e.getClass().getSimpleName());
		}
	}

	/**
	 * Skips a stream whose first state is not read yet: that read follows this one under the same monitor, so it
	 * returns this value or a newer one, and a state-changed with the older value would only follow it. This holds
	 * because {@link #sendStateIfChanged} goes round again when the {@link LastSent} was replaced during a pass.
	 */
	private void publishStateChanged(UUID sessionId, LiveFollowState state) {
		for (Stream stream : streams.getOrDefault(sessionId, List.of())) {
			if (stream.firstStateRead) {
				submit(stream, () -> write(stream, SseEmitter.event()
						.name("state-changed")
						.data(state, MediaType.APPLICATION_JSON)));
			}
		}
	}

	/** The last sent state of a session, created only while it has an open stream; null otherwise. */
	private LastSent lastSentOfOpen(UUID sessionId) {
		LastSent[] result = { null };
		streams.computeIfPresent(sessionId, (id, open) -> {
			result[0] = lastSent.computeIfAbsent(id, key -> new LastSent());
			return open;
		});
		return result[0];
	}

	/** One task for all of it: two dispatches have no order, and the state must go before the content change. */
	@Override
	public void lessonContentDeleted(UUID lessonId) {
		dispatch(() -> {
			try {
				List<UUID> sessionIds = activeSessionsOfLesson(lessonId);
				for (UUID sessionId : sessionIds) {
					sendStateIfChanged(sessionId);
					contentChanged(sessionId);
				}
				dropDraftsOfDeletedItems(lessonId, sessionIds);
			}
			catch (Exception e) {
				log.warn("Live content-deleted event failed for lesson {}: {}", lessonId, e.getClass().getSimpleName());
			}
		});
	}

	@Override
	public void lessonContentChanged(UUID lessonId) {
		dispatch(() -> {
			try {
				activeSessionsOfLesson(lessonId).forEach(this::contentChanged);
			}
			catch (Exception e) {
				log.warn("Live content-changed event failed for lesson {}: {}", lessonId, e.getClass().getSimpleName());
			}
		});
	}

	/**
	 * Queues content-changed on every stream of the session, one at most per stream. The flag is cleared before the
	 * write, so a change that finds it set is covered by a write that is still to come.
	 */
	void contentChanged(UUID sessionId) {
		for (Stream stream : streams.getOrDefault(sessionId, List.of())) {
			if (stream.contentPending.compareAndSet(false, true)) {
				submit(stream, () -> {
					stream.contentPending.set(false);
					write(stream, SseEmitter.event()
							.name("content-changed")
							.data(Map.of(), MediaType.APPLICATION_JSON));
				});
			}
		}
	}

	private List<UUID> activeSessionsOfLesson(UUID lessonId) {
		Instant cutoff = clock.instant().minus(properties.maxDuration());
		return liveSessions.findActiveSessionIdsForLesson(lessonId, cutoff);
	}

	/** Drops the drafts of the items the students of the lesson no longer see, with draft-changed; one select, none without drafts. */
	private void dropDraftsOfDeletedItems(UUID lessonId, List<UUID> sessionIds) {
		List<UUID> holding = sessionIds.stream().filter(drafts::holdsDraftsOf).toList();
		if (holding.isEmpty()) {
			return;
		}
		Set<UUID> existing = Set.copyOf(liveSessions.findItemIdsOfLesson(lessonId));
		for (UUID sessionId : holding) {
			for (LiveDraftStore.Held dropped : drafts.removeIf(sessionId,
					draft -> !existing.contains(draft.itemId()))) {
				publish(sessionId, Audience.TEACHERS, "draft-changed",
						new LiveDraftChanged(dropped.studentId(), dropped.itemId()));
			}
		}
	}

	private LiveFollowState readState(UUID sessionId) {
		return liveSessions.findState(sessionId)
				.map(row -> new LiveFollowState(row.partId(), row.itemId()))
				.orElse(new LiveFollowState(null, null));
	}

	/** Runs on the stream's own queue: reads the stored state and writes the first event. */
	private void sendFirstState(Stream stream) {
		if (stream.released.get()) {
			return;
		}
		StreamRequest request = stream.request;
		LastSent last = lastSentOfOpen(request.sessionId());
		if (last == null) {
			return;
		}
		LiveFollowState state;
		LiveStatePresence statePresence = null;
		synchronized (last) {
			try {
				state = readState(request.sessionId());
				statePresence = presenceOf(request);
			}
			catch (RuntimeException e) {
				log.warn("Live first state failed for session {}: {}", request.sessionId(),
						e.getClass().getSimpleName());
				state = null;
			}
			if (state != null) {
				if (last.state == null) {
					last.state = state;
				}
				stream.firstStateRead = true;
			}
		}
		if (state == null) {
			close(stream, CloseReason.FIRST_STATE_FAILED);
			return;
		}
		if (statePresence.participants() != null) {
			statePresence.participants().forEach(participant -> stream.known.add(participant.studentId()));
		}
		write(stream, SseEmitter.event()
				.name("state")
				.data(new LiveState(request.sessionId(), request.lessonId(), null, state.partId(), state.itemId(),
						statePresence),
						MediaType.APPLICATION_JSON));
	}

	/** Read after the stream is registered, so the caller's own connect is in it and a racing connect is not lost. */
	private LiveStatePresence presenceOf(StreamRequest request) {
		boolean teacherConnected = teacherConnected(request.sessionId());
		if (request.student()) {
			return new LiveStatePresence(teacherConnected, null);
		}
		Set<UUID> connected = connectedStudents(request.sessionId());
		List<LivePresenceEntry> participants = liveSessions.findParticipants(request.sessionId()).stream()
				.map(participant -> new LivePresenceEntry(participant.studentId(),
						connected.contains(participant.studentId())))
				.toList();
		return new LiveStatePresence(teacherConnected, participants);
	}

	@Override
	public void participantsAdded(UUID sessionId, List<UUID> studentIds) {
		for (Stream stream : streams.getOrDefault(sessionId, List.of())) {
			if (stream.request.student()) {
				continue;
			}
			for (UUID studentId : studentIds) {
				submit(stream, () -> {
					stream.known.add(studentId);
					write(stream, SseEmitter.event()
							.name("participant-added")
							.data(new LiveParticipantAdded(studentId), MediaType.APPLICATION_JSON));
				});
			}
		}
	}

	@Override
	public void sessionEnded(UUID sessionId, Instant endedAt) {
		List<Stream> open = streams.getOrDefault(sessionId, List.of());
		log.info("Live session {} ended, {} streams", sessionId, open.size());
		dropPresence(sessionId);
		for (Stream stream : open) {
			submit(stream, () -> sendEnded(stream, endedAt));
		}
	}

	private void reserve(UUID userId) {
		boolean[] reserved = { false };
		slots.compute(userId, (id, current) -> {
			Slots next = current == null ? new Slots() : current;
			if (next.count < properties.maxStreamsPerUser()) {
				next.count++;
				reserved[0] = true;
			}
			return next;
		});
		if (!reserved[0]) {
			log.info("Live stream refused for user {}: too many open streams", userId);
			throw ApiException.rateLimited(properties.heartbeat().toSeconds());
		}
	}

	@Override
	public int openStreams(UUID userId) {
		Slots current = slots.get(userId);
		return current == null ? 0 : current.count;
	}

	@Override
	public boolean teacherConnected(UUID sessionId) {
		return !connectedUsers(sessionId, false).isEmpty();
	}

	@Override
	public Set<UUID> connectedStudents(UUID sessionId) {
		return connectedUsers(sessionId, true);
	}

	private Set<UUID> connectedUsers(UUID sessionId, boolean student) {
		Instant now = clock.instant();
		Set<UUID> connected = new HashSet<>();
		synchronized (presenceLock) {
			presence.getOrDefault(sessionId, Map.of()).forEach((userId, entry) -> {
				boolean inGrace = entry.offlineSince != null && entry.offlineSince.plus(presenceGrace).isAfter(now);
				if (entry.student == student && (entry.count > 0 || inGrace)) {
					connected.add(userId);
				}
			});
		}
		return connected;
	}

	private void unreserve(UUID userId) {
		slots.compute(userId, (id, current) -> {
			if (current == null || current.count <= 1) {
				return null;
			}
			current.count--;
			return current;
		});
	}

	/** Frees the slot and the map entry once, whichever callback comes first. */
	private void release(Stream stream, CloseReason reason) {
		if (!stream.released.compareAndSet(false, true)) {
			return;
		}
		// Before the slot count drops, so a reader that sees the count at 0 finds offlineSince already set.
		disconnectPresence(stream, reason);
		unreserve(stream.request.userId());
		removeEntry(stream);
		log.info("Live stream closed for session {}, user {}, reason {}", stream.request.sessionId(),
				stream.request.userId(), reason);
	}

	private void removeEntry(Stream stream) {
		streams.computeIfPresent(stream.request.sessionId(), (id, open) -> {
			open.remove(stream);
			if (open.isEmpty()) {
				lastSent.remove(id);
				return null;
			}
			return open;
		});
	}

	/** Queues a task for the stream; tasks of one stream run one at a time, in order, on a virtual thread. */
	private void submit(Stream stream, Runnable task) {
		if (stream.queue.size() >= MAX_QUEUED_PER_STREAM) {
			log.warn("Live stream for session {} is too slow, dropped", stream.request.sessionId());
			stream.queue.clear();
			release(stream, CloseReason.QUEUE_OVERFLOW);
			Thread.startVirtualThread(() -> close(stream, CloseReason.QUEUE_OVERFLOW));
			return;
		}
		stream.queue.add(task);
		drain(stream);
	}

	private void drain(Stream stream) {
		while (!stream.queue.isEmpty() && stream.draining.compareAndSet(false, true)) {
			try {
				writers.execute(() -> run(stream));
			}
			catch (RuntimeException e) {
				stream.draining.set(false);
				return;
			}
			return;
		}
	}

	private void run(Stream stream) {
		try {
			Runnable task;
			while ((task = stream.queue.poll()) != null) {
				try {
					task.run();
				}
				catch (Exception e) {
					log.warn("Live stream task failed for session {}: {}", stream.request.sessionId(),
							e.getClass().getSimpleName());
				}
			}
		}
		finally {
			stream.draining.set(false);
			if (!stream.queue.isEmpty()) {
				drain(stream);
			}
		}
	}

	/** Writes the ended event at most once per stream, then closes it. */
	private void sendEnded(Stream stream, Instant endedAt) {
		dropPresence(stream.request.sessionId());
		if (stream.ended.compareAndSet(false, true)) {
			write(stream, SseEmitter.event()
					.name("ended")
					.data(new LiveEnded(stream.request.sessionId(), endedAt), MediaType.APPLICATION_JSON));
		}
		close(stream, CloseReason.SESSION_ENDED);
	}

	/** Writes one event; a failed write drops the stream and completes it, whatever the exception. */
	private boolean write(Stream stream, SseEmitter.SseEventBuilder event) {
		try {
			stream.emitter.send(event);
			return true;
		}
		catch (Exception e) {
			close(stream, CloseReason.WRITE_FAILED);
			return false;
		}
	}

	private void close(Stream stream, CloseReason reason) {
		release(stream, reason);
		try {
			stream.emitter.complete();
		}
		catch (Exception e) {
			log.debug("Completing a live stream failed: {}", e.getClass().getSimpleName());
		}
	}

	private void tick() {
		startPresenceCheck();
		for (List<Stream> open : streams.values()) {
			for (Stream stream : open) {
				if (stream.ticking.compareAndSet(false, true)) {
					submit(stream, () -> {
						try {
							tick(stream);
						}
						finally {
							stream.ticking.set(false);
						}
					});
				}
			}
		}
	}

	/** Queues one presence check unless one runs; a database that hangs stalls that check only, not the pings. */
	private void startPresenceCheck() {
		Generation current = generation;
		AtomicBoolean guard = current.presenceChecking;
		if (!guard.compareAndSet(false, true)) {
			return;
		}
		try {
			scheduler.execute(() -> {
				try {
					try {
						presenceTick(current);
					}
					catch (Exception e) {
						log.warn("Live presence check failed: {}", e.getClass().getSimpleName());
					}
					sweepDrafts();
				}
				finally {
					presenceChecksCompleted.incrementAndGet();
					guard.set(false);
				}
			});
		}
		catch (RuntimeException e) {
			guard.set(false);
		}
	}

	@Override
	public long presenceChecksCompleted() {
		return presenceChecksCompleted.get();
	}

	@Override
	public void drainDrafts() {
		try {
			for (LiveDraftStore.Due due : drafts.takeDue(clock.instant())) {
				try {
					drafts.ifHeld(due.sessionId(), due.studentId(), due.itemId(),
							() -> publish(due.sessionId(), Audience.TEACHERS, "draft-changed",
									new LiveDraftChanged(due.studentId(), due.itemId())));
				}
				catch (Exception e) {
					log.warn("Live draft event failed for session {}: {}", due.sessionId(),
							e.getClass().getSimpleName());
				}
			}
		}
		catch (Exception e) {
			log.warn("Live draft drain failed: {}", e.getClass().getSimpleName());
		}
	}

	/**
	 * Drops the drafts of sessions that ended or expired without any event (their streams got ended), and those of
	 * students who are no longer participants or idle for 30 minutes with draft-changed. One select per tick, none
	 * without drafts.
	 */
	private void sweepDrafts() {
		try {
			Set<UUID> held = drafts.sessionIds();
			if (held.isEmpty()) {
				return;
			}
			Instant now = clock.instant();
			Instant idleBefore = now.minus(DRAFT_IDLE);
			Map<UUID, LiveSessionRepository.SessionParticipants> found = new HashMap<>();
			for (LiveSessionRepository.SessionParticipants entry : liveSessions.findWithParticipants(held)) {
				found.put(entry.session().id(), entry);
			}
			for (UUID sessionId : held) {
				LiveSessionRepository.SessionParticipants entry = found.get(sessionId);
				if (entry == null || endedAt(entry.session(), now) != null) {
					drafts.dropSession(sessionId);
					continue;
				}
				for (LiveDraftStore.Held dropped : drafts.removeIf(sessionId,
						draft -> !entry.participantIds().contains(draft.studentId())
								|| !draft.updatedAt().isAfter(idleBefore))) {
					publish(sessionId, Audience.TEACHERS, "draft-changed",
							new LiveDraftChanged(dropped.studentId(), dropped.itemId()));
				}
			}
		}
		catch (Exception e) {
			log.warn("Live draft sweep failed: {}", e.getClass().getSimpleName());
		}
	}

	@Override
	public void tickNow() {
		tick();
	}

	/** Checks the stream under the permit, then writes the outcome outside it, so a stalled client holds no permit. */
	private void tick(Stream stream) {
		if (!write(stream, SseEmitter.event().name("ping").data(Map.of(), MediaType.APPLICATION_JSON))) {
			return;
		}
		Decision decision;
		tickChecks.acquireUninterruptibly();
		try {
			decision = check(stream);
		}
		finally {
			tickChecks.release();
		}
		switch (decision) {
			case Ended ended -> sendEnded(stream, ended.endedAt());
			case Close close -> close(stream, CloseReason.TICK_REVOKED);
			case Keep keep -> sendRemoved(stream, keep.participantIds());
		}
	}

	/** Tells a teacher stream of each known student who is no longer a participant, once per removal. */
	private void sendRemoved(Stream stream, Set<UUID> participantIds) {
		for (UUID studentId : List.copyOf(stream.known)) {
			if (!participantIds.contains(studentId)) {
				stream.known.remove(studentId);
				write(stream, SseEmitter.event()
						.name("participant-removed")
						.data(new LiveParticipantRemoved(studentId), MediaType.APPLICATION_JSON));
			}
		}
	}

	private Decision check(Stream stream) {
		StreamRequest request = stream.request;
		// Read before the checks below: a deactivation, delete or end that lands in between is then seen by them.
		Set<UUID> participantIds = stream.known.isEmpty() ? Set.of()
				: liveSessions.findParticipantIds(request.sessionId());
		User user = users.findById(request.userId()).orElse(null);
		if (user == null || !user.isActive() || user.getSessionVersion() != request.sessionVersion()
				|| httpSessions.findById(request.httpSessionId()) == null) {
			return new Close();
		}
		Instant now = clock.instant();
		SessionRow session = liveSessions.findById(request.sessionId()).orElse(null);
		Instant endedAt = session == null ? now : endedAt(session, now);
		if (endedAt != null) {
			return new Ended(endedAt);
		}
		if (request.student() && !liveSessions.isParticipant(request.sessionId(), request.userId())) {
			return new Close();
		}
		return new Keep(participantIds);
	}

	/** The end time of an ended or expired session, or null while it is running. */
	private Instant endedAt(SessionRow session, Instant now) {
		if (session.endedAt() != null) {
			return session.endedAt();
		}
		Instant expiresAt = session.startedAt().plus(properties.maxDuration());
		return expiresAt.isAfter(now) ? null : expiresAt;
	}

	private sealed interface Decision permits Keep, Ended, Close {
	}

	private record Keep(
			Set<UUID> participantIds) implements Decision {
	}

	private record Ended(
			Instant endedAt) implements Decision {
	}

	private record Close() implements Decision {
	}

	/** Counts the stream; the first stream of a user in a session, with no grace pending, announces the connect. */
	private void connectPresence(Stream stream) {
		StreamRequest request = stream.request;
		synchronized (presenceLock) {
			stream.generation = generation;
			if (stream.released.get() || stream.generation.stopped.get()) {
				return;
			}
			PresenceKey key = new PresenceKey(request.sessionId(), request.userId());
			Presence current = entryOf(key);
			if (current != null && current.count == 0 && current.offlineSince != null
					&& !current.offlineSince.plus(presenceGrace).isAfter(clock.instant())) {
				// Reads already show the user as gone; the tick has not removed the entry yet, so this is a first connect.
				removeEntry(key);
				current = null;
			}
			boolean first = current == null;
			if (first) {
				current = new Presence(request.student());
				presence.computeIfAbsent(key.sessionId(), id -> new HashMap<>()).put(key.userId(), current);
			}
			current.offlineSince = null;
			current.count++;
			stream.presenceCounted = true;
			if (first) {
				announce(key, current.student, true);
				log.info("Live presence connected for session {}, user {}", key.sessionId(), key.userId());
			}
		}
	}

	/** Called from release before the slot count drops; the last stream starts the grace unless the hub or session ends. */
	private void disconnectPresence(Stream stream, CloseReason reason) {
		StreamRequest request = stream.request;
		synchronized (presenceLock) {
			if (!stream.presenceCounted) {
				return;
			}
			stream.presenceCounted = false;
			if (stream.generation != generation) {
				// Counted in an older generation, whose presence stop() cleared: nothing to take back.
				return;
			}
			PresenceKey key = new PresenceKey(request.sessionId(), request.userId());
			Presence current = entryOf(key);
			if (current == null) {
				return;
			}
			current.count--;
			if (current.count > 0) {
				return;
			}
			current.count = 0;
			if (reason == CloseReason.HUB_STOPPED || reason == CloseReason.SESSION_ENDED) {
				removeEntry(key);
			}
			else {
				current.offlineSince = clock.instant();
				log.info("Live presence grace started for session {}, user {}", key.sessionId(), key.userId());
			}
		}
	}

	/** Drops the entries of a session, with no event. */
	private void dropPresence(UUID sessionId) {
		synchronized (presenceLock) {
			presence.remove(sessionId);
		}
	}

	private Presence entryOf(PresenceKey key) {
		Map<UUID, Presence> users = presence.get(key.sessionId());
		return users == null ? null : users.get(key.userId());
	}

	private void removeEntry(PresenceKey key) {
		Map<UUID, Presence> users = presence.get(key.sessionId());
		if (users != null && users.remove(key.userId()) != null && users.isEmpty()) {
			presence.remove(key.sessionId());
		}
	}

	private void announce(PresenceKey key, boolean student, boolean connected) {
		if (student) {
			publish(key.sessionId(), Audience.TEACHERS, "presence-changed",
					new LiveStudentPresence(key.userId(), connected));
		}
		else {
			publish(key.sessionId(), Audience.STUDENTS, "presence-changed", new LiveTeacherPresence(connected));
		}
	}

	/**
	 * Sends the disconnect of every user whose grace has passed, and drops the entries of sessions that have no open
	 * stream and have ended, expired or been deleted: tick() visits only sessions that still have streams.
	 */
	void presenceTick() {
		presenceTick(generation);
	}

	private boolean isCurrent(Generation other) {
		return !other.stopped.get();
	}

	private void presenceTick(Generation own) {
		if (!isCurrent(own)) {
			return;
		}
		Instant now = clock.instant();
		Map<PresenceKey, Presence> due = new HashMap<>();
		Set<UUID> idleSessions = new HashSet<>();
		synchronized (presenceLock) {
			presence.forEach((sessionId, users) -> users.forEach((userId, entry) -> {
				if (entry.count > 0 || entry.offlineSince == null) {
					return;
				}
				if (!entry.offlineSince.plus(presenceGrace).isAfter(now)) {
					due.put(new PresenceKey(sessionId, userId), entry);
				}
				if (!streams.containsKey(sessionId)) {
					idleSessions.add(sessionId);
				}
			}));
		}
		for (UUID sessionId : idleSessions) {
			try {
				SessionRow session = liveSessions.findById(sessionId).orElse(null);
				if (session == null || endedAt(session, now) != null) {
					dropPresence(sessionId);
				}
			}
			catch (RuntimeException e) {
				log.warn("Live presence sweep failed for session {}: {}", sessionId, e.getClass().getSimpleName());
			}
		}
		Map<UUID, Set<UUID>> participants = new HashMap<>();
		for (PresenceKey key : due.keySet()) {
			if (due.get(key).student && !participants.containsKey(key.sessionId())) {
				try {
					participants.put(key.sessionId(), liveSessions.findParticipantIds(key.sessionId()));
				}
				catch (RuntimeException e) {
					log.warn("Live presence check failed for session {}: {}", key.sessionId(),
							e.getClass().getSimpleName());
				}
			}
		}
		Map<PresenceKey, Boolean> announced = new HashMap<>();
		for (PresenceKey key : due.keySet()) {
			if (!due.get(key).student) {
				announced.put(key, true);
			}
			else if (participants.containsKey(key.sessionId())) {
				announced.put(key, participants.get(key.sessionId()).contains(key.userId()));
			}
		}
		synchronized (presenceLock) {
			if (!isCurrent(own)) {
				return;
			}
			for (Map.Entry<PresenceKey, Boolean> checked : announced.entrySet()) {
				PresenceKey key = checked.getKey();
				Presence entry = entryOf(key);
				if (entry != due.get(key) || entry.count > 0 || entry.offlineSince == null
						|| entry.offlineSince.plus(presenceGrace).isAfter(now)) {
					continue;
				}
				removeEntry(key);
				if (checked.getValue()) {
					announce(key, entry.student, false);
					log.info("Live presence disconnected for session {}, user {}", key.sessionId(), key.userId());
				}
			}
		}
	}

	/** One start of the hub: whether it was stopped, and the guard of its presence check. */
	private static final class Generation {

		final AtomicBoolean stopped = new AtomicBoolean();

		/** Set while a presence check runs off the tick thread, so a slow database never holds a second one. */
		final AtomicBoolean presenceChecking = new AtomicBoolean();
	}

	private record PresenceKey(
			UUID sessionId,
			UUID userId) {
	}

	/** One user of one session: open streams, or the time the last one closed while the grace runs. */
	private static final class Presence {

		final boolean student;

		int count;

		Instant offlineSince;

		Presence(boolean student) {
			this.student = student;
		}
	}

	/** Why a stream was released, logged once per stream. */
	private enum CloseReason {
		SESSION_ENDED, TICK_REVOKED, WRITE_FAILED, QUEUE_OVERFLOW, HUB_STOPPED, OPEN_FAILED, FIRST_STATE_FAILED,
		TIMEOUT, COMPLETED, ERROR
	}

	/** The state last sent to a session; its monitor serializes the reads and sends of that session. */
	private static final class LastSent {

		LiveFollowState state;
	}

	private static final class Slots {

		int count;
	}

	private static final class Stream {

		final StreamRequest request;

		final SseEmitter emitter;

		final AtomicBoolean released = new AtomicBoolean();

		final Queue<Runnable> queue = new ConcurrentLinkedQueue<>();

		final AtomicBoolean draining = new AtomicBoolean();

		/** Set under the monitor of the session's last sent state, when the first state is read. */
		volatile boolean firstStateRead;

		final AtomicBoolean ended = new AtomicBoolean();

		volatile boolean timedOut;

		/** Set and cleared under the presence lock: whether this stream is in its user's open count. */
		boolean presenceCounted;

		/** The hub generation the presence was counted in; set under the presence lock. */
		Generation generation;

		/** Set while a content-changed is queued and its write has not started. */
		final AtomicBoolean contentPending = new AtomicBoolean();

		/** Set while a check of this stream runs, so a stalled client is not checked twice at once. */
		final AtomicBoolean ticking = new AtomicBoolean();

		/**
		 * The participants a teacher stream has been told of, always empty on a student stream. Read and written only
		 * by tasks on this stream's queue.
		 */
		final Set<UUID> known = new HashSet<>();

		Stream(StreamRequest request, SseEmitter emitter) {
			this.request = request;
			this.emitter = emitter;
		}
	}
}
