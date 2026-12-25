package com.teachdash.llm.domain;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/** The configured daily token limits, a teacher's being the tier's; 0 means nobody may call, a negative value stops the start. */
@ConfigurationProperties("teachdash.llm")
public record LlmLimitProperties(
		@DefaultValue DailyTokens dailyTokens,
		@DefaultValue("10000000") Long globalDailyTokens) {

	public LlmLimitProperties {
		requireNotNegative(globalDailyTokens, "teachdash.llm.global-daily-tokens");
	}

	public record DailyTokens(
			@DefaultValue("100000") Long student) {

		public DailyTokens {
			requireNotNegative(student, "teachdash.llm.daily-tokens.student");
		}
	}

	private static void requireNotNegative(long value, String property) {
		if (value < 0) {
			throw new IllegalArgumentException(property + " must not be negative");
		}
	}
}
