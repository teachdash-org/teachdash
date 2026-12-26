package com.teachdash.imports.domain.render;

import java.time.Duration;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import com.teachdash.jobs.domain.JobProperties;

@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(ImportRenderProperties.class)
class ImportRenderConfig {

	@Bean
	ChildProcessPdfRenderer childProcessPdfRenderer(ImportRenderProperties properties, JobProperties jobs) {
		// a render that outlasts the lease of its job would be taken over while it still works
		Duration pageTimeout = properties.render().pageTimeout();
		Duration lease = jobs.leaseOf(ImportRenderHandler.TYPE);
		if (pageTimeout.compareTo(lease) >= 0) {
			throw new IllegalStateException("teachdash.import.render.page-timeout must be shorter than the lease of "
					+ ImportRenderHandler.TYPE + " (" + lease + "), got " + pageTimeout);
		}
		return new ChildProcessPdfRenderer(System.getProperty("java.class.path"));
	}
}
