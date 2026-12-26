package com.teachdash.translation.domain;

import java.util.BitSet;
import java.util.HashMap;
import java.util.Map;

import org.springframework.web.util.HtmlUtils;

/**
 * The inline content of one block, read in place through the positions of its characters in the source: one pass from
 * left to right, then the pairing of emphasis. It follows the page's rules (markdown-it with the client's formulas) for
 * the forms it lists. A block that may hide text in another form is left as stored.
 */
final class InlineText {

	/** The position of a line break between two lines of a block. */
	static final int LINE_BREAK = -1;

	/** As the client: a formula with a longer source stays text. */
	private static final int MAX_FORMULA_LENGTH = 2000;

	private static final int MAX_ENTITY_LENGTH = 32;

	private static final int REPLACEMENT = 0xFFFD;

	/** Instead of a position: the whole block stays as stored. */
	private static final int UNSURE = -1;

	private final CharSequence source;

	private final int[] positions;

	/** What to leave out and to put in, by index in the block; taken over only if the whole block is reduced. */
	private final BitSet dropped = new BitSet();

	private final Map<Integer, String> inserted = new HashMap<>();

	/** The {@code ]} of listed links and the {@code <} of autolinks. */
	private final BitSet understood = new BitSet();

	/** A code span closer of one or two backticks that is not there: no later opener finds one either. */
	private final boolean[] noCloser = new boolean[3];

	/** The range already searched with no formula closer. */
	private int searchedFrom;

	private int searchedTo;

	private final boolean mayDefineReferences;

	InlineText(CharSequence source, int[] positions, boolean mayDefineReferences) {
		this.source = source;
		this.positions = positions;
		this.mayDefineReferences = mayDefineReferences;
	}

	/** Adds what to drop and to insert, by position in the source; adds nothing for a block that stays as stored. */
	void reduce(BitSet sourceDropped, Map<Integer, String> sourceInserted) {
		if (hasTrimmedEnd() || !pass(0, positions.length, ' ', ' ') || holdsUnknownForm()) {
			return;
		}
		dropped.stream().forEach(i -> sourceDropped.set(positions[i]));
		inserted.forEach((i, text) -> sourceInserted.put(positions[i], text));
	}

	/**
	 * Whether the block starts or ends with a character that the page trims away, but that is no space for emphasis
	 * here.
	 */
	private boolean hasTrimmedEnd() {
		int from = 0;
		int to = positions.length;
		while (from < to && charAt(from) == ' ') {
			from++;
		}
		while (to > from && charAt(to - 1) == ' ') {
			to--;
		}
		return from < to && (isTrimmedOnly(charAt(from)) || isTrimmedOnly(charAt(to - 1)));
	}

	private static boolean isTrimmedOnly(char c) {
		return isWhiteSpace(c) && !isMarkdownSpace(c);
	}

	/**
	 * Reads the block, or a link label in it, and pairs its emphasis. {@code before} and {@code after} stand around the
	 * range. False when a form ends the work on the block.
	 */
	private boolean pass(int from, int to, int before, int after) {
		Emphasis emphasis = new Emphasis();
		int i = from;
		while (i < to) {
			char c = charAt(i);
			switch (c) {
				case '\\' -> i = escape(i, to);
				case '`' -> i = codeSpan(i, to);
				case '$' -> i = formula(i, to);
				case '<' -> i = autolink(i, to);
				case '&' -> i = entity(i, to);
				case '*', '_' -> i = delimiterRun(emphasis, i, from, to, before, after);
				case '!', '[' -> i = link(i, to);
				default -> i++;
			}
			if (i == UNSURE) {
				return false;
			}
		}
		emphasis.pair(dropped);
		return true;
	}

	private char charAt(int i) {
		if (positions[i] == LINE_BREAK) {
			return '\n';
		}
		char c = source.charAt(positions[i]);
		// As the page reads NUL: a symbol, which emphasis sees as punctuation
		return c == 0 ? (char) REPLACEMENT : c;
	}

	private boolean holds(int i, int to, char c) {
		return i < to && charAt(i) == c;
	}

	// Escapes and code spans

	private int escape(int i, int to) {
		if (i + 1 < to && isAsciiPunctuation(charAt(i + 1))) {
			dropped.set(i);
			return i + 2;
		}
		return i + 1;
	}

	/**
	 * Loses its backticks; its content stays as it is. The page also strips a space at both ends, which could join the
	 * content to a word: then the block stays as stored. Longer rows are fence signs and never get here.
	 */
	private int codeSpan(int i, int to) {
		int end = backticksEnd(i, to);
		int length = end - i;
		if (length > 2 || noCloser[length]) {
			return end;
		}
		for (int j = end; j < to; j++) {
			if (charAt(j) == '`') {
				int closerEnd = backticksEnd(j, to);
				if (closerEnd - j == length) {
					if (isCodeSpace(charAt(end)) && isCodeSpace(charAt(j - 1))) {
						return UNSURE;
					}
					dropped.set(i, end);
					dropped.set(j, closerEnd);
					return closerEnd;
				}
				j = closerEnd - 1;
			}
		}
		noCloser[length] = true;
		return end;
	}

	private static boolean isCodeSpace(char c) {
		return c == ' ' || c == '\n';
	}

	private int backticksEnd(int i, int to) {
		while (holds(i, to, '`')) {
			i++;
		}
		return i;
	}

	// Formulas and autolinks, copied as they stand

	/** The client's {@code $...$}; {@code $$} never gets here, as a run that holds it is not reduced. */
	private int formula(int i, int to) {
		int open = i + 1;
		if (open >= to || i > 0 && charAt(i - 1) == '$' || isFormulaSpace(charAt(open)) || charAt(open) == '$') {
			return open;
		}
		boolean resumed = open >= searchedFrom && open < searchedTo;
		int j = resumed ? searchedTo : open;
		for (; j < to && j - open <= MAX_FORMULA_LENGTH; j++) {
			char c = charAt(j);
			if (c == '\\') {
				if (holds(j + 1, to, '\n')) {
					break;
				}
				j++;
			}
			else if (c == '\n') {
				break;
			}
			else if (c == '$' && closesFormula(j, open, to)) {
				return isAllWhiteSpace(open, j) ? open : j + 1;
			}
		}
		searchedFrom = resumed ? searchedFrom : open;
		searchedTo = resumed ? Math.max(searchedTo, j) : j;
		return open;
	}

	private boolean closesFormula(int j, int open, int to) {
		return j > open && !isFormulaSpace(charAt(j - 1)) && charAt(j - 1) != '\\'
				&& !(j + 1 < to && charAt(j + 1) >= '0' && charAt(j + 1) <= '9');
	}

	private boolean isAllWhiteSpace(int from, int to) {
		for (int i = from; i < to; i++) {
			if (!isWhiteSpace(charAt(i))) {
				return false;
			}
		}
		return true;
	}

	/**
	 * {@code <scheme:...>}. The page hides its brackets, so a word next to one could join the address there: the block
	 * stays as stored unless a space, a round bracket or sentence punctuation separates them.
	 */
	private int autolink(int i, int to) {
		int j = i + 1;
		while (j < to && j - i <= 32 && isSchemeCharacter(charAt(j), j == i + 1)) {
			j++;
		}
		if (j - i < 3 || !holds(j, to, ':')) {
			return i + 1;
		}
		for (j++; j < to; j++) {
			char c = charAt(j);
			if (c == '>') {
				understood.set(i);
				boolean apart = (i == 0 || isOneOf(charAt(i - 1), "("))
						&& (j + 1 == positions.length || isOneOf(charAt(j + 1), ").,;:?"));
				return apart ? j + 1 : UNSURE;
			}
			if (c == '<' || c <= ' ') {
				break;
			}
		}
		return i + 1;
	}

	private static boolean isOneOf(char c, String punctuation) {
		return isMarkdownSpace(c) || c == '\n' || punctuation.indexOf(c) >= 0;
	}

	private static boolean isSchemeCharacter(char c, boolean first) {
		return isAsciiLetter(c) || !first && (c >= '0' && c <= '9' || c == '+' || c == '.' || c == '-');
	}

	// Entities

	/** One reference at a time: a search over the whole string for its end would be quadratic. */
	private int entity(int i, int to) {
		return holds(i + 1, to, '#') ? numericEntity(i, to) : namedEntity(i, to);
	}

	private int namedEntity(int i, int to) {
		StringBuilder reference = new StringBuilder("&");
		int j = i + 1;
		while (j < to && j - i < MAX_ENTITY_LENGTH - 1 && isEntityNameCharacter(charAt(j), j == i + 1)) {
			reference.append(charAt(j++));
		}
		if (j - i < 3 || !holds(j, to, ';')) {
			return i + 1;
		}
		String written = reference.append(';').toString();
		// HtmlUtils knows the names of HTML 4 only
		String decoded = written.equals("&apos;") ? "'" : HtmlUtils.htmlUnescape(written);
		// The page knows more names (HTML5), and some give a letter or an invisible character that joins words
		return decoded.equals(written) ? UNSURE : replace(i, j + 1, decoded);
	}

	private static boolean isEntityNameCharacter(char c, boolean first) {
		return isAsciiLetter(c) || !first && c >= '0' && c <= '9';
	}

	private int numericEntity(int i, int to) {
		int j = i + 2;
		int radix = 10;
		if (holds(j, to, 'x') || holds(j, to, 'X')) {
			radix = 16;
			j++;
		}
		int first = j;
		int maxDigits = radix == 16 ? 6 : 7;
		int codePoint = 0;
		while (j < to && j - first < maxDigits && charAt(j) < 128 && Character.digit(charAt(j), radix) >= 0) {
			codePoint = codePoint * radix + Character.digit(charAt(j++), radix);
		}
		if (j == first || !holds(j, to, ';')) {
			return i + 1;
		}
		boolean valid = codePoint > 0 && codePoint <= Character.MAX_CODE_POINT
				&& !(codePoint >= Character.MIN_SURROGATE && codePoint <= Character.MAX_SURROGATE);
		return replace(i, j + 1, Character.toString(valid ? codePoint : REPLACEMENT));
	}

	/** The decoded text is output and never read again, so it is never markup. */
	private int replace(int from, int to, String text) {
		dropped.set(from, to);
		inserted.put(from, text);
		return to;
	}

	// Emphasis

	private int delimiterRun(Emphasis emphasis, int i, int from, int to, int before, int after) {
		char mark = charAt(i);
		int end = i;
		while (holds(end, to, mark)) {
			end++;
		}
		int last = i == from ? before : codePointBefore(i);
		int next = end == to ? after : codePointAt(end, to);
		boolean leftFlanking = !isMarkdownSpace(next)
				&& (!isPunctuation(next) || isMarkdownSpace(last) || isPunctuation(last));
		boolean rightFlanking = !isMarkdownSpace(last)
				&& (!isPunctuation(last) || isMarkdownSpace(next) || isPunctuation(next));
		boolean canOpen = leftFlanking && (mark == '*' || !rightFlanking || isPunctuation(last));
		boolean canClose = rightFlanking && (mark == '*' || !leftFlanking || isPunctuation(next));
		emphasis.add(mark, i, end - i, canOpen, canClose);
		return end;
	}

	private int codePointBefore(int i) {
		char low = charAt(i - 1);
		if (Character.isLowSurrogate(low) && i >= 2 && Character.isHighSurrogate(charAt(i - 2))) {
			return Character.toCodePoint(charAt(i - 2), low);
		}
		return Character.isSurrogate(low) ? REPLACEMENT : low;
	}

	private int codePointAt(int i, int to) {
		char high = charAt(i);
		if (Character.isHighSurrogate(high) && i + 1 < to && Character.isLowSurrogate(charAt(i + 1))) {
			return Character.toCodePoint(high, charAt(i + 1));
		}
		return Character.isSurrogate(high) ? REPLACEMENT : high;
	}

	// Links and images

	/**
	 * A listed link form at {@code i} gives its label, an image its alt text. Returns the position to go on from, or
	 * {@link #UNSURE} when a form after {@code ](} is not listed, or the page may not show the new-tab hint of a web
	 * link.
	 */
	private int link(int i, int to) {
		boolean image = charAt(i) == '!';
		int open = image ? i + 1 : i;
		if (!holds(open, to, '[')) {
			return i + 1;
		}
		int close = open + 1;
		while (close < to && "[]`$\\<".indexOf(charAt(close)) < 0) {
			close++;
		}
		if (!holds(close, to, ']') || !holds(close + 1, to, '(')) {
			return open + 1;
		}
		int addressStart = close + 2;
		int addressEnd = addressEnd(addressStart, to);
		int end = linkEnd(addressEnd, to);
		boolean web = startsWithIgnoreCase(addressStart, addressEnd, "http://")
				|| startsWithIgnoreCase(addressStart, addressEnd, "https://");
		// An entity could spell the scheme of an address that does not show one
		if (addressEnd == addressStart || end < 0 || !web && holdsBetween(addressStart, addressEnd, '&')) {
			return UNSURE;
		}
		understood.set(close);
		if (!pass(open + 1, close, image ? ' ' : '[', ' ')) {
			return UNSURE;
		}
		dropped.set(i, open + 1);
		dropped.set(close, end);
		// The page shows a hidden new-tab hint after a web link, which the client sends as a space
		if (web && !image) {
			// Without the hint the label joins what follows, so the space must be sure
			if (!showsLetterOrDigit(open + 1, close) || !hasSureHost(addressStart, addressEnd)) {
				return UNSURE;
			}
			inserted.put(close, " ");
		}
		return end;
	}

	/** Whether the reduced label has a letter or digit; the client keeps no link, and so no hint, without a name. */
	private boolean showsLetterOrDigit(int from, int to) {
		for (int i = from; i < to; i++) {
			if (!dropped.get(i) && isVisibleLetterOrDigit(charAt(i))) {
				return true;
			}
			String decoded = inserted.get(i);
			if (decoded != null && decoded.chars().anyMatch(InlineText::isVisibleLetterOrDigit)) {
				return true;
			}
		}
		return false;
	}

	/** The Hangul fillers are letters that show nothing. */
	private static boolean isVisibleLetterOrDigit(int c) {
		return Character.isLetterOrDigit(c) && c != 0x115F && c != 0x1160 && c != 0x3164 && c != 0xFFA0;
	}

	/**
	 * A web address that the client's {@code new URL} surely accepts: a host of ASCII labels, the last one starting with
	 * a letter (else it is read as IPv4) and none in punycode, then perhaps a port of up to four digits.
	 */
	private boolean hasSureHost(int from, int to) {
		int i = from + (charAt(from + 4) == ':' ? "http://".length() : "https://".length());
		int label = i;
		for (; i < to && isHostCharacter(charAt(i)); i++) {
			if (charAt(i) == '.') {
				if (i == label) {
					return false;
				}
				label = i + 1;
			}
		}
		if (label >= i || !isAsciiLetter(charAt(label)) || holdsPunycode(from, i)) {
			return false;
		}
		if (holds(i, to, ':')) {
			int port = ++i;
			while (i < to && i - port < 4 && charAt(i) >= '0' && charAt(i) <= '9') {
				i++;
			}
		}
		return i == to || "/?#".indexOf(charAt(i)) >= 0;
	}

	private static boolean isHostCharacter(char c) {
		return isAsciiLetter(c) || c >= '0' && c <= '9' || c == '.' || c == '-';
	}

	private boolean holdsPunycode(int from, int to) {
		for (int i = from; i + 3 < to; i++) {
			if ((charAt(i) | 0x20) == 'x' && (charAt(i + 1) | 0x20) == 'n' && charAt(i + 2) == '-'
					&& charAt(i + 3) == '-') {
				return true;
			}
		}
		return false;
	}

	private int addressEnd(int i, int to) {
		while (i < to) {
			char c = charAt(i);
			if (isWhiteSpace(c) || Character.isISOControl(c) || "()<>\\".indexOf(c) >= 0) {
				break;
			}
			i++;
		}
		return i;
	}

	/** The position after {@code )} or {@code "title")} at the end of an address, or {@code -1}. */
	private int linkEnd(int i, int to) {
		if (holds(i, to, ')')) {
			return i + 1;
		}
		if (!holds(i, to, ' ') || !holds(i + 1, to, '"')) {
			return -1;
		}
		for (int j = i + 2; j < to; j++) {
			char c = charAt(j);
			if (c == '"') {
				return holds(j + 1, to, ')') ? j + 2 : -1;
			}
			if (c == '\\' || c == '\n') {
				break;
			}
		}
		return -1;
	}

	private boolean startsWithIgnoreCase(int from, int to, String prefix) {
		if (to - from < prefix.length()) {
			return false;
		}
		for (int i = 0; i < prefix.length(); i++) {
			char c = charAt(from + i);
			if ((isAsciiLetter(c) ? (char) (c | 0x20) : c) != prefix.charAt(i)) {
				return false;
			}
		}
		return true;
	}

	private boolean holdsBetween(int from, int to, char c) {
		for (int i = from; i < to; i++) {
			if (charAt(i) == c) {
				return true;
			}
		}
		return false;
	}

	/**
	 * A {@code ](}, {@code ][} or tag-like {@code <} that was not understood, or any other {@code ]} when the string may
	 * define references: the page may hide text there.
	 */
	private boolean holdsUnknownForm() {
		int length = positions.length;
		for (int i = 0; i < length; i++) {
			char c = charAt(i);
			boolean form = c == ']' && (mayDefineReferences || holds(i + 1, length, '(') || holds(i + 1, length, '['))
					|| c == '<' && i + 1 < length && Character.isLetterOrDigit(codePointAt(i + 1, length));
			if (form && !understood.get(i)) {
				return true;
			}
		}
		return false;
	}

	// Characters

	/** What JavaScript's {@code \s} matches. */
	static boolean isWhiteSpace(int c) {
		return isMarkdownSpace(c) || c == 0x2028 || c == 0x2029 || c == 0xFEFF;
	}

	/** White space for the flanking rules, as markdown-it has it. */
	private static boolean isMarkdownSpace(int c) {
		return c >= 0x2000 && c <= 0x200A || c >= 9 && c <= 13 || c == ' ' || c == 0xA0 || c == 0x1680
				|| c == 0x202F || c == 0x205F || c == 0x3000;
	}

	private static boolean isFormulaSpace(char c) {
		return c == ' ' || c == '\t' || c == '\n';
	}

	/** Unicode punctuation or symbol. */
	private static boolean isPunctuation(int c) {
		return switch (Character.getType(c)) {
			case Character.CONNECTOR_PUNCTUATION, Character.DASH_PUNCTUATION, Character.START_PUNCTUATION,
					Character.END_PUNCTUATION, Character.INITIAL_QUOTE_PUNCTUATION,
					Character.FINAL_QUOTE_PUNCTUATION, Character.OTHER_PUNCTUATION, Character.MATH_SYMBOL,
					Character.CURRENCY_SYMBOL, Character.MODIFIER_SYMBOL, Character.OTHER_SYMBOL ->
				true;
			default -> false;
		};
	}

	private static boolean isAsciiPunctuation(char c) {
		return c > ' ' && c < 127 && !isAsciiLetter(c) && !(c >= '0' && c <= '9');
	}

	private static boolean isAsciiLetter(char c) {
		return c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z';
	}
}
