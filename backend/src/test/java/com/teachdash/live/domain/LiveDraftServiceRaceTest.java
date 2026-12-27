package com.teachdash.live.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.answers.persistence.AnswerRepository;
import com.teachdash.common.ApiException;
import com.teachdash.items.domain.ItemType;
import com.teachdash.items.domain.ItemTypeRegistry;
import com.teachdash.live.persistence.LiveSessionRepository;
import com.teachdash.live.persistence.LiveSessionRepository.SessionRow;

import tools.jackson.databind.json.JsonMapper;

/**
 * The draft PUT when the session or the item goes away between its first checks and the put (design decision D25,
 * live-lesson R14): the answer is 404 and the store holds nothing of the session. The teacher is told nothing, except
 * that a send which drops a draft held before it announces the drop while the session is still the student's, or still
 * runs (the student was removed from it).
 */
class LiveDraftServiceRaceTest {

	private final UUID student = UUID.randomUUID();

	private final UUID lesson = UUID.randomUUID();

	private final UUID item = UUID.randomUUID();

	private final StudentLiveSessionResponse session = new StudentLiveSessionResponse(UUID.randomUUID(),
			UUID.randomUUID(), lesson, "Past simple", "Teacher A", Instant.parse("2026-01-01T10:00:00Z"));

	private LiveDraftStore store;

	private LiveSessionService sessions;

	private AnswerRepository answers;

	private LiveEventHub hub;

	private LiveSessionRepository sessionRows;

	private LiveDraftService service;

	@BeforeEach
	void setUp() {
		store = new LiveDraftStore();
		sessions = mock(LiveSessionService.class);
		answers = mock(AnswerRepository.class);
		hub = mock(LiveEventHub.class);
		ItemType<?> freeText = mock(ItemType.class);
		when(freeText.answerable()).thenReturn(true);
		ItemTypeRegistry registry = mock(ItemTypeRegistry.class);
		when(registry.find("free-text")).thenAnswer(call -> Optional.of(freeText));
		sessionRows = mock(LiveSessionRepository.class);
		service = new LiveDraftService(store, mock(LiveDraftRateLimiter.class), sessions,
				sessionRows, new LiveSessionProperties(10, java.time.Duration.ofHours(12),
						java.time.Duration.ofHours(1), 50),
				answers, registry, hub, JsonMapper.builder().build(),
				Clock.fixed(Instant.parse("2026-01-01T10:05:00Z"), ZoneOffset.UTC));
	}

	@Test
	@DisplayName("D25: a session that ended or a student removed between the check and the put leaves no draft")
	void aSessionThatEndedBetweenTheCheckAndThePutLeavesNoDraft() {
		// given the session is found before the put and gone after it
		when(sessions.studentSession(student)).thenReturn(Optional.of(session), Optional.empty());
		when(answers.findVisibleItemTypeUnlocked(lesson, item)).thenReturn(Optional.of("free-text"));

		// when the student sends a draft
		ApiException thrown = assertThrows(ApiException.class,
				() -> service.send(student, item.toString(), "{\"answer\": \"text\"}"));

		// then the answer is 404, the store holds nothing of the session and the hub was told nothing
		assertEquals(404, thrown.status().value());
		assertFalse(store.holdsDraftsOf(session.id()));
		assertFalse(store.sessionIds().contains(session.id()));
		verifyNoInteractions(hub);
	}

	@Test
	@DisplayName("D25: an item deleted between the check and the put leaves no draft")
	void anItemDeletedBetweenTheCheckAndThePutLeavesNoDraft() {
		// given the item is found before the put and gone after it
		when(sessions.studentSession(student)).thenReturn(Optional.of(session));
		when(answers.findVisibleItemTypeUnlocked(lesson, item)).thenReturn(Optional.of("free-text"), Optional.empty());

		// when the student sends a draft
		ApiException thrown = assertThrows(ApiException.class,
				() -> service.send(student, item.toString(), "{\"answer\": \"text\"}"));

		// then the answer is 404, the store holds nothing of the session and the hub was told nothing
		assertEquals(404, thrown.status().value());
		assertFalse(store.holdsDraftsOf(session.id()));
		assertFalse(store.sessionIds().contains(session.id()));
		verifyNoInteractions(hub);
	}

	@Test
	@DisplayName("R14: a held draft that a send drops because its item is gone is announced as dropped")
	void aHeldDraftDroppedByASendIsAnnouncedAsDropped() {
		// given a held draft, and an item found before the next put and gone after it
		when(sessions.studentSession(student)).thenReturn(Optional.of(session));
		when(answers.findVisibleItemTypeUnlocked(lesson, item)).thenReturn(Optional.of("free-text"),
				Optional.of("free-text"), Optional.of("free-text"), Optional.empty());
		service.send(student, item.toString(), "{\"answer\": \"text\"}");

		// when the student sends the next draft
		ApiException thrown = assertThrows(ApiException.class,
				() -> service.send(student, item.toString(), "{\"answer\": \"more text\"}"));

		// then the answer is 404, nothing is held and the teacher is told of the drop once
		assertEquals(404, thrown.status().value());
		assertFalse(store.holdsDraftsOf(session.id()));
		verify(hub).draftDropped(session.id(), student, item);
	}

	@Test
	@DisplayName("R14: a held draft that a send drops because the session is gone is not announced")
	void aHeldDraftOfASessionThatIsGoneIsDroppedSilently() {
		// given a held draft, and a session found before the next put and gone after it
		when(sessions.studentSession(student)).thenReturn(Optional.of(session), Optional.of(session),
				Optional.of(session), Optional.empty());
		when(answers.findVisibleItemTypeUnlocked(lesson, item)).thenReturn(Optional.of("free-text"));
		service.send(student, item.toString(), "{\"answer\": \"text\"}");

		// when the student sends the next draft
		ApiException thrown = assertThrows(ApiException.class,
				() -> service.send(student, item.toString(), "{\"answer\": \"more text\"}"));

		// then the answer is 404, nothing is held and no drop is announced
		assertEquals(404, thrown.status().value());
		assertFalse(store.holdsDraftsOf(session.id()));
		verify(hub, never()).draftDropped(any(), any(), any());
	}

	@Test
	@DisplayName("R14: a held draft that a send drops because the student is removed from a running session is announced as dropped")
	void aHeldDraftOfARemovedStudentIsAnnouncedAsDropped() {
		// given a held draft, and a student removed between the next check and put, from a session that still runs
		whenTheStudentLosesTheSessionDuringTheSecondSend();
		sessionRowIs(Instant.parse("2026-01-01T10:00:00Z"), null);
		service.send(student, item.toString(), "{\"answer\": \"text\"}");

		// when the student sends the next draft
		ApiException thrown = assertThrows(ApiException.class,
				() -> service.send(student, item.toString(), "{\"answer\": \"more text\"}"));

		// then the answer is 404, nothing is held and the teacher is told of the drop once
		assertEquals(404, thrown.status().value());
		assertFalse(store.holdsDraftsOf(session.id()));
		verify(hub).draftDropped(session.id(), student, item);
	}

	@Test
	@DisplayName("R14: a held draft that a send drops because the session ended is not announced")
	void aHeldDraftOfAnEndedSessionIsDroppedSilently() {
		// given a held draft, and a session that ended between the next check and put
		whenTheStudentLosesTheSessionDuringTheSecondSend();
		sessionRowIs(Instant.parse("2026-01-01T10:00:00Z"), Instant.parse("2026-01-01T10:04:00Z"));
		service.send(student, item.toString(), "{\"answer\": \"text\"}");

		// when the student sends the next draft
		ApiException thrown = assertThrows(ApiException.class,
				() -> service.send(student, item.toString(), "{\"answer\": \"more text\"}"));

		// then the answer is 404, nothing is held and no drop is announced
		assertEquals(404, thrown.status().value());
		assertFalse(store.holdsDraftsOf(session.id()));
		verify(hub, never()).draftDropped(any(), any(), any());
	}

	@Test
	@DisplayName("R14: a held draft that a send drops because the session expired is not announced")
	void aHeldDraftOfAnExpiredSessionIsDroppedSilently() {
		// given a held draft, and a session past the maximum duration of 12 hours between the next check and put
		whenTheStudentLosesTheSessionDuringTheSecondSend();
		sessionRowIs(Instant.parse("2025-12-31T22:00:00Z"), null);
		service.send(student, item.toString(), "{\"answer\": \"text\"}");

		// when the student sends the next draft
		ApiException thrown = assertThrows(ApiException.class,
				() -> service.send(student, item.toString(), "{\"answer\": \"more text\"}"));

		// then the answer is 404, nothing is held and no drop is announced
		assertEquals(404, thrown.status().value());
		assertFalse(store.holdsDraftsOf(session.id()));
		verify(hub, never()).draftDropped(any(), any(), any());
	}

	/** The session is found by both checks of the first send and by the first check of the second only. */
	private void whenTheStudentLosesTheSessionDuringTheSecondSend() {
		when(sessions.studentSession(student)).thenReturn(Optional.of(session), Optional.of(session),
				Optional.of(session), Optional.empty());
		when(answers.findVisibleItemTypeUnlocked(lesson, item)).thenReturn(Optional.of("free-text"));
	}

	private void sessionRowIs(Instant startedAt, Instant endedAt) {
		when(sessionRows.findById(session.id()))
				.thenReturn(Optional.of(new SessionRow(session.id(), UUID.randomUUID(), lesson, startedAt, endedAt)));
	}

	@Test
	@DisplayName("R14: a held draft already dropped from the store during the re-check is not announced again")
	void aHeldDraftDroppedDuringTheRecheckIsNotAnnouncedAgain() {
		// given a held draft, and a hide that drops it from the store, as the hub does, while the next put is re-checked
		when(sessions.studentSession(student)).thenReturn(Optional.of(session));
		when(answers.findVisibleItemTypeUnlocked(lesson, item))
				.thenReturn(Optional.of("free-text"), Optional.of("free-text"), Optional.of("free-text"))
				.thenAnswer(call -> {
					assertTrue(store.drop(session.id(), student, item));
					return Optional.empty();
				});
		service.send(student, item.toString(), "{\"answer\": \"text\"}");

		// when the student sends the next draft
		ApiException thrown = assertThrows(ApiException.class,
				() -> service.send(student, item.toString(), "{\"answer\": \"more text\"}"));

		// then the answer is 404, nothing is held and the service announces no drop
		assertEquals(404, thrown.status().value());
		assertFalse(store.holdsDraftsOf(session.id()));
		verify(hub, never()).draftDropped(any(), any(), any());
	}

	@Test
	@DisplayName("D25: a send with both checks passing is kept and announced")
	void aSendWithBothChecksPassingIsKeptAndAnnounced() {
		// given the session and the item are there for both lookups
		when(sessions.studentSession(student)).thenReturn(Optional.of(session));
		when(answers.findVisibleItemTypeUnlocked(lesson, item)).thenReturn(Optional.of("free-text"));

		// when the student sends a draft
		service.send(student, item.toString(), "{\"answer\": \"text\"}");

		// then the store holds it and the hub was told
		assertTrue(store.holdsDraftsOf(session.id()));
		verify(hub).draftChanged(session.id(), student, item);
	}
}
