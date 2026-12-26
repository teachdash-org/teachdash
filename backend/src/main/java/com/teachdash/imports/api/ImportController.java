package com.teachdash.imports.api;

import java.io.IOException;
import java.io.InputStream;
import java.security.Principal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.teachdash.common.search.PagedResponse;
import com.teachdash.imports.api.dto.CropRequest;
import com.teachdash.imports.api.dto.ImportDetailResponse;
import com.teachdash.imports.api.dto.ImportLimitsResponse;
import com.teachdash.imports.api.dto.ImportPageResponse;
import com.teachdash.imports.api.dto.ImportSummaryResponse;
import com.teachdash.imports.api.dto.ImportTypeLimitResponse;
import com.teachdash.imports.domain.ImportCropService;
import com.teachdash.imports.domain.ImportFile;
import com.teachdash.imports.domain.ImportService;
import com.teachdash.imports.persistence.ImportFileRepository;
import com.teachdash.media.api.dto.UploadResponse;
import com.teachdash.media.domain.MediaFile;

import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

@RestController
class ImportController {

	private final ImportService imports;
	private final ImportCropService crops;

	ImportController(ImportService imports, ImportCropService crops) {
		this.imports = imports;
		this.crops = crops;
	}

	@PostMapping("/api/teacher/imports")
	@ResponseStatus(HttpStatus.CREATED)
	ImportSummaryResponse upload(
			@RequestParam(value = "file", required = false) MultipartFile file,
			Principal principal) {
		ImportFile saved = imports.upload(UUID.fromString(principal.getName()), file);
		return summary(saved, 1);
	}

	@GetMapping("/api/teacher/imports")
	PagedResponse<ImportSummaryResponse> list(
			@RequestParam(defaultValue = "0") @Min(0) int page,
			@RequestParam(defaultValue = "20") @Min(1) @Max(100) int size,
			Principal principal) {
		PagedResponse<ImportFileRepository.Listed> result = imports.list(
				UUID.fromString(principal.getName()),
				page,
				size);
		return new PagedResponse<>(
				result.items().stream().map(listed -> summary(listed.file(), listed.pageCount())).toList(),
				result.total());
	}

	@GetMapping("/api/teacher/imports/limits")
	ImportLimitsResponse limits(Principal principal) {
		ImportService.Limits limits = imports.limits(UUID.fromString(principal.getName()));
		return new ImportLimitsResponse(
				limits.maxBytesByType().entrySet().stream()
						.sorted(Map.Entry.comparingByKey())
						.map(type -> new ImportTypeLimitResponse(type.getKey(), type.getValue()))
						.toList(),
				limits.quotaBytes(),
				limits.usedBytes(),
				limits.maxImports(),
				limits.usedImports(),
				limits.retentionDays());
	}

	@GetMapping("/api/teacher/imports/{id}")
	ImportDetailResponse read(@PathVariable UUID id, Principal principal) {
		ImportService.Detail detail = imports.get(UUID.fromString(principal.getName()), id);
		ImportFile file = detail.file();
		return new ImportDetailResponse(
				file.id(),
				file.status(),
				file.ready() ? detail.pages().size() : null,
				file.ready()
						? detail.pages().stream()
								.map(page -> new ImportPageResponse(page.n(), page.width(), page.height()))
								.toList()
						: List.of(),
				ImportFile.PROCESSING.equals(file.status()) ? detail.pages().size() : null,
				file.failureCode(),
				detail.file().createdAt(),
				detail.file().createdAt().plus(imports.retention()),
				file.fileName());
	}

	/** Written to the response by hand: a Resource body would make Spring answer a Range header with 206. */
	@GetMapping("/api/teacher/imports/{id}/pages/{n}/image")
	void pageImage(
			@PathVariable UUID id,
			@PathVariable int n,
			Principal principal,
			HttpServletResponse response) throws IOException {
		ImportService.PageImage image = imports.openPage(UUID.fromString(principal.getName()), id, n);
		try (InputStream content = image.content()) {
			response.setStatus(HttpStatus.OK.value());
			response.setContentType(MediaType.parseMediaType(image.contentType()).toString());
			response.setContentLengthLong(image.sizeBytes());
			response.setHeader("X-Content-Type-Options", "nosniff");
			response.setHeader("Content-Security-Policy", "sandbox; default-src 'none'");
			response.setHeader(HttpHeaders.CACHE_CONTROL, "private, no-store");
			content.transferTo(response.getOutputStream());
		}
	}

	/** The body comes first: it is checked before the path, so a body error says nothing about an import. */
	@PostMapping("/api/teacher/imports/{importId}/pages/{n}/crop")
	@ResponseStatus(HttpStatus.CREATED)
	UploadResponse crop(
			@Valid @RequestBody CropRequest request,
			@PathVariable UUID importId,
			@PathVariable int n,
			Principal principal) {
		MediaFile saved = crops.crop(UUID.fromString(principal.getName()), importId, n, request.rect().toCropRect());
		return new UploadResponse(saved.id(), saved.kind(), saved.contentType(), saved.sizeBytes());
	}

	@DeleteMapping("/api/teacher/imports/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void delete(@PathVariable UUID id, Principal principal) {
		imports.delete(UUID.fromString(principal.getName()), id);
	}

	private ImportSummaryResponse summary(ImportFile file, int pageCount) {
		return new ImportSummaryResponse(
				file.id(),
				file.contentType(),
				file.sizeBytes(),
				file.status(),
				file.ready() ? pageCount : null,
				file.createdAt(),
				file.createdAt().plus(imports.retention()),
				file.fileName());
	}
}
