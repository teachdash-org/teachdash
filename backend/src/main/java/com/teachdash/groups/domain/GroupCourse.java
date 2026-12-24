package com.teachdash.groups.domain;

import java.time.Instant;
import java.util.UUID;

public record GroupCourse(
		UUID courseId,
		String title,
		Instant assignedAt) {
}
