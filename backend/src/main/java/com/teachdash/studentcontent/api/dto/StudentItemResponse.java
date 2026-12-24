package com.teachdash.studentcontent.api.dto;

import java.util.UUID;

public record StudentItemResponse(
		UUID id,
		String type,
		String title,
		Object content,
		String hint,
		Integer maxAttempts) {
}
