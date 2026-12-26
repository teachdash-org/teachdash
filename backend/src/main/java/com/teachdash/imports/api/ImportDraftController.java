package com.teachdash.imports.api;

import java.security.Principal;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.teachdash.imports.api.dto.DraftResponse;
import com.teachdash.imports.api.dto.StartDraftRequest;
import com.teachdash.imports.api.dto.StartDraftResponse;
import com.teachdash.imports.domain.draft.DraftList;
import com.teachdash.imports.domain.draft.ImportDraftService;

import jakarta.validation.Valid;

@RestController
class ImportDraftController {

	private final ImportDraftService drafts;

	ImportDraftController(ImportDraftService drafts) {
		this.drafts = drafts;
	}

	/** The body comes first: it is checked before the path, so a body error says nothing about an import. */
	@PostMapping("/api/teacher/imports/{importId}/draft")
	@ResponseStatus(HttpStatus.ACCEPTED)
	StartDraftResponse start(
			@Valid @RequestBody StartDraftRequest request,
			@PathVariable UUID importId,
			Principal principal) {
		return new StartDraftResponse(drafts.start(
				UUID.fromString(principal.getName()),
				importId,
				UUID.fromString(request.courseId()),
				UUID.fromString(request.lessonId()),
				request.pages()));
	}

	@GetMapping("/api/teacher/imports/{importId}/drafts")
	DraftList list(@PathVariable UUID importId, Principal principal) {
		return drafts.list(UUID.fromString(principal.getName()), importId);
	}

	@GetMapping("/api/teacher/imports/{importId}/drafts/{draftId}")
	DraftResponse read(@PathVariable UUID importId, @PathVariable UUID draftId, Principal principal) {
		return DraftResponse.from(drafts.read(UUID.fromString(principal.getName()), importId, draftId));
	}

	@DeleteMapping("/api/teacher/imports/{importId}/drafts/{draftId}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void cancel(@PathVariable UUID importId, @PathVariable UUID draftId, Principal principal) {
		drafts.cancel(UUID.fromString(principal.getName()), importId, draftId);
	}
}
