package com.teachdash.imports.api;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

// STUB (import-page-draft, pass 1): pass 2 rewrites it.
@RestController
class ImportDraftController {

	// STUB
	@PostMapping("/api/teacher/imports/{importId}/draft")
	@ResponseStatus(HttpStatus.NOT_IMPLEMENTED)
	void start() {
	}

	// STUB
	@GetMapping("/api/teacher/imports/{importId}/drafts")
	@ResponseStatus(HttpStatus.NOT_IMPLEMENTED)
	void list() {
	}

	// STUB
	@GetMapping("/api/teacher/imports/{importId}/drafts/{draftId}")
	@ResponseStatus(HttpStatus.NOT_IMPLEMENTED)
	void read() {
	}

	// STUB
	@DeleteMapping("/api/teacher/imports/{importId}/drafts/{draftId}")
	@ResponseStatus(HttpStatus.NOT_IMPLEMENTED)
	void cancel() {
	}
}
