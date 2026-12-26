package com.teachdash.accounts.domain;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.teachdash.common.ApiException;

/**
 * Limits password reset requests per normalised address in fixed windows that start at the first request.
 * Requests count whether or not an account has the address. In memory only: a restart resets it.
 * When the store is full, a new key drops expired entries, else evicts the oldest entry below the limit. An
 * entry at the limit is never evicted: when none can go, the new address is refused, uncounted. After a live
 * entry is evicted, addresses without an entry start at the highest evicted count (the floor) until the last
 * evicted window ends, so eviction cannot raise the cap.
 */
@Component
public class PasswordResetEmailLimiter {

	private static final Logger log = LoggerFactory.getLogger(PasswordResetEmailLimiter.class);
	private static final Duration WARNING_INTERVAL = Duration.ofMinutes(1);

	private final Clock clock;
	private final int max;
	private final Duration window;
	private final int maxKeys;
	// Entries are kept in the order their windows started, so the soonest to end is first.
	private final Map<String, Entry> entries = new LinkedHashMap<>();
	// The floor is live while now is before floorEnd.
	private int floor;
	private Instant floorEnd = Instant.MIN;
	// Until then every entry is at its limit, so no room can be made.
	private Instant lockedUntil = Instant.MIN;
	private Instant lastWarning = Instant.MIN;

	@Autowired
	PasswordResetEmailLimiter(
			Clock clock,
			@Value("${teachdash.rate-limit.password-reset-email.max}") int max,
			@Value("${teachdash.rate-limit.password-reset-email.window}") Duration window,
			@Value("${teachdash.rate-limit.max-keys}") int maxKeys) {
		this.clock = clock;
		this.max = max;
		this.window = window;
		this.maxKeys = maxKeys;
	}

	/** The one normalisation step for the limiter key and for the account lookup. */
	public static String normalize(String email) {
		return email.strip().toLowerCase(Locale.ROOT);
	}

	/**
	 * Counts the request and returns true, or throws a coded 429 when the address is over its limit. Returns
	 * false, counting nothing, when the address has no entry and the store has no room for one.
	 */
	public synchronized boolean acquire(String email) {
		Instant now = clock.instant();
		String key = normalize(email);
		Entry entry = entries.get(key);
		if (entry != null && expired(entry, now)) {
			entries.remove(key);
			entry = null;
		}
		if (entry == null) {
			if (!makeRoom(now)) {
				warnStoreFull(now);
				return false;
			}
			entry = new Entry(now, now.isBefore(floorEnd) ? floor : 0);
			entries.put(key, entry);
		}
		if (entry.count >= max) {
			throw ApiException.rateLimited(retryAfterSeconds(entry, now));
		}
		entry.count++;
		return true;
	}

	private long retryAfterSeconds(Entry entry, Instant now) {
		Duration left = Duration.between(now, entry.start.plus(window));
		long seconds = left.plusNanos(999_999_999).getSeconds();
		return Math.max(1, Math.min(seconds, window.getSeconds()));
	}

	private boolean makeRoom(Instant now) {
		if (entries.size() < maxKeys) {
			return true;
		}
		if (now.isBefore(lockedUntil)) {
			return false;
		}
		// Window-start order with one window length: the expired entries are all at the head.
		Iterator<Entry> head = entries.values().iterator();
		while (head.hasNext() && expired(head.next(), now)) {
			head.remove();
		}
		if (entries.size() < maxKeys) {
			return true;
		}
		Iterator<Entry> oldest = entries.values().iterator();
		while (oldest.hasNext()) {
			Entry entry = oldest.next();
			if (entry.count < max) {
				oldest.remove();
				raiseFloor(entry, now);
				return true;
			}
		}
		lockedUntil = entries.values().iterator().next().start.plus(window);
		return false;
	}

	private void raiseFloor(Entry evicted, Instant now) {
		Instant end = evicted.start.plus(window);
		if (now.isBefore(floorEnd)) {
			floor = Math.max(floor, evicted.count);
			floorEnd = end.isAfter(floorEnd) ? end : floorEnd;
		}
		else {
			floor = evicted.count;
			floorEnd = end;
		}
	}

	private void warnStoreFull(Instant now) {
		if (!now.isBefore(lastWarning.plus(WARNING_INTERVAL))) {
			lastWarning = now;
			log.warn("Password reset address store is full, new addresses get no reset mail");
		}
	}

	private boolean expired(Entry entry, Instant now) {
		return !now.isBefore(entry.start.plus(window));
	}

	private static final class Entry {

		private final Instant start;
		private int count;

		Entry(Instant start, int count) {
			this.start = start;
			this.count = count;
		}
	}
}
