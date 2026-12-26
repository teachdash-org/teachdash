package com.teachdash.imports.domain.draft;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** The drafts of an import, newest first, and the pages that a new draft would be refused for. */
public record DraftList(
		List<Entry> drafts,
		List<Integer> draftedPages) {

	public record Entry(
			UUID draftId,
			UUID courseId,
			UUID lessonId,
			String status,
			Instant createdAt) {
	}
}
