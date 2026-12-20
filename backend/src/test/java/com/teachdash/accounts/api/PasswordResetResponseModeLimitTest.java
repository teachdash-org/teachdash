package com.teachdash.accounts.api;

import static org.hamcrest.Matchers.emptyOrNullString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

import com.teachdash.accounts.support.PasswordResetBase;

import io.restassured.response.Response;

/** R19-S12: response mode still counts requests for the address. Own context with an address limit of 3. */
@TestPropertySource(properties = {
		"teachdash.mail.delivery=response",
		"teachdash.rate-limit.password-reset-ip.max=1000000",
		"teachdash.rate-limit.password-reset-ip.window=10m",
		"teachdash.rate-limit.password-reset-email.max=3",
		"teachdash.rate-limit.password-reset-email.window=1h" })
class PasswordResetResponseModeLimitTest extends PasswordResetBase {

	@Test
	@DisplayName("[accounts/R19-S12] Response mode still counts requests for the address")
	void responseModeStillCountsRequestsForTheAddress() {
		// given response mode, an address limit of 3 per hour and an active teacher with a password
		String email = address("anna.r19s12");
		UUID id = createTeacher(email, "old-password-1");

		// when a visitor requests a password reset for the teacher's address four times within the hour
		Response first = requestReset(fromIp("203.0.113.191"), email);
		Response second = requestReset(fromIp("203.0.113.192"), email);
		Response third = requestReset(fromIp("203.0.113.193"), email);
		Response fourth = requestReset(fromIp("203.0.113.194"), email);

		// then the first three are 202 with an empty body
		first.then().statusCode(202).body(emptyOrNullString());
		second.then().statusCode(202).body(emptyOrNullString());
		third.then().statusCode(202).body(emptyOrNullString());
		// and the fourth is 429 with code RATE_LIMITED and a Retry-After header
		assertRateLimited(fourth, 1, 3600);
		// and no link is stored and no mail.send job exists
		assertEquals(0, tokenCount(id));
		assertTrue(mailJobs().isEmpty());
	}
}
