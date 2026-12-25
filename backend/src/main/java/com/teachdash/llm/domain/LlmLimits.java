package com.teachdash.llm.domain;

import java.util.OptionalLong;

import org.springframework.stereotype.Component;

import com.teachdash.accounts.domain.User;
import com.teachdash.plans.domain.PlanService;

/** The daily token limit of a user, empty for none. */
@Component
public class LlmLimits {

	private final LlmLimitProperties properties;

	// STUB plan-limit-llm task 3.1: the plans are taken but not read yet; a teacher still gets the configured number
	private final PlanService plans;

	public LlmLimits(LlmLimitProperties properties, PlanService plans) {
		this.properties = properties;
		this.plans = plans;
	}

	public OptionalLong dailyTokens(User user) {
		return switch (user.getRole()) {
			case ADMIN -> OptionalLong.empty();
			case TEACHER -> OptionalLong.of(properties.dailyTokens().teacher());
			case STUDENT -> OptionalLong.of(properties.dailyTokens().student());
		};
	}
}
