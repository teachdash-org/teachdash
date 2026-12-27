package com.teachdash.answers.api.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import com.teachdash.answers.domain.AnswerReadService.StudentAnswer;
import com.teachdash.answers.domain.AnswerUnit;
import com.teachdash.answers.domain.PreviousReview;

import tools.jackson.databind.JsonNode;

public record StudentAnswerResponse(
		UUID itemId,
		String result,
		JsonNode answer,
		Instant submittedAt,
		boolean itemChanged,
		List<List<String>> acceptedAnswers,
		List<String> marks,
		Instant checkedAt,
		String comment,
		Instant commentedAt,
		PreviousReview previous,
		boolean locked,
		int attempts,
		Integer maxAttempts,
		boolean complete,
		List<AnswerUnit> units) {

	public static StudentAnswerResponse from(StudentAnswer a) {
		return new StudentAnswerResponse(
				a.itemId(),
				a.result(),
				a.answer(),
				a.submittedAt(),
				a.itemChanged(),
				a.acceptedAnswers(),
				a.marks(),
				a.checkedAt(),
				a.comment(),
				a.commentedAt(),
				a.previous(),
				a.locked(),
				a.attempts(),
				a.maxAttempts(),
				a.complete(),
				a.units());
	}
}
