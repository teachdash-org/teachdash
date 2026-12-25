package com.teachdash.teacherplans.api.dto;

/** A teacher's plan and usage; {@code validUntil} is YYYY-MM-DD, or null for no expiry. */
public record TeacherPlanView(
		Limits plan,
		String validUntil,
		Usage usage) {

	public record Limits(
			String code,
			int maxStudents,
			long mediaQuotaBytes,
			long llmDailyTokens) {
	}

	public record Usage(
			long students,
			long mediaBytes,
			long llmTokensToday) {
	}
}
