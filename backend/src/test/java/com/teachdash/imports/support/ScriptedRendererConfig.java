package com.teachdash.imports.support;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

/**
 * Makes the job handler use a {@link ScriptedPdfRenderer}. The child process renderer stays a bean of its own type,
 * for scripts that delegate to it.
 */
@TestConfiguration(proxyBeanMethods = false)
public class ScriptedRendererConfig {

	@Bean
	@Primary
	ScriptedPdfRenderer scriptedPdfRenderer() {
		return new ScriptedPdfRenderer();
	}
}
