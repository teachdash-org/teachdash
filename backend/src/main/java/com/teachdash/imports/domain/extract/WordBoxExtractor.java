package com.teachdash.imports.domain.extract;

import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import org.springframework.stereotype.Component;

import tools.jackson.databind.JsonNode;

/** A gap-fill-word-box item: each gap takes one word of the box, and some words may fill none. */
@Component
class WordBoxExtractor implements ItemExtractor {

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
		return String.join(" ", ExerciseAnswers.KEEP_ANSWERS_OUT, GapFillExtractor.GAP_RULES,
				"Leave the word box out of the text. \"extraWords\" are the words of the box that fill no gap, [] "
						+ "when there are none. Answer \"other_type\" when the words of the box must change their "
						+ "form.");
	}

	@Override
	public Optional<Map<String, Object>> payload(JsonNode item) {
		var segments = GapPieces.segments(item.path("pieces"), Set.of("answer"), WordBoxExtractor::gap);
		var extraWords = ExerciseAnswers.entries(item.path("extraWords"), ExerciseAnswers::string);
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

	private static Optional<Map<String, Object>> gap(JsonNode piece) {
		return ExerciseAnswers.string(piece.path("answer"))
				.map(answer -> new HashMap<>(Map.of("answer", answer)));
	}
}
