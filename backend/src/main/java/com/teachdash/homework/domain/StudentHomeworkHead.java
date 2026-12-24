package com.teachdash.homework.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record StudentHomeworkHead(
		UUID id,
		UUID courseId,
		String courseTitle,
		String teacherName,
		String title,
		String instruction,
		LocalDate dueDate,
		String status,
		Instant createdAt,
		Instant sentAt,
		Instant completedAt,
		String reviewComment,
		Instant reviewCommentAt) {
}
