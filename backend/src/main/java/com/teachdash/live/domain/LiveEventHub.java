package com.teachdash.live.domain;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/** The only seam of the live event streams; a later multi-instance hub replaces the implementation only. */
public interface LiveEventHub {

	/** Which streams of a session get an event. */
	enum Audience {
		TEACHERS,
		STUDENTS,
		ALL
	}

	/** What the hub keeps of a stream; read on the request thread, the HTTP session object is never kept. */
	record StreamRequest(
			UUID userId,
			UUID sessionId,
			UUID lessonId,
			boolean student,
			String httpSessionId,
			int sessionVersion) {
	}

	/**
	 * Reserves one of the user's slots, creates the emitter, sends the first state event and registers the stream.
	 * Throws a 429 {@code ApiException} when the user is at the cap, before any emitter exists.
	 */
	SseEmitter open(StreamRequest request);

	/** Writes the event to the streams of the session on the hub executor. */
	void publish(UUID sessionId, Audience audience, String type, Object payload);

	/** Writes the event to the open streams of one user on the session on the hub executor. */
	void publishToUser(UUID sessionId, UUID userId, String type, Object payload);

	/** On the hub executor: finds the active session of the student on the lesson and tells its teacher streams. */
	void answerSaved(UUID studentId, UUID lessonId, UUID itemId);

	/**
	 * On the hub executor: finds the active session of the student on the lesson, tells its teacher streams that
	 * the answer changed and tells the streams of the student to re-read it.
	 */
	void answerUpdated(UUID studentId, UUID lessonId, UUID itemId);

	/**
	 * On the hub executor: finds the active session of the student on the lesson and tells its teacher streams that
	 * the unfinished answer changed; with {@code tellStudent} also the streams of the student, to re-read the item.
	 */
	void unfinishedChanged(UUID studentId, UUID lessonId, UUID itemId, boolean tellStudent);

	/**
	 * On the hub executor: reads the stored state of the session and, when it differs from the last state sent
	 * to the session, sends state-changed to every stream.
	 */
	void stateChanged(UUID sessionId);

	/**
	 * On the hub executor: finds the active sessions of the lesson, whose stored state a delete or hide of a part
	 * or item may have cleared, and for each does what {@link #stateChanged} does, then sends content-changed.
	 */
	void lessonContentDeleted(UUID lessonId);

	/** On the hub executor: sends content-changed to every stream of the active sessions of the lesson. */
	void lessonContentChanged(UUID lessonId);

	/** Queues participant-added on every teacher stream of the session, one for each student. */
	void participantsAdded(UUID sessionId, List<UUID> studentIds);

	/** On the hub executor: sends ended to every stream of the session, then completes them. */
	void sessionEnded(UUID sessionId, Instant endedAt);

	/** The number of open streams of the user; the tests wait on it until the hub has seen a stream close. */
	int openStreams(UUID userId);

	/** Whether a teacher stream of the session is open or the last one closed less than the grace ago. */
	boolean teacherConnected(UUID sessionId);

	/** The students of the session with an open stream or a last one closed less than the grace ago. */
	Set<UUID> connectedStudents(UUID sessionId);

	/** How many background presence checks have finished; lets a test wait for a check that started after a point. */
	long presenceChecksCompleted();

	/**
	 * On the hub executor: tells the teacher streams of the session that a draft of the student changed, unless the
	 * store no longer holds it by then.
	 */
	void draftChanged(UUID sessionId, UUID studentId, UUID itemId);

	/** As {@link #draftChanged}, for a draft that was just removed: sent whether or not the store still holds it. */
	void draftDropped(UUID sessionId, UUID studentId, UUID itemId);

	/** On the hub executor: finds the active session of the student on the lesson and drops the draft of the item. */
	void answerReset(UUID studentId, UUID lessonId, UUID itemId);

	/** Sends the draft-changed of every pending draft whose last one is a second old by the clock. */
	void drainDrafts();

	/** Runs one heartbeat tick now, with the presence check and the draft sweep. */
	void tickNow();
}
