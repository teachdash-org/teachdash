package com.teachdash.llm.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.core.env.StandardEnvironment;

/** llm R5-S9: the limits through the application's configuration file and its environment variables. */
class LlmLimitPropertiesTest {

	private static final List<String> VARIABLES = List.of(
			"LLM_DAILY_TOKENS_STUDENT", "LLM_GLOBAL_DAILY_TOKENS");

	/** The real environment variables are removed, so a developer's own values do not change a result. */
	private final ApplicationContextRunner runner = new ApplicationContextRunner()
			.withInitializer(context -> context.getEnvironment()
					.getPropertySources()
					.remove(StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME))
			.withInitializer(new ConfigDataApplicationContextInitializer())
			.withUserConfiguration(LlmUsageConfig.class);

	/** The student and global limits of a start, or its failure. */
	private record Start(
			List<Long> limits,
			Throwable failure) {
	}

	private Start start(String... properties) {
		AtomicReference<Start> start = new AtomicReference<>();
		runner.withPropertyValues(properties).run(context -> {
			if (context.getStartupFailure() != null) {
				start.set(new Start(null, context.getStartupFailure()));
				return;
			}
			LlmLimitProperties limits = context.getBean(LlmLimitProperties.class);
			List<Long> values = new ArrayList<>();
			values.add(limits.dailyTokens() == null ? null : limits.dailyTokens().student());
			values.add(limits.globalDailyTokens());
			start.set(new Start(values, null));
		});
		return start.get();
	}

	@Test
	@DisplayName("[llm/R5-S9] The limits default, follow the environment and reject negative values")
	void theLimitsDefaultFollowTheEnvironmentAndRejectNegativeValues() {
		// given the application's configuration with the two variables unset, empty, set, then one at a time -1,
		// and with only the teacher variable of before, which is no longer read, set to -1
		// when it is started
		Start unset = start();
		Start empty = start(VARIABLES.stream().map(name -> name + "=").toArray(String[]::new));
		Start set = start(VARIABLES.get(0) + "=6", VARIABLES.get(1) + "=7");
		List<Start> negative = VARIABLES.stream().map(name -> start(name + "=-1")).toList();
		Start oldTeacherVariable = start("LLM_DAILY_TOKENS_TEACHER=-1");

		// then
		List<Long> defaults = List.of(100_000L, 10_000_000L);
		assertEquals(defaults, unset.limits());
		assertEquals(defaults, empty.limits());
		assertEquals(List.of(6L, 7L), set.limits());
		for (int i = 0; i < negative.size(); i++) {
			assertNotNull(negative.get(i).failure(), VARIABLES.get(i) + "=-1 must stop the start");
		}
		assertEquals(defaults, oldTeacherVariable.limits(),
				() -> "LLM_DAILY_TOKENS_TEACHER=-1 is not read: " + oldTeacherVariable.failure());
	}
}
