package com.teachdash.imports.domain.extract;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.stereotype.Component;

import tools.jackson.databind.JsonNode;

/**
 * A test item: questions with their options. A question without a correct option is refused here, because saved as it is
 * every choice of a student would be marked wrong.
 */
@Component
class ChoiceTestExtractor implements ItemExtractor {

	/** The rules of every list type. */
	static final String LIST_RULES = "Leave out item numbers, option letters and a reading passage. Keep the order of "
			+ "the page.";

	@Override
	public String type() {
		return "test";
	}

	@Override
	public boolean hasAnswers() {
		return true;
	}

	@Override
	public String answerSchema() {
		return "{\"questions\": [{\"text\": \"<question>\", "
				+ "\"options\": [{\"text\": \"<option>\", \"correct\": true | false}]}]}";
	}

	@Override
	public String layoutHint() {
		return "questions, each with its own numbered or lettered options to mark";
	}

	@Override
	public String promptText() {
		return String.join(" ", ExerciseAnswers.EXERCISE_RULES, LIST_RULES,
				"Mark every correct option with \"correct\": true. One exception to the rule above: when the "
						+ "questions are just options under one shared instruction, the \"text\" of each question is "
						+ "that instruction line.",
				"An exercise has 1 to 25 questions, each with 2 to 10 options.");
	}

	@Override
	public Optional<Map<String, Object>> payload(JsonNode item) {
		return ExerciseAnswers.entries(item.path("questions"), ChoiceTestExtractor::question)
				.map(questions -> Map.of("questions", questions));
	}

	private static Optional<Map<String, Object>> question(JsonNode question) {
		Optional<String> text = ExerciseAnswers.string(question.path("text"));
		Optional<List<Map<String, Object>>> options = ExerciseAnswers.entries(question.path("options"),
				ChoiceTestExtractor::option);
		if (text.isEmpty() || options.isEmpty()) {
			return Optional.empty();
		}
		long correct = options.get().stream().filter(option -> Boolean.TRUE.equals(option.get("correct"))).count();
		if (correct == 0) {
			return Optional.empty();
		}
		Map<String, Object> mapped = new HashMap<>(Map.of("text", text.get(), "options", options.get()));
		if (correct > 1) {
			mapped.put("multiple", true);
		}
		return Optional.of(mapped);
	}

	private static Optional<Map<String, Object>> option(JsonNode option) {
		Optional<String> text = ExerciseAnswers.string(option.path("text"));
		JsonNode correct = option.path("correct");
		return text.isPresent() && correct.isBoolean()
				? Optional.of(Map.of("text", text.get(), "correct", correct.asBoolean()))
				: Optional.empty();
	}
}
