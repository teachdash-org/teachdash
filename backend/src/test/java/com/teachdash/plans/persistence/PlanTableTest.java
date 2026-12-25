package com.teachdash.plans.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.postgresql.util.PSQLException;
import org.postgresql.util.ServerErrorMessage;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.core.NestedExceptionUtils;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.dao.DataAccessException;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.teachdash.support.ApiTest;

/** plans R1: the seeded tiers and what the table refuses. */
class PlanTableTest extends ApiTest {

	private static final String ACCEPTED = "accepted";

	@Autowired
	private PlatformTransactionManager transactionManager;

	/** The two limits of a tier that the scenario names. */
	private record Limits(
			long mediaQuotaBytes,
			long dailyTokens) {
	}

	/** Reads the media quota of the main configuration: no environment variables and no active profile. */
	private static long mediaQuotaOfMainConfiguration() {
		AtomicReference<Long> quota = new AtomicReference<>();
		new ApplicationContextRunner()
				.withInitializer(context -> context.getEnvironment()
						.getPropertySources()
						.remove(StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME))
				.withInitializer(new ConfigDataApplicationContextInitializer())
				.run(context -> quota.set(
						context.getEnvironment().getRequiredProperty("teachdash.media.quota-bytes", Long.class)));
		return quota.get();
	}

	/**
	 * Runs one statement in its own transaction that is always rolled back. Returns "accepted", or what refused it: the
	 * constraint, for a missing value the SQL state and the column, and otherwise the SQL state.
	 */
	private String probe(String sql) {
		return new TransactionTemplate(transactionManager).execute(status -> {
			status.setRollbackOnly();
			try {
				return jdbc.sql(sql).update() == 1 ? ACCEPTED : "no row changed";
			}
			catch (DataAccessException e) {
				PSQLException cause = (PSQLException) NestedExceptionUtils.getMostSpecificCause(e);
				ServerErrorMessage error = cause.getServerErrorMessage();
				if (error.getConstraint() != null) {
					return error.getConstraint();
				}
				return error.getColumn() == null ? cause.getSQLState() : cause.getSQLState() + " " + error.getColumn();
			}
		});
	}

	/** An insert of one tier; a null value leaves its column out. */
	private static String insert(
			String code,
			Integer rank,
			Boolean isDefault,
			Long maxStudents,
			Long mediaQuotaBytes,
			Long llmDailyTokens) {
		List<String> columns = new ArrayList<>();
		List<String> values = new ArrayList<>();
		add(columns, values, "code", code == null ? null : "'" + code + "'");
		add(columns, values, "rank", rank);
		add(columns, values, "is_default", isDefault);
		add(columns, values, "max_students", maxStudents);
		add(columns, values, "media_quota_bytes", mediaQuotaBytes);
		add(columns, values, "llm_daily_tokens", llmDailyTokens);
		return "insert into plans (" + String.join(", ", columns) + ") values (" + String.join(", ", values) + ")";
	}

	private static void add(
			List<String> columns,
			List<String> values,
			String column,
			Object value) {
		if (value != null) {
			columns.add(column);
			values.add(value.toString());
		}
	}

	@Test
	@DisplayName("[plans/R1-S1] The free tier keeps today's limits")
	void theFreeTierKeepsTodaysLimits() {
		// given the application's main configuration without environment variables, not the test profile's
		long mediaQuota = mediaQuotaOfMainConfiguration();

		// when the stored free tier is read
		var free = jdbc.sql("select media_quota_bytes, llm_daily_tokens from plans where code = 'free'")
				.query((rs, i) -> new Limits(rs.getLong("media_quota_bytes"), rs.getLong("llm_daily_tokens")))
				.single();

		// then its media quota equals teachdash.media.quota-bytes read from that configuration
		assertEquals(mediaQuota, free.mediaQuotaBytes());
		// and its daily LLM tokens are 200000
		assertEquals(200_000, free.dailyTokens());
	}

	@Test
	@DisplayName("[plans/R1-S2] A tier that breaks the default rule is refused")
	void aTierThatBreaksTheDefaultRuleIsRefused() {
		// given the three seeded tiers

		// when a fourth tier with an unused rank is inserted marked default, or standard is updated to default, or free is updated to not default, or free is updated to a missing default flag
		List<String> refusals = List.of(
				probe(insert("extra", 4, true, 1L, 1L, 1L)),
				probe("update plans set is_default = true where code = 'standard'"),
				probe("update plans set is_default = false where code = 'free'"),
				probe("update plans set is_default = null where code = 'free'"));

		// then the database refuses each one, for the rule it breaks
		assertEquals(List.of(
				"plans_default_is_lowest",
				"plans_default_is_lowest",
				"plans_default_is_lowest",
				"23502 is_default"), refusals);
	}

	@Test
	@DisplayName("[plans/R1-S3] A repeated or missing code or rank and a rank not above 0 are refused")
	void aRepeatedOrMissingCodeOrRankAndARankNotAboveZeroAreRefused() {
		// given the three seeded tiers

		// when a tier is added with the rank of standard, or with the code free, or with rank 0, or with rank -1, or without a rank, or without a code, everything else in it valid
		List<String> refusals = List.of(
				probe(insert("extra", 2, false, 1L, 1L, 1L)),
				probe(insert("free", 4, false, 1L, 1L, 1L)),
				probe(insert("extra", 0, false, 1L, 1L, 1L)),
				probe(insert("extra", -1, false, 1L, 1L, 1L)),
				probe(insert("extra", null, false, 1L, 1L, 1L)),
				probe(insert(null, 4, false, 1L, 1L, 1L)));

		// then the database refuses each one, for the rule it breaks
		assertEquals(List.of(
				"plans_rank_uq",
				"plans_pkey",
				"plans_rank_positive",
				"plans_rank_positive",
				"23502 rank",
				"23502 code"), refusals);
	}

	@Test
	@DisplayName("[plans/R1-S4] A limit that is not positive or is missing is refused")
	void aLimitThatIsNotPositiveOrIsMissingIsRefused() {
		// given the three seeded tiers

		// when a fourth tier is added with one of its three limits 0, -1 or missing, for each limit in turn, the rest valid
		List<String> refusals = new ArrayList<>();
		for (Long bad : new Long[] { 0L, -1L, null }) {
			refusals.add(probe(insert("extra", 4, false, bad, 1L, 1L)));
			refusals.add(probe(insert("extra", 4, false, 1L, bad, 1L)));
			refusals.add(probe(insert("extra", 4, false, 1L, 1L, bad)));
		}
		String allOne = probe(insert("extra", 4, false, 1L, 1L, 1L));

		// then the database refuses each one, for the rule it breaks
		List<String> notPositive = List.of(
				"plans_max_students_positive",
				"plans_media_quota_positive",
				"plans_llm_tokens_positive");
		List<String> expected = new ArrayList<>(notPositive);
		expected.addAll(notPositive);
		expected.addAll(List.of("23502 max_students", "23502 media_quota_bytes", "23502 llm_daily_tokens"));
		assertEquals(expected, refusals);
		// and a fourth tier with all three limits 1 is accepted
		assertEquals(ACCEPTED, allOne);
	}
}
