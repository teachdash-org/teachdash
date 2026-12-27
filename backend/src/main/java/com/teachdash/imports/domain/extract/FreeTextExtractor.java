package com.teachdash.imports.domain.extract;

import java.util.Map;
import java.util.Optional;

import org.springframework.stereotype.Component;

import tools.jackson.databind.JsonNode;

/** A free-text item: a task the student answers in own writing, copied as Markdown. */
@Component
class FreeTextExtractor implements ItemExtractor {

	@Override
	public String type() {
		return "free-text";
	}

	@Override
	public boolean hasAnswers() {
		return false;
	}

	@Override
	public String answerSchema() {
		return "{\"prompt\": \"<the task as Markdown>\"}";
	}

	@Override
	public String layoutHint() {
		return "a task or questions the student answers in own writing, with no blanks to fill and nothing to choose";
	}

	@Override
	public String promptText() {
		return promptText("");
	}

	@Override
	public String promptText(String places) {
		return OpenTaskPrompts.of(
				"This type is a task the student answers in own writing: open questions, writing, rewriting or giving "
						+ "an opinion. Copy into \"prompt\", as Markdown, everything printed for the task: the task line, "
						+ "its questions and points, notes, tables, a box of words or phrases, an example answer or "
						+ "model text and a reading passage. Only what is named below is left out.",
				"Answer \"other_type\" when the task only asks to speak. A task that asks both to speak and to write "
						+ "is of this type.",
				places);
	}

	@Override
	public Optional<Map<String, Object>> payload(JsonNode item) {
		return ExerciseAnswers.string(item.path("prompt")).map(prompt -> Map.of("prompt", prompt));
	}
}
