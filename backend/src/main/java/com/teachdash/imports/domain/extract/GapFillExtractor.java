package com.teachdash.imports.domain.extract;

import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import org.springframework.stereotype.Component;

import tools.jackson.databind.JsonNode;

/** A gap-fill item: each gap has its accepted answers. */
@Component
class GapFillExtractor implements ItemExtractor {

	/** The rules of every gap type. */
	static final String GAP_RULES = "Make one gap for every blank mark, such as ____ or ..., and leave no "
			+ "underscores or dots of the blank in the text. Keep a hint printed in brackets in the text. Keep "
			+ "sentence numbers and line breaks. Give each answer in the form that fits the sentence. A filled-in "
			+ "blank is a gap with that answer.";

	@Override
	public String type() {
		return "gap-fill";
	}

	@Override
	public boolean hasAnswers() {
		return true;
	}

	@Override
	public String answerSchema() {
		return "{\"pieces\": [{\"text\": \"<text>\"} | {\"answers\": [\"<accepted answer>\"]}]}";
	}

	@Override
	public String layoutHint() {
		return "sentences with blanks to write into, with no box of words to take them from";
	}

	@Override
	public String promptText() {
		return String.join(" ", ExerciseAnswers.KEEP_ANSWERS_OUT, GAP_RULES, "Keep a printed word box as text.");
	}

	@Override
	public Optional<Map<String, Object>> payload(JsonNode item) {
		return GapPieces.segments(item.path("pieces"), Set.of("answers"), GapFillExtractor::gap)
				.map(segments -> Map.of("segments", segments));
	}

	private static Optional<Map<String, Object>> gap(JsonNode piece) {
		return ExerciseAnswers.entries(piece.path("answers"), ExerciseAnswers::string)
				.map(answers -> new HashMap<>(Map.of("answers", answers)));
	}
}
