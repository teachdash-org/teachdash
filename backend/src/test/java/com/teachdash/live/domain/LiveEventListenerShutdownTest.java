package com.teachdash.live.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.Mockito.mock;

import java.time.Clock;
import java.time.Duration;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.session.Session;
import org.springframework.session.SessionRepository;

import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.answers.domain.AnswerSaved;
import com.teachdash.common.LessonContentChanged;
import com.teachdash.common.LessonContentDeleted;
import com.teachdash.live.persistence.LiveSessionRepository;
import com.teachdash.media.support.LogCapture;

/** The listener over a hub that no longer accepts work: the announcing calls stay quiet. */
class LiveEventListenerShutdownTest {

	private final UUID sessionId = UUID.randomUUID();

	private final UUID lessonId = UUID.randomUUID();

	private InProcessLiveEventHub hub;

	private LiveEventListener listener;

	@BeforeEach
	void setUp() {
		LiveSessionProperties properties = new LiveSessionProperties(10, Duration.ofHours(12), Duration.ofHours(1), 50);
		@SuppressWarnings("unchecked")
		SessionRepository<Session> httpSessions = mock(SessionRepository.class);
		LiveDraftStore drafts = new LiveDraftStore();
		hub = new InProcessLiveEventHub(
				properties,
				mock(UserRepository.class),
				httpSessions,
				mock(LiveSessionRepository.class),
				Clock.systemUTC(),
				drafts);
		hub.start();
		listener = new LiveEventListener(hub, drafts);
	}

	@AfterEach
	void tearDown() {
		hub.stop();
	}

	@Test
	@DisplayName("[live-lesson/R6-S11] An event committed after the hub stopped is dropped without an error log")
	void eventAfterStopIsDroppedWithoutWarnOrError() {
		// given
		hub.stop();

		try (LogCapture log = new LogCapture()) {
			// when
			announceAll();

			// then
			assertNoWarnOrError(log);
		}
	}

	@Test
	@DisplayName("[live-lesson/R6-S11] An event announced while the scheduler is shut down and the flag is still false is dropped without an error log")
	void eventAfterSchedulerShutdownIsDroppedWithoutWarnOrError() {
		// given
		hub.scheduler.shutdown();

		try (LogCapture log = new LogCapture()) {
			// when
			announceAll();

			// then
			assertNoWarnOrError(log);
		}
	}

	private void announceAll() {
		assertThatCode(() -> listener.onAnswerSaved(new AnswerSaved(UUID.randomUUID(), lessonId, UUID.randomUUID())))
				.as("answerSaved announcement")
				.doesNotThrowAnyException();
		assertThatCode(() -> listener.onStateChanged(new LiveStateChanged(sessionId)))
				.as("stateChanged announcement")
				.doesNotThrowAnyException();
		assertThatCode(() -> listener.onLessonContentChanged(new LessonContentChanged(lessonId)))
				.as("lessonContentChanged announcement")
				.doesNotThrowAnyException();
		assertThatCode(() -> listener.onLessonContentDeleted(new LessonContentDeleted(lessonId)))
				.as("lessonContentDeleted announcement")
				.doesNotThrowAnyException();
	}

	private void assertNoWarnOrError(LogCapture log) {
		assertThat(log.warnMessages("")).as("WARN lines").isEmpty();
		assertThat(log.errorMessages("")).as("ERROR lines").isEmpty();
	}
}
