package com.teachdash.common;

import java.util.List;
import java.util.Set;

import org.springframework.http.HttpStatus;

import jakarta.validation.ConstraintViolation;
import tools.jackson.core.JacksonException;

public class ApiException extends RuntimeException {

	public static final String PAGE_UNREADABLE = "PAGE_UNREADABLE";

	private final HttpStatus status;
	private final String code;
	private final List<FieldErrorDetail> errors;
	private final Long limitBytes;
	private final Long retryAfterSeconds;
	private final Long maxImports;

	public ApiException(HttpStatus status, String code) {
		this(status, code, List.of(), null);
	}

	private ApiException(HttpStatus status, String code, List<FieldErrorDetail> errors) {
		this(status, code, errors, null);
	}

	private ApiException(HttpStatus status, String code, List<FieldErrorDetail> errors, Long limitBytes) {
		this(status, code, errors, limitBytes, null);
	}

	private ApiException(
			HttpStatus status,
			String code,
			List<FieldErrorDetail> errors,
			Long limitBytes,
			Long retryAfterSeconds) {
		this(status, code, errors, limitBytes, retryAfterSeconds, null);
	}

	private ApiException(
			HttpStatus status,
			String code,
			List<FieldErrorDetail> errors,
			Long limitBytes,
			Long retryAfterSeconds,
			Long maxImports) {
		super(code);
		this.maxImports = maxImports;
		this.retryAfterSeconds = retryAfterSeconds;
		this.status = status;
		this.code = code;
		this.errors = errors;
		this.limitBytes = limitBytes;
	}

	public static ApiException notFound() {
		return new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND");
	}

	public static ApiException homeworkLocked() {
		return new ApiException(HttpStatus.CONFLICT, "HOMEWORK_LOCKED");
	}

	public static ApiException homeworkNotSendable() {
		return new ApiException(HttpStatus.CONFLICT, "HOMEWORK_NOT_SENDABLE");
	}

	public static ApiException validation(Set<? extends ConstraintViolation<?>> violations) {
		return new ApiException(
				HttpStatus.BAD_REQUEST,
				"VALIDATION_FAILED",
				FieldErrorCodes.fromViolations(violations));
	}

	public static ApiException validation(Set<? extends ConstraintViolation<?>> violations, String prefix) {
		return new ApiException(
				HttpStatus.BAD_REQUEST,
				"VALIDATION_FAILED",
				FieldErrorCodes.fromViolations(violations, prefix));
	}

	/**
	 * Never gives REQUIRED (a missing property is null and Bean Validation reports it) and never echoes a Map key
	 * or an unknown property name, because both are user text. Any Jackson error that is not bad input
	 * (for example a definition problem) is rethrown and surfaces as a logged 500.
	 */
	public static ApiException fromJackson(JacksonException exception, String prefix) {
		String code = JacksonErrors.codeOf(exception);
		if (code == null) {
			throw exception;
		}
		String field = code.equals(FieldErrorCodes.UNKNOWN_FIELD) ? prefix : JacksonErrors.fieldOf(exception, prefix);
		return new ApiException(
				HttpStatus.BAD_REQUEST,
				"VALIDATION_FAILED",
				List.of(new FieldErrorDetail(field, code)));
	}

	public static ApiException required(String field) {
		return fields(List.of(new FieldErrorDetail(field, FieldErrorCodes.REQUIRED)));
	}

	public static ApiException fileTooLarge(long limitBytes) {
		return new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "FILE_TOO_LARGE", List.of(), limitBytes);
	}

	public static ApiException rateLimited(long retryAfterSeconds) {
		return new ApiException(HttpStatus.TOO_MANY_REQUESTS, "RATE_LIMITED", List.of(), null, retryAfterSeconds);
	}

	/** The caller used up their daily LLM tokens. */
	public static ApiException llmLimitReached(long retryAfterSeconds) {
		return new ApiException(
				HttpStatus.TOO_MANY_REQUESTS, "LLM_LIMIT_REACHED", List.of(), null, retryAfterSeconds);
	}

	/** The caller used up their translations of the day. */
	public static ApiException translationLimitReached(long retryAfterSeconds) {
		return new ApiException(
				HttpStatus.TOO_MANY_REQUESTS, "TRANSLATION_LIMIT_REACHED", List.of(), null, retryAfterSeconds);
	}

	/** All users together used up the daily LLM tokens; no retry time is promised. */
	public static ApiException llmBudgetExhausted() {
		return new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "LLM_BUDGET_EXHAUSTED");
	}

	public static ApiException unsupportedFileType() {
		return new ApiException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "UNSUPPORTED_FILE_TYPE");
	}

	/** A stored page whose image cannot be decoded. */
	public static ApiException pageUnreadable() {
		return new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, PAGE_UNREADABLE);
	}

	public static ApiException conflict(String code) {
		return new ApiException(HttpStatus.CONFLICT, code);
	}

	/** An import whose pages are not there: still rendering, or failed. */
	public static ApiException importNotReady() {
		return conflict("IMPORT_NOT_READY");
	}

	public static ApiException mediaQuotaExceeded(long limitBytes) {
		return new ApiException(HttpStatus.CONFLICT, "MEDIA_QUOTA_EXCEEDED", List.of(), limitBytes);
	}

	public static ApiException importQuotaExceeded(long limitBytes, long maxImports) {
		return new ApiException(
				HttpStatus.CONFLICT, "IMPORT_QUOTA_EXCEEDED", List.of(), limitBytes, null, maxImports);
	}

	public static ApiException mediaQuotaExceededWithoutLimit() {
		return new ApiException(HttpStatus.CONFLICT, "MEDIA_QUOTA_EXCEEDED", List.of(), null);
	}

	public static ApiException fields(List<FieldErrorDetail> details) {
		return new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_FAILED", FieldErrorCodes.reduce(details));
	}

	public static ApiException malformed() {
		return new ApiException(HttpStatus.BAD_REQUEST, "MALFORMED_REQUEST");
	}

	public static ApiException field(HttpStatus status, String code, String field) {
		return new ApiException(status, code, List.of(new FieldErrorDetail(field, code)));
	}

	public HttpStatus status() {
		return status;
	}

	public String code() {
		return code;
	}

	public List<FieldErrorDetail> errors() {
		return errors;
	}

	/** The limit that was exceeded, or null for errors that have none. */
	public Long limitBytes() {
		return limitBytes;
	}

	/** The most imports a teacher may hold, for an import quota error; null for other errors. */
	public Long maxImports() {
		return maxImports;
	}

	/** The Retry-After seconds for an error that has a known retry time, or null for other errors. */
	public Long retryAfterSeconds() {
		return retryAfterSeconds;
	}
}
