package com.teachdash.groups.api.dto;

import java.util.List;
import java.util.UUID;

public record GroupResultsResponse(
		Members members,
		List<Item> items) {

	public record Members(
			int total,
			int withLessonOpen) {
	}

	public record Item(
			UUID itemId,
			UUID partId,
			String type,
			String title,
			int correct,
			int wrong,
			int unchecked,
			int notAnswered) {
	}
}
