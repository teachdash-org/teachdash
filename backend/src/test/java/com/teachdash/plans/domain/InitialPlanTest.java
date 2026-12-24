package com.teachdash.plans.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.core.NestedExceptionUtils;
import org.springframework.core.env.MapPropertySource;
import org.springframework.core.env.StandardEnvironment;

import com.teachdash.plans.persistence.PlanRepository;
import com.teachdash.plans.persistence.TeacherPlanRepository;

/** plans R4: the initial tier setting, with stubbed repositories holding the three seeded tiers. */
class InitialPlanTest {

	private static final String PROPERTY = "teachdash.plans.initial-plan";
	private static final String MESSAGE = PROPERTY + " must be the code of a tier in the plans table";

	/** The application parts that read the setting; a null value leaves the property absent. */
	private static ApplicationContextRunner runner(TeacherPlanRepository teacherPlans, String value) {
		PlanRepository tiers = mock(PlanRepository.class);
		when(tiers.findAll()).thenReturn(List.of(
				new Plan("free", 1, true, 5, 1073741824L, 200000),
				new Plan("standard", 2, false, 30, 5368709120L, 500000),
				new Plan("pro", 3, false, 200, 21474836480L, 2000000)));
		return new ApplicationContextRunner()
				.withInitializer(context -> {
					var sources = context.getEnvironment().getPropertySources();
					sources.remove(StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME);
					// added as a map, because withPropertyValues would trim the value
					if (value != null) {
						sources.addFirst(new MapPropertySource("initial-plan", Map.of(PROPERTY, value)));
					}
				})
				.withBean(PlanRepository.class, () -> tiers)
				.withBean(TeacherPlanRepository.class, () -> teacherPlans)
				.withBean(Clock.class, Clock::systemUTC)
				.withUserConfiguration(PlanService.class, InitialPlan.class);
	}

	private static String startFailure(String value) {
		AtomicReference<String> message = new AtomicReference<>("started");
		runner(mock(TeacherPlanRepository.class), value).run(context -> {
			Throwable failure = context.getStartupFailure();
			if (failure != null) {
				message.set(NestedExceptionUtils.getMostSpecificCause(failure).getMessage());
			}
		});
		return message.get();
	}

	@Test
	@DisplayName("[plans/R4-S4] The application refuses to start with a bad initial tier")
	void theApplicationRefusesToStartWithABadInitialTier() {
		// given the three seeded tiers

		// when the application starts with the property missing, empty, blank, unknown, in another case and with a space
		List<String> values = Arrays.asList(null, "", "   ", "gold", "PRO", "pro ");
		List<String> outcomes = new ArrayList<>();
		for (String value : values) {
			outcomes.add("[" + value + "] " + startFailure(value));
		}

		// then each start fails with the message that names the property
		assertEquals(values.stream().map(value -> "[" + value + "] " + MESSAGE).toList(), outcomes);
	}

	@Test
	@DisplayName("[plans/R4-S8] The configured tier is the one a new teacher gets")
	void theConfiguredTierIsTheOneANewTeacherGets() {
		// given the three seeded tiers and the initial tier standard
		TeacherPlanRepository teacherPlans = mock(TeacherPlanRepository.class);
		UUID teacher = UUID.randomUUID();

		// when a new teacher is given the initial tier
		runner(teacherPlans, "standard").run(context -> {
			assertNull(context.getStartupFailure());
			context.getBean(PlanService.class).assignInitial(teacher);
		});

		// then the plan stored for the teacher is standard, with no date
		verify(teacherPlans).upsert(eq(teacher), eq("standard"), isNull(), any(Instant.class));
		verifyNoMoreInteractions(teacherPlans);
	}
}
