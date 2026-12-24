package com.teachdash.homework.domain;

import java.util.UUID;

import com.teachdash.answers.domain.AnswerReadService.StudentAnswer;

public record StudentHomeworkItem(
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
		StudentAnswer answer) {
}
