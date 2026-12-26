package com.teachdash.imports.domain.extract;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.stereotype.Component;

import tools.jackson.databind.JsonNode;

/** A gap-fill-word-box item: each gap takes one word of the box, and some words may fill none. */
@Component
class WordBoxExtractor implements ItemExtractor {

	private static final int MAX_EXTRA_WORDS = 10;

	@Override
	public String type() {
		return "gap-fill-word-box";
	}

	@Override
	public boolean hasAnswers() {
		return true;
	}

	@Override
	public String answerSchema() {
		return "{\"pieces\": [{\"text\": \"<text>\"} | {\"answer\": \"<word>\"}], "
				+ "\"extraWords\": [\"<word that fills no gap>\"]}";
	}

	@Override
	public String layoutHint() {
		return "sentences with blanks and one box or list of words from which all the blanks are filled";
	}

	@Override
	public String promptText() {
		return String.join(" ", ExerciseAnswers.EXERCISE_RULES, GapFillExtractor.GAP_RULES,
				"Leave the word box out of the text. \"extraWords\" are the words of the box that fill no gap, [] "
						+ "when there are none. Answer \"other_type\" when the words of the box must change their "
						+ "form.",
				"Give at most 10 extra words; of more than 10, give the first 10 in the printed order.");
	}

	@Override
	public Optional<Map<String, Object>> payload(JsonNode item) {
		var segments = GapPieces.segments(item.path("pieces"), Set.of("answer"), WordBoxExtractor::gap);
		var extraWords = joinedExtraWords(item)
				.map(words -> words.stream().limit(MAX_EXTRA_WORDS).toList());
		if (segments.isEmpty() || extraWords.isEmpty()) {
			return Optional.empty();
		}
		Map<String, Object> payload = new HashMap<>();
		payload.put("segments", segments.get());
		if (!extraWords.get().isEmpty()) {
			payload.put("extraWords", extraWords.get());
		}
		return Optional.of(payload);
	}

	@Override
	public int valuesCut(JsonNode item) {
		return joinedExtraWords(item).map(words -> (int) words.stream().skip(MAX_EXTRA_WORDS).count()).orElse(0);
	}

	/** The extra words without repeats and without the answers of the gaps; empty for a wrong shape. */
	private static Optional<List<String>> joinedExtraWords(JsonNode item) {
		Set<String> answers = item.path("pieces")
				.valueStream()
				.flatMap(piece -> ExerciseAnswers.string(piece.path("answer")).stream())
				.collect(Collectors.toSet());
		return ExerciseAnswers.entries(item.path("extraWords"), ExerciseAnswers::string)
				.map(words -> words.stream().filter(word -> !answers.contains(word)).distinct().toList());
	}

	private static Optional<Map<String, Object>> gap(JsonNode piece) {
		return ExerciseAnswers.string(piece.path("answer"))
				.map(answer -> new HashMap<>(Map.of("answer", answer)));
	}
}
