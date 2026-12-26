package com.teachdash.imports.domain.extract;

import java.util.Map;
import java.util.Optional;

import org.springframework.stereotype.Component;

import tools.jackson.databind.JsonNode;

/** A theory item: the region transcribed as Markdown. */
@Component
class TheoryExtractor implements ItemExtractor {

	@Override
	public String type() {
		return "theory";
	}

	@Override
	public boolean hasAnswers() {
		return false;
	}

	@Override
	public String answerSchema() {
		return "{\"text\": \"<Markdown>\"}";
	}

	@Override
	public String layoutHint() {
		return "explanations, rules, tables or examples to read, with nothing to fill in or choose";
	}

	@Override
	public String promptText() {
		return "Transcribe the region as Markdown. Keep headings, lists and formulas; "
				+ "write formulas between $...$.";
	}

	@Override
	public Optional<Map<String, Object>> payload(JsonNode item) {
		JsonNode text = item.path("text");
		return text.isString() ? Optional.of(Map.of("text", text.asString())) : Optional.empty();
	}
}
