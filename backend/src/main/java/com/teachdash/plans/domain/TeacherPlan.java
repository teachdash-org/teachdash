package com.teachdash.plans.domain;

import java.time.LocalDate;

/** A teacher's tier and the date it is valid until; a null date means no expiry. */
public record TeacherPlan(
		Plan plan,
		LocalDate validUntil) {
}
