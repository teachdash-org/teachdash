package com.teachdash.enrolment.api.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

/** {@code verifyLink} is present only in {@code response} mail mode. */
public record JoinedVisitorResponse(
		String mailedTo,
		@JsonInclude(JsonInclude.Include.NON_NULL) String verifyLink) {

	@Override
	public String toString() {
		return "JoinedVisitorResponse[]";
	}
}
