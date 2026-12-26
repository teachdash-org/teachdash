package com.teachdash.imports.api.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * The page count is null and the pages are empty unless the import is ready; the pages rendered are given only while it
 * is processing, the failure code only when it failed.
 */
public record ImportDetailResponse(
		UUID id,
		String status,
		Integer pageCount,
		List<ImportPageResponse> pages,
		@JsonInclude(JsonInclude.Include.NON_NULL) Integer pagesRendered,
		@JsonInclude(JsonInclude.Include.NON_NULL) String failureCode,
		Instant createdAt,
		Instant expiresAt,
		String fileName) {
}
