package com.teachdash.imports.support;

import java.util.UUID;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.simple.JdbcClient;

import com.teachdash.imports.domain.ImportFile;
import com.teachdash.imports.domain.ImportPage;
import com.teachdash.imports.persistence.ImportFileRepository;

/** Swaps the ImportFileRepository for one whose insert throws, to leave bytes without a row. */
@TestConfiguration(proxyBeanMethods = false)
public class FailingImportInsertRepositoryConfig {

	@Bean
	@Primary
	ImportFileRepository failingInsertImportRepository(JdbcClient jdbc) {
		return new ImportFileRepository(jdbc) {

			@Override
			public void insert(ImportFile file, ImportPage page) {
				throw new IllegalStateException("Simulated insert failure");
			}

			@Override
			public void insertProcessing(ImportFile file, UUID renderJobId) {
				throw new IllegalStateException("Simulated insert failure");
			}
		};
	}
}
