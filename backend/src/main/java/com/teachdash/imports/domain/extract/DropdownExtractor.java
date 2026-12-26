package com.teachdash.imports.domain.extract;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import org.springframework.stereotype.Component;

import tools.jackson.databind.JsonNode;

/** A dropdown item: each gap has its options and the position of the correct one. */
@Component
class DropdownExtractor implements ItemExtractor {

	@Override
	public String type() {
		return "dropdown";
	}

	@Override
	public boolean hasAnswers() {
		return true;
	}

	@Override
	public String answerSchema() {
		return "{\"pieces\": [{\"text\": \"<text>\"} | {\"options\": [\"<option>\"], "
				+ "\"correct\": \"<one of the options>\"}]}";
	}

	@Override
	public String layoutHint() {
		return "sentences where each gap offers its own choices to pick from, often in brackets or split by slashes";
	}

	@Override
	public String promptText() {
		return String.join(" ", ExerciseAnswers.EXERCISE_RULES, GapFillExtractor.GAP_RULES,
				"\"correct\" is one of the gap's \"options\", copied exactly. A choice printed in the line, such as "
						+ "go/goes or (go / goes), is not a hint: make it a gap with those options and remove it "
						+ "from the text.",
				"Give 2 to 5 options per gap.");
	}

	@Override
	public Optional<Map<String, Object>> payload(JsonNode item) {
		return GapPieces.segments(item.path("pieces"), Set.of("options", "correct"), DropdownExtractor::gap)
				.map(segments -> Map.of("segments", segments));
	}

	private static Optional<Map<String, Object>> gap(JsonNode piece) {
		Optional<List<String>> options = ExerciseAnswers.entries(piece.path("options"), ExerciseAnswers::string);
		Optional<String> correct = ExerciseAnswers.string(piece.path("correct"));
		if (options.isEmpty() || correct.isEmpty()) {
			return Optional.empty();
		}
		// the first equal option; repeated options are refused by the item validator
		int index = options.get().indexOf(correct.get());
		return index < 0
				? Optional.empty()
				: Optional.of(new HashMap<>(Map.of("options", options.get(), "correct", index)));
	}
}
