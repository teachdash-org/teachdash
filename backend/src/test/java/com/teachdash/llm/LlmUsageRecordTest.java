package com.teachdash.llm;

import static com.teachdash.llm.support.LlmTestData.LONGER_THAN_READ_TIMEOUT;
import static com.teachdash.llm.support.LlmTestData.READ_TIMEOUT;
import static com.teachdash.llm.support.LlmTestData.REQUEST_ARRIVES_READ_TIMEOUT;
import static com.teachdash.llm.support.LlmTestData.SHORT_READ_TIMEOUT;
import static com.teachdash.llm.support.LlmTestData.properties;
import static com.teachdash.llm.support.LlmTestData.withReadTimeout;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.locks.LockSupport;
import java.util.function.Predicate;

import javax.sql.DataSource;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.teachdash.llm.support.LlmLogCapture;
import com.teachdash.llm.support.LlmUsageTestBase;
import com.teachdash.llm.support.StubLlmServer;
import com.teachdash.llm.support.StubLlmServer.Reply;
import com.zaxxer.hikari.HikariDataSource;

import ch.qos.logback.classic.Level;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;

/** llm R4-S1 to S9: what the metered client records, against the real adapter and a provider stand-in. */
class LlmUsageRecordTest extends LlmUsageTestBase {

	@Autowired
	private PlatformTransactionManager transactionManager;

	@Autowired
	private DataSource dataSource;

	private static HttpLlmClient adapter(LlmProperties properties) {
		return new HttpLlmClient(properties, new SimpleMeterRegistry());
	}

	private MeteredLlmClient meteredAdapter(StubLlmServer stub) {
		LlmProperties properties = properties(stub.baseUrl() + "/v1");
		return metered(adapter(properties), properties, usageService);
	}

	private MeteredLlmClient meteredAdapter(StubLlmServer stub, Duration readTimeout) {
		LlmProperties properties = withReadTimeout(properties(stub.baseUrl() + "/v1"), readTimeout);
		return metered(adapter(properties), properties, usageService);
	}

	@Test
	@DisplayName("[llm/R4-S1] An answered call writes one row and returns the answer")
	void anAnsweredCallWritesOneRow() {
		try (StubLlmServer stub = new StubLlmServer()) {
			// given
			UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
			Instant now = Instant.parse("2030-03-15T10:00:00Z");
			setClock(now);
			stub.reply(Reply.completion("Hello", 120, 7));
			MeteredLlmClient metered = meteredAdapter(stub);
			String longFeature = "f".repeat(300);

			// when
			List<Outcome> outcomes = new ArrayList<>();
			List<List<UsageRow>> written = new ArrayList<>();
			for (String feature : new String[] { "import", null, longFeature }) {
				outcomes.add(call(metered, requestFor(teacherA, feature, null)));
				written.add(usageRows());
				jdbc.sql("delete from llm_usage").update();
			}

			// then
			List<String> expectedFeatures = List.of("import", "unknown", longFeature);
			for (int i = 0; i < outcomes.size(); i++) {
				assertEquals(new LlmResponse("Hello", 120, 7), outcomes.get(i).expectResponse());
				assertEquals(1, written.get(i).size());
				UsageRow row = written.get(i).get(0);
				assertEquals(new UsageRow(row.id(), teacherA, expectedFeatures.get(i), "test-model", 120, 7, now),
						row);
			}
		}
	}

	@Test
	@DisplayName("[llm/R4-S2] Two attempts give one row with the summed tokens")
	void twoAttemptsGiveOneRow() {
		try (StubLlmServer stub = new StubLlmServer()) {
			// given
			UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
			stub.reply(
					Reply.completion("bad", 100, 10),
					Reply.completion("good", 110, 12),
					Reply.completion("bad", Integer.MAX_VALUE, 1),
					Reply.completion("good", Integer.MAX_VALUE, 1));
			MeteredLlmClient metered = meteredAdapter(stub);
			Predicate<String> onlyGood = "good"::equals;

			// when
			Outcome first = call(metered, requestFor(teacherA, onlyGood));
			List<String> afterFirst = tokensOfRows();
			jdbc.sql("delete from llm_usage").update();
			Outcome second = call(metered, requestFor(teacherA, onlyGood));
			List<String> afterSecond = tokensOfRows();

			// then
			assertEquals("good", first.expectResponse().answer());
			assertEquals(List.of("210/22"), afterFirst);
			assertEquals(Integer.MAX_VALUE, second.expectResponse().inputTokens());
			assertEquals(List.of("2147483647/2"), afterSecond);
		}
	}

	@Test
	@DisplayName("[llm/R4-S3] LLM_BAD_ANSWER writes a row and stays LLM_BAD_ANSWER")
	void aBadAnswerWritesARow() {
		try (StubLlmServer stub = new StubLlmServer()) {
			// given
			UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
			stub.reply(Reply.completion("bad", 100, 10));
			MeteredLlmClient metered = meteredAdapter(stub);

			// when
			Outcome outcome = call(metered, requestFor(teacherA, answer -> false));

			// then
			LlmBadAnswerException error = assertInstanceOf(LlmBadAnswerException.class,
					outcome.expectError(HttpStatus.BAD_GATEWAY, "LLM_BAD_ANSWER"));
			assertEquals(200, error.inputTokens());
			assertEquals(20, error.outputTokens());
			assertEquals(List.of("200/20"), tokensOfRows());
		}
	}

	@Test
	@DisplayName("[llm/R4-S4] A failure on the retry keeps its code and the answered tokens are recorded")
	void aFailedRetryRecordsTheAnsweredTokens() {
		try (StubLlmServer slow = new StubLlmServer();
				StubLlmServer down = new StubLlmServer();
				StubLlmServer blank = new StubLlmServer()) {
			// given
			UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
			Reply bad = Reply.completion("bad", 100, 10);
			slow.reply(bad, Reply.completion("good", 1, 1).delayedBy(LONGER_THAN_READ_TIMEOUT));
			down.reply(bad, Reply.status(503, "{}"));
			blank.reply(bad, Reply.completionWithRawContent("\"  \"", 50, 40));
			Predicate<String> notBad = answer -> !"bad".equals(answer);

			// when
			List<Outcome> outcomes = new ArrayList<>();
			List<List<String>> written = new ArrayList<>();
			for (StubLlmServer stub : List.of(slow, down, blank)) {
				Duration readTimeout = stub == slow ? REQUEST_ARRIVES_READ_TIMEOUT : READ_TIMEOUT;
				outcomes.add(call(meteredAdapter(stub, readTimeout), requestFor(teacherA, notBad)));
				written.add(tokensOfRows());
				jdbc.sql("delete from llm_usage").update();
			}

			// then
			outcomes.get(0).expectError(HttpStatus.GATEWAY_TIMEOUT, "LLM_TIMEOUT");
			outcomes.get(1).expectError(HttpStatus.BAD_GATEWAY, "LLM_PROVIDER_ERROR");
			outcomes.get(2).expectError(HttpStatus.BAD_GATEWAY, "LLM_PROVIDER_ERROR");
			assertEquals(List.of(List.of("100/10"), List.of("100/10"), List.of("150/50")), written);
		}
	}

	@Test
	@DisplayName("[llm/R4-S4] Huge token counts of a failed retry are capped, not overflowed")
	void hugeTokensOfAFailedRetryAreCapped() {
		try (StubLlmServer stub = new StubLlmServer()) {
			// given
			UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
			stub.reply(
					Reply.completion("bad", Integer.MAX_VALUE, Integer.MAX_VALUE),
					Reply.completionWithRawContent("\"  \"", Integer.MAX_VALUE, Integer.MAX_VALUE));
			MeteredLlmClient metered = meteredAdapter(stub);

			// when
			Outcome outcome = call(metered, requestFor(teacherA, answer -> !"bad".equals(answer)));

			// then
			outcome.expectError(HttpStatus.BAD_GATEWAY, "LLM_PROVIDER_ERROR");
			assertEquals(List.of("2147483647/2147483647"), tokensOfRows());
		}
	}

	@Test
	@DisplayName("[llm/R4-S5] A 200 answer with usage but blank content writes a row")
	void aBlankAnswerWithUsageWritesARow() {
		try (StubLlmServer stub = new StubLlmServer()) {
			// given
			UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
			stub.reply(Reply.completionWithRawContent("\"  \"", 50, 40));
			MeteredLlmClient metered = meteredAdapter(stub);

			// when
			Outcome outcome = call(metered, requestFor(teacherA));

			// then
			outcome.expectError(HttpStatus.BAD_GATEWAY, "LLM_PROVIDER_ERROR");
			assertEquals(List.of("50/40"), tokensOfRows());
		}
	}

	@Test
	@DisplayName("[llm/R4-S6] A call without an answer writes nothing")
	void aCallWithoutAnAnswerWritesNothing() {
		try (StubLlmServer slow = new StubLlmServer();
				StubLlmServer down = new StubLlmServer();
				StubLlmServer noUsage = new StubLlmServer()) {
			// given
			UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
			LlmProperties unconfigured = properties("", "", "", "max_tokens");
			slow.reply(Reply.completion("Hello", 1, 1).delayedBy(LONGER_THAN_READ_TIMEOUT));
			down.reply(Reply.status(503, "{}"));
			noUsage.reply(Reply.completionWithoutUsage("Hello"));
			List<MeteredLlmClient> clients = List.of(
					metered(adapter(unconfigured), unconfigured, usageService),
					meteredAdapter(slow, SHORT_READ_TIMEOUT),
					meteredAdapter(down),
					meteredAdapter(noUsage));

			// when
			List<Outcome> outcomes = clients.stream()
					.map(client -> call(client, requestFor(teacherA)))
					.toList();

			// then
			outcomes.get(0).expectError(HttpStatus.SERVICE_UNAVAILABLE, "LLM_UNAVAILABLE");
			outcomes.get(1).expectError(HttpStatus.GATEWAY_TIMEOUT, "LLM_TIMEOUT");
			outcomes.get(2).expectError(HttpStatus.BAD_GATEWAY, "LLM_PROVIDER_ERROR");
			outcomes.get(3).expectError(HttpStatus.BAD_GATEWAY, "LLM_PROVIDER_ERROR");
			assertEquals(List.of(), usageRows());
		}
	}

	@Test
	@DisplayName("[llm/R4-S7] A failed write keeps the answer or the original error")
	void aFailedWriteKeepsTheAnswerOrTheError() {
		try (StubLlmServer answering = new StubLlmServer(); StubLlmServer rejected = new StubLlmServer()) {
			// given
			UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
			UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
			answering.reply(Reply.completion("answer-secret-4", 4321, 876));
			rejected.reply(Reply.completion("answer-secret-4", 1111, 333));
			LlmProperties first = properties(answering.baseUrl() + "/v1", "test-model", "key-secret-3",
					"max_tokens");
			LlmProperties second = properties(rejected.baseUrl() + "/v1", "test-model", "key-secret-3",
					"max_tokens");
			LlmRequest requestOfA = new LlmRequest("You grade homework.", "user-secret-2", List.of(), 300,
					"import", teacherA, answer -> {
						deleteUser(teacherA);
						return true;
					});
			LlmRequest requestOfB = new LlmRequest("You grade homework.", "user-secret-2", List.of(), 300,
					"import", teacherB, answer -> {
						deleteUser(teacherB);
						return false;
					});

			// when
			Outcome outcomeOfA;
			List<String> errorsOfA;
			try (LlmLogCapture logs = new LlmLogCapture()) {
				outcomeOfA = call(metered(adapter(first), first, usageService), requestOfA);
				errorsOfA = logs.messages(Level.ERROR, "LlmUsageService");
			}
			Outcome outcomeOfB;
			List<String> errorsOfB;
			try (LlmLogCapture logs = new LlmLogCapture()) {
				outcomeOfB = call(metered(adapter(second), second, usageService), requestOfB);
				errorsOfB = logs.messages(Level.ERROR, "LlmUsageService");
			}

			// then
			assertEquals("answer-secret-4", outcomeOfA.expectResponse().answer());
			outcomeOfB.expectError(HttpStatus.BAD_GATEWAY, "LLM_BAD_ANSWER");
			assertEquals(List.of(), usageRows());
			assertErrorLine(errorsOfA, teacherA, "4321", "876");
			assertErrorLine(errorsOfB, teacherB, "2222", "666");
		}
	}

	private void deleteUser(UUID userId) {
		jdbc.sql("delete from users where id = :id").param("id", userId).update();
	}

	private static void assertErrorLine(List<String> errors, UUID userId, String input, String output) {
		assertEquals(1, errors.size(), errors::toString);
		String line = errors.get(0);
		assertTrue(line.contains(userId.toString()), line);
		String withoutId = line.replace(userId.toString(), "");
		assertAll(
				() -> assertTrue(withoutId.contains(input), line),
				() -> assertTrue(withoutId.contains(output), line),
				() -> assertTrue(line.contains("DataIntegrityViolationException"), line),
				() -> assertFalse(line.contains("user-secret-2"), line),
				() -> assertFalse(line.contains("answer-secret-4"), line),
				() -> assertFalse(line.contains("key-secret-3"), line),
				// neither the exception object nor its message is passed to the logger
				() -> assertFalse(line.contains(" | "), line),
				() -> assertFalse(line.contains("violates"), line));
	}

	@Test
	@DisplayName("[llm/R4-S8] No database connection is held during the provider call, and a caller's transaction is refused")
	void noConnectionIsHeldAndATransactionIsRefused() {
		try (StubLlmServer stub = new StubLlmServer()) {
			// given
			UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
			stub.reply(Reply.completion("Hello", 10, 2));
			MeteredLlmClient metered = meteredAdapter(stub);
			AtomicInteger activeDuringCall = new AtomicInteger(-1);
			AtomicBoolean nothingBound = new AtomicBoolean();
			Predicate<String> observing = answer -> {
				nothingBound.set(TransactionSynchronizationManager.getResourceMap().isEmpty());
				activeDuringCall.set(activeConnectionsOnceIdle());
				return true;
			};

			// when
			Outcome outside = call(metered, requestFor(teacherA, observing));
			boolean boundOutside = !nothingBound.get();
			int activeOutside = activeDuringCall.get();
			Outcome inside = new TransactionTemplate(transactionManager)
					.execute(status -> call(metered, requestFor(teacherA)));

			// then
			assertEquals("Hello", outside.expectResponse().answer());
			assertFalse(boundOutside);
			assertEquals(0, activeOutside);
			assertInstanceOf(IllegalStateException.class, inside.error(), String.valueOf(inside));
			assertEquals(1, stub.requests().size());
			assertEquals(1, usageRows().size());
		}
	}

	/** The active pool connections, after waiting up to 2 s for background tasks to return theirs. */
	private int activeConnectionsOnceIdle() {
		HikariDataSource pool = (HikariDataSource) dataSource;
		long deadline = System.nanoTime() + Duration.ofSeconds(2).toNanos();
		int active = pool.getHikariPoolMXBean().getActiveConnections();
		while (active != 0 && System.nanoTime() < deadline) {
			LockSupport.parkNanos(Duration.ofMillis(10).toNanos());
			active = pool.getHikariPoolMXBean().getActiveConnections();
		}
		return active;
	}

	@Test
	@DisplayName("[llm/R4-S9] A call without a known user is refused before the provider")
	void aCallWithoutAKnownUserIsRefused() {
		try (StubLlmServer stub = new StubLlmServer()) {
			// given
			stub.reply(Reply.completion("Hello", 1, 1));
			LlmProperties unconfigured = properties("", "", "", "max_tokens");
			List<MeteredLlmClient> clients = List.of(
					meteredAdapter(stub),
					metered(adapter(unconfigured), unconfigured, usageService));

			// when
			List<Outcome> outcomes = new ArrayList<>();
			for (MeteredLlmClient client : clients) {
				outcomes.add(call(client, requestFor(null)));
				outcomes.add(call(client, requestFor(UUID.randomUUID())));
			}

			// then
			for (Outcome outcome : outcomes) {
				assertInstanceOf(IllegalArgumentException.class, outcome.error(), String.valueOf(outcome));
			}
			assertEquals(0, stub.requests().size());
			assertEquals(List.of(), usageRows());
		}
	}
}
