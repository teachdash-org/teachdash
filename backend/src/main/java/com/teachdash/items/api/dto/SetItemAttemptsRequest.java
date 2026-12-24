package com.teachdash.items.api.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record SetItemAttemptsRequest(
		@NotNull @Min(1) @Max(10) Integer maxAttempts) {
}
