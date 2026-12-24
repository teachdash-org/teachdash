package com.teachdash.groups.api.dto;

import java.util.UUID;

public record GroupMemberResultResponse(
		UUID studentId,
		String name,
		boolean open,
		int answered,
		int correct,
		int wrong,
		int unchecked) {
}
