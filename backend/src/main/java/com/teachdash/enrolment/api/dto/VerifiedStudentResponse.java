package com.teachdash.enrolment.api.dto;

import java.util.UUID;

public record VerifiedStudentResponse(
		UUID id,
		String teacherName) {
}
