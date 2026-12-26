package com.teachdash.imports.domain.extract;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import org.springframework.stereotype.Component;

import tools.jackson.databind.JsonNode;

/** A true-false item: statements, with a third answer when the page offers or uses it. */
@Component
class TrueFalseExtractor implements ItemExtractor {

	private static final String NOT_STATED = "not-stated";

	private static final Set<String> ANSWERS = Set.of("true", "false", NOT_STATED);

	@Override
	public String type() {
		return "true-false";
	}

	@Override
	public boolean hasAnswers() {
		return true;
	}

	@Override
	public String answerSchema() {
		return "{\"allowNotStated\": true | false, \"statements\": [{\"text\": \"<statement>\", "
				+ "\"answer\": \"true\" | \"false\" | \"not-stated\"}]}";
	}

	@Override
	public String layoutHint() {
		return "statements to mark as true or false, sometimes also as not stated";
	}

	@Override
	public String promptText() {
		return String.join(" ", ExerciseAnswers.EXERCISE_RULES, ChoiceTestExtractor.LIST_RULES,
				"\"answer\" is \"true\", \"false\" or \"not-stated\", in these English words whatever the language of "
						+ "the page. Set \"allowNotStated\" to true when the page offers a third choice such as not "
						+ "stated.",
				"An exercise has 1 to 25 statements.");
	}

	@Override
	public Optional<Map<String, Object>> payload(JsonNode item) {
		JsonNode allowNotStated = item.path("allowNotStated");
		Optional<List<Map<String, Object>>> statements = ExerciseAnswers.entries(item.path("statements"),
				TrueFalseExtractor::statement);
		if (!allowNotStated.isBoolean() || statements.isEmpty()) {
			return Optional.empty();
		}
		Map<String, Object> payload = new HashMap<>();
		payload.put("statements", statements.get());
		if (allowNotStated.asBoolean()
				|| statements.get().stream().anyMatch(statement -> NOT_STATED.equals(statement.get("answer")))) {
			payload.put("allowNotStated", true);
		}
		return Optional.of(payload);
	}

	private static Optional<Map<String, Object>> statement(JsonNode statement) {
		Optional<String> text = ExerciseAnswers.string(statement.path("text"));
		Optional<String> answer = ExerciseAnswers.string(statement.path("answer")).filter(ANSWERS::contains);
		return text.isPresent() && answer.isPresent()
				? Optional.of(Map.of("text", text.get(), "answer", answer.get()))
				: Optional.empty();
	}
}
