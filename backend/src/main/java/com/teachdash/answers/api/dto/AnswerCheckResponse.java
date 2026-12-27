package com.teachdash.answers.api.dto;

import java.util.List;

public record AnswerCheckResponse(
		String result,
		List<String> marks,
		List<List<String>> acceptedAnswers,
		List<CheckedUnit> units) {

	public record CheckedUnit(
			String key,
			String mark,
			Integer attemptsMax,
			List<String> acceptedAnswers) {
	}
}
