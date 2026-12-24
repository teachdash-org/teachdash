package com.teachdash.groups.domain;

import java.util.List;

public record GroupResults(
		int total,
		int withLessonOpen,
		List<GroupItemResult> items) {
}
