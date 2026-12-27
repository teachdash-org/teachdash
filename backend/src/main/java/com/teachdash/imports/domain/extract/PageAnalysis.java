package com.teachdash.imports.domain.extract;

import java.util.List;
import java.util.Map;

import com.teachdash.imports.domain.CropRect;

/**
 * The blocks found on one page, in reading order. {@code stoppedBy} says why no further calls were made,
 * {@code failureCode} why there is no usable layout and {@code causeCode} how its call failed. The string forms hold no
 * payload.
 */
public record PageAnalysis(
		List<Block> blocks,
		String stoppedBy,
		String failureCode,
		String causeCode) {

	public enum Status {
		EXTRACTED, FAILED, PICTURE
	}

	/**
	 * One block; {@code continues} is where it goes on elsewhere on the page, null for most. A failed one has no payload
	 * and no answer source, one of an unknown type no type. A picture is of the type {@code picture}, was sent to no
	 * extractor and has nothing but its index and rectangle.
	 */
	public record Block(
			int index,
			CropRect rect,
			CropRect continues,
			String type,
			Status status,
			Map<String, Object> payload,
			String answerSource,
			String failureCode,
			String title) {

		/** A block without a title. */
		public Block(
				int index,
				CropRect rect,
				CropRect continues,
				String type,
				Status status,
				Map<String, Object> payload,
				String answerSource,
				String failureCode) {
			this(index, rect, continues, type, status, payload, answerSource, failureCode, null);
		}

		@Override
		public String toString() {
			return "Block[index=" + index + ", rect=" + rect + ", continues=" + continues + ", type=" + type
					+ ", status=" + status
					+ ", answerSource=" + answerSource + ", failureCode=" + failureCode + "]";
		}
	}

	@Override
	public String toString() {
		return "PageAnalysis[blocks=" + blocks + ", stoppedBy=" + stoppedBy + ", failureCode=" + failureCode
				+ ", causeCode=" + causeCode + "]";
	}
}
