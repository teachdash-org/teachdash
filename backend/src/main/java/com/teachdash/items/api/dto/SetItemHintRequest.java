package com.teachdash.items.api.dto;

import com.teachdash.common.validation.NotBlankText;

import jakarta.validation.constraints.Size;

public record SetItemHintRequest(
		@NotBlankText @Size(max = 500) String text) {

	@Override
	public String toString() {
		return "SetItemHintRequest[]";
	}
}
