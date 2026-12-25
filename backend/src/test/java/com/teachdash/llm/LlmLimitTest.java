package com.teachdash.llm;

import static com.teachdash.llm.support.LlmTestData.properties;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import com.teachdash.common.ApiException;
import com.teachdash.llm.domain.LlmUsageService;
import com.teachdash.llm.support.LlmUsageTestBase;
import com.teachdash.support.FakeLlmClient;

import io.micrometer.core.instrument.simple.SimpleMeterRegistry;

/** llm R5-S1 to S8 and S10: the daily limits; the fake's recorded requests show whether the provider was called. */
class LlmLimitTest extends LlmUsageTestBase {

	/** The daily tokens of the tier free. */
	private static final long FREE = 200_000;

	private static final long STUDENT = 100_000;

	private static final long GLOBAL = 10_000_000;

	private final FakeLlmClient fake = new FakeLlmClient();

	private UUID teacher(String name, String tier) {
		UUID id = createTeacher(name + "@example.com", "teacher-pass-1");
		testPlans().set(id, tier);
		return id;
	}

	private static List<UUID> usersSentToProvider(FakeLlmClient fake) {
		return fake.requests().stream().map(LlmRequest::userId).toList();
	}

	private static void expectUserLimit(Outcome outcome) {
		outcome.expectError(HttpStatus.TOO_MANY_REQUESTS, "LLM_LIMIT_REACHED");
	}

	private static ApiException expectBudgetExhausted(Outcome outcome) {
		return outcome.expectError(HttpStatus.SERVICE_UNAVAILABLE, "LLM_BUDGET_EXHAUSTED");
	}

	@Test
	@DisplayName("[llm/R5-S1] A user at or over the limit gets 429 with the seconds to midnight")
	void aUserAtOrOverTheLimitGets429() {
		// given
		UUID teacherA = teacher("a", "free");
		UUID teacherB = teacher("b", "free");
		setClock(Instant.parse("2030-03-15T10:00:00Z"));
		insertUsage(teacherA, 150_000, 50_000);
		insertUsage(teacherB, 200_001, 0);
		MeteredLlmClient metered = metered(fake, serviceWithLimits(STUDENT, GLOBAL));

		// when
		List<Outcome> outcomes = new ArrayList<>();
		outcomes.add(call(metered, requestFor(teacherA)));
		outcomes.add(call(metered, requestFor(teacherB)));
		setClock(Instant.parse("2030-03-15T10:00:00.500Z"));
		outcomes.add(call(metered, requestFor(teacherA)));
		setClock(Instant.parse("2030-03-15T23:59:59.500Z"));
		outcomes.add(call(metered, requestFor(teacherA)));

		// then
		List<Long> retryAfter = outcomes.stream()
				.map(outcome -> outcome.expectError(HttpStatus.TOO_MANY_REQUESTS, "LLM_LIMIT_REACHED")
						.retryAfterSeconds())
				.toList();
		assertEquals(List.of(50_400L, 50_400L, 50_400L, 1L), retryAfter);
		assertEquals(List.of(), fake.requests());
		assertEquals(2, usageRows().size());
	}

	@Test
	@DisplayName("[llm/R5-S2] A call started below the limit may end above it")
	void aCallStartedBelowTheLimitMayEndAboveIt() {
		// given
		UUID teacherA = teacher("a", "free");
		insertUsage(teacherA, 199_999, 0);
		fake.willAnswer("first", 500, 100);
		fake.willAnswer("second", 500, 100);
		MeteredLlmClient metered = metered(fake, serviceWithLimits(STUDENT, GLOBAL));
		AtomicReference<Outcome> second = new AtomicReference<>();

		// when
		Outcome first = call(metered, requestFor(teacherA, answer -> {
			// the second call runs while the first one is still inside complete
			second.set(call(metered, requestFor(teacherA)));
			return true;
		}));
		Outcome third = call(metered, requestFor(teacherA));

		// then
		assertEquals("first", first.expectResponse().answer());
		assertEquals("second", second.get().expectResponse().answer());
		assertEquals(3, usageRows().size());
		assertEquals(201_199, tokensOf(teacherA));
		expectUserLimit(third);
		assertEquals(2, fake.requests().size());
	}

	@Test
	@DisplayName("[llm/R5-S3] The limit follows the role and counts only the caller's rows")
	void theLimitFollowsTheRole() {
		// given
		UUID teacherA = teacher("a", "free");
		UUID teacherB = teacher("b", "pro");
		UUID student = createStudent("s@example.com", "student-pass-1");
		insertUsage(teacherA, 90_000, 10_000);
		insertUsage(student, 90_000, 10_000);
		insertUsage(teacherB, 200_000, 0);
		fake.willAnswer("hello", 1, 1);
		MeteredLlmClient metered = metered(fake, serviceWithLimits(STUDENT, GLOBAL));

		// when
		Outcome ofStudent = call(metered, requestFor(student));
		Outcome ofTeacher = call(metered, requestFor(teacherA));

		// then
		expectUserLimit(ofStudent);
		assertEquals("hello", ofTeacher.expectResponse().answer());
		assertEquals(List.of(teacherA), usersSentToProvider(fake));
	}

	@Test
	@DisplayName("[llm/R5-S4] The global cap gives 503 without Retry-After")
	void theGlobalCapGives503() {
		// given
		UUID teacherA = teacher("a", "free");
		UUID teacherB = teacher("b", "free");
		UUID student = createStudent("s@example.com", "student-pass-1");
		insertUsage(teacherB, 5_000_000, 0);
		insertUsage(student, 0, 4_999_999);
		fake.willAnswer("hello", 10, 5);
		MeteredLlmClient metered = metered(fake, serviceWithLimits(STUDENT, GLOBAL));

		// when
		Outcome below = call(metered, requestFor(teacherA));
		jdbc.sql("delete from llm_usage where user_id = :id").param("id", teacherA).update();
		insertUsage(teacherB, 1, 0);
		List<UsageRow> before = usageRows();
		Outcome atTheCap = call(metered, requestFor(teacherA));

		// then
		assertEquals("hello", below.expectResponse().answer());
		assertNull(expectBudgetExhausted(atTheCap).retryAfterSeconds());
		assertEquals(1, fake.requests().size());
		assertEquals(before, usageRows());
	}

	@Test
	@DisplayName("[llm/R5-S5] The admin has no user limit but counts for and obeys the global cap")
	void theAdminHasNoUserLimit() {
		// given the default limits
		UUID admin = createAdmin("admin@example.com", "admin-password-1");
		UUID teacherA = teacher("a", "free");
		insertUsage(admin, 5_000_000, 0);
		fake.willAnswer("hello", 10, 5);
		MeteredLlmClient metered = metered(fake, usageService);

		// when
		Outcome first = call(metered, requestFor(admin));
		long adminAfterFirst = tokensOf(admin);
		int rowsAfterFirst = usageRows().size();
		insertUsage(admin, 4_999_985, 0);
		Outcome ofAdmin = call(metered, requestFor(admin));
		Outcome ofTeacher = call(metered, requestFor(teacherA));

		// then
		assertEquals("hello", first.expectResponse().answer());
		assertEquals(2, rowsAfterFirst);
		assertEquals(5_000_015, adminAfterFirst);
		expectBudgetExhausted(ofAdmin);
		expectBudgetExhausted(ofTeacher);
		assertEquals(List.of(admin), usersSentToProvider(fake));
	}

	@Test
	@DisplayName("[llm/R5-S6] The user limit is answered before the global cap and before an unconfigured provider")
	void theUserLimitIsAnsweredFirst() {
		// given
		UUID teacherA = teacher("a", "free");
		UUID teacherB = teacher("b", "free");
		insertUsage(teacherA, FREE, 0);
		insertUsage(teacherB, GLOBAL, 0);
		LlmUsageService usage = serviceWithLimits(STUDENT, GLOBAL);
		LlmProperties unconfigured = properties("", "", "", "max_tokens");

		// when
		Outcome capReached = call(metered(fake, usage), requestFor(teacherA));
		jdbc.sql("delete from llm_usage where user_id = :id").param("id", teacherB).update();
		Outcome notConfigured = call(
				metered(new HttpLlmClient(unconfigured, new SimpleMeterRegistry()), unconfigured, usage),
				requestFor(teacherA));

		// then
		expectUserLimit(capReached);
		expectUserLimit(notConfigured);
		assertEquals(List.of(), fake.requests());
	}

	@Test
	@DisplayName("[llm/R5-S7] The UTC day resets both limits and a row belongs to the day it was recorded")
	void theUtcDayResetsBothLimits() {
		// given
		UUID teacherA = teacher("a", "free");
		UUID teacherB = teacher("b", "free");
		UUID teacherC = teacher("c", "free");
		UUID other = teacher("d", "free");
		setClock(Instant.parse("2030-03-15T23:59:00Z"));
		insertUsage(teacherA, FREE, 0);
		insertUsage(other, GLOBAL, 0);
		insertUsage(teacherC, FREE, 0, Instant.parse("2030-03-16T00:00:00.000Z"));
		MeteredLlmClient metered = metered(fake, serviceWithLimits(STUDENT, GLOBAL));
		fake.willAnswer("a", 1, 1);
		fake.willAnswer("b", 1, 1);
		fake.willAnswer("long", 150_000, 50_000);

		// when
		setClock(Instant.parse("2030-03-15T23:59:59Z"));
		Outcome a15 = call(metered, requestFor(teacherA));
		Outcome b15 = call(metered, requestFor(teacherB));
		Outcome c15 = call(metered, requestFor(teacherC));
		setClock(Instant.parse("2030-03-16T00:00:00Z"));
		Outcome a16 = call(metered, requestFor(teacherA));
		Outcome b16 = call(metered, requestFor(teacherB));
		Outcome c16 = call(metered, requestFor(teacherC));
		setClock(Instant.parse("2030-03-16T23:59:59Z"));
		Outcome longCall = call(metered, requestFor(teacherB, answer -> {
			testClock().advance(Duration.ofSeconds(2));
			return true;
		}));
		List<Instant> longCallRows = usageRows().stream()
				.filter(row -> row.inputTokens() == 150_000)
				.map(UsageRow::createdAt)
				.toList();
		Outcome afterLongCall = call(metered, requestFor(teacherB));

		// then
		expectUserLimit(a15);
		expectBudgetExhausted(b15);
		expectBudgetExhausted(c15);
		assertEquals("a", a16.expectResponse().answer());
		assertEquals("b", b16.expectResponse().answer());
		expectUserLimit(c16);
		assertEquals("long", longCall.expectResponse().answer());
		assertEquals(List.of(Instant.parse("2030-03-17T00:00:01Z")), longCallRows);
		expectUserLimit(afterLongCall);
		assertEquals(List.of(teacherA, teacherB, teacherB), usersSentToProvider(fake));
	}

	@Test
	@DisplayName("[llm/R5-S8] A limit of 0 refuses every call")
	void aLimitOfZeroRefusesEveryCall() {
		// given no usage rows
		UUID teacherA = teacher("a", "free");
		UUID student = createStudent("s@example.com", "student-pass-1");
		UUID admin = createAdmin("admin@example.com", "admin-password-1");
		fake.willAnswer("hello", 1, 1);
		fake.willAnswer("hello", 1, 1);
		MeteredLlmClient noStudentTokens = metered(fake, serviceWithLimits(0, GLOBAL));
		MeteredLlmClient noTokensAtAll = metered(fake, serviceWithLimits(STUDENT, 0));

		// when
		Outcome teacherFirst = call(noStudentTokens, requestFor(teacherA));
		Outcome studentFirst = call(noStudentTokens, requestFor(student));
		Outcome adminFirst = call(noStudentTokens, requestFor(admin));
		List<Outcome> second = List.of(
				call(noTokensAtAll, requestFor(teacherA)),
				call(noTokensAtAll, requestFor(student)),
				call(noTokensAtAll, requestFor(admin)));

		// then
		assertEquals("hello", teacherFirst.expectResponse().answer());
		expectUserLimit(studentFirst);
		assertEquals("hello", adminFirst.expectResponse().answer());
		second.forEach(LlmLimitTest::expectBudgetExhausted);
		assertEquals(List.of(teacherA, admin), usersSentToProvider(fake));
	}

	@Test
	@DisplayName("[llm/R5-S10] Sums above the 32-bit range are compared exactly")
	void sumsAboveTheIntRangeAreComparedExactly() {
		// given
		UUID student = createStudent("s@example.com", "student-pass-1");
		UUID teacherT = teacher("t", "pro");
		insertUsage(student, Integer.MAX_VALUE, Integer.MAX_VALUE);
		insertUsage(teacherT, 2_147_483_648L, 2_147_483_648L);
		fake.willAnswer("hello", 10, 5);
		MeteredLlmClient metered = metered(fake, serviceWithLimits(5_000_000_000L, 10_000_000_000L));

		// when
		Outcome below = call(metered, requestFor(student));
		insertUsage(student, 5_000_000_000L - 4_294_967_294L - 15, 0);
		long studentSum = tokensOf(student);
		Outcome atTheLimit = call(metered, requestFor(student));
		Outcome ofTeacher = call(metered, requestFor(teacherT));

		// then
		assertEquals("hello", below.expectResponse().answer());
		assertEquals(5_000_000_000L, studentSum);
		assertEquals(4_294_967_296L, tokensOf(teacherT));
		expectUserLimit(atTheLimit);
		expectUserLimit(ofTeacher);
		assertEquals(List.of(student), usersSentToProvider(fake));
	}
}
