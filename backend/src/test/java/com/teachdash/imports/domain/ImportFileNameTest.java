package com.teachdash.imports.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** content-import R33-S17: what no upload over HTTP can carry. */
class ImportFileNameTest {

	@Test
	@DisplayName("[content-import/R33-S17] A lone surrogate is removed")
	void aLoneSurrogateIsRemoved() {
		// given a file name with a high surrogate that has no low one
		String name = "a\uD800b.png";

		// when it is cleaned as at an upload
		String cleaned = ImportFileName.clean(name);

		// then the name is ab.png
		assertEquals("ab.png", cleaned);
	}
}
