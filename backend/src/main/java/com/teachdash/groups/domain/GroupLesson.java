package com.teachdash.groups.domain;

import java.util.UUID;

/** A lesson of a group's course; {@code open} is the group's record, not any member's access. */
public record GroupLesson(
		UUID id,
		String title,
		int position,
		boolean open) {
}
