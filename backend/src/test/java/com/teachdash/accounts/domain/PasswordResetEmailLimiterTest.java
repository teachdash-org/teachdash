package com.teachdash.accounts.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.time.Duration;
import java.util.List;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import com.teachdash.common.ApiException;
import com.teachdash.mail.support.MailLogCapture;
import com.teachdash.support.MutableClock;

import ch.qos.logback.classic.Level;

/** R19 (S18-S24): counting and the warning of a full address store. A fresh limiter per test. */
class PasswordResetEmailLimiterTest {

	private static final String A = "anna@example.com";
	private static final String B = "bea@example.com";
	private static final String C = "cora@example.com";
	private static final String D = "dina@example.com";
	private static final String E = "ella@example.com";
	private static final String X = "xenia@example.com";

	private static final String FULL_WARNING = "Password reset address store is full, new addresses get no reset mail";

	private final MutableClock clock = new MutableClock();

	@Test
	@DisplayName("[accounts/R19-S18] A new address starts at the highest evicted count until the last evicted window ends")
	void aNewAddressStartsAtTheHighestEvictedCountUntilTheLastEvictedWindowEnds() {
		// given a limit of 4 per hour, a key store of 3, four requests for X at minute 0, two for A at minute 1, one for B at minute 10, one for C at minute 20 (C evicts A) and one for D at minute 30 (D evicts B)
		PasswordResetEmailLimiter limiter = limiter(4, 3);
		request(limiter, X, 4);
		advanceMinutes(1);
		request(limiter, A, 2);
		advanceMinutes(9);
		request(limiter, B, 1);
		advanceMinutes(10);
		request(limiter, C, 1);
		advanceMinutes(10);
		request(limiter, D, 1);

		// when at minute 65, when the window of X has ended, address E requests a password reset three times
		advanceMinutes(35);
		ApiException first = attempt(limiter, E);
		ApiException second = attempt(limiter, E);
		ApiException third = attempt(limiter, E);

		// then the first two requests are accepted and the third is rejected with 429 RATE_LIMITED
		assertNull(first);
		assertNull(second);
		assertRejected(third);
	}

	@Test
	@DisplayName("[accounts/R19-S19] An expired entry does not raise the starting count")
	void anExpiredEntryDoesNotRaiseTheStartingCount() {
		// given a limit of 3 per hour and a key store of 2, three requests for A at minute 0, one for B at minute 30 and one for C at minute 40 (C evicts B)
		PasswordResetEmailLimiter limiter = limiter(3, 2);
		request(limiter, A, 3);
		advanceMinutes(30);
		request(limiter, B, 1);
		advanceMinutes(10);
		request(limiter, C, 1);

		// when at minute 61, when the window of A has ended, address D requests a password reset three times
		advanceMinutes(21);
		ApiException first = attempt(limiter, D);
		ApiException second = attempt(limiter, D);
		ApiException third = attempt(limiter, D);

		// then the first two requests are accepted and the third is rejected with 429 RATE_LIMITED
		assertNull(first);
		assertNull(second);
		assertRejected(third);
	}

	@Test
	@DisplayName("[accounts/R19-S20] The starting count ends with the evicted window")
	void theStartingCountEndsWithTheEvictedWindow() {
		// given a limit of 3 per hour and a key store of 2, three requests for A at minute 0, one for B at minute 10 and one for C at minute 20 (C evicts B)
		PasswordResetEmailLimiter limiter = limiter(3, 2);
		request(limiter, A, 3);
		advanceMinutes(10);
		request(limiter, B, 1);
		advanceMinutes(10);
		request(limiter, C, 1);

		// when at minute 70, the instant the window that B had ends, address D requests a password reset four times
		advanceMinutes(50);
		ApiException first = attempt(limiter, D);
		ApiException second = attempt(limiter, D);
		ApiException third = attempt(limiter, D);
		ApiException fourth = attempt(limiter, D);

		// then the first three requests are accepted and the fourth is rejected with 429 RATE_LIMITED
		assertNull(first);
		assertNull(second);
		assertNull(third);
		assertRejected(fourth);
	}

	@Test
	@DisplayName("[accounts/R19-S21] An ended starting count is replaced, not kept")
	void anEndedStartingCountIsReplacedNotKept() {
		// given a limit of 3 per hour and a key store of 2, two requests for A at minute 0, one for B at minute 10 and one for C at minute 20 (C evicts A)
		PasswordResetEmailLimiter limiter = limiter(3, 2);
		request(limiter, A, 2);
		advanceMinutes(10);
		request(limiter, B, 1);
		advanceMinutes(10);
		request(limiter, C, 1);

		// when at minute 60, when the window that A had has ended, address D requests a password reset three times (D evicts B)
		advanceMinutes(40);
		ApiException first = attempt(limiter, D);
		ApiException second = attempt(limiter, D);
		ApiException third = attempt(limiter, D);

		// then the first two requests are accepted and the third is rejected with 429 RATE_LIMITED
		assertNull(first);
		assertNull(second);
		assertRejected(third);
	}

	@Test
	@DisplayName("[accounts/R19-S22] An address with an entry keeps its own count")
	void anAddressWithAnEntryKeepsItsOwnCount() {
		// given a limit of 3 per hour and a key store of 2, two requests for A at minute 0, one for B at minute 1 and one for C at minute 2 (C evicts A)
		PasswordResetEmailLimiter limiter = limiter(3, 2);
		request(limiter, A, 2);
		advanceMinutes(1);
		request(limiter, B, 1);
		advanceMinutes(1);
		request(limiter, C, 1);

		// when B requests a password reset three more times
		ApiException first = attempt(limiter, B);
		ApiException second = attempt(limiter, B);
		ApiException third = attempt(limiter, B);

		// then the first two requests are accepted and the third is rejected with 429 RATE_LIMITED
		assertNull(first);
		assertNull(second);
		assertRejected(third);
	}

	@Test
	@DisplayName("[accounts/R19-S23] A refused new address is logged at most once per minute, without the address")
	void aRefusedNewAddressIsLoggedAtMostOncePerMinuteWithoutTheAddress() {
		// given a limit of 3 per hour and a key store of 2, three requests for A and three for B, and the application log captured
		PasswordResetEmailLimiter limiter = limiter(3, 2);
		request(limiter, A, 3);
		request(limiter, B, 3);
		try (MailLogCapture log = new MailLogCapture()) {
			// when address C requests a password reset, address D requests one 59 seconds later, and address E one a further 1 second later
			attempt(limiter, C);
			List<String> afterC = fullWarnings(log);
			clock.advance(Duration.ofSeconds(59));
			attempt(limiter, D);
			List<String> afterD = fullWarnings(log);
			clock.advance(Duration.ofSeconds(1));
			attempt(limiter, E);
			List<String> afterE = fullWarnings(log);

			// then the log holds exactly two warnings with the text, one from the request of C and one from the request of E
			assertEquals(1, afterC.size());
			assertEquals(1, afterD.size());
			assertEquals(2, afterE.size());
			// and neither warning contains the address of C, D or E
			for (String warning : afterE) {
				for (String address : List.of(C, D, E)) {
					assertFalse(warning.contains(address), warning);
				}
			}
		}
	}

	@Test
	@DisplayName("[accounts/R19-S24] An address's own expired entry does not raise the starting count")
	void anAddressOwnExpiredEntryDoesNotRaiseTheStartingCount() {
		// given a limit of 3 per hour and a key store of 2, three requests for A at minute 0, one for B at minute 10 and one for C at minute 20 (C evicts B)
		PasswordResetEmailLimiter limiter = limiter(3, 2);
		request(limiter, A, 3);
		advanceMinutes(10);
		request(limiter, B, 1);
		advanceMinutes(10);
		request(limiter, C, 1);

		// when at minute 65, when the window of A has ended and the window that B had has not, address A requests a password reset three times
		advanceMinutes(45);
		ApiException first = attempt(limiter, A);
		ApiException second = attempt(limiter, A);
		ApiException third = attempt(limiter, A);

		// then the first two requests are accepted and the third is rejected with 429 RATE_LIMITED
		assertNull(first);
		assertNull(second);
		assertRejected(third);
	}

	private PasswordResetEmailLimiter limiter(int max, int maxKeys) {
		return new PasswordResetEmailLimiter(clock, max, Duration.ofHours(1), maxKeys);
	}

	private void advanceMinutes(long minutes) {
		clock.advance(Duration.ofMinutes(minutes));
	}

	private static void request(PasswordResetEmailLimiter limiter, String email, int times) {
		for (int i = 0; i < times; i++) {
			limiter.acquire(email);
		}
	}

	/** The exception that rejected the request, or null when it was not rejected. */
	private static ApiException attempt(PasswordResetEmailLimiter limiter, String email) {
		try {
			limiter.acquire(email);
			return null;
		}
		catch (ApiException e) {
			return e;
		}
	}

	private static void assertRejected(ApiException rejection) {
		assertNotNull(rejection, "the request was not rejected");
		assertEquals(HttpStatus.TOO_MANY_REQUESTS, rejection.status());
		assertEquals("RATE_LIMITED", rejection.code());
	}

	private static List<String> fullWarnings(MailLogCapture log) {
		return log.messages(Level.WARN, "").stream().filter(message -> message.contains(FULL_WARNING)).toList();
	}
}
