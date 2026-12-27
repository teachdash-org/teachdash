package com.teachdash.answers.api;

import java.security.Principal;
import java.util.List;
import java.util.UUID;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RestController;

import com.teachdash.answers.domain.UnfinishedAnswerService;
import com.teachdash.answers.domain.UnfinishedAnswerService.UnfinishedEntry;
import com.teachdash.common.RequestBodyText;

import jakarta.servlet.http.HttpServletRequest;

@RestController
class UnfinishedAnswerController {

	private static final String ITEM = "/api/student/courses/{courseId}/lessons/{lessonId}/items/{itemId}/answer/unfinished";

	private final UnfinishedAnswerService unfinished;

	UnfinishedAnswerController(UnfinishedAnswerService unfinished) {
		this.unfinished = unfinished;
	}

	/** The body is read as for a submit. */
	@PutMapping(ITEM)
	ResponseEntity<Void> save(
			@PathVariable UUID courseId,
			@PathVariable UUID lessonId,
			@PathVariable UUID itemId,
			HttpServletRequest request,
			Principal principal) {
		unfinished.save(UUID.fromString(principal.getName()), courseId, lessonId, itemId,
				RequestBodyText.read(request));
		return ResponseEntity.noContent().build();
	}

	@DeleteMapping(ITEM)
	ResponseEntity<Void> delete(
			@PathVariable UUID courseId,
			@PathVariable UUID lessonId,
			@PathVariable UUID itemId,
			Principal principal) {
		unfinished.delete(UUID.fromString(principal.getName()), courseId, lessonId, itemId);
		return ResponseEntity.noContent().build();
	}

	@GetMapping("/api/student/courses/{courseId}/lessons/{lessonId}/answers/unfinished")
	List<UnfinishedEntry> studentRead(
			@PathVariable UUID courseId,
			@PathVariable UUID lessonId,
			Principal principal) {
		return unfinished.readForStudent(UUID.fromString(principal.getName()), courseId, lessonId);
	}

	@GetMapping("/api/teacher/courses/{courseId}/students/{studentId}/lessons/{lessonId}/answers/unfinished")
	List<UnfinishedEntry> teacherRead(
			@PathVariable UUID courseId,
			@PathVariable UUID studentId,
			@PathVariable UUID lessonId,
			Principal principal) {
		return unfinished.readForTeacher(UUID.fromString(principal.getName()), courseId, studentId, lessonId);
	}
}
