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
		Instant createdAt,
		String fileName) {

	public static final String PROCESSING = "processing";
	public static final String READY = "ready";

	/** Only a ready import has pages to show. */
	public boolean ready() {
		return READY.equals(status);
	}

	/** Without the file name, so that it reaches no log through this record. */
	@Override
	public String toString() {
		return "ImportFile[id=" + id + ", teacherId=" + teacherId + ", contentType=" + contentType + ", sizeBytes="
				+ sizeBytes + ", sha256=" + sha256 + ", storageKey=" + storageKey + ", status=" + status
				+ ", failureCode=" + failureCode + ", createdAt=" + createdAt + "]";
	}
}
