package com.teachdash.vocabulary.api;

import java.security.Principal;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.teachdash.common.ApiException;
import com.teachdash.common.FieldErrorCodes;
import com.teachdash.common.FieldErrorDetail;
import com.teachdash.vocabulary.api.dto.PracticeAnswerRequest;
import com.teachdash.vocabulary.api.dto.PracticeBatchResponse;
import com.teachdash.vocabulary.api.dto.PracticeResultResponse;
import com.teachdash.vocabulary.domain.VocabularyPracticeService;

import jakarta.validation.Valid;

@RestController
class StudentVocabularyPracticeController {

	private static final Pattern LANGUAGE = Pattern.compile("[a-z]{2}");

	private final VocabularyPracticeService practice;

	StudentVocabularyPracticeController(VocabularyPracticeService practice) {
		this.practice = practice;
	}

	/** The parameters are read as strings and checked here, so that one answer names every error. */
	@GetMapping("/api/student/vocabulary/practice")
	ResponseEntity<PracticeBatchResponse> batch(
			@RequestParam(required = false) String mode,
			@RequestParam(defaultValue = "10") String size,
			@RequestParam(required = false) String sourceLanguage,
			@RequestParam(required = false) String translationLanguage,
			Principal principal) {
		List<FieldErrorDetail> errors = new ArrayList<>();
		if (isAbsent(mode)) {
			errors.add(new FieldErrorDetail("mode", FieldErrorCodes.REQUIRED));
		}
		else if (!mode.equals("CHOOSE") && !mode.equals("TYPE")) {
			errors.add(new FieldErrorDetail("mode", FieldErrorCodes.INVALID_FORMAT));
		}
		int tasks = 0;
		try {
			tasks = Integer.parseInt(size);
			if (tasks < 1 || tasks > 20) {
				errors.add(new FieldErrorDetail("size", FieldErrorCodes.INVALID_FORMAT));
			}
		}
		catch (NumberFormatException e) {
			errors.add(new FieldErrorDetail("size", FieldErrorCodes.INVALID_TYPE));
		}
		boolean named = !isAbsent(sourceLanguage) || !isAbsent(translationLanguage);
		if (named) {
			checkLanguage("sourceLanguage", sourceLanguage, errors);
			checkLanguage("translationLanguage", translationLanguage, errors);
		}
		if (!errors.isEmpty()) {
			throw ApiException.fields(errors);
		}
		UUID studentId = UUID.fromString(principal.getName());
		return ResponseEntity.ok()
				.cacheControl(CacheControl.noStore())
				.body(PracticeBatchResponse.from(mode, practice.batch(studentId, "CHOOSE".equals(mode), tasks,
						named ? sourceLanguage : null, named ? translationLanguage : null)));
	}

	/** The id is the first parameter, so a malformed one is 404 before the body is read. */
	@PostMapping("/api/student/vocabulary/{id}/practice")
	ResponseEntity<PracticeResultResponse> answer(
			@PathVariable UUID id,
			@Valid @RequestBody PracticeAnswerRequest request,
			Principal principal) {
		UUID studentId = UUID.fromString(principal.getName());
		UUID requestId = request.requestId() == null ? null : UUID.fromString(request.requestId());
		return ResponseEntity.ok()
				.cacheControl(CacheControl.noStore())
				.body(PracticeResultResponse.from(practice.answer(studentId, id, "CHOOSE".equals(request.mode()),
						request.answer(), requestId)));
	}

	private static boolean isAbsent(String value) {
		return value == null || value.isBlank();
	}

	private static void checkLanguage(String field, String value, List<FieldErrorDetail> errors) {
		if (value == null || !LANGUAGE.matcher(value).matches()) {
			errors.add(new FieldErrorDetail(field, FieldErrorCodes.INVALID_FORMAT));
		}
	}
}
