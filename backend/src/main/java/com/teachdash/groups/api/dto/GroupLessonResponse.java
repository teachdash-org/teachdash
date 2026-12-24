package com.teachdash.groups.api.dto;

import java.util.UUID;

import com.teachdash.groups.domain.GroupLesson;

public record GroupLessonResponse(
		UUID id,
		String title,
		int position,
		boolean open) {

	public static GroupLessonResponse from(GroupLesson lesson) {
		return new GroupLessonResponse(lesson.id(), lesson.title(), lesson.position(), lesson.open());
	}
}
