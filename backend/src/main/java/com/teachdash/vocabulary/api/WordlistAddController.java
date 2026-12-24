package com.teachdash.vocabulary.api;

import java.security.Principal;
import java.util.UUID;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

import com.teachdash.common.RequestBodyText;
import com.teachdash.vocabulary.api.dto.VocabularyEntryResponse;
import com.teachdash.vocabulary.api.dto.WordlistAddResponse;
import com.teachdash.vocabulary.domain.WordlistAddService;
import com.teachdash.vocabulary.domain.WordlistAddService.Result;

import jakarta.servlet.http.HttpServletRequest;

@RestController
class WordlistAddController {

	private final WordlistAddService service;

	WordlistAddController(WordlistAddService service) {
		this.service = service;
	}

	/** The body is read as text and refused or parsed by the service after the access checks, so a broken or over-limit body to a hidden item is 404. */
	@PostMapping("/api/student/courses/{courseId}/lessons/{lessonId}/items/{itemId}/vocabulary")
	ResponseEntity<WordlistAddResponse> add(
			@PathVariable UUID courseId,
			@PathVariable UUID lessonId,
			@PathVariable UUID itemId,
			HttpServletRequest request,
			Principal principal) {
		UUID studentId = UUID.fromString(principal.getName());
		Result result = service.add(studentId, courseId, lessonId, itemId, RequestBodyText.read(request));
		return ResponseEntity.ok()
				.cacheControl(CacheControl.noStore())
				.body(new WordlistAddResponse(
						result.added().stream().map(VocabularyEntryResponse::from).toList(),
						result.skipped().stream()
								.map(s -> new WordlistAddResponse.Skipped(s, "DUPLICATE"))
								.toList()));
	}
}
