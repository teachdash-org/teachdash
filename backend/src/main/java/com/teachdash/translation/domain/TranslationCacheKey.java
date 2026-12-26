package com.teachdash.translation.domain;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

/** The only form in which the selection and context of a cached translation are stored. */
public final class TranslationCacheKey {

	/**
	 * Raise it on every change of the system text, the user text or what is put into them, so that a translation of the
	 * old prompt is not served. The prompt without a version counts as 1.
	 */
	private static final String PROMPT_VERSION = "2";

	private TranslationCacheKey() {
	}

	/**
	 * SHA-256 over the prompt version and the five fields, each with its length before it, so that no two lists of fields
	 * run together.
	 */
	public static byte[] of(String source, String target, String model, String selection, String context) {
		MessageDigest digest = sha256();
		for (String field : new String[] { PROMPT_VERSION, source, target, model, selection, context }) {
			byte[] bytes = field.getBytes(StandardCharsets.UTF_8);
			digest.update(ByteBuffer.allocate(Integer.BYTES).putInt(bytes.length).array());
			digest.update(bytes);
		}
		return digest.digest();
	}

	private static MessageDigest sha256() {
		try {
			return MessageDigest.getInstance("SHA-256");
		}
		catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException(e);
		}
	}
}
