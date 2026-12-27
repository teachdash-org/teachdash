package com.teachdash.answers.api;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

/** STUB (preview-check, answers R30): pass 2 rewrites it. */
@RestController
class AnswerCheckController {

	/** STUB: returns 501 until the check is built. */
	@PostMapping("/api/teacher/courses/{courseId}/lessons/{lessonId}/items/{itemId}/check")
	ResponseEntity<Void> check() {
		return ResponseEntity.status(HttpStatus.NOT_IMPLEMENTED).build();
	}
}
