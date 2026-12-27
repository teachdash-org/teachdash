package com.teachdash.homework.api.dto;

import java.util.UUID;

import com.teachdash.answers.api.dto.TeacherAnswerResponse;
import com.teachdash.answers.domain.UnfinishedAnswerService.UnfinishedEntry;

public record HomeworkItemResponse(
		UUID itemId,
		UUID lessonId,
		String lessonTitle,
		String type,
		String title,
		String state,
		TeacherAnswerResponse answer,
		UnfinishedEntry unfinished) {
}
