package com.teachdash.items.domain.normalise;

import java.text.Normalizer;
import java.util.List;
import java.util.Locale;
import java.util.function.UnaryOperator;

/** The answer normalisation of one course: the rules, the decimal-comma switch and the locale. */
public class CourseNormalisation {

	/** Punctuation that does not count when it is ignored; {@code '} and {@code -} depend on their neighbours. */
	private static final String ALWAYS_IGNORED = ".,;:!?…¿¡\"()[]{}‚‹›‒―";

	private final List<NormalisationRule> rules;
	private final boolean decimalComma;
	private final Locale locale;

	CourseNormalisation(List<NormalisationRule> rules, boolean decimalComma, Locale locale) {
		this.rules = List.copyOf(rules);
		this.decimalComma = decimalComma;
		this.locale = locale;
	}

	public String normalise(String text) {
		return pipeline(text, UnaryOperator.identity());
	}

	/** {@link #normalise} with punctuation ignored as well, for a gap-fill item that asks for it. */
	public String normaliseIgnoringPunctuation(String text) {
		return pipeline(text, CourseNormalisation::punctuation);
	}

	private String pipeline(String text, UnaryOperator<String> afterRules) {
		String result = nfc(text);
		result = step(result, CourseNormalisation::spaces);
		result = nfc(result);
		result = step(result, CourseNormalisation::quotesAndDashes);
		result = step(result, this::fold);
		for (NormalisationRule rule : rules) {
			result = nfc(step(result, rule::apply));
		}
		result = nfc(result);
		result = step(result, afterRules);
		result = step(result, CourseNormalisation::trailingPunctuation);
		return decimals(result);
	}

	/** A step that would turn a non-empty string into an empty one is not applied. */
	private static String step(String text, UnaryOperator<String> operation) {
		String result = operation.apply(text);
		return result.isEmpty() && !text.isEmpty() ? text : result;
	}

	private static String nfc(String text) {
		return Normalizer.normalize(text, Normalizer.Form.NFC);
	}

	private static String spaces(String text) {
		StringBuilder out = new StringBuilder(text.length());
		boolean pendingSpace = false;
		for (int i = 0; i < text.length();) {
			int cp = text.codePointAt(i);
			i += Character.charCount(cp);
			if (isInvisible(cp)) {
				continue;
			}
			if (isSpace(cp)) {
				pendingSpace = out.length() > 0;
				continue;
			}
			if (pendingSpace) {
				out.append(' ');
				pendingSpace = false;
			}
			out.appendCodePoint(cp);
		}
		return out.toString();
	}

	private static boolean isSpace(int cp) {
		return Character.isWhitespace(cp) || Character.isSpaceChar(cp) || cp == 0x85;
	}

	private static boolean isInvisible(int cp) {
		return (cp >= 0x200B && cp <= 0x200D) || cp == 0x2060 || cp == 0xAD || cp == 0xFEFF;
	}

	private static String quotesAndDashes(String text) {
		StringBuilder out = new StringBuilder(text.length());
		for (int i = 0; i < text.length(); i++) {
			char c = text.charAt(i);
			switch (c) {
				case '‘', '’' -> out.append('\'');
				case '«', '»', '“', '”', '„' -> out.append('"');
				case '‐', '‑', '–', '—', '−' -> out.append('-');
				default -> out.append(c);
			}
		}
		return out.toString();
	}

	private String fold(String text) {
		return text.toUpperCase(locale).toLowerCase(locale);
	}

	/** Each ignored character becomes a space; every one is judged by its neighbours in the input. */
	private static String punctuation(String text) {
		int[] input = text.codePoints().toArray();
		StringBuilder out = new StringBuilder(text.length());
		for (int i = 0; i < input.length; i++) {
			out.appendCodePoint(isIgnored(input, i) ? ' ' : input[i]);
		}
		return spaces(out.toString());
	}

	private static boolean isIgnored(int[] text, int i) {
		int cp = text[i];
		if (cp == '\'') {
			return !isInsideWord(text, i);
		}
		if (cp == '-') {
			return !isInsideWord(text, i) && !isNumberSign(text, i);
		}
		if (ALWAYS_IGNORED.indexOf(cp) < 0) {
			return false;
		}
		if ((cp == '.' || cp == ',' || cp == ':') && isDigit(at(text, i - 1)) && isDigit(at(text, i + 1))) {
			return false;
		}
		return cp != '.' || !isNumberSign(text, i);
	}

	/** Between two letters, digits (of any script) or combining marks. */
	private static boolean isInsideWord(int[] text, int i) {
		return isWordCharacter(at(text, i - 1)) && isWordCharacter(at(text, i + 1));
	}

	private static boolean isWordCharacter(int cp) {
		int type = Character.getType(cp);
		return Character.isLetter(cp) || Character.isDigit(cp) || type == Character.NON_SPACING_MARK
				|| type == Character.COMBINING_SPACING_MARK || type == Character.ENCLOSING_MARK;
	}

	/**
	 * Whether the {@code -} or {@code .} at {@code i} belongs to the leading {@code -}, {@code .} or {@code -.} of a
	 * number, which holds when no letter, digit {@code 0}-{@code 9} or {@code .} stands before that sign.
	 */
	private static boolean isNumberSign(int[] text, int i) {
		boolean beforeDigit = isDigit(at(text, i + 1))
				|| (text[i] == '-' && at(text, i + 1) == '.' && isDigit(at(text, i + 2)));
		if (!beforeDigit) {
			return false;
		}
		int before = at(text, text[i] == '.' && at(text, i - 1) == '-' ? i - 2 : i - 1);
		return !Character.isLetter(before) && !isDigit(before) && before != '.';
	}

	/** The code point at {@code i}, or a space outside the text. */
	private static int at(int[] text, int i) {
		return i < 0 || i >= text.length ? ' ' : text[i];
	}

	private static boolean isEndPunctuation(char c) {
		return c == '.' || c == '!' || c == '?' || c == '…';
	}

	private static String trailingPunctuation(String text) {
		int end = text.length();
		if (end == 0 || !isEndPunctuation(text.charAt(end - 1))) {
			return text;
		}
		while (end > 0 && (isEndPunctuation(text.charAt(end - 1)) || text.charAt(end - 1) == ' ')) {
			end--;
		}
		return text.substring(0, end);
	}

	private String decimals(String text) {
		StringBuilder out = new StringBuilder(text.length());
		int start = 0;
		while (start <= text.length()) {
			int end = text.indexOf(' ', start);
			if (end < 0) {
				end = text.length();
			}
			appendToken(out, text, start, end);
			if (end < text.length()) {
				out.append(' ');
			}
			start = end + 1;
		}
		return out.toString();
	}

	/** One linear pass over a token; a token that is not a signed decimal is copied as it is. */
	private void appendToken(StringBuilder out, String text, int from, int to) {
		int i = from;
		if (i < to && (text.charAt(i) == '-' || text.charAt(i) == '+')) {
			i++;
		}
		int digitsStart = i;
		while (i < to && isDigit(text.charAt(i))) {
			i++;
		}
		int before = i - digitsStart;
		if (before == 0 || i >= to || (text.charAt(i) != ',' && text.charAt(i) != '.')) {
			out.append(text, from, to);
			return;
		}
		int separator = i;
		i++;
		int afterStart = i;
		while (i < to && isDigit(text.charAt(i))) {
			i++;
		}
		int after = i - afterStart;
		if (after == 0 || i != to) {
			out.append(text, from, to);
			return;
		}
		boolean keepComma = text.charAt(separator) == ','
				&& !decimalComma
				&& before <= 3
				&& text.charAt(digitsStart) != '0'
				&& after == 3;
		out.append(text, from, separator);
		out.append(keepComma ? ',' : '.');
		out.append(text, separator + 1, to);
	}

	private static boolean isDigit(int c) {
		return c >= '0' && c <= '9';
	}
}
