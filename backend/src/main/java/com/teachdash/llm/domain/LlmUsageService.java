package com.teachdash.llm.domain;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.OptionalLong;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import com.teachdash.accounts.domain.User;
import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.common.ApiException;
import com.teachdash.llm.persistence.LlmUsageRepository;

/** Limit checks, usage records and the usage of today; a day is a UTC day of the clock. */
@Service
public class LlmUsageService {

	public record UsageToday(
			LocalDate day,
			long usedTokens,
			Long limitTokens) {
	}

	private static final Logger log = LoggerFactory.getLogger(LlmUsageService.class);

	private final LlmUsageRepository usage;
	private final UserRepository users;
	private final LlmLimits limits;
	private final LlmLimitProperties properties;
	private final Clock clock;

	public LlmUsageService(
			LlmUsageRepository usage,
			UserRepository users,
			LlmLimits limits,
			LlmLimitProperties properties,
			Clock clock) {
		this.usage = usage;
		this.users = users;
		this.limits = limits;
		this.properties = properties;
		this.clock = clock;
	}

	/**
	 * Refuses a call before it reaches the provider: the user's own limit first, then the cap of all users.
	 * Calls that run at the same time can all pass, because tokens are known only afterwards.
	 */
	public User check(UUID userId) {
		if (TransactionSynchronizationManager.isActualTransactionActive()) {
			throw new IllegalStateException("An LLM call must not be made inside a transaction");
		}
		if (userId == null) {
			throw new IllegalArgumentException("An LLM call needs a user");
		}
		User user = knownUser(userId);
		Instant now = clock.instant();
		LocalDate day = LocalDate.ofInstant(now, ZoneOffset.UTC);
		Instant from = startOf(day);
		Instant to = startOf(day.plusDays(1));
		OptionalLong limit = limits.dailyTokens(user);
		if (limit.isPresent() && usage.sumForUser(userId, from, to) >= limit.getAsLong()) {
			throw ApiException.llmLimitReached(secondsRoundedUp(Duration.between(now, to)));
		}
		if (usage.sumAll(from, to) >= properties.globalDailyTokens()) {
			throw ApiException.llmBudgetExhausted();
		}
		return user;
	}

	/** Never fails: the tokens are spent, so a lost row must not lose the answer or replace the call's error. */
	public void record(UUID userId, String feature, String model, int inputTokens, int outputTokens) {
		try {
			usage.insert(UUID.randomUUID(), userId, feature, model, inputTokens, outputTokens, clock.instant());
		}
		catch (RuntimeException e) {
			// Neither the exception nor its message: a database message can quote the row
			log.error("LLM usage not recorded: userId={} inputTokens={} outputTokens={} exception={}", userId,
					inputTokens, outputTokens, e.getClass().getName());
		}
	}

	/** The user's own tokens recorded today and their limit, null for none; over a limit it answers too. */
	public UsageToday today(UUID userId) {
		User user = knownUser(userId);
		LocalDate day = currentDay();
		long used = usedOn(userId, day);
		OptionalLong limit = limits.dailyTokens(user);
		return new UsageToday(day, used, limit.isPresent() ? limit.getAsLong() : null);
	}

	/** The user's own tokens recorded today, 0 without any. */
	public long tokensToday(UUID userId) {
		return usedOn(userId, currentDay());
	}

	private LocalDate currentDay() {
		return LocalDate.ofInstant(clock.instant(), ZoneOffset.UTC);
	}

	private long usedOn(UUID userId, LocalDate day) {
		return usage.sumForUser(userId, startOf(day), startOf(day.plusDays(1)));
	}

	private User knownUser(UUID userId) {
		return users.findById(userId)
				.orElseThrow(() -> new IllegalArgumentException("An LLM call needs a known user"));
	}

	private static Instant startOf(LocalDate day) {
		return day.atStartOfDay(ZoneOffset.UTC).toInstant();
	}

	/** At least 1, as the duration to the next midnight is always positive. */
	private static long secondsRoundedUp(Duration duration) {
		return duration.toSeconds() + (duration.getNano() > 0 ? 1 : 0);
	}
}
