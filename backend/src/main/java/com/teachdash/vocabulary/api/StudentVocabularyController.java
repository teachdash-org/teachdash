package com.teachdash.vocabulary.api;

import java.security.Principal;
import java.util.UUID;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.teachdash.common.search.PagedResponse;
import com.teachdash.common.validation.CanonicalUuidValidator;
import com.teachdash.vocabulary.api.dto.CreateVocabularyRequest;
import com.teachdash.vocabulary.api.dto.ImportVocabularyRequest;
import com.teachdash.vocabulary.api.dto.UpdateVocabularyRequest;
import com.teachdash.vocabulary.api.dto.VocabularyEntryResponse;
import com.teachdash.vocabulary.api.dto.VocabularyImportResponse;
import com.teachdash.vocabulary.api.dto.VocabularyListItemResponse;
import com.teachdash.vocabulary.domain.KindFilter;
import com.teachdash.vocabulary.domain.ListedVocabularyEntry;
import com.teachdash.vocabulary.domain.VocabularyEntry;
import com.teachdash.vocabulary.domain.VocabularyImportService;
import com.teachdash.vocabulary.domain.VocabularyService;
import com.teachdash.vocabulary.domain.VocabularyService.EntryChange;
import com.teachdash.vocabulary.domain.VocabularyService.NewEntry;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

@RestController
class StudentVocabularyController {

	private final VocabularyService vocabulary;

	private final VocabularyImportService imports;

	StudentVocabularyController(VocabularyService vocabulary, VocabularyImportService imports) {
		this.vocabulary = vocabulary;
		this.imports = imports;
	}

	@PostMapping("/api/student/vocabulary")
	ResponseEntity<VocabularyEntryResponse> create(
			@Valid @RequestBody CreateVocabularyRequest request,
			Principal principal) {
		UUID studentId = UUID.fromString(principal.getName());
		VocabularyEntry entry = vocabulary.create(studentId, new NewEntry(
				uuid(request.courseId()),
				uuid(request.lessonId()),
				uuid(request.itemId()),
				request.text(),
				request.translation(),
				request.context()));
		return ResponseEntity.status(HttpStatus.CREATED)
				.cacheControl(CacheControl.noStore())
				.body(VocabularyEntryResponse.from(entry));
	}

	@PostMapping("/api/student/vocabulary/import")
	ResponseEntity<VocabularyImportResponse> importEntries(
			@Valid @RequestBody ImportVocabularyRequest request,
			Principal principal) {
		UUID studentId = UUID.fromString(principal.getName());
		VocabularyImportService.Result result = imports.importByStudent(studentId, uuid(request.courseId()),
				request.text());
		return ResponseEntity.ok()
				.cacheControl(CacheControl.noStore())
				.body(VocabularyImportResponse.from(result));
	}

	@GetMapping("/api/student/vocabulary")
	ResponseEntity<PagedResponse<VocabularyListItemResponse>> list(
			@RequestParam(defaultValue = "0") @Min(0) int page,
			@RequestParam(defaultValue = "20") @Min(1) @Max(100) int size,
			@RequestParam(required = false) @Size(max = 200) String q,
			@RequestParam(required = false) UUID courseId,
			@RequestParam(required = false) UUID lessonId,
			@RequestParam(required = false) String kind,
			Principal principal) {
		UUID studentId = UUID.fromString(principal.getName());
		PagedResponse<ListedVocabularyEntry> result = vocabulary.list(studentId, q, courseId, lessonId,
				KindFilter.parse(kind), page, size);
		return ResponseEntity.ok()
				.cacheControl(CacheControl.noStore())
				.body(new PagedResponse<>(
						result.items().stream().map(VocabularyListItemResponse::from).toList(),
						result.total()));
	}

	@PatchMapping("/api/student/vocabulary/{id}")
	ResponseEntity<VocabularyEntryResponse> edit(
			@PathVariable UUID id,
			@RequestBody UpdateVocabularyRequest request,
			Principal principal) {
		UUID studentId = UUID.fromString(principal.getName());
		VocabularyEntry entry = vocabulary.edit(
				studentId,
				id,
				new EntryChange(request.text(), request.translation(), request.context()));
		return ResponseEntity.ok()
				.cacheControl(CacheControl.noStore())
				.body(VocabularyEntryResponse.from(entry));
	}

	@DeleteMapping("/api/student/vocabulary/{id}")
	ResponseEntity<Void> delete(@PathVariable UUID id, Principal principal) {
		UUID studentId = UUID.fromString(principal.getName());
		vocabulary.delete(studentId, id);
		return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
	}

	private static UUID uuid(String value) {
		if (value == null || value.isBlank()) {
			return null;
		}
		return CanonicalUuidValidator.parse(value).orElseThrow();
	}
}
