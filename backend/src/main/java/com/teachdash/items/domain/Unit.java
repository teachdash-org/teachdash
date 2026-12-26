package com.teachdash.items.domain;

import java.util.List;

import tools.jackson.databind.JsonNode;

/** One checkable part of an answer: a gap, question, statement, left item, sort word, sentence or picture. */
public record Unit(
		String key,
		// null when the unit is empty
		JsonNode value,
		AnswerResult mark,
		List<String> accepted,
		// the number of options of a choice, 0 where the number of options does not limit the attempts
		int options) {
}
