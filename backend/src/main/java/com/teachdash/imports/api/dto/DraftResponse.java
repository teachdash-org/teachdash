package com.teachdash.imports.api.dto;

import java.util.List;
import java.util.UUID;

import com.teachdash.imports.domain.draft.DraftStatus;

public record DraftResponse(
		String status,
		List<Page> pages) {

	public record Page(
			int n,
			String status,
			UUID partId,
			Counts items,
			List<UUID> imageItemIds,
			String failureCode) {
	}

	public record Counts(
			int saved,
			int asImage,
			int failed) {
	}

	public static DraftResponse from(DraftStatus draft) {
		return new DraftResponse(draft.status(), draft.pages().stream()
				.map(page -> new Page(page.n(), page.status(), page.partId(),
						new Counts(page.saved(), page.asImage(), page.failed()), page.imageItemIds(),
						page.failureCode()))
				.toList());
	}
}
