package com.teachdash.homework.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record StudentHomeworkSummary(
		UUID id,
		UUID courseId,
		String courseTitle,
		String title,
		LocalDate dueDate,
		String status,
		Instant createdAt,
		int itemCount,
		int answeredCount) {
}
