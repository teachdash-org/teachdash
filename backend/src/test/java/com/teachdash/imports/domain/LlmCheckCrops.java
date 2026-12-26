package com.teachdash.imports.domain;

import static org.mockito.Mockito.mock;

import com.teachdash.media.domain.MediaService;

/** The real crop service over a mocked import service, for {@code llmCheck}. */
public final class LlmCheckCrops {

	private LlmCheckCrops() {
	}

	public static ImportCropService create(ImportService imports, int maxSide, int jpegQuality) {
		return new ImportCropService(imports, new PageCropper(maxSide, jpegQuality), mock(MediaService.class));
	}
}
