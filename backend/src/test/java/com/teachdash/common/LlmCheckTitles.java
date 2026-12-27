package com.teachdash.common;

import jakarta.validation.Validation;

/** The real title rules for {@code llmCheck}. */
public final class LlmCheckTitles {

	private LlmCheckTitles() {
	}

	public static OptionalTitle optionalTitle() {
		return new OptionalTitle(Validation.buildDefaultValidatorFactory().getValidator());
	}
}
