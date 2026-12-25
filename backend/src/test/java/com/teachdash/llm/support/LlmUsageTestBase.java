package com.teachdash.llm.support;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Predicate;
import java.util.function.Supplier;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Assertions;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.source.MapConfigurationPropertySource;
import org.springframework.http.HttpStatus;

import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.common.ApiException;
import com.teachdash.llm.LlmClient;
import com.teachdash.llm.LlmProperties;
import com.teachdash.llm.LlmRequest;
import com.teachdash.llm.LlmResponse;
import com.teachdash.llm.MeteredLlmClient;
import com.teachdash.llm.domain.LlmLimitProperties;
import com.teachdash.llm.domain.LlmLimits;
import com.teachdash.llm.domain.LlmUsageService;
import com.teachdash.llm.persistence.LlmUsageRepository;
import com.teachdash.plans.domain.PlanService;
import com.teachdash.support.ApiTest;

/** Base of the usage and limit tests: rows by SQL, metered clients built by hand and call outcomes. */
public abstract class LlmUsageTestBase extends ApiTest {

	@Autowired
	protected LlmUsageService usageService;

	@Autowired
	private LlmUsageRepository usageRepository;

	@Autowired
	private UserRepository userRepository;

	@Autowired
	private PlanService planService;

	/** The clock is shared by the cached context: leave it on real time for other classes. */
	@AfterEach
	void restoreClock() {
		testClock().reset();
	}

	/** A llm_usage row as stored. */
	public record UsageRow(
			UUID id,
			UUID userId,
			String feature,
			String model,
			long inputTokens,
			long outputTokens,
			Instant createdAt) {
	}

	/** The outcome of one metered call, kept so that a missing behaviour fails at the assertion. */
	public record Outcome(
			LlmResponse response,
			RuntimeException error) {

		public static Outcome of(Supplier<LlmResponse> call) {
			try {
				return new Outcome(call.get(), null);
			}
			catch (RuntimeException e) {
				return new Outcome(null, e);
			}
		}

		public LlmResponse expectResponse() {
			if (error != null) {
				Assertions.fail("expected an answer but got " + describe(error), error);
			}
			return response;
		}

		public ApiException expectError(HttpStatus status, String code) {
			if (error == null) {
				Assertions.fail("expected " + status + " " + code + " but got the answer " + response);
			}
			if (!(error instanceof ApiException e)) {
				return Assertions.fail("expected " + status + " " + code + " but got " + describe(error), error);
			}
			Assertions.assertEquals(status + " " + code, e.status() + " " + e.code());
			return e;
		}

		private static String describe(RuntimeException e) {
			return e instanceof ApiException api ? api.status() + " " + api.code() : e.toString();
		}
	}

	protected void setClock(Instant target) {
		testClock().advance(Duration.between(clock.instant(), target));
	}

	/**
	 * A service with another student limit and global cap than the configured ones, on the real database and the test
	 * clock; a teacher's limit is that of the stored plan.
	 */
	protected LlmUsageService serviceWithLimits(long student, long global) {
		LlmLimitProperties limits = new Binder(new MapConfigurationPropertySource(Map.of(
				"teachdash.llm.daily-tokens.student", student,
				"teachdash.llm.global-daily-tokens", global)))
				.bindOrCreate("teachdash.llm", LlmLimitProperties.class);
		return new LlmUsageService(usageRepository, userRepository, new LlmLimits(limits, planService), limits, clock);
	}

	/** A metered client whose model is test-model, around a client that needs no provider. */
	protected static MeteredLlmClient metered(LlmClient client, LlmUsageService usage) {
		return new MeteredLlmClient(client, LlmTestData.properties("http://127.0.0.1:1"), usage);
	}

	protected static MeteredLlmClient metered(LlmClient client, LlmProperties properties, LlmUsageService usage) {
		return new MeteredLlmClient(client, properties, usage);
	}

	protected static LlmRequest requestFor(UUID userId) {
		return requestFor(userId, null);
	}

	protected static LlmRequest requestFor(UUID userId, Predicate<String> validator) {
		return requestFor(userId, LlmTestData.FEATURE, validator);
	}

	protected static LlmRequest requestFor(UUID userId, String feature, Predicate<String> validator) {
		return new LlmRequest("You grade homework.", "Grade this.", List.of(), 300, feature, userId, validator);
	}

	protected static Outcome call(MeteredLlmClient client, LlmRequest request) {
		return Outcome.of(() -> client.complete(request));
	}

	protected void insertUsage(UUID userId, long inputTokens, long outputTokens) {
		insertUsage(userId, inputTokens, outputTokens, clock.instant());
	}

	protected UUID insertUsage(UUID userId, long inputTokens, long outputTokens, Instant createdAt) {
		UUID id = UUID.randomUUID();
		jdbc.sql("""
				insert into llm_usage (id, user_id, feature, model, input_tokens, output_tokens, created_at)
				values (:id, :user, 'import', 'test-model', :input, :output, :created)
				""")
				.param("id", id)
				.param("user", userId)
				.param("input", inputTokens)
				.param("output", outputTokens)
				.param("created", Timestamp.from(createdAt))
				.update();
		return id;
	}

	protected List<UsageRow> usageRows() {
		return jdbc.sql("""
				select id, user_id, feature, model, input_tokens, output_tokens, created_at
				from llm_usage order by created_at, id
				""")
				.query((rs, i) -> new UsageRow(
						rs.getObject("id", UUID.class),
						rs.getObject("user_id", UUID.class),
						rs.getString("feature"),
						rs.getString("model"),
						rs.getLong("input_tokens"),
						rs.getLong("output_tokens"),
						rs.getTimestamp("created_at").toInstant()))
				.list();
	}

	/** The input and output tokens of each row, as "input/output". */
	protected List<String> tokensOfRows() {
		return usageRows().stream().map(row -> row.inputTokens() + "/" + row.outputTokens()).toList();
	}

	protected long tokensOf(UUID userId) {
		return usageRows().stream()
				.filter(row -> row.userId().equals(userId))
				.mapToLong(row -> row.inputTokens() + row.outputTokens())
				.sum();
	}
}
