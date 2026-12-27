package com.teachdash.answers.api;

import java.security.Principal;
import java.util.UUID;

import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RestController;

import com.teachdash.answers.api.dto.AnswerResponse;
import com.teachdash.answers.domain.AnswerService;
import com.teachdash.common.RequestBodyText;

import jakarta.servlet.http.HttpServletRequest;

@RestController
class AnswerController {

	private final AnswerService answers;

	AnswerController(AnswerService answers) {
		this.answers = answers;
	}

	/** The body is read as text whatever its content type, at most 64 KiB; the service refuses or parses it after the lookup. */
	@PutMapping("/api/student/courses/{courseId}/lessons/{lessonId}/items/{itemId}/answer")
	AnswerResponse submit(
			@PathVariable UUID courseId,
			@PathVariable UUID lessonId,
			@PathVariable UUID itemId,
			HttpServletRequest request,
			Principal principal) {
		UUID studentId = UUID.fromString(principal.getName());
		AnswerService.Submitted submitted = answers.submit(studentId, courseId, lessonId, itemId,
				RequestBodyText.read(request));
		return new AnswerResponse(submitted.itemId(), submitted.result(), submitted.submittedAt(), submitted.complete(),
				submitted.units());
	}
}
