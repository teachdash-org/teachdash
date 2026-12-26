package com.teachdash.imports.domain;

import java.text.Normalizer;
import java.util.regex.Pattern;

/** The name of an uploaded file as it is stored (content-import R33). */
public final class ImportFileName {

	private static final int MAX_CODE_POINTS = 200;

	private static final int MAX_EXTENSION_CHARACTERS = 10;

	/** What browsers write for a quote, CR and LF in a file name; upper case only. */
	private static final Pattern BROWSER_ESCAPE = Pattern.compile("%(22|0D|0A)");

	private ImportFileName() {
	}

	/** The name to store for the name a part gave, or null. */
	public static String clean(String name) {
		if (name == null) {
			return null;
		}
		// One pass over the input, so that a replacement is never read again.
		String decoded = BROWSER_ESCAPE.matcher(name)
				.replaceAll(escape -> Character.toString(Integer.parseInt(escape.group(1), 16)));
		String last = decoded.substring(Math.max(decoded.lastIndexOf('/'), decoded.lastIndexOf('\\')) + 1);
		StringBuilder kept = new StringBuilder();
		last.codePoints().filter(ImportFileName::allowed).forEach(kept::appendCodePoint);
		String cleaned = cut(trim(Normalizer.normalize(kept, Normalizer.Form.NFC)));
		return cleaned.codePoints().allMatch(ImportFileName::showsNothing) ? null : cleaned;
	}

	/** Not a control character, a line or paragraph separator or an unpaired surrogate. */
	private static boolean allowed(int codePoint) {
		return switch (Character.getType(codePoint)) {
			case Character.CONTROL, Character.LINE_SEPARATOR, Character.PARAGRAPH_SEPARATOR, Character.SURROGATE ->
				false;
			default -> true;
		};
	}

	private static boolean showsNothing(int codePoint) {
		return Character.isSpaceChar(codePoint) || Character.getType(codePoint) == Character.FORMAT;
	}

	/** White space at both ends, the no-break spaces included, which {@code String.strip} keeps. */
	private static String trim(String name) {
		int start = 0;
		int end = name.length();
		while (start < end && Character.isSpaceChar(name.codePointAt(start))) {
			start += Character.charCount(name.codePointAt(start));
		}
		while (end > start && Character.isSpaceChar(name.codePointBefore(end))) {
			end -= Character.charCount(name.codePointBefore(end));
		}
		return name.substring(start, end);
	}

	/** At most {@value #MAX_CODE_POINTS} code points, with the extension kept when there is one. */
	private static String cut(String name) {
		if (name.codePointCount(0, name.length()) <= MAX_CODE_POINTS) {
			return name;
		}
		String extension = extension(name);
		int baseLength = MAX_CODE_POINTS - extension.codePointCount(0, extension.length());
		return trim(name.substring(0, name.offsetByCodePoints(0, baseLength))) + extension;
	}

	/** The last dot, unless it starts the name, with 1 to 10 letters or digits up to the end; else empty. */
	private static String extension(String name) {
		int dot = name.lastIndexOf('.');
		if (dot <= 0) {
			return "";
		}
		String characters = name.substring(dot + 1);
		long length = characters.codePoints().count();
		boolean extension = length >= 1 && length <= MAX_EXTENSION_CHARACTERS
				&& characters.codePoints().allMatch(Character::isLetterOrDigit);
		return extension ? name.substring(dot) : "";
	}
}
