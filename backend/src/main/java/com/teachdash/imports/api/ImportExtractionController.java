package com.teachdash.imports.api;

import java.security.Principal;
import java.util.UUID;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import com.teachdash.imports.api.dto.ExtractRequest;
import com.teachdash.imports.api.dto.ExtractResponse;
import com.teachdash.imports.api.dto.ExtractorsResponse;
import com.teachdash.imports.domain.extract.ExtractionAnswer;
import com.teachdash.imports.domain.extract.ImportExtractionService;

import jakarta.validation.Valid;

@RestController
class ImportExtractionController {

	private final ImportExtractionService extraction;

	ImportExtractionController(ImportExtractionService extraction) {
		this.extraction = extraction;
	}

	/** The body comes first: it is checked before the path, so a body error says nothing about an import. */
	@PostMapping("/api/teacher/imports/{importId}/pages/{n}/extract")
	ResponseEntity<ExtractResponse> extract(
			@Valid @RequestBody ExtractRequest request,
			@PathVariable UUID importId,
			@PathVariable int n,
			Principal principal) {
		ExtractionAnswer draft = extraction.extract(
				UUID.fromString(principal.getName()),
				importId,
				n,
				UUID.fromString(request.courseId()),
				request.rect().toCropRect(),
				request.type());
		return ResponseEntity.ok()
				.cacheControl(CacheControl.noStore())
				// STUB: the title of the draft is not passed yet (content-import R23)
				.body(new ExtractResponse(request.type(), draft.payload(), draft.answerSource(), null));
	}

	@GetMapping("/api/teacher/imports/extractors")
	ExtractorsResponse extractors() {
		return new ExtractorsResponse(extraction.types());
	}
}
