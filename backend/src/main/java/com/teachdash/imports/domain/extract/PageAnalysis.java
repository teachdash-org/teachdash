package com.teachdash.imports.domain.extract;

import java.util.List;
import java.util.Map;

import com.teachdash.imports.domain.CropRect;

/** STUB (import-page-analyse): the blocks found on one page; pass 2 adds the string forms without payload. */
public record PageAnalysis(
		List<Block> blocks,
		String stoppedBy,
		String failureCode,
		String causeCode) {

	public enum Status {
		EXTRACTED, FAILED
	}

	public record Block(
			int index,
			CropRect rect,
			String type,
			Status status,
			Map<String, Object> payload,
			String answerSource,
			String failureCode) {
	}
}
