package com.teachdash.enrolment.api;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Duration;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.TestPropertySource;

import com.teachdash.support.ApiTest;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** R11-S9. Own context: the IP store of the join holds two keys. */
@DirtiesContext
@TestPropertySource(properties = {
		"teachdash.rate-limit.join.max=2",
		"teachdash.rate-limit.join.window=10m",
		"teachdash.rate-limit.max-keys=2" })
class JoinLinkFullStoreAtLimitTest extends ApiTest {

	private TestClient clientFrom(String ip) {
		return newClient().withHeader("X-Forwarded-For", ip);
	}

	private static final String JOIN = "/api/join-links/join";

	private Response join(TestClient client, String token, String email) {
		return client.post(JOIN, Map.of(
				"token", token,
				"name", "Nina",
				"email", email,
				"timeZone", "UTC",
				"nativeLanguage", "en",
				"password", "new-password-1"));
	}

	@Test
	@DisplayName("[student-enrolment/R11-S9] A join from a new key is rejected when the key store is full and every window is at its limit")
	void aJoinFromANewKeyIsRejectedWhenTheKeyStoreIsFullAndEveryWindowIsAtItsLimit() {
		// given max-keys of 2, a join limit of 2 requests per 10 minutes, and teacher A with a join link
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		String token = createJoinLink(teacherA);
		// and clients from IP 1 and IP 2 that have each joined twice with an unknown token
		TestClient ipOne = clientFrom("203.0.113.64");
		TestClient ipTwo = clientFrom("198.51.100.64");
		for (int i = 0; i < 2; i++) {
			join(ipOne, "unknown-token-value", "x@example.com");
			join(ipTwo, "unknown-token-value", "x@example.com");
		}
		long usersBefore = jdbc.sql("select count(*) from users").query(Long.class).single();

		// when a client from IP 3 joins through the link with a new email, and the clients from IP 1 and IP 2 join again
		var fromIpThree = join(clientFrom("192.0.2.64"), token, "nina@example.com");
		var againFromIpOne = join(ipOne, token, "nina@example.com");
		var againFromIpTwo = join(ipTwo, token, "nina@example.com");

		// then the join from IP 3 is 429 with code RATE_LIMITED and a Retry-After header between 1 and 600
		assertRateLimitedWithRetryAfter(fromIpThree);
		// and no account is created
		assertEquals(usersBefore,
				jdbc.sql("select count(*) from users").query(Long.class).single());
		// and no pending registration is stored
		assertEquals(0, countRows("pending_registrations"));
		// and the joins from IP 1 and IP 2 are 429
		againFromIpOne.then().statusCode(429);
		againFromIpTwo.then().statusCode(429);
	}
}
