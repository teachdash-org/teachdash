package com.teachdash.vocabulary.api.dto;

import com.teachdash.common.validation.NotBlankText;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record PracticeAnswerRequest(
		@NotBlank @Pattern(regexp = "CHOOSE|TYPE") String mode,
		@NotBlankText @Size(max = 500) String answer,
		@Pattern(regexp = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}") String requestId) {

	@Override
	public String toString() {
		return "PracticeAnswerRequest[]";
	}
}
