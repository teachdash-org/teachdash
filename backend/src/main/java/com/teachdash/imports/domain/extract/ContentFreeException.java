package com.teachdash.imports.domain.extract;

/** Stands for an unexpected exception whose message or cause may quote content. */
public final class ContentFreeException extends IllegalStateException {

	private final String originalName;

	ContentFreeException(RuntimeException failure) {
		super("Extraction failed: " + failure.getClass().getName());
		originalName = failure.getClass().getSimpleName();
		setStackTrace(failure.getStackTrace());
	}

	/** The simple class name of the exception this one stands for. */
	public String originalName() {
		return originalName;
	}
}
