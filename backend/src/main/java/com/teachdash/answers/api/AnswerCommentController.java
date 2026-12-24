package com.teachdash.answers.api;

import java.security.Principal;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.teachdash.answers.domain.AnswerCommentService;
import com.teachdash.common.RequestBodyText;

import jakarta.servlet.http.HttpServletRequest;

@RestController
class AnswerCommentController {

	private static final String PATH = "/api/teacher/courses/{courseId}/students/{studentId}/lessons/{lessonId}/items/{itemId}/answer/comment";

	private final AnswerCommentService comments;

	AnswerCommentController(AnswerCommentService comments) {
		this.comments = comments;
	}

	@PutMapping(PATH)
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void set(
			@PathVariable UUID courseId,
			@PathVariable UUID studentId,
			@PathVariable UUID lessonId,
			@PathVariable UUID itemId,
			HttpServletRequest request,
			Principal principal) {
		comments.set(UUID.fromString(principal.getName()), courseId, studentId, lessonId, itemId,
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
		comments.clear(UUID.fromString(principal.getName()), courseId, studentId, lessonId, itemId);
	}
}
