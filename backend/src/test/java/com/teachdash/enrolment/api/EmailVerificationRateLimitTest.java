package com.teachdash.enrolment.api;

import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Duration;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

import com.teachdash.enrolment.support.PendingRegistrations;
import com.teachdash.support.ApiTest;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** accounts R21-S10. Own context with a low limit. */
@TestPropertySource(properties = {
		"teachdash.rate-limit.email-verification.max=2",
		"teachdash.rate-limit.email-verification.window=10m" })
class EmailVerificationRateLimitTest extends ApiTest {

	private TestClient clientFrom(String ip) {
		return newClient().withHeader("X-Forwarded-For", ip);
	}

	private static Response verify(TestClient client, String token) {
		return client.post(PendingRegistrations.VERIFY, Map.of("token", token));
	}

	@Test
	@DisplayName("[accounts/R21-S10] Verification is limited per client IP")
	void verificationIsLimitedPerClientIp() {
		// given a verification limit of 2 requests per 10 minutes, a pending registration, and a client from IP 1
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		createJoinLink(teacherA);
		String token = new PendingRegistrations(jdbc, clock).insert(teacherA, "nina@example.com");
		TestClient ipOne = clientFrom("203.0.113.21");
		long usersBefore = countRows("users");

		// when the client sends two unknown tokens and then the real one, a client from IP 2 sends an unknown token,
		// and 10 minutes later the client from IP 1 sends the real one
		var first = verify(ipOne, "unknown-token-value");
		var second = verify(ipOne, "unknown-token-value");
		var third = verify(ipOne, token);
		long usersAfterThird = countRows("users");
		var fromIpTwo = verify(clientFrom("198.51.100.21"), "unknown-token-value");
		testClock().advance(Duration.ofMinutes(10));
		var last = verify(ipOne, token);

		// then the first two responses are 410
		first.then().statusCode(410).body("code", equalTo("LINK_INVALID"));
		second.then().statusCode(410).body("code", equalTo("LINK_INVALID"));
		// and the third is 429 with code RATE_LIMITED and a Retry-After header between 1 and 600 and creates no account
		assertRateLimitedWithRetryAfter(third);
		assertEquals(usersBefore, usersAfterThird);
		// and the response to IP 2 is 410, and the last is 201
		fromIpTwo.then().statusCode(410);
		last.then().statusCode(201);
	}
}
