package com.teachdash.llm.domain;

import java.util.OptionalLong;

import org.springframework.stereotype.Component;

import com.teachdash.accounts.domain.User;
import com.teachdash.plans.domain.PlanService;

/** The daily token limit of a user, empty for none; a teacher's is the tier's, read at each call. */
@Component
public class LlmLimits {

	private final LlmLimitProperties properties;

	private final PlanService plans;

	public LlmLimits(LlmLimitProperties properties, PlanService plans) {
		this.properties = properties;
		this.plans = plans;
	}

	public OptionalLong dailyTokens(User user) {
		return switch (user.getRole()) {
			case ADMIN -> OptionalLong.empty();
			case TEACHER -> OptionalLong.of(plans.limitsOf(user.getId()).llmDailyTokens());
			case STUDENT -> OptionalLong.of(properties.dailyTokens().student());
		};
	}
}
