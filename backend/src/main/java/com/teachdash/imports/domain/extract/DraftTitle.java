package com.teachdash.imports.domain.extract;

import com.teachdash.common.OptionalTitle;

import tools.jackson.databind.JsonNode;

/**
 * The item title made of the task line the model answered (content-import R23). The value is page content: nothing of it
 * is logged, and a value that cannot be a title gives null, never an exception.
 */
final class DraftTitle {

	private static final int MAX_LENGTH = 200;
	private static final String CUT_MARK = "\u2026";

	private DraftTitle() {
	}

	/** The title, or null when {@code instruction} gives none. */
	static String of(JsonNode instruction, OptionalTitle titles) {
		try {
			// asked before clean, which answers true for a number
			if (!instruction.isString() || !ExtractionAnswerParser.clean(instruction)) {
				return null;
			}
			String title = titles.normalise(joinedLines(instruction.asString()));
			if (title != null && title.length() > MAX_LENGTH) {
				title = cut(title, titles);
			}
			return titles.errors(title).isEmpty() ? title : null;
		}
		catch (RuntimeException e) {
			// not kept: it may quote the answer, and a bad task line must not cost the item
			return null;
		}
	}

	/**
	 * Each stretch of spaces and line breaks that holds a line break becomes one space. A linear scan, not a regex: a
	 * pattern that starts with spaces is quadratic on a long run of them.
	 */
	private static String joinedLines(String value) {
		StringBuilder joined = new StringBuilder(value.length());
		for (int i = 0; i < value.length();) {
			int end = i;
			boolean lineBreak = false;
			// a CR of a clean value is always followed by LF
			while (end < value.length() && " \r\n".indexOf(value.charAt(end)) >= 0) {
				lineBreak |= value.charAt(end) == '\n';
				end++;
			}
			if (end == i) {
				joined.append(value.charAt(i++));
				continue;
			}
			if (lineBreak) {
				joined.append(' ');
			}
			else {
				joined.append(value, i, end);
			}
			i = end;
		}
		return joined.toString();
	}

	/** At most 200 units with the mark: at the last space that leaves a word, else inside one. */
	private static String cut(String title, OptionalTitle titles) {
		// only a space below index 199 counts: the bound the issue decided
		int end = title.lastIndexOf(' ', MAX_LENGTH - 2);
		while (end > 0 && title.charAt(end - 1) == ' ') {
			end--;
		}
		// no letter or digit before the space: asked of the title rules, not copied from them
		if (end > 0 && titles.errors(title.substring(0, end)).isEmpty()) {
			return title.substring(0, end) + CUT_MARK;
		}
		end = MAX_LENGTH - 1;
		if (Character.isHighSurrogate(title.charAt(end - 1))) {
			end--;
		}
		return title.substring(0, end) + CUT_MARK;
	}
}
