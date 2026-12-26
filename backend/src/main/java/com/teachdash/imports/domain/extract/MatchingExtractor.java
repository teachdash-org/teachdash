package com.teachdash.imports.domain.extract;

import java.util.Map;
import java.util.Optional;

import org.springframework.stereotype.Component;

import tools.jackson.databind.JsonNode;

/** A matching item: pairs of a left and a right entry. */
@Component
class MatchingExtractor implements ItemExtractor {

	@Override
	public String type() {
		return "matching";
	}

	@Override
	public boolean hasAnswers() {
		return true;
	}

	@Override
	public String answerSchema() {
		return "{\"pairs\": [{\"left\": \"<entry>\", \"right\": \"<its partner>\"}]}";
	}

	@Override
	public String layoutHint() {
		return "two lists or columns whose entries are to be paired";
	}

	@Override
	public String promptText() {
		return String.join(" ", ExerciseAnswers.EXERCISE_RULES, ChoiceTestExtractor.LIST_RULES,
				"Answer \"other_type\" when the pairs are not one to one: an entry has no partner or is used twice.",
				"An exercise has 2 to 25 pairs.");
	}

	@Override
	public Optional<Map<String, Object>> payload(JsonNode item) {
		return ExerciseAnswers.entries(item.path("pairs"), MatchingExtractor::pair)
				.map(pairs -> Map.of("pairs", pairs));
	}

	private static Optional<Map<String, Object>> pair(JsonNode pair) {
		Optional<String> left = ExerciseAnswers.string(pair.path("left"));
		Optional<String> right = ExerciseAnswers.string(pair.path("right"));
		return left.isPresent() && right.isPresent()
				? Optional.of(Map.of("left", left.get(), "right", right.get()))
				: Optional.empty();
	}
}
