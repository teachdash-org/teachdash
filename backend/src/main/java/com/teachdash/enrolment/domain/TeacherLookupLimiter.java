package com.teachdash.enrolment.domain;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.teachdash.common.ApiException;

/**
 * Limits the refused adds (EMAIL_TAKEN, STUDENT_EXISTS, ALREADY_ENROLLED) and the refused email corrections
 * (EMAIL_TAKEN) of a teacher together, in fixed windows that start at the first counted refusal. The count is
 * checked before the email is looked up and raised after a refusal, and is not given back. In memory only: a
 * restart resets it.
 * When the store is full, a new teacher evicts the entry whose window ends soonest among those below the
 * limit; locked entries go only when all are locked.
 */
@Component
class TeacherLookupLimiter {

	private final Clock clock;
	private final int max;
	private final Duration window;
	private final int maxKeys;
	private final Map<UUID, Entry> entries = new LinkedHashMap<>();

	@Autowired
	TeacherLookupLimiter(
			Clock clock,
			@Value("${teachdash.rate-limit.teacher-lookup.max}") int max,
			@Value("${teachdash.rate-limit.teacher-lookup.window}") Duration window,
			@Value("${teachdash.rate-limit.max-keys}") int maxKeys) {
		this.clock = clock;
		this.max = max;
		this.window = window;
		this.maxKeys = maxKeys;
	}

	/** Throws 429 with Retry-After when the teacher has used the budget of the current window. */
	synchronized void check(UUID teacherId) {
		Instant now = clock.instant();
		Entry entry = entries.get(teacherId);
		if (entry != null && !expired(entry, now) && entry.count >= max) {
			Duration left = Duration.between(now, entry.start.plus(window));
			long seconds = left.plusNanos(999_999_999).getSeconds();
			throw ApiException.rateLimited(Math.max(1, Math.min(seconds, window.getSeconds())));
		}
	}

	/** Counts one refusal; the first one of a window starts the window. */
	synchronized void count(UUID teacherId) {
		Instant now = clock.instant();
		Entry entry = entries.get(teacherId);
		if (entry != null && expired(entry, now)) {
			entry = null;
		}
		if (entry == null) {
			entries.remove(teacherId);
			makeRoom(now);
			entry = new Entry(now);
			entries.put(teacherId, entry);
		}
		entry.count++;
	}

	private static final class Entry {

		private final Instant start;
		private int count;

		Entry(Instant start) {
			this.start = start;
		}
	}

	/** Entries are kept in the order their windows started, so the soonest to end is first. */
	private void makeRoom(Instant now) {
		if (entries.size() < maxKeys) {
			return;
		}
		Iterator<Entry> oldest = entries.values().iterator();
		while (oldest.hasNext() && expired(oldest.next(), now)) {
			oldest.remove();
		}
		if (entries.size() < maxKeys) {
			return;
		}
		Iterator<Entry> belowLimit = entries.values().iterator();
		while (belowLimit.hasNext()) {
			if (belowLimit.next().count < max) {
				belowLimit.remove();
				return;
			}
		}
		Iterator<Entry> soonest = entries.values().iterator();
		soonest.next();
		soonest.remove();
	}

	private boolean expired(Entry entry, Instant now) {
		return !now.isBefore(entry.start.plus(window));
	}
}
