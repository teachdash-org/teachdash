package com.teachdash.imports.domain.extract;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;

import tools.jackson.databind.JsonNode;

/**
 * Turns the {@code pieces} of a gap exercise into the segments of its payload. A piece is a text or a gap, never both.
 * Neighbouring texts are joined and empty ones dropped, because the item types accept neither.
 */
final class GapPieces {

	/** The keys that say what a piece is; every other key is ignored. */
	private static final List<String> PIECE_KEYS = List.of("text", "answers", "answer", "options", "correct");

	private GapPieces() {
	}

	/**
	 * The segments, or empty for a wrong shape.
	 *
	 * @param gapKeys the piece keys of a gap of the type
	 * @param gap the segment of a gap piece, without its {@code type}; empty for a wrong shape
	 */
	static Optional<List<Map<String, Object>>> segments(JsonNode pieces, Set<String> gapKeys,
			Function<JsonNode, Optional<Map<String, Object>>> gap) {
		if (!pieces.isArray()) {
			return Optional.empty();
		}
		List<Map<String, Object>> segments = new ArrayList<>();
		// a builder, so that very many neighbouring texts are not copied again and again
		StringBuilder text = new StringBuilder();
		for (JsonNode piece : pieces) {
			if (!piece.isObject()) {
				return Optional.empty();
			}
			boolean isText = piece.has("text");
			Set<String> allowed = isText ? Set.of("text") : gapKeys;
			if (PIECE_KEYS.stream().anyMatch(key -> piece.has(key) && !allowed.contains(key))) {
				return Optional.empty();
			}
			if (isText) {
				Optional<String> value = ExerciseAnswers.string(piece.path("text"));
				if (value.isEmpty()) {
					return Optional.empty();
				}
				text.append(value.get());
				continue;
			}
			Optional<Map<String, Object>> segment = gap.apply(piece);
			if (segment.isEmpty()) {
				return Optional.empty();
			}
			addText(segments, text);
			segment.get().put("type", "gap");
			segments.add(segment.get());
		}
		addText(segments, text);
		return Optional.of(segments);
	}

	private static void addText(List<Map<String, Object>> segments, StringBuilder text) {
		if (!text.isEmpty()) {
			segments.add(Map.of("type", "text", "text", text.toString()));
			text.setLength(0);
		}
	}
}
