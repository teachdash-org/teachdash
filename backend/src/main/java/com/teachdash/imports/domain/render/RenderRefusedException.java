package com.teachdash.imports.domain.render;

/** The file can never be rendered; a retry would end the same way. */
public class RenderRefusedException extends RuntimeException {

	private final String code;

	/** The code is a fixed constant such as {@code PDF_UNREADABLE}, never text of the file. */
	public RenderRefusedException(String code) {
		super(code);
		this.code = code;
	}

	public String code() {
		return code;
	}
}
