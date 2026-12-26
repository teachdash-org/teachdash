package com.teachdash.imports.domain.extract;

import tools.jackson.core.StreamReadConstraints;
import tools.jackson.core.json.JsonFactory;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.MissingNode;

/** Reads the JSON of a model's answer, which is untrusted text, within fixed bounds. */
final class AnswerJson {

	/** Far above any answer that could pass the item validator. */
	private static final int MAX_ANSWER_LENGTH = 1_000_000;

	/** Also bounds the recursion of whoever walks the tree. */
	private static final int MAX_DEPTH = 50;

	private static final int MAX_NUMBER_LENGTH = 1000;

	private static final String FENCE = "```";

	private static final JsonMapper MAPPER = JsonMapper
			.builder(JsonFactory.builder()
					.streamReadConstraints(StreamReadConstraints.builder()
							.maxNestingDepth(MAX_DEPTH)
							.maxNumberLength(MAX_NUMBER_LENGTH)
							.maxStringLength(MAX_ANSWER_LENGTH)
							.build())
					.build())
			.enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
			// the last value would win and text would be lost silently
			.enable(DeserializationFeature.FAIL_ON_READING_DUP_TREE_KEY)
			.build();

	private AnswerJson() {
	}

	/**
	 * The tree of the answer, a missing node when there is none or it is too long. Throws on anything that is not one JSON
	 * value within the bounds; the exception may quote the answer, so the caller must not pass it on or log it.
	 */
	static JsonNode read(String answer) {
		if (answer == null || answer.length() > MAX_ANSWER_LENGTH) {
			return MissingNode.getInstance();
		}
		return MAPPER.readTree(unfenced(answer.strip()));
	}

	/** One outer code fence is removed: its first line and the closing backticks. */
	private static String unfenced(String text) {
		if (text.length() < 2 * FENCE.length() || !text.startsWith(FENCE) || !text.endsWith(FENCE)) {
			return text;
		}
		int firstLineEnd = text.indexOf('\n');
		return firstLineEnd < 0 ? "" : text.substring(firstLineEnd + 1, text.length() - FENCE.length());
	}
}
