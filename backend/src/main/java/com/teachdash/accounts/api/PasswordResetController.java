package com.teachdash.accounts.api;

import java.util.concurrent.RejectedExecutionException;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.teachdash.accounts.api.dto.PasswordResetRequest;
import com.teachdash.accounts.domain.MailDelivery;
import com.teachdash.accounts.domain.MailDeliveryProperties;
import com.teachdash.accounts.domain.PasswordResetEmailLimiter;
import com.teachdash.accounts.domain.PasswordResetExecutor;
import com.teachdash.accounts.domain.PasswordResetService;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/password-resets")
class PasswordResetController {

	private static final Logger log = LoggerFactory.getLogger(PasswordResetController.class);

	private final PasswordResetEmailLimiter emailLimiter;
	private final PasswordResetService resets;
	private final PasswordResetExecutor executor;
	private final MailDeliveryProperties delivery;

	PasswordResetController(
			PasswordResetEmailLimiter emailLimiter,
			PasswordResetService resets,
			PasswordResetExecutor executor,
			MailDeliveryProperties delivery) {
		this.emailLimiter = emailLimiter;
		this.resets = resets;
		this.executor = executor;
		this.delivery = delivery;
	}

	@PostMapping
	ResponseEntity<Void> requestReset(@Valid @RequestBody PasswordResetRequest request) {
		boolean counted = emailLimiter.acquire(request.email());
		if (counted && delivery.delivery() == MailDelivery.SMTP) {
			submitMailed(request.email());
		}
		return ResponseEntity.accepted().build();
	}

	private void submitMailed(String email) {
		try {
			executor.execute(() -> runMailed(email));
		}
		catch (RejectedExecutionException e) {
			log.warn("Password reset task dropped: REJECTED");
		}
	}

	private void runMailed(String email) {
		try {
			resets.requestMailed(email);
		}
		catch (RuntimeException e) {
			log.warn("Password reset task failed: {}", e.getClass().getSimpleName());
		}
	}
}
