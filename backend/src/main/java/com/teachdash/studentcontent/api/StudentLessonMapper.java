package com.teachdash.studentcontent.api;

import com.teachdash.studentcontent.api.dto.StudentItemResponse;
import com.teachdash.studentcontent.api.dto.StudentLessonResponse;
import com.teachdash.studentcontent.api.dto.StudentPartResponse;
import com.teachdash.studentcontent.domain.StudentLessonService.StudentLesson;

/** The student lesson response, shared by the student endpoint and the share preview. */
public final class StudentLessonMapper {

	private StudentLessonMapper() {
	}

	public static StudentLessonResponse toResponse(StudentLesson lesson) {
		return new StudentLessonResponse(
				lesson.id(),
				lesson.title(),
				lesson.parts().stream()
						.map(part -> new StudentPartResponse(
								part.id(),
								part.title(),
								part.items().stream()
										.map(item -> new StudentItemResponse(
												item.id(),
												item.type(),
												item.title(),
												item.content(),
												item.hint(),
												item.maxAttempts()))
										.toList()))
						.toList());
	}
}
