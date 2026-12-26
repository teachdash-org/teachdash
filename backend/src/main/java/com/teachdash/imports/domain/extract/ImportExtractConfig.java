package com.teachdash.imports.domain.extract;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;

import com.teachdash.languages.domain.Language;
import com.teachdash.languages.domain.LanguageCatalog;

/** Stops the start on a bad setting, so that it does not surface at the first request. */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(ImportExtractProperties.class)
public class ImportExtractConfig {

	ImportExtractConfig(ImportExtractProperties properties, LanguageCatalog catalog) {
		require(properties.extractMaxConcurrent() >= 1,
				"teachdash.import.extract-max-concurrent must be at least 1");
		require(properties.extractMaxOutputTokens() >= 1,
				"teachdash.import.extract-max-output-tokens must be at least 1");
		require(properties.maxBlocks() >= 1 && properties.maxBlocks() <= 50,
				"teachdash.import.max-blocks must be between 1 and 50");
		require(properties.maxCallsPerPage() >= 1 && properties.maxCallsPerPage() <= 51,
				"teachdash.import.max-calls-per-page must be between 1 and 51");
		require(properties.layoutMaxOutputTokens() >= 500 && properties.layoutMaxOutputTokens() <= 16000,
				"teachdash.import.layout-max-output-tokens must be between 500 and 16000");
		for (Language language : catalog.all()) {
			if (!language.content()) {
				continue;
			}
			ImportExtractProperties.Language configured = properties.languages().get(language.code());
			require(configured != null && configured.name() != null && !configured.name().isBlank(),
					"teachdash.import.languages." + language.code() + ".name must be set");
		}
	}

	private static void require(boolean valid, String message) {
		if (!valid) {
			throw new IllegalStateException(message);
		}
	}
}
