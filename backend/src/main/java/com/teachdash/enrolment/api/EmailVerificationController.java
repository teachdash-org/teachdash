package com.teachdash.enrolment.api;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import com.teachdash.accounts.api.SessionStarter;
import com.teachdash.enrolment.api.dto.EmailVerificationRequest;
import com.teachdash.enrolment.api.dto.VerifiedStudentResponse;
import com.teachdash.enrolment.domain.PendingRegistrationService;
import com.teachdash.enrolment.domain.VerifiedStudent;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;

@RestController
class EmailVerificationController {

	private final PendingRegistrationService service;
	private final SessionStarter sessionStarter;

	EmailVerificationController(PendingRegistrationService service, SessionStarter sessionStarter) {
		this.service = service;
		this.sessionStarter = sessionStarter;
	}

	/** The session starts only after the verification has committed. */
	@PostMapping("/api/email-verifications")
	ResponseEntity<VerifiedStudentResponse> verify(
			@Valid @RequestBody EmailVerificationRequest request,
			HttpServletRequest httpRequest,
			HttpServletResponse httpResponse) {
		VerifiedStudent verified = service.verify(request.token());
		sessionStarter.start(verified.user(), httpRequest, httpResponse);
		return ResponseEntity.status(HttpStatus.CREATED)
				.body(new VerifiedStudentResponse(verified.user().getId(), verified.teacherName()));
	}
}
