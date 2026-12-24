package com.teachdash.answers.api;

import java.security.Principal;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.teachdash.answers.domain.AnswerVerdictService;
import com.teachdash.common.RequestBodyText;

import jakarta.servlet.http.HttpServletRequest;

@RestController
class AnswerVerdictController {

	private static final String PATH = "/api/teacher/courses/{courseId}/students/{studentId}/lessons/{lessonId}/items/{itemId}/answer/verdict";

	private final AnswerVerdictService verdicts;

	AnswerVerdictController(AnswerVerdictService verdicts) {
		this.verdicts = verdicts;
	}

	/** The body is read as text whatever its content type, at most 64 KiB; the service refuses or parses it after the lookup. */
	@PutMapping(PATH)
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void set(
			@PathVariable UUID courseId,
			@PathVariable UUID studentId,
			@PathVariable UUID lessonId,
			@PathVariable UUID itemId,
			HttpServletRequest request,
			Principal principal) {
		verdicts.set(UUID.fromString(principal.getName()), courseId, studentId, lessonId, itemId,
				RequestBodyText.read(request));
	}

	@DeleteMapping(PATH)
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void clear(
			@PathVariable UUID courseId,
			@PathVariable UUID studentId,
			@PathVariable UUID lessonId,
			@PathVariable UUID itemId,
			Principal principal) {
		verdicts.clear(UUID.fromString(principal.getName()), courseId, studentId, lessonId, itemId);
	}
}
