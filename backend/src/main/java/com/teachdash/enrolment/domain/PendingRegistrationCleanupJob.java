package com.teachdash.enrolment.domain;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "teachdash.pending-registration.cleanup.enabled", havingValue = "true", matchIfMissing = true)
class PendingRegistrationCleanupJob {

	private final PendingRegistrationService service;

	PendingRegistrationCleanupJob(PendingRegistrationService service) {
		this.service = service;
	}

	@Scheduled(cron = "${teachdash.pending-registration.cleanup.cron:0 30 3 * * *}", zone = "UTC")
	void run() {
		service.purgeExpired();
	}
}
