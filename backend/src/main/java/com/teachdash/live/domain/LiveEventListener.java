package com.teachdash.live.domain;

import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import com.teachdash.answers.domain.AnswerReset;
import com.teachdash.answers.domain.AnswerSaved;
import com.teachdash.answers.domain.AnswerUpdated;
import com.teachdash.answers.domain.UnfinishedChanged;
import com.teachdash.common.LessonContentChanged;
import com.teachdash.common.LessonContentDeleted;

/** Receives the events after commit and hands them to the hub; no database work here. */
@Component
class LiveEventListener {

	private final LiveEventHub hub;

	private final LiveDraftStore drafts;

	LiveEventListener(LiveEventHub hub, LiveDraftStore drafts) {
		this.hub = hub;
		this.drafts = drafts;
	}

	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
	void onAnswerSaved(AnswerSaved event) {
		hub.answerSaved(event.studentId(), event.lessonId(), event.itemId());
	}

	/** The hub finds the session of the student, drops the draft there and tells the teacher. */
	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
	void onAnswerReset(AnswerReset event) {
		hub.answerReset(event.studentId(), event.lessonId(), event.itemId());
	}

	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
	void onAnswerUpdated(AnswerUpdated event) {
		hub.answerUpdated(event.studentId(), event.lessonId(), event.itemId());
	}

	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
	void onUnfinishedChanged(UnfinishedChanged event) {
		hub.unfinishedChanged(event.studentId(), event.lessonId(), event.itemId(), event.tellStudent());
	}

	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
	void onSessionEnded(LiveSessionEnded event) {
		drafts.dropSession(event.sessionId());
		hub.sessionEnded(event.sessionId(), event.endedAt());
	}

	/** A student added again starts without the drafts held from before; the drafts are in memory only. */
	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
	void onParticipantsAdded(LiveParticipantsAdded event) {
		for (LiveDraftStore.Held dropped : drafts.removeIf(event.sessionId(),
				draft -> event.studentIds().contains(draft.studentId()))) {
			hub.draftDropped(event.sessionId(), dropped.studentId(), dropped.itemId());
		}
		hub.participantsAdded(event.sessionId(), event.studentIds());
	}

	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
	void onStateChanged(LiveStateChanged event) {
		hub.stateChanged(event.sessionId());
	}

	/**
	 * A deleted part or item, or a hidden or moved one, may have cleared the stored state of a session of the
	 * lesson; the hub re-reads it and then announces the content change.
	 */
	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
	void onLessonContentDeleted(LessonContentDeleted event) {
		hub.lessonContentDeleted(event.lessonId());
	}

	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
	void onLessonContentChanged(LessonContentChanged event) {
		hub.lessonContentChanged(event.lessonId());
	}
}
