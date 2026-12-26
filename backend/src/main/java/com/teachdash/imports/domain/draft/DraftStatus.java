package com.teachdash.imports.domain.draft;

import java.util.List;
import java.util.UUID;

/** A draft with its pages in page order. */
public record DraftStatus(
		String status,
		List<Page> pages) {

	public record Page(
			int n,
			String status,
			UUID partId,
			int saved,
			int asImage,
			int failed,
			List<UUID> imageItemIds,
			String failureCode) {
	}
}
