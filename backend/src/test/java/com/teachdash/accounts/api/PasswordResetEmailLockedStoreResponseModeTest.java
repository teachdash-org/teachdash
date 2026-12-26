package com.teachdash.accounts.api;

import static org.hamcrest.Matchers.emptyOrNullString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.TestPropertySource;

import com.teachdash.accounts.support.SameThreadResetTest;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** R19-S16: a full address store in response mode. Own context with an address limit of 3 and a key store of 2. */
@DirtiesContext(classMode = DirtiesContext.ClassMode.BEFORE_EACH_TEST_METHOD)
@TestPropertySource(properties = {
		"teachdash.mail.delivery=response",
		"teachdash.rate-limit.password-reset-ip.max=1000000",
		"teachdash.rate-limit.password-reset-ip.window=10m",
		"teachdash.rate-limit.password-reset-email.max=3",
		"teachdash.rate-limit.password-reset-email.window=1h",
		"teachdash.rate-limit.max-keys=2" })
class PasswordResetEmailLockedStoreResponseModeTest extends SameThreadResetTest {

	@Test
	@DisplayName("[accounts/R19-S16] A fully locked address store answers the same in response mode")
	void aFullyLockedAddressStoreAnswersTheSameInResponseMode() {
		// given response mode, a limit of 3, a key store of 2, three requests for address A and three for address B
		String a = address("anna.r19s16");
		String b = address("bea.r19s16");
		String c = address("cora.r19s16");
		// C has an account, so that a link for it could be stored
		UUID cId = createTeacher(c, "old-password-1");
		TestClient visitor = fromIp("203.0.113.215");
		for (String email : List.of(a, a, a, b, b, b)) {
			requestReset(visitor, email);
		}

		// when a visitor requests a password reset for a third address C four times, and then once for A
		List<Response> forC = new ArrayList<>();
		for (int i = 0; i < 4; i++) {
			forC.add(requestReset(visitor, c));
		}
		Response forA = requestReset(visitor, a);

		// then all four responses for C are 202 with an empty body
		for (Response response : forC) {
			response.then().statusCode(202).body(emptyOrNullString());
		}
		// and no link is stored and no mail.send job exists
		assertEquals(0, tokenCount(cId));
		assertTrue(mailJobs().isEmpty());
		// and the request for A is 429 with code RATE_LIMITED
		assertRateLimited(forA);
	}
}
