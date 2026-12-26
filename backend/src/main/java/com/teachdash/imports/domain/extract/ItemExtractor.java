package com.teachdash.imports.domain.extract;

import java.util.Map;
import java.util.Optional;

import tools.jackson.databind.JsonNode;

/** How an item of one type is transcribed from an image of a page region; a bean of this is found at start. */
public interface ItemExtractor {

	/** An item type code. */
	String type();

	/** Whether {@code answerSource} is read from the answer. */
	boolean hasAnswers();

	/** The shape of {@code item}, as text for the prompt. */
	String answerSchema();

	/** What to transcribe for this type. */
	String promptText();

	/** One line on how the type looks on a page, for the layout prompt. */
	default String layoutHint() {
		return ""; // STUB (import-page-analyse)
	}

	/** The item payload made of {@code item}; empty for a wrong shape. */
	Optional<Map<String, Object>> payload(JsonNode item);
}
