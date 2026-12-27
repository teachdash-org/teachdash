package com.teachdash.translation.domain;

import java.util.List;
import java.util.Map;
import java.util.Objects;

import tools.jackson.databind.JsonNode;

/**
 * The texts of a student view that the page shows as Markdown, by item type and top-level key. A new Markdown field
 * must be added here; until then a word that its formatting splits is refused.
 */
final class MarkdownFields {

	private static final Map<String, List<String>> KEYS = Map.of(
			"theory", List.of("text"),
			"audio", List.of("script"),
			"free-text", List.of("prompt"),
			"photo-answer", List.of("prompt"),
			"voice-recording", List.of("prompt", "text"));

	private MarkdownFields() {
	}

	/** An optional field that is absent or null gives nothing. */
	static List<String> of(String type, JsonNode studentView) {
		return KEYS.getOrDefault(type, List.of())
				.stream()
				.map(studentView::get)
				.filter(Objects::nonNull)
				.filter(JsonNode::isString)
				.map(JsonNode::stringValue)
				.toList();
	}
}
