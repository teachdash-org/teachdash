package com.teachdash.enrolment.domain;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.time.Duration;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import com.teachdash.common.ApiException;
import com.teachdash.support.MutableClock;

/** Window start, max-keys eviction and reset after expiry of the per-teacher lookup limiter (R19). */
class TeacherLookupLimiterTest {

	private static final Duration WINDOW = Duration.ofHours(1);

	private final MutableClock clock = new MutableClock();
	private final UUID a = UUID.randomUUID();
	private final UUID b = UUID.randomUUID();
	private final UUID c = UUID.randomUUID();
	private final UUID d = UUID.randomUUID();

	private TeacherLookupLimiter limiter(int max, int maxKeys) {
		return new TeacherLookupLimiter(clock, max, WINDOW, maxKeys);
	}

	private static void count(TeacherLookupLimiter limiter, UUID teacher, int times) {
		for (int i = 0; i < times; i++) {
			limiter.count(teacher);
		}
	}

	private static void assertLocked(TeacherLookupLimiter limiter, UUID teacher, long retryAfterSeconds) {
		ApiException thrown = assertThrows(ApiException.class, () -> limiter.check(teacher));
		assertEquals(HttpStatus.TOO_MANY_REQUESTS, thrown.status());
		assertEquals("RATE_LIMITED", thrown.code());
		assertEquals(retryAfterSeconds, thrown.retryAfterSeconds());
	}

	@Test
	@DisplayName("The window starts at the first counted refusal and check throws 429 only at the limit")
	void theWindowStartsAtTheFirstCountedRefusal() {
		// given a limit of 2 and nothing counted: a check alone starts no window
		TeacherLookupLimiter limiter = limiter(2, 10);
		clock.advance(Duration.ofMinutes(5));
		assertDoesNotThrow(() -> limiter.check(a));

		// when the first refusal is counted, 30 minutes pass and the second one is counted
		limiter.count(a);
		assertDoesNotThrow(() -> limiter.check(a));
		clock.advance(Duration.ofMinutes(30));
		limiter.count(a);

		// then the add is refused with the time left of the window that began at the first refusal
		assertLocked(limiter, a, 1800);
		clock.advance(Duration.ofMillis(1_799_500));
		assertLocked(limiter, a, 1);
	}

	@Test
	@DisplayName("A full store evicts the entry below the limit first and keeps the locked ones")
	void aFullStoreEvictsTheEntryBelowTheLimitFirst() {
		// given a full store of three: a and c locked, b below the limit
		TeacherLookupLimiter limiter = limiter(2, 3);
		count(limiter, a, 2);
		count(limiter, b, 1);
		count(limiter, c, 2);

		// when a new teacher is counted
		limiter.count(d);

		// then the locked teachers are still locked
		assertLocked(limiter, a, 3600);
		assertLocked(limiter, c, 3600);
		// and b was evicted: its next refusal starts at one, not at two
		count(limiter, b, 1);
		assertDoesNotThrow(() -> limiter.check(b));
	}

	@Test
	@DisplayName("A full store of locked entries evicts the one whose window ends soonest")
	void aFullStoreOfLockedEntriesEvictsTheOldest() {
		// given a full store of three locked teachers, a first
		TeacherLookupLimiter limiter = limiter(2, 3);
		count(limiter, a, 2);
		clock.advance(Duration.ofMinutes(1));
		count(limiter, b, 2);
		count(limiter, c, 2);

		// when a new teacher is counted
		limiter.count(d);

		// then a, the oldest, is gone and the others stay locked
		assertDoesNotThrow(() -> limiter.check(a));
		assertLocked(limiter, b, 3600);
		assertLocked(limiter, c, 3600);
	}

	@Test
	@DisplayName("A full store drops expired entries before it evicts one below the limit")
	void aFullStoreDropsExpiredEntriesFirst() {
		// given a, locked at the start, then b below the limit and c locked 30 minutes later
		TeacherLookupLimiter limiter = limiter(2, 3);
		count(limiter, a, 2);
		clock.advance(Duration.ofMinutes(30));
		count(limiter, b, 1);
		count(limiter, c, 2);

		// when a's window has ended and a new teacher is counted
		clock.advance(Duration.ofMinutes(31));
		limiter.count(d);

		// then the expired a made the room: b kept its count and one more refusal locks it
		count(limiter, b, 1);
		assertLocked(limiter, b, 1740);
	}

	@Test
	@DisplayName("A refusal after the window ended starts a new window with a count of one")
	void aCountAfterExpiryStartsANewWindow() {
		// given a locked teacher
		TeacherLookupLimiter limiter = limiter(2, 10);
		count(limiter, a, 2);
		assertLocked(limiter, a, 3600);

		// when the window ends and one refusal is counted
		clock.advance(WINDOW);
		assertDoesNotThrow(() -> limiter.check(a));
		limiter.count(a);

		// then one more is allowed, and the second one of the new window locks it for a full window
		assertDoesNotThrow(() -> limiter.check(a));
		limiter.count(a);
		assertLocked(limiter, a, 3600);
	}
}
