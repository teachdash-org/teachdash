package com.teachdash.homework.domain;

import java.util.UUID;

import com.teachdash.answers.domain.AnswerReadService.TeacherAnswer;
import com.teachdash.answers.domain.UnfinishedAnswerService.UnfinishedEntry;

public record HomeworkItemView(
		UUID itemId,
		UUID lessonId,
		String lessonTitle,
		String type,
		String title,
		String state,
		TeacherAnswer answer,
		UnfinishedEntry unfinished) {

	public HomeworkItemView withAnswers(TeacherAnswer withAnswer, UnfinishedEntry withUnfinished) {
		return new HomeworkItemView(itemId, lessonId, lessonTitle, type, title, state, withAnswer, withUnfinished);
	}
}
