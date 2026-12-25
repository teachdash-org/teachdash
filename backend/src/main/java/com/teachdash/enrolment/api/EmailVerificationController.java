package com.teachdash.enrolment.api;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

/** STUB: accounts R21, not implemented yet. */
@RestController
class EmailVerificationController {

	@PostMapping("/api/email-verifications")
	ResponseEntity<Void> verify() {
		return ResponseEntity.status(HttpStatus.NOT_IMPLEMENTED).build(); // STUB
	}
}
