package com.teachdash.items.domain.labelpictures;

import java.util.List;

import com.teachdash.common.validation.CanonicalUuid;
import com.teachdash.common.validation.NotBlankIfPresent;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record LabelPicture(
		@NotBlank @CanonicalUuid String mediaId,
		@NotBlank @Size(max = LabelPicturesPayload.MAX_LABEL_LENGTH) String label,
		@NotBlankIfPresent @Size(max = LabelPicturesPayload.MAX_ALT_LENGTH) String alt,
		@NotBlankIfPresent @Size(max = LabelPicturesPayload.MAX_CAPTION_LENGTH) String caption,
		@Size(max = LabelPicturesPayload.MAX_OTHER_ANSWERS) List<@NotBlank @Size(max = LabelPicturesPayload.MAX_LABEL_LENGTH) String> otherAnswers) {

	public LabelPicture(String mediaId, String label, String alt) {
		this(mediaId, label, alt, null, null);
	}
}
