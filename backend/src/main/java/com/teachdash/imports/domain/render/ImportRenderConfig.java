package com.teachdash.imports.domain.render;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(ImportRenderProperties.class)
class ImportRenderConfig {

	@Bean
	ChildProcessPdfRenderer childProcessPdfRenderer() {
		return new ChildProcessPdfRenderer(System.getProperty("java.class.path"));
	}
}
