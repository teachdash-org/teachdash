package com.teachdash.imports.domain.extract;

import java.util.HashMap;
import java.util.List;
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
			+ "blank is a gap with that answer. An exercise has at most 25 gaps.";

	private static final int MAX_ANSWERS = 5;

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
		return String.join(" ", ExerciseAnswers.EXERCISE_RULES, GAP_RULES,
				"Give at most 5 accepted answers per gap, each at most 100 characters.",
				"Keep a printed word box as text.");
	}

	@Override
	public Optional<Map<String, Object>> payload(JsonNode item) {
		return GapPieces.segments(item.path("pieces"), Set.of("answers"), GapFillExtractor::gap)
				.map(segments -> Map.of("segments", segments));
	}

	@Override
	public int valuesCut(JsonNode item) {
		return item.path("pieces")
				.valueStream()
				.flatMap(piece -> joinedAnswers(piece).stream())
				.mapToInt(answers -> (int) answers.stream().skip(MAX_ANSWERS).count())
				.sum();
	}

	private static Optional<Map<String, Object>> gap(JsonNode piece) {
		return joinedAnswers(piece).map(
				answers -> new HashMap<>(Map.of("answers", answers.stream().limit(MAX_ANSWERS).toList())));
	}

	/** The answers of a gap piece with plain apostrophes and without repeats; empty for a wrong shape. */
	private static Optional<List<String>> joinedAnswers(JsonNode piece) {
		return ExerciseAnswers.entries(piece.path("answers"), ExerciseAnswers::string)
				.map(answers -> answers.stream().map(GapFillExtractor::plainApostrophe).distinct().toList());
	}

	private static String plainApostrophe(String answer) {
		return answer.replace('\u2019', '\'').replace('\u2018', '\'').replace('\u02BC', '\'');
	}
}
