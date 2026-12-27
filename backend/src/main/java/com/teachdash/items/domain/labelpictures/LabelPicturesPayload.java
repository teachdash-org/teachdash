package com.teachdash.items.domain.labelpictures;

import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record LabelPicturesPayload(
		@NotNull @Pattern(regexp = MODE_PATTERN) String mode,
		@NotEmpty @Size(min = MIN_PICTURES, max = MAX_PICTURES) List<@NotNull @Valid LabelPicture> pictures,
		@Size(max = MAX_EXTRA_LABELS) List<@NotBlank @Size(max = MAX_LABEL_LENGTH) String> extraLabels) {

	public static final String MODE_PICK = "pick";

	public static final String MODE_DRAG = "drag";

	public static final String MODE_TYPE = "type";

	public static final String MODE_PATTERN = MODE_PICK + "|" + MODE_DRAG + "|" + MODE_TYPE;

	public static final int MIN_PICTURES = 2;

	public static final int MAX_PICTURES = 12;

	public static final int MAX_EXTRA_LABELS = 5;

	public static final int MAX_LABEL_LENGTH = 100;

	public static final int MAX_ALT_LENGTH = 300;

	public static final int MAX_CAPTION_LENGTH = 300;

	public static final int MAX_OTHER_ANSWERS = 4;
}
