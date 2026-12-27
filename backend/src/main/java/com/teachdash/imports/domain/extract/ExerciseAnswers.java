package com.teachdash.imports.domain.extract;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.function.Function;

import tools.jackson.databind.JsonNode;

/** What the extractors of exercises share: the shape checks of an answer and a sentence of the prompt. */
final class ExerciseAnswers {

	/** The draft must not give the answers away. */
	private static final String KEEP_ANSWERS_OUT = "Never write the exercise number, the instruction line, a printed answer "
			+ "key or a mark that shows the answer (a tick, bold print, a filled-in blank) into any text, option, "
			+ "statement or pair.";

	/** An answer that is only heard must not be guessed. */
	private static final String REFUSE_RECORDINGS = "Answer \"other_type\" when the answers depend on a recording "
			+ "and the page does not print the solution of every part; a solved example is not such a solution.";

	/** A too large exercise must not come back shortened. */
	private static final String NEVER_SHORTEN = "Only accepted answers and extra words may be left out for a limit. "
			+ "Never leave out or shorten a sentence, gap, option, question, statement or pair to fit a limit: when "
			+ "the exercise has more, answer \"other_type\".";

	/** Part of the prompt of every exercise with answers. */
	static final String EXERCISE_RULES = String.join(" ", KEEP_ANSWERS_OUT, REFUSE_RECORDINGS, NEVER_SHORTEN);

	private ExerciseAnswers() {
	}

	/** The value of a string node, unchanged. */
	static Optional<String> string(JsonNode node) {
		return node.isString() ? Optional.of(node.asString()) : Optional.empty();
	}

	/** The mapped entries of an array in order; empty when it is no array or when any entry is refused. */
	static <T> Optional<List<T>> entries(JsonNode array, Function<JsonNode, Optional<T>> entry) {
		if (!array.isArray()) {
			return Optional.empty();
		}
		List<T> entries = new ArrayList<>();
		for (JsonNode node : array) {
			Optional<T> mapped = entry.apply(node);
			if (mapped.isEmpty()) {
				return Optional.empty();
			}
			entries.add(mapped.get());
		}
		return Optional.of(entries);
	}
}
