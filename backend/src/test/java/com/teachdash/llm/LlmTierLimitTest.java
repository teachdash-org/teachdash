package com.teachdash.llm;

import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import com.teachdash.llm.support.LlmUsageTestBase;
import com.teachdash.support.FakeLlmClient;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** plans R10-S1 to S5 and S7: a teacher's limit comes from the tier; the admin sets the tier over HTTP. */
class LlmTierLimitTest extends LlmUsageTestBase {

	private static final int LATCH_TIMEOUT_SECONDS = 10;

	private final FakeLlmClient fake = new FakeLlmClient();

	private UUID teacher(String name, String tier) {
		UUID id = createTeacher(name + "@example.com", "teacher-pass-1");
		testPlans().set(id, tier);
		return id;
	}

	/** The metered client with the configured student limit and global cap. */
	private MeteredLlmClient metered() {
		return metered(fake, usageService);
	}

	private static Response setTier(TestClient admin, UUID teacherId, String code) {
		return admin.put("/api/admin/teachers/" + teacherId + "/plan", "{\"planCode\":\"" + code + "\"}");
	}

	private static void expectUserLimit(Outcome outcome) {
		outcome.expectError(HttpStatus.TOO_MANY_REQUESTS, "LLM_LIMIT_REACHED");
	}

	private List<UUID> usersSentToProvider() {
		return fake.requests().stream().map(LlmRequest::userId).toList();
	}

	/** Moves the clock to 12:00 UTC of today and returns that instant. */
	private Instant noonToday() {
		Instant noon = LocalDate.ofInstant(clock.instant(), ZoneOffset.UTC)
				.atStartOfDay(ZoneOffset.UTC)
				.plus(12, ChronoUnit.HOURS)
				.toInstant();
		setClock(noon);
		return noon;
	}

	private static boolean await(CountDownLatch latch) {
		try {
			return latch.await(LATCH_TIMEOUT_SECONDS, TimeUnit.SECONDS);
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			return false;
		}
	}

	@Test
	@DisplayName("[plans/R10-S1] Each tier has its own limit")
	void eachTierHasItsOwnLimit() {
		// given teachers one token below the limit of their tier
		noonToday();
		UUID teacherA = teacher("a", "free");
		UUID teacherB = teacher("b", "standard");
		UUID teacherC = teacher("c", "pro");
		insertUsage(teacherA, 199_999, 0);
		insertUsage(teacherB, 499_999, 0);
		insertUsage(teacherC, 1_999_999, 0);
		for (int i = 0; i < 3; i++) {
			fake.willAnswer("hello", 1, 0);
		}
		MeteredLlmClient metered = metered();

		// when
		Outcome a1 = call(metered, requestFor(teacherA));
		Outcome a2 = call(metered, requestFor(teacherA));
		Outcome b1 = call(metered, requestFor(teacherB));
		Outcome b2 = call(metered, requestFor(teacherB));
		Outcome c1 = call(metered, requestFor(teacherC));
		Outcome c2 = call(metered, requestFor(teacherC));

		// then
		assertEquals("hello", a1.expectResponse().answer());
		assertEquals("hello", b1.expectResponse().answer());
		assertEquals("hello", c1.expectResponse().answer());
		expectUserLimit(a2);
		expectUserLimit(b2);
		expectUserLimit(c2);
		assertEquals(List.of(teacherA, teacherB, teacherC), usersSentToProvider());
		assertEquals(6, usageRows().size());
		assertEquals(List.of(200_000L, 500_000L, 2_000_000L),
				List.of(tokensOf(teacherA), tokensOf(teacherB), tokensOf(teacherC)));
	}

	@Test
	@DisplayName("[plans/R10-S2] An upgrade applies to the next call")
	void anUpgradeAppliesToTheNextCall() {
		// given teachers A and B on free at their limit, both refused
		noonToday();
		UUID teacherA = teacher("a", "free");
		UUID teacherB = teacher("b", "free");
		insertUsage(teacherA, 200_000, 0);
		insertUsage(teacherB, 200_000, 0);
		fake.willAnswer("hello", 10, 5);
		TestClient admin = loggedInAdmin();
		TestClient asA = loggedInAs("a@example.com");
		MeteredLlmClient metered = metered();
		Outcome aBefore = call(metered, requestFor(teacherA));
		Outcome bBefore = call(metered, requestFor(teacherB));

		// when
		Response put = setTier(admin, teacherA, "standard");
		Outcome a = call(metered, requestFor(teacherA));
		Outcome b = call(metered, requestFor(teacherB));
		Response usageOfA = asA.get("/api/llm/usage");

		// then
		expectUserLimit(aBefore);
		expectUserLimit(bBefore);
		assertEquals(200, put.statusCode(), put.asString());
		assertEquals("hello", a.expectResponse().answer());
		usageOfA.then().statusCode(200).body("usedTokens", equalTo(200_015)).body("limitTokens", equalTo(500_000));
		expectUserLimit(b);
		assertEquals(200_000, tokensOf(teacherB));
		assertEquals(List.of(teacherA), usersSentToProvider());
	}

	@Test
	@DisplayName("[plans/R10-S3] A downgrade below the tokens used refuses until midnight")
	void aDowngradeBelowTheTokensUsedRefusesUntilMidnight() {
		// given 12:00 UTC of day D and teachers A and B on pro with 600000 tokens
		Instant noon = noonToday();
		UUID teacherA = teacher("a", "pro");
		UUID teacherB = teacher("b", "pro");
		insertUsage(teacherA, 600_000, 0);
		insertUsage(teacherB, 600_000, 0);
		fake.willAnswer("hello", 1, 1);
		fake.willAnswer("hello", 1, 1);
		TestClient admin = loggedInAdmin();
		TestClient asA = loggedInAs("a@example.com");
		MeteredLlmClient metered = metered();

		// when
		Response put = setTier(admin, teacherA, "standard");
		Outcome aToday = call(metered, requestFor(teacherA));
		Outcome b = call(metered, requestFor(teacherB));
		Response usageOfA = asA.get("/api/llm/usage");
		setClock(noon.plus(12, ChronoUnit.HOURS));
		Outcome aNextDay = call(metered, requestFor(teacherA));

		// then
		assertEquals(200, put.statusCode(), put.asString());
		assertEquals(43_200L,
				aToday.expectError(HttpStatus.TOO_MANY_REQUESTS, "LLM_LIMIT_REACHED").retryAfterSeconds());
		usageOfA.then().statusCode(200).body("usedTokens", equalTo(600_000)).body("limitTokens", equalTo(500_000));
		assertEquals("hello", b.expectResponse().answer());
		assertEquals("hello", aNextDay.expectResponse().answer());
		assertEquals(List.of(teacherB, teacherA), usersSentToProvider());
	}

	@Test
	@DisplayName("[plans/R10-S4] A running call ends although the tier is lowered")
	void aRunningCallEndsAlthoughTheTierIsLowered() throws Exception {
		// given teachers A and B on pro with 300000 tokens, and a call of A held at the provider
		noonToday();
		UUID teacherA = teacher("a", "pro");
		UUID teacherB = teacher("b", "pro");
		insertUsage(teacherA, 300_000, 0);
		insertUsage(teacherB, 300_000, 0);
		fake.willAnswer("held", 5, 5);
		fake.willAnswer("hello", 1, 1);
		TestClient admin = loggedInAdmin();
		MeteredLlmClient metered = metered();
		CountDownLatch arrived = new CountDownLatch(1);
		CountDownLatch release = new CountDownLatch(1);
		AtomicBoolean atProvider = new AtomicBoolean();
		ExecutorService executor = Executors.newSingleThreadExecutor();
		Response put;
		boolean heldAfterPut;
		Outcome held;
		Outcome aNext;
		Outcome b;
		try {
			Future<Outcome> running = executor.submit(() -> {
				try {
					// the validator runs inside the provider call, so waiting in it holds the call there
					return call(metered, requestFor(teacherA, answer -> {
						atProvider.set(true);
						arrived.countDown();
						return await(release);
					}));
				}
				finally {
					// a call refused before the provider must not make the test wait for the timeout
					arrived.countDown();
				}
			});
			await(arrived);

			// when
			put = setTier(admin, teacherA, "free");
			heldAfterPut = atProvider.get() && !running.isDone();
			release.countDown();
			held = running.get(LATCH_TIMEOUT_SECONDS * 3L, TimeUnit.SECONDS);
			aNext = call(metered, requestFor(teacherA));
			b = call(metered, requestFor(teacherB));
		}
		finally {
			release.countDown();
			executor.shutdown();
			if (!executor.awaitTermination(LATCH_TIMEOUT_SECONDS * 3L, TimeUnit.SECONDS)) {
				executor.shutdownNow();
			}
		}

		// then
		assertEquals("held", held.expectResponse().answer());
		assertEquals(200, put.statusCode(), put.asString());
		assertTrue(heldAfterPut, "the admin's PUT was not answered while the call was held");
		assertEquals(300_010, tokensOf(teacherA));
		expectUserLimit(aNext);
		assertEquals("hello", b.expectResponse().answer());
		assertEquals(List.of(teacherA, teacherB), usersSentToProvider());
	}

	@Test
	@DisplayName("[plans/R10-S5] No stored plan means the default tier, and a past date changes nothing")
	void noStoredPlanMeansTheDefaultTierAndAPastDateChangesNothing() {
		// given A without a stored plan and B on pro with a past date, both with 200000 tokens
		noonToday();
		UUID teacherA = teacher("a", "pro");
		testPlans().remove(teacherA);
		UUID teacherB = teacher("b", "pro");
		testPlans().set(teacherB, "pro", LocalDate.of(2020, 6, 15));
		insertUsage(teacherA, 200_000, 0);
		insertUsage(teacherB, 200_000, 0);
		fake.willAnswer("hello", 1, 0);
		MeteredLlmClient metered = metered();

		// when
		Outcome a = call(metered, requestFor(teacherA));
		Outcome bFirst = call(metered, requestFor(teacherB));
		insertUsage(teacherB, 1_799_999, 0);
		long tokensOfB = tokensOf(teacherB);
		Outcome bSecond = call(metered, requestFor(teacherB));

		// then
		expectUserLimit(a);
		assertEquals("hello", bFirst.expectResponse().answer());
		assertEquals(2_000_000, tokensOfB);
		expectUserLimit(bSecond);
		assertEquals(List.of(teacherB), usersSentToProvider());
	}

	@Test
	@DisplayName("[plans/R10-S7] A student's and the admin's limit come from no tier")
	void aStudentsAndTheAdminsLimitComeFromNoTier() {
		// given S1 of teacher A on pro at the student limit, B on free at the limit with S2, and an admin
		noonToday();
		UUID teacherA = teacher("a", "pro");
		UUID teacherB = teacher("b", "free");
		UUID s1 = createStudent("s1@example.com", "student-pass-1");
		UUID s2 = createStudent("s2@example.com", "student-pass-1");
		assignStudent(teacherA, s1);
		assignStudent(teacherB, s2);
		UUID admin = createAdmin("admin@example.com", "admin-password-1");
		insertUsage(s1, 100_000, 0);
		insertUsage(teacherB, 200_000, 0);
		insertUsage(admin, 3_000_000, 0);
		fake.willAnswer("hello", 1, 1);
		fake.willAnswer("hello", 1, 1);
		MeteredLlmClient metered = metered();

		// when
		Outcome ofS1 = call(metered, requestFor(s1));
		Outcome ofS2 = call(metered, requestFor(s2));
		Outcome ofAdmin = call(metered, requestFor(admin));

		// then
		expectUserLimit(ofS1);
		assertEquals("hello", ofS2.expectResponse().answer());
		assertEquals("hello", ofAdmin.expectResponse().answer());
		assertEquals(List.of(s2, admin), usersSentToProvider());
	}
}
