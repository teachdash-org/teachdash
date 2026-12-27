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

	/** Whether the model is asked for the task line, which becomes the item's title (content-import R23). */
	default boolean asksInstruction() {
		return hasAnswers();
	}

	/** The shape of {@code item}, as text for the prompt. */
	String answerSchema();

	/** What to transcribe for this type. */
	String promptText();

	/**
	 * The same for a region with kept pictures at these {@code places}, empty for none. Only a type whose text speaks of
	 * pictures overrides it.
	 */
	default String promptText(String places) {
		return promptText();
	}

	/** One line on how the type looks on a page, for the layout prompt. */
	default String layoutHint() {
		return "";
	}

	/** The item payload made of {@code item}; empty for a wrong shape. */
	Optional<Map<String, Object>> payload(JsonNode item);

	/** How many values {@link #payload} leaves out of an accepted {@code item} to keep a limit of the type. */
	default int valuesCut(JsonNode item) {
		return 0;
	}
}
