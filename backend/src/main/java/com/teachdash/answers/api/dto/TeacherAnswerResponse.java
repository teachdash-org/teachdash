package com.teachdash.answers.api.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import com.teachdash.answers.domain.AnswerReadService.TeacherAnswer;
import com.teachdash.answers.domain.AnswerUnit;
import com.teachdash.answers.domain.PreviousReview;

import tools.jackson.databind.JsonNode;

public record TeacherAnswerResponse(
		UUID itemId,
		String result,
		JsonNode answer,
		Instant submittedAt,
		boolean itemChanged,
		boolean teacherOnly,
		List<List<String>> acceptedAnswers,
		List<String> marks,
		Instant checkedAt,
		String comment,
		Instant commentedAt,
		PreviousReview previous,
		Item item,
		int attempts,
		Integer maxAttempts,
		boolean complete,
		List<AnswerUnit> units) {

	public static TeacherAnswerResponse from(TeacherAnswer a) {
		return new TeacherAnswerResponse(
				a.itemId(),
				a.result(),
				a.answer(),
				a.submittedAt(),
				a.itemChanged(),
				a.teacherOnly(),
				a.acceptedAnswers(),
				a.marks(),
				a.checkedAt(),
				a.comment(),
				a.commentedAt(),
				a.previous(),
				new Item(a.item().type(), a.item().title(), a.item().payload()),
				a.attempts(),
				a.maxAttempts(),
				a.complete(),
				a.units());
	}

	/** The item as it was when the answer was submitted. */
	public record Item(
			String type,
			String title,
			JsonNode payload) {
	}
}
