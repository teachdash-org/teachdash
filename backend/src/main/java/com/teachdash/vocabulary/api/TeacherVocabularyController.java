package com.teachdash.vocabulary.api;

import java.security.Principal;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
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

import com.teachdash.common.ApiException;
import com.teachdash.common.FieldErrorCodes;
import com.teachdash.common.FieldErrorDetail;
import com.teachdash.common.search.PagedResponse;
import com.teachdash.common.validation.CanonicalUuidValidator;
import com.teachdash.enrolment.domain.EnrolmentQueryService;
import com.teachdash.enrolment.domain.UserSummary;
import com.teachdash.vocabulary.api.dto.ImportVocabularyRequest;
import com.teachdash.vocabulary.api.dto.TeacherCreateVocabularyRequest;
import com.teachdash.vocabulary.api.dto.TeacherVocabularyCoursesResponse;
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

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import tools.jackson.core.JacksonException;
import tools.jackson.core.exc.InputCoercionException;
import tools.jackson.databind.DatabindException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The student is resolved first and the body is checked by hand after it, so another teacher's student id never
 * gets a field error.
 */
@RestController
class TeacherVocabularyController {

	private static final String BASE = "/api/teacher/students/{studentId}/vocabulary";

	private final VocabularyService vocabulary;
	private final VocabularyImportService imports;
	private final EnrolmentQueryService students;
	private final Validator validator;
	private final JsonMapper mapper;

	TeacherVocabularyController(
			VocabularyService vocabulary,
			VocabularyImportService imports,
			EnrolmentQueryService students,
			Validator validator,
			JsonMapper mapper) {
		this.vocabulary = vocabulary;
		this.imports = imports;
		this.students = students;
		this.validator = validator;
		this.mapper = mapper;
	}

	@GetMapping(BASE)
	ResponseEntity<PagedResponse<VocabularyListItemResponse>> list(
			@PathVariable UUID studentId,
			@RequestParam(defaultValue = "0") String page,
			@RequestParam(defaultValue = "20") String size,
			@RequestParam(required = false) String q,
			@RequestParam(required = false) String courseId,
			@RequestParam(required = false) String lessonId,
			@RequestParam(required = false) String kind,
			Principal principal) {
		UUID teacherId = teacherId(principal);
		students.studentOfTeacher(teacherId, studentId);
		List<FieldErrorDetail> errors = new ArrayList<>();
		Integer pageNumber = optionalInt("page", page, errors);
		if (pageNumber != null && pageNumber < 0) {
			errors.add(new FieldErrorDetail("page", FieldErrorCodes.INVALID_FORMAT));
		}
		Integer pageSize = optionalInt("size", size, errors);
		if (pageSize != null && (pageSize < 1 || pageSize > 100)) {
			errors.add(new FieldErrorDetail("size", FieldErrorCodes.INVALID_FORMAT));
		}
		if (q != null && q.length() > 200) {
			errors.add(new FieldErrorDetail("q", FieldErrorCodes.TOO_LONG));
		}
		UUID course = optionalUuid("courseId", courseId, errors);
		UUID lesson = optionalUuid("lessonId", lessonId, errors);
		KindFilter filter = KindFilter.parse(kind, errors);
		if (!errors.isEmpty()) {
			throw ApiException.fields(errors);
		}
		PagedResponse<ListedVocabularyEntry> result = vocabulary.listForTeacher(teacherId, studentId, q, course, lesson,
				filter, pageNumber, pageSize);
		return ResponseEntity.ok()
				.cacheControl(CacheControl.noStore())
				.body(new PagedResponse<>(
						result.items().stream().map(VocabularyListItemResponse::from).toList(),
						result.total()));
	}

	@GetMapping(BASE + "/courses")
	ResponseEntity<TeacherVocabularyCoursesResponse> courses(
			@PathVariable UUID studentId,
			@RequestParam(required = false) String kind,
			Principal principal) {
		UUID teacherId = teacherId(principal);
		UserSummary student = students.studentOfTeacher(teacherId, studentId);
		KindFilter filter = KindFilter.parse(kind);
		return ResponseEntity.ok()
				.cacheControl(CacheControl.noStore())
				.body(TeacherVocabularyCoursesResponse.from(
						student.nativeLanguage(),
						vocabulary.coursesForTeacher(teacherId, studentId, student.nativeLanguage(), filter)));
	}

	@PostMapping(BASE)
	ResponseEntity<VocabularyEntryResponse> create(
			@PathVariable UUID studentId,
			@RequestBody(required = false) byte[] body,
			Principal principal) {
		UUID teacherId = teacherId(principal);
		students.studentOfTeacher(teacherId, studentId);
		TeacherCreateVocabularyRequest request = convert(parseTree(body), TeacherCreateVocabularyRequest.class);
		Set<ConstraintViolation<TeacherCreateVocabularyRequest>> violations = validator.validate(request);
		if (!violations.isEmpty()) {
			throw ApiException.validation(violations);
		}
		VocabularyEntry entry = vocabulary.createByTeacher(teacherId, studentId, new NewEntry(
				CanonicalUuidValidator.parse(request.courseId()).orElseThrow(),
				null,
				null,
				request.text(),
				request.translation(),
				request.context()));
		return ResponseEntity.status(HttpStatus.CREATED)
				.cacheControl(CacheControl.noStore())
				.body(VocabularyEntryResponse.from(entry));
	}

	@PostMapping(BASE + "/import")
	ResponseEntity<VocabularyImportResponse> importEntries(
			@PathVariable UUID studentId,
			@RequestBody(required = false) byte[] body,
			Principal principal) {
		UUID teacherId = teacherId(principal);
		students.studentOfTeacher(teacherId, studentId);
		ImportVocabularyRequest request = convert(parseTree(body), ImportVocabularyRequest.class);
		Set<ConstraintViolation<ImportVocabularyRequest>> violations = validator.validate(request);
		if (!violations.isEmpty()) {
			throw ApiException.validation(violations);
		}
		VocabularyImportService.Result result = imports.importByTeacher(teacherId, studentId,
				CanonicalUuidValidator.parse(request.courseId()).orElseThrow(), request.text());
		return ResponseEntity.ok()
				.cacheControl(CacheControl.noStore())
				.body(VocabularyImportResponse.from(result));
	}

	@PatchMapping(BASE + "/{id}")
	ResponseEntity<VocabularyEntryResponse> edit(
			@PathVariable UUID studentId,
			@PathVariable UUID id,
			@RequestBody(required = false) byte[] body,
			Principal principal) {
		UUID teacherId = teacherId(principal);
		students.studentOfTeacher(teacherId, studentId);
		JsonNode tree = parseTree(body);
		VocabularyEntry entry = vocabulary.editByTeacher(teacherId, studentId, id, () -> {
			UpdateVocabularyRequest request = convert(tree, UpdateVocabularyRequest.class);
			return new EntryChange(request.text(), request.translation(), request.context());
		});
		return ResponseEntity.ok()
				.cacheControl(CacheControl.noStore())
				.body(VocabularyEntryResponse.from(entry));
	}

	@DeleteMapping(BASE + "/{id}")
	ResponseEntity<Void> delete(@PathVariable UUID studentId, @PathVariable UUID id, Principal principal) {
		UUID teacherId = teacherId(principal);
		students.studentOfTeacher(teacherId, studentId);
		vocabulary.deleteByTeacher(teacherId, studentId, id);
		return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
	}

	private static UUID teacherId(Principal principal) {
		return UUID.fromString(principal.getName());
	}

	private static UUID optionalUuid(String field, String value, List<FieldErrorDetail> errors) {
		if (value == null) {
			return null;
		}
		try {
			return UUID.fromString(value);
		}
		catch (IllegalArgumentException e) {
			errors.add(new FieldErrorDetail(field, FieldErrorCodes.INVALID_TYPE));
			return null;
		}
	}

	private static Integer optionalInt(String field, String value, List<FieldErrorDetail> errors) {
		try {
			return Integer.valueOf(value);
		}
		catch (NumberFormatException e) {
			errors.add(new FieldErrorDetail(field, FieldErrorCodes.INVALID_TYPE));
			return null;
		}
	}

	private JsonNode parseTree(byte[] body) {
		if (body == null || body.length == 0) {
			throw ApiException.required("body");
		}
		JsonNode tree;
		try {
			tree = mapper.readTree(body);
		}
		catch (JacksonException e) {
			throw ApiException.malformed();
		}
		if (tree == null || tree.isNull() || tree.isMissingNode()) {
			throw ApiException.required("body");
		}
		return tree;
	}

	private <T> T convert(JsonNode tree, Class<T> type) {
		try {
			return mapper.treeToValue(tree, type);
		}
		catch (DatabindException | InputCoercionException e) {
			if (e.getPath().isEmpty()) {
				throw ApiException.malformed();
			}
			ApiException mapped;
			try {
				mapped = ApiException.fromJackson(e, "");
			}
			catch (JacksonException unmapped) {
				throw ApiException.malformed();
			}
			throw mapped;
		}
	}
}
