package com.teachdash.imports.domain.extract;

import java.util.Map;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/** The limits of extraction and the English name of each content language for the prompt. */
@ConfigurationProperties(prefix = "teachdash.import")
public record ImportExtractProperties(
		@DefaultValue("10") Integer extractMaxConcurrent,
		@DefaultValue("4000") Integer extractMaxOutputTokens,
		@DefaultValue Map<String, Language> languages,
		// STUB (import-page-analyse): pass 2 adds the start checks
		@DefaultValue("30") Integer maxBlocks,
		@DefaultValue("31") Integer maxCallsPerPage,
		@DefaultValue("4000") Integer layoutMaxOutputTokens) {

	public record Language(
			String name) {
	}
}
