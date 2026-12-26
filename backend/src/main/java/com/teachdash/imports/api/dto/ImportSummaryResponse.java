package com.teachdash.imports.api.dto;

import java.time.Instant;
import java.util.UUID;

/** The page count is null unless the import is ready. */
public record ImportSummaryResponse(
		UUID id,
		String contentType,
		long sizeBytes,
		String status,
		Integer pageCount,
		Instant createdAt,
		Instant expiresAt,
		String fileName) {
}
