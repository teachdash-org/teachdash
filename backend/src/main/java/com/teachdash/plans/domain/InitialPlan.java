package com.teachdash.plans.domain;

import org.springframework.beans.factory.SmartInitializingSingleton;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

import com.teachdash.plans.persistence.PlanRepository;

/**
 * Checks the tier of new teachers once all singletons exist, so after the migrations and before the web server
 * listens.
 */
@Component
public class InitialPlan implements SmartInitializingSingleton {

	private static final String PROPERTY = "teachdash.plans.initial-plan";

	private final Environment environment;
	private final PlanRepository plans;
	private final PlanService service;

	InitialPlan(Environment environment, PlanRepository plans, PlanService service) {
		this.environment = environment;
		this.plans = plans;
		this.service = service;
	}

	@Override
	public void afterSingletonsInstantiated() {
		// taken as it is: a value with spaces or in another case is not a tier's code
		String code = environment.getProperty(PROPERTY);
		if (plans.findAll().stream().noneMatch(plan -> plan.code().equals(code))) {
			throw new IllegalStateException(PROPERTY + " must be the code of a tier in the plans table");
		}
		service.useInitialPlan(code);
	}
}
