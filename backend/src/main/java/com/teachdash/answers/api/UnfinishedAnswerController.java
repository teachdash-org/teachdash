package com.teachdash.answers.api;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class UnfinishedAnswerController {

	private static final String ITEM = "/api/student/courses/{courseId}/lessons/{lessonId}/items/{itemId}/answer/unfinished";

	@PutMapping(ITEM)
	ResponseEntity<Void> save() {
		return notImplemented(); // STUB
	}

	@DeleteMapping(ITEM)
	ResponseEntity<Void> delete() {
		return notImplemented(); // STUB
	}

	@GetMapping("/api/student/courses/{courseId}/lessons/{lessonId}/answers/unfinished")
	ResponseEntity<Void> studentRead() {
		return notImplemented(); // STUB
	}

	@GetMapping("/api/teacher/courses/{courseId}/students/{studentId}/lessons/{lessonId}/answers/unfinished")
	ResponseEntity<Void> teacherRead() {
		return notImplemented(); // STUB
	}

	private static ResponseEntity<Void> notImplemented() {
		return ResponseEntity.status(HttpStatus.NOT_IMPLEMENTED).build(); // STUB
	}
}
