package com.teachdash.live.domain;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Predicate;

import org.springframework.stereotype.Component;

/**
 * The unsent drafts of the students of live sessions, in memory only. Keyed by session, then student, then item.
 * One lock guards all of it; every operation is a few map steps.
 */
@Component
public class LiveDraftStore {

	static final int MAX_DRAFTS_PER_STUDENT = 50;

	private static final Duration THROTTLE = Duration.ofSeconds(1);

	/**
	 * What a put did: whether the teacher is told now, the item of the draft the cap replaced, and whether the item
	 * already had a held draft.
	 */
	public record Put(
			boolean announce,
			Optional<UUID> replacedItemId,
			boolean replacedHeldDraft) {
	}

	private static final class Entry {

		String answer;

		Instant updatedAt;

		Instant lastSentAt;

		boolean pending;
	}

	private final Map<UUID, Map<UUID, Map<UUID, Entry>>> sessions = new HashMap<>();

	/** Keeps the answer text as sent; the first change of an item, and any change a second after the last sent one, is announced. */
	public synchronized Put put(UUID sessionId, UUID studentId, UUID itemId, String answer, Instant now) {
		Map<UUID, Entry> drafts = sessions
				.computeIfAbsent(sessionId, id -> new HashMap<>())
				.computeIfAbsent(studentId, id -> new HashMap<>());
		Entry entry = drafts.get(itemId);
		Optional<UUID> replaced = Optional.empty();
		boolean announce;
		boolean held = entry != null;
		if (!held) {
			if (drafts.size() >= MAX_DRAFTS_PER_STUDENT) {
				UUID oldest = oldest(drafts);
				drafts.remove(oldest);
				replaced = Optional.of(oldest);
			}
			entry = new Entry();
			drafts.put(itemId, entry);
			announce = true;
		}
		else {
			announce = !now.isBefore(entry.lastSentAt.plus(THROTTLE));
		}
		entry.answer = answer;
		entry.updatedAt = now;
		if (announce) {
			entry.lastSentAt = now;
		}
		entry.pending = !announce;
		return new Put(announce, replaced, held);
	}

	/** The drafts of one student, newest first, then by item id. */
	public synchronized List<LiveDraftResponse> list(UUID sessionId, UUID studentId) {
		List<LiveDraftResponse> result = new ArrayList<>();
		Map<UUID, Entry> drafts = sessions.getOrDefault(sessionId, Map.of()).getOrDefault(studentId, Map.of());
		drafts.forEach((itemId, entry) -> result.add(new LiveDraftResponse(itemId, entry.answer, entry.updatedAt)));
		result.sort(Comparator.comparing(LiveDraftResponse::updatedAt).reversed()
				.thenComparing(draft -> draft.itemId().toString()));
		return result;
	}

	/** A draft the drain is to announce. */
	public record Due(
			UUID sessionId,
			UUID studentId,
			UUID itemId) {
	}

	/** The pending drafts whose last announcement is a second old; they count as announced at {@code now}. */
	public synchronized List<Due> takeDue(Instant now) {
		List<Due> due = new ArrayList<>();
		sessions.forEach(
				(sessionId, students) -> students.forEach((studentId, drafts) -> drafts.forEach((itemId, entry) -> {
					if (entry.pending && !now.isBefore(entry.lastSentAt.plus(THROTTLE))) {
						entry.pending = false;
						entry.lastSentAt = now;
						due.add(new Due(sessionId, studentId, itemId));
					}
				})));
		return due;
	}

	/** Removes one draft; true when there was one. */
	public synchronized boolean drop(UUID sessionId, UUID studentId, UUID itemId) {
		Map<UUID, Map<UUID, Entry>> students = sessions.get(sessionId);
		if (students == null) {
			return false;
		}
		Map<UUID, Entry> drafts = students.get(studentId);
		if (drafts == null || drafts.remove(itemId) == null) {
			return false;
		}
		if (drafts.isEmpty()) {
			students.remove(studentId);
			if (students.isEmpty()) {
				sessions.remove(sessionId);
			}
		}
		return true;
	}

	public synchronized boolean holdsDraftsOf(UUID sessionId) {
		return sessions.containsKey(sessionId);
	}

	public synchronized boolean holds(UUID sessionId, UUID studentId, UUID itemId) {
		return sessions.getOrDefault(sessionId, Map.of()).getOrDefault(studentId, Map.of()).containsKey(itemId);
	}

	/** Runs the action only while the draft is held, under the store lock; the action must not block. */
	public synchronized void ifHeld(UUID sessionId, UUID studentId, UUID itemId, Runnable action) {
		if (holds(sessionId, studentId, itemId)) {
			action.run();
		}
	}

	public synchronized Set<UUID> sessionIds() {
		return Set.copyOf(sessions.keySet());
	}

	/** Removes every draft of the session. */
	public synchronized void dropSession(UUID sessionId) {
		sessions.remove(sessionId);
	}

	/** A draft as held, for the sweep. */
	public record Held(
			UUID studentId,
			UUID itemId,
			Instant updatedAt) {
	}

	/** Removes the drafts of the session that match, and returns them. */
	public synchronized List<Held> removeIf(UUID sessionId, Predicate<Held> test) {
		List<Held> removed = new ArrayList<>();
		sessions.getOrDefault(sessionId, Map.of()).forEach((studentId, drafts) -> drafts.forEach((itemId, entry) -> {
			Held held = new Held(studentId, itemId, entry.updatedAt);
			if (test.test(held)) {
				removed.add(held);
			}
		}));
		removed.forEach(held -> drop(sessionId, held.studentId(), held.itemId()));
		return removed;
	}

	private static UUID oldest(Map<UUID, Entry> drafts) {
		return drafts.entrySet().stream()
				.min(Comparator.comparing((Map.Entry<UUID, Entry> e) -> e.getValue().updatedAt)
						.thenComparing(e -> e.getKey().toString()))
				.orElseThrow()
				.getKey();
	}
}
