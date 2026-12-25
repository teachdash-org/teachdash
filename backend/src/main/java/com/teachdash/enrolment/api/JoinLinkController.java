package com.teachdash.enrolment.api;

import java.util.HashSet;
import java.util.Set;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import com.teachdash.common.ApiException;
import com.teachdash.enrolment.api.dto.JoinLinkJoinRequest;
import com.teachdash.enrolment.api.dto.JoinLinkTokenRequest;
import com.teachdash.enrolment.api.dto.JoinPreviewResponse;
import com.teachdash.enrolment.api.dto.JoinVisitor;
import com.teachdash.enrolment.api.dto.JoinedStudentResponse;
import com.teachdash.enrolment.api.dto.JoinedVisitorResponse;
import com.teachdash.enrolment.domain.JoinLinkService;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;

/** Check order: role 403, validation 400, link 410, email 409, then in smtp mode 422 and 429. */
@RestController
class JoinLinkController {

	private final JoinLinkService service;
	private final Validator validator;

	JoinLinkController(JoinLinkService service, Validator validator) {
		this.service = service;
		this.validator = validator;
	}

	@PostMapping("/api/join-links/preview")
	JoinPreviewResponse preview(@RequestBody JoinLinkTokenRequest request, Authentication authentication) {
		rejectTeacherAndAdmin(authentication);
		validate(request);
		return new JoinPreviewResponse(service.previewTeacherName(request.token()));
	}

	@PostMapping("/api/join-links/join")
	ResponseEntity<Object> join(
			@RequestBody JoinLinkJoinRequest request,
			Authentication authentication) {
		rejectTeacherAndAdmin(authentication);
		if (hasRole(authentication, "ROLE_STUDENT")) {
			validate(request);
			UUID studentId = UUID.fromString(authentication.getName());
			return ResponseEntity.ok(new JoinedStudentResponse(service.joinAsStudent(request.token(), studentId)));
		}
		JoinVisitor visitor = JoinVisitor.of(request);
		validate(request, visitor);
		String verifyLink = service.joinAsVisitor(
				request.token(),
				visitor.name(),
				visitor.email(),
				visitor.timeZone(),
				visitor.nativeLanguage(),
				visitor.password())
				.orElse(null);
		return ResponseEntity.accepted().body(new JoinedVisitorResponse(visitor.email(), verifyLink));
	}

	private void validate(Object... requests) {
		Set<ConstraintViolation<?>> violations = new HashSet<>();
		for (Object request : requests) {
			violations.addAll(validator.validate(request));
		}
		if (!violations.isEmpty()) {
			throw ApiException.validation(violations);
		}
	}

	private static void rejectTeacherAndAdmin(Authentication authentication) {
		if (hasRole(authentication, "ROLE_TEACHER") || hasRole(authentication, "ROLE_ADMIN")) {
			throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN");
		}
	}

	private static boolean hasRole(Authentication authentication, String role) {
		return authentication != null
				&& !(authentication instanceof AnonymousAuthenticationToken)
				&& authentication.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals(role));
	}
}
