package com.teachdash.imports.domain.render;

import java.util.concurrent.TimeUnit;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "teachdash.import.render.repair.enabled", havingValue = "true", matchIfMissing = true)
class ImportRepairJob {

	private final ImportRepairService service;

	ImportRepairJob(ImportRepairService service) {
		this.service = service;
	}

	@Scheduled(fixedDelay = 1, timeUnit = TimeUnit.MINUTES)
	void run() {
		service.run();
	}
}
