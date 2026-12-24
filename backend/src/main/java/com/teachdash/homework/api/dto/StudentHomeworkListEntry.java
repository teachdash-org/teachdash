package com.teachdash.homework.api.dto;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record StudentHomeworkListEntry(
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
