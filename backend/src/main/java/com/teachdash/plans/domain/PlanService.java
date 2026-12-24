package com.teachdash.plans.domain;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Component;

import com.teachdash.plans.persistence.PlanRepository;
import com.teachdash.plans.persistence.TeacherPlanRepository;

@Component
public class PlanService {

	private final PlanRepository repository;
	private final TeacherPlanRepository teacherPlans;
	private final Clock clock;

	/** Set by {@link InitialPlan} at start-up, after it has checked that the tier exists. */
	private String initialPlanCode;

	PlanService(PlanRepository repository, TeacherPlanRepository teacherPlans, Clock clock) {
		this.repository = repository;
		this.teacherPlans = teacherPlans;
		this.clock = clock;
	}

	public List<Plan> all() {
		return repository.findAll();
	}

	/** The limits that apply to the teacher: the stored tier, else the default tier. */
	public Plan limitsOf(UUID teacherId) {
		return teacherPlans.findPlanCode(teacherId)
				.map(this::tier)
				.orElseGet(this::defaultTier);
	}

	/** Puts a new teacher on the initial tier with no date; joins the caller's transaction. */
	public void assignInitial(UUID teacherId) {
		teacherPlans.upsert(teacherId, initialPlanCode, null, clock.instant());
	}

	/** The teacher's tier and date; without a stored plan the default tier with no date. */
	public TeacherPlan read(UUID teacherId) {
		return teacherPlans.find(teacherId)
				.map(stored -> new TeacherPlan(tier(stored.planCode()), stored.validUntil()))
				.orElseGet(() -> new TeacherPlan(defaultTier(), null));
	}

	/** Replaces the teacher's plan and returns what was written; the code must be a tier's. */
	public TeacherPlan set(UUID teacherId, String planCode, LocalDate validUntil) {
		teacherPlans.upsert(teacherId, planCode, validUntil, clock.instant());
		return new TeacherPlan(tier(planCode), validUntil);
	}

	void useInitialPlan(String code) {
		initialPlanCode = code;
	}

	private Plan tier(String code) {
		return repository.findAll().stream()
				.filter(plan -> plan.code().equals(code))
				.findFirst()
				.orElseThrow();
	}

	private Plan defaultTier() {
		return repository.findAll().stream()
				.filter(Plan::isDefault)
				.findFirst()
				.orElseThrow();
	}
}
