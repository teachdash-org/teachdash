package com.teachdash.teacherplans.api.dto;

/** Both fields are bound as text, so the service decides which forms of a date are accepted. */
public record SetTeacherPlanRequest(
		String planCode,
		String validUntil) {
}
