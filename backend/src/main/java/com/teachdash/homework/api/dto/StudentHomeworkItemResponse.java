package com.teachdash.homework.api.dto;

import java.util.UUID;

import com.teachdash.answers.api.dto.StudentAnswerResponse;
import com.teachdash.answers.domain.UnfinishedAnswerService.UnfinishedEntry;

public record StudentHomeworkItemResponse(
		UUID id,
		String type,
		String title,
		Object content,
		String hint,
		Integer maxAttempts,
		UUID lessonId,
		String lessonTitle,
		boolean available,
		String state,
		boolean locked,
		StudentAnswerResponse answer,
		UnfinishedEntry unfinished) {
}
