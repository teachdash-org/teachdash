package com.teachdash.groups.api.dto;

import java.time.Instant;
import java.util.UUID;

import com.teachdash.groups.domain.GroupCourse;

public record GroupCourseResponse(
		UUID courseId,
		String title,
		Instant assignedAt) {

	public static GroupCourseResponse from(GroupCourse course) {
		return new GroupCourseResponse(course.courseId(), course.title(), course.assignedAt());
	}
}
