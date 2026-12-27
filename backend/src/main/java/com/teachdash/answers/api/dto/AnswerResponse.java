package com.teachdash.answers.api.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import com.teachdash.answers.domain.AnswerUnit;

public record AnswerResponse(
		UUID itemId,
		String result,
		Instant submittedAt,
		boolean complete,
		List<AnswerUnit> units) {
}
