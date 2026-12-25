package com.teachdash.imports.support;

import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.TestPropertySource;

import com.teachdash.imports.support.BlockingImportStorageConfig.BlockingImportStorage;

/**
 * The one extra context of the crop tests: the production media limits, and an import storage whose page streams
 * can be held.
 */
@TestPropertySource(properties = "teachdash.media.image-max-bytes=10485760")
@Import(BlockingImportStorageConfig.class)
public abstract class ImportCropLargeApiTest extends ImportCropApiTest {

	@Autowired
	protected BlockingImportStorage storage;

	@BeforeEach
	void resetStorage() {
		storage.reset();
	}
}
