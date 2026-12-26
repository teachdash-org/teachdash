package com.teachdash.imports.api.dto;

import java.util.List;

import com.teachdash.common.validation.CanonicalUuid;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** The pages of an import to draft into a lesson. */
public record StartDraftRequest(
		@NotBlank @CanonicalUuid String courseId,
		@NotBlank @CanonicalUuid String lessonId,
		@NotNull @Size(min = 1, max = 40) List<@NotNull @Min(1) Integer> pages) {
}
