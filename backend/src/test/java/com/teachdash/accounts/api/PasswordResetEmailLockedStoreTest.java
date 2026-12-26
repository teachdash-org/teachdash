package com.teachdash.accounts.api;

import static org.hamcrest.Matchers.emptyOrNullString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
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

/**
 * R19 (S13-S15, S17): a full address store. Own context with an address limit of 3 and a key store of 2; a new one
 * for each test, as the limiter keeps its entries for the life of the context.
 */
@DirtiesContext(classMode = DirtiesContext.ClassMode.BEFORE_EACH_TEST_METHOD)
@TestPropertySource(properties = {
		"teachdash.rate-limit.password-reset-ip.max=1000000",
		"teachdash.rate-limit.password-reset-ip.window=10m",
		"teachdash.rate-limit.password-reset-email.max=3",
		"teachdash.rate-limit.password-reset-email.window=1h",
		"teachdash.rate-limit.max-keys=2" })
class PasswordResetEmailLockedStoreTest extends SameThreadResetTest {

	@Test
	@DisplayName("[accounts/R19-S13] An evicted address cannot get more than the limit in its window")
	void anEvictedAddressCannotGetMoreThanTheLimitInItsWindow() {
		// given smtp mode, a limit of 3, a key store of 2, an active teacher with address A, and requests for A at minute 0, for B at minute 1 and for C at minute 2 (C evicts A)
		String a = address("anna.r19s13");
		String b = address("bea.r19s13");
		String c = address("cora.r19s13");
		createTeacher(a, "old-password-1");
		TestClient visitor = fromIp("203.0.113.211");
		requestAndRunDue(visitor, a);
		testClock().advance(Duration.ofMinutes(1));
		requestAndRunDue(visitor, b);
		testClock().advance(Duration.ofMinutes(1));
		requestAndRunDue(visitor, c);

		// when a visitor requests a password reset for A three more times from minute 3 on, the worker running due jobs after each
		testClock().advance(Duration.ofMinutes(1));
		Response first = requestAndRunDue(visitor, a);
		Response second = requestAndRunDue(visitor, a);
		Response third = requestAndRunDue(visitor, a);

		// then the first two responses are 202 and the third is 429 with code RATE_LIMITED
		first.then().statusCode(202);
		second.then().statusCode(202);
		assertRateLimited(third);
		// and A has received three reset mails in all
		assertEquals(3, sender.sentTo(a).size());
	}

	@Test
	@DisplayName("[accounts/R19-S14] A new address under pressure still gets a mail while a slot can be freed")
	void aNewAddressUnderPressureStillGetsAMailWhileASlotCanBeFreed() {
		// given smtp mode, a limit of 3, a key store of 2, active teachers A and C, three requests for A at minute 0 and two for B at minute 1
		String a = address("anna.r19s14");
		String b = address("bea.r19s14");
		String c = address("cora.r19s14");
		createTeacher(a, "old-password-1");
		createTeacher(c, "old-password-1");
		TestClient visitor = fromIp("203.0.113.212");
		requestAndRunDue(visitor, a);
		requestAndRunDue(visitor, a);
		requestAndRunDue(visitor, a);
		testClock().advance(Duration.ofMinutes(1));
		requestAndRunDue(visitor, b);
		requestAndRunDue(visitor, b);

		// when a visitor requests a password reset for C twice at minute 2 and then once for A, the worker running due jobs after each
		testClock().advance(Duration.ofMinutes(1));
		Response firstForC = requestAndRunDue(visitor, c);
		Response secondForC = requestAndRunDue(visitor, c);
		Response forA = requestAndRunDue(visitor, a);

		// then the first request for C is 202 and C receives one reset mail
		firstForC.then().statusCode(202);
		// and the second is 429 with code RATE_LIMITED
		assertRateLimited(secondForC);
		assertEquals(1, sender.sentTo(c).size());
		// and the request for A is 429 with code RATE_LIMITED
		assertRateLimited(forA);
	}

	@Test
	@DisplayName("[accounts/R19-S15] A fully locked address store sends nothing to a new address")
	void aFullyLockedAddressStoreSendsNothingToANewAddress() {
		// given smtp mode, a limit of 3, a key store of 2, active teachers A and C, three requests for A at minute 0 and three for B at minute 1
		String a = address("anna.r19s15");
		String b = address("bea.r19s15");
		String c = address("cora.r19s15");
		createTeacher(a, "old-password-1");
		UUID cId = createTeacher(c, "old-password-1");
		TestClient visitor = fromIp("203.0.113.213");
		Response firstForA = requestReset(visitor, a);
		requestReset(visitor, a);
		requestReset(visitor, a);
		testClock().advance(Duration.ofMinutes(1));
		requestReset(visitor, b);
		requestReset(visitor, b);
		requestReset(visitor, b);
		firstForA.then().statusCode(202);

		// when a visitor requests a password reset for C four times at minute 2 and then once for A, and the worker runs due jobs
		testClock().advance(Duration.ofMinutes(1));
		List<Response> forC = new ArrayList<>();
		for (int i = 0; i < 4; i++) {
			forC.add(requestReset(visitor, c));
		}
		Response forA = requestReset(visitor, a);
		// read before the worker runs, which erases the payload that names the recipient
		int mailJobsForC = jobsFor(c).size();
		worker.runDue();

		// then all four responses for C are 202 with an empty body and the same headers as the first 202 for A
		for (Response response : forC) {
			response.then().statusCode(202).body(emptyOrNullString());
			assertEquals(headersWithoutDate(firstForA), headersWithoutDate(response));
		}
		// and no link is stored and no mail.send job or mail exists for C
		assertEquals(0, tokenCount(cId));
		assertEquals(0, mailJobsForC);
		assertTrue(sender.sentTo(c).isEmpty());
		// and the request for A is 429 with code RATE_LIMITED
		assertRateLimited(forA);
	}

	@Test
	@DisplayName("[accounts/R19-S17] A slot freed by expiry lets a new address through")
	void aSlotFreedByExpiryLetsANewAddressThrough() {
		// given smtp mode, a limit of 3, a key store of 2, active teachers B and C, three requests for A at minute 0, three for B at minute 10, and one for C at minute 20, after which the worker ran due jobs
		String a = address("anna.r19s17");
		String b = address("bea.r19s17");
		String c = address("cora.r19s17");
		createTeacher(b, "old-password-1");
		createTeacher(c, "old-password-1");
		TestClient visitor = fromIp("203.0.113.214");
		requestAndRunDue(visitor, a);
		requestAndRunDue(visitor, a);
		requestAndRunDue(visitor, a);
		testClock().advance(Duration.ofMinutes(10));
		requestAndRunDue(visitor, b);
		requestAndRunDue(visitor, b);
		requestAndRunDue(visitor, b);
		testClock().advance(Duration.ofMinutes(10));
		Response atMinute20 = requestAndRunDue(visitor, c);
		int mailsForCAtMinute20 = sender.sentTo(c).size();

		// when at minute 60 a visitor requests a password reset for C four times and then once for B, the worker running due jobs after each
		testClock().advance(Duration.ofMinutes(40));
		Response first = requestAndRunDue(visitor, c);
		Response second = requestAndRunDue(visitor, c);
		Response third = requestAndRunDue(visitor, c);
		Response fourth = requestAndRunDue(visitor, c);
		Response forB = requestAndRunDue(visitor, b);

		// then the request of minute 20 was answered 202 and sent C no mail
		atMinute20.then().statusCode(202);
		assertEquals(0, mailsForCAtMinute20);
		// and the first three responses for C at minute 60 are 202 and C receives three reset mails in all
		first.then().statusCode(202);
		second.then().statusCode(202);
		third.then().statusCode(202);
		assertEquals(3, sender.sentTo(c).size());
		// and the fourth is 429 with code RATE_LIMITED
		assertRateLimited(fourth);
		// and the request for B is 429 with code RATE_LIMITED
		assertRateLimited(forB);
	}

	private Response requestAndRunDue(TestClient client, String email) {
		Response response = requestReset(client, email);
		worker.runDue();
		return response;
	}
}
