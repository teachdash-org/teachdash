package com.teachdash.teacherplans.domain;

import com.teachdash.plans.domain.TeacherPlan;

/** A teacher's plan and how much of it is used. */
public record TeacherPlanOverview(
		TeacherPlan plan,
		long students,
		long mediaBytes,
		long llmTokensToday) {
}
