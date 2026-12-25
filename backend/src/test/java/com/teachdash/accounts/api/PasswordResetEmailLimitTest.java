package com.teachdash.accounts.api;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

import com.teachdash.accounts.support.SameThreadResetTest;

import io.restassured.response.Response;

/** R19 (S6-S8, S10): the address limit of password reset requests. Own context with an address limit of 2. */
@TestPropertySource(properties = {
		"teachdash.rate-limit.password-reset-ip.max=1000000",
		"teachdash.rate-limit.password-reset-ip.window=10m",
		"teachdash.rate-limit.password-reset-email.max=2",
		"teachdash.rate-limit.password-reset-email.window=1h" })
class PasswordResetEmailLimitTest extends SameThreadResetTest {

	@Test
	@DisplayName("[accounts/R19-S6] The address limit gives known and unknown addresses the same 429")
	void theAddressLimitGivesKnownAndUnknownAddressesTheSame429() {
		// given smtp mode, a password reset address limit of 2 requests per hour, a high IP limit, an active teacher and an address with no account
		String known = address("anna.r19s6");
		String unknown = address("bea.r19s6");
		createTeacher(known, "old-password-1");

		// when a client requests a password reset three times for the teacher's address and three times for the unknown address
		List<Response> forKnown = new ArrayList<>();
		List<Response> forUnknown = new ArrayList<>();
		for (int i = 0; i < 3; i++) {
			forKnown.add(requestReset(fromIp("203.0.113." + (140 + i)), known));
			forUnknown.add(requestReset(fromIp("203.0.113." + (150 + i)), unknown));
		}

		// then the third response for each address is 429 with code RATE_LIMITED and a Retry-After header between 1 and 3600
		assertRateLimited(forKnown.get(2), 1, 3600);
		assertRateLimited(forUnknown.get(2), 1, 3600);
		// and the two have the same status and code
		assertEquals(forKnown.get(2).statusCode(), forUnknown.get(2).statusCode());
		assertEquals(forKnown.get(2).jsonPath().getString("code"), forUnknown.get(2).jsonPath().getString("code"));
	}

	@Test
	@DisplayName("[accounts/R19-S7] The address limit holds from any IP and ignores case and spaces")
	void theAddressLimitHoldsFromAnyIpAndIgnoresCaseAndSpaces() {
		// given a password reset address limit of 2 requests per hour, a high IP limit and an active teacher "anna.r19s7@example.com"
		createTeacher("anna.r19s7@example.com", "old-password-1");

		// when clients from IP 1, IP 2 and IP 3 request a password reset for "anna.r19s7@example.com", "Anna.R19S7@Example.com" and " ANNA.R19S7@example.com "
		Response first = requestReset(fromIp("203.0.113.161"), "anna.r19s7@example.com");
		Response second = requestReset(fromIp("203.0.113.162"), "Anna.R19S7@Example.com");
		Response third = requestReset(fromIp("203.0.113.163"), " ANNA.R19S7@example.com ");

		// then the first two responses are 202
		first.then().statusCode(202);
		second.then().statusCode(202);
		// and the third is 429 with code RATE_LIMITED
		assertRateLimited(third);
	}

	@Test
	@DisplayName("[accounts/R19-S8] The address limit resets after its window")
	void theAddressLimitResetsAfterItsWindow() {
		// given a password reset address limit of 2 requests per hour, a high IP limit, and an address that has used up the limit
		String email = address("anna.r19s8");
		createTeacher(email, "old-password-1");
		requestReset(fromIp("203.0.113.171"), email);
		requestReset(fromIp("203.0.113.172"), email);

		// when the client requests a password reset before the hour ends, then 1 hour passes and the client requests one again
		Response before = requestReset(fromIp("203.0.113.173"), email);
		testClock().advance(Duration.ofHours(1));
		Response after = requestReset(fromIp("203.0.113.174"), email);

		// then the first response is 429 with code RATE_LIMITED and a Retry-After header between 1 and 3600
		assertRateLimited(before, 1, 3600);
		// and the second is 202
		after.then().statusCode(202);
	}

	@Test
	@DisplayName("[accounts/R19-S10] A request rejected by CSRF does not count for the address")
	void aRequestRejectedByCsrfDoesNotCountForTheAddress() {
		// given a password reset address limit of 2 requests per hour, a high IP limit, and an active teacher
		String email = address("anna.r19s10");
		createTeacher(email, "old-password-1");

		// when a client requests a password reset for the teacher's address twice without a CSRF token and then twice with one
		Response noCsrfOne = fromIp("203.0.113.181").withoutCsrfHeader().post(RESETS, Map.of("email", email));
		Response noCsrfTwo = fromIp("203.0.113.182").withoutCsrfHeader().post(RESETS, Map.of("email", email));
		Response validOne = requestReset(fromIp("203.0.113.184"), email);
		Response validTwo = requestReset(fromIp("203.0.113.185"), email);

		// then the responses are 403 and 403
		noCsrfOne.then().statusCode(403);
		noCsrfTwo.then().statusCode(403);
		// and then 202 and 202
		validOne.then().statusCode(202);
		validTwo.then().statusCode(202);
	}
}
