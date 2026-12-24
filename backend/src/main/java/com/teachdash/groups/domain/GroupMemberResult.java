package com.teachdash.groups.domain;

import java.util.UUID;

/** One member's work on a lesson; the counts are 0 when the lesson is not open to the member. */
public record GroupMemberResult(
		UUID studentId,
		String name,
		boolean open,
		int correct,
		int wrong,
		int unchecked) {

	public int answered() {
		return correct + wrong + unchecked;
	}
}
