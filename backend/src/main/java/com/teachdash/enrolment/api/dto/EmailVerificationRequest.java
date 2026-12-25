package com.teachdash.enrolment.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record EmailVerificationRequest(
		@NotBlank @Size(max = 64) String token) {

	@Override
	public String toString() {
		return "EmailVerificationRequest[]";
	}
}
