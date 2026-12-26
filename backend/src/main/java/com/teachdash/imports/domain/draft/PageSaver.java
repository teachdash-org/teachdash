package com.teachdash.imports.domain.draft;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import com.teachdash.common.ApiException;
import com.teachdash.imports.domain.extract.PageAnalysis;

// STUB (import-page-draft, pass 1): pass 2 rewrites it.
/** Saves one analysed page as a new part of a lesson (design D-6 steps 4 to 7, D-7). Knows nothing of jobs. */
@Service
public class PageSaver {

	/**
	 * A page ready to be saved, or why it fails. {@code analysis} holds the blocks as they are saved: a block that
	 * becomes an image is {@code FAILED} and has its crop in {@code crops} under its index. With a
	 * {@code failureCode} nothing is saved, and {@code endsDraft} says whether the later pages fail too.
	 */
	public record Prepared(
			String failureCode,
			boolean endsDraft,
			PageAnalysis analysis,
			Map<Integer, byte[]> crops) {

		/** Without the content. */
		@Override
		public String toString() {
			return "Prepared[failureCode=" + failureCode + ", endsDraft=" + endsDraft + "]";
		}
	}

	/** What became of the page; {@code partId} is null and the counts are 0 when nothing was saved. */
	public record Saved(
			UUID partId,
			int saved,
			int asImage,
			int failed,
			List<UUID> imageItemIds,
			String failureCode) {
	}

	/**
	 * Decides from the analysis, turns refused payloads into images and cuts the crops, outside any transaction.
	 * {@code afterCrop} runs after each crop.
	 */
	public Prepared prepare(UUID teacherId, UUID importId, int n, PageAnalysis analysis, Runnable afterCrop) {
		// STUB
		throw new ApiException(HttpStatus.NOT_IMPLEMENTED, "NOT_IMPLEMENTED");
	}

	/** Saves the page as the part "Page n" in the caller's transaction, or one of its own. */
	public Saved save(
			UUID teacherId,
			UUID courseId,
			UUID lessonId,
			int n,
			PageAnalysis analysis,
			Map<Integer, byte[]> crops) {
		// STUB
		throw new ApiException(HttpStatus.NOT_IMPLEMENTED, "NOT_IMPLEMENTED");
	}
}
