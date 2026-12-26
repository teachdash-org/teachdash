package com.teachdash.imports.domain;

import java.time.Instant;
import java.util.UUID;

/** A row of {@code import_files}. The storage key is null once a PDF import has ended. */
public record ImportFile(
		UUID id,
		UUID teacherId,
		String contentType,
		long sizeBytes,
		String sha256,
		String storageKey,
		String status,
		String failureCode,
		Instant createdAt) {

	public static final String PROCESSING = "processing";
	public static final String READY = "ready";
	public static final String FAILED = "failed";

	/** Only a ready import has pages to show. */
	public boolean ready() {
		return READY.equals(status);
	}
}
