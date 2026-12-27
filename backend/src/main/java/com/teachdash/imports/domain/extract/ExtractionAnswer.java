package com.teachdash.imports.domain.extract;

import java.util.Map;

/**
 * An accepted answer of the model. {@code payload} is set for {@link Status#OK} only; {@code answerSource} is set for
 * {@code OK} of a type with answers only. {@code valuesCut} counts the values left out of the payload to keep a limit.
 */
public record ExtractionAnswer(
		Status status,
		String answerSource,
		Map<String, Object> payload,
		int valuesCut,
		String title) {

	/** An answer with no value cut and no title. */
	public ExtractionAnswer(Status status, String answerSource, Map<String, Object> payload) {
		this(status, answerSource, payload, 0, null);
	}

	public enum Status {
		OK, EMPTY, OTHER_TYPE
	}

	/** Without the payload, which is page content. */
	@Override
	public String toString() {
		return "ExtractionAnswer[status=" + status + ", answerSource=" + answerSource + "]";
	}
}
