package com.teachdash.common;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;

import jakarta.servlet.http.HttpServletRequest;

/**
 * A request body read as text whatever its content type. A body over the limit is dropped, and {@link #text()} refuses
 * it where the caller asks for the text, so a service can answer 404 first. Has no {@code toString()} of its own, so the
 * body never gets into a log.
 */
public final class RequestBodyText {

	private static final int MAX_BODY_BYTES = 64 * 1024;

	/** Null when the body is over the limit. */
	private final String text;

	private final int maxBytes;

	private RequestBodyText(String text, int maxBytes) {
		this.text = text;
		this.maxBytes = maxBytes;
	}

	/** Reads at most one byte more than 64 KiB, so a larger body is never buffered whole. */
	public static RequestBodyText read(HttpServletRequest request) {
		return read(request, MAX_BODY_BYTES);
	}

	/** Same as {@link #read(HttpServletRequest)} with the limit of the caller. */
	public static RequestBodyText read(HttpServletRequest request, int maxBytes) {
		try {
			byte[] body = request.getInputStream().readNBytes(maxBytes + 1);
			String text = body.length > maxBytes ? null : new String(body, StandardCharsets.UTF_8);
			return new RequestBodyText(text, maxBytes);
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	/** The body as UTF-8 text; 413 {@code FILE_TOO_LARGE} when it is over the limit. */
	public String text() {
		if (text == null) {
			throw ApiException.fileTooLarge(maxBytes);
		}
		return text;
	}
}
