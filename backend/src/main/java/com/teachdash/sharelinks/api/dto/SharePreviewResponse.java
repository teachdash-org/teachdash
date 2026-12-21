package com.teachdash.sharelinks.api.dto;

import java.util.List;
import java.util.UUID;

import com.teachdash.studentcontent.api.dto.StudentLessonResponse;

public sealed interface SharePreviewResponse {

	record Course(
			String kind,
			String title,
			String instructionLanguage,
			String targetLanguage,
			String teacherName,
			List<LessonSummary> lessons) implements SharePreviewResponse {
	}

	record Lesson(
			String kind,
			String teacherName,
			String instructionLanguage,
			String targetLanguage,
			StudentLessonResponse lesson) implements SharePreviewResponse {
	}

	record LessonSummary(
			UUID id,
			String title,
			int position) {
	}
}
