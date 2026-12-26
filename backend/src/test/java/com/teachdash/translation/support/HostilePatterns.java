package com.teachdash.translation.support;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.IntFunction;

/**
 * Markdown that is hostile to a reducer: one repeated pattern, ending in a paragraph with a split word. No pattern
 * holds three backticks or tildes, which would make that paragraph literal.
 */
public final class HostilePatterns {

	private static final String LAST_PARAGRAPH = "\n\nun*break*able";

	private HostilePatterns() {
	}

	/** Each pattern by name; the function gives a text of exactly the given number of UTF-16 units. */
	public static Map<String, IntFunction<String>> all() {
		Map<String, IntFunction<String>> patterns = new LinkedHashMap<>();
		for (String unit : new String[] { "` ", "`` ", "\\`` ", "$a ", "$$ ", "[", "[](", "[a](x \"", "![", "<", "*a ",
				"a* ",
				"_a ", "*a_ ", "&", "&#", "\\", "|", "<a ", "](" }) {
			patterns.put(unit, length -> repeated(unit, length));
		}
		for (String marker : new String[] { "# ", "- ", "> " }) {
			patterns.put(marker + "lines", length -> lines(marker + "a", "\n", marker + "a\n", length));
		}
		patterns.put("table rows", length -> lines("| a", " |\n| --- |\n", "| a |\n", length));
		return patterns;
	}

	private static String repeated(String unit, int length) {
		int room = length - LAST_PARAGRAPH.length();
		return unit.repeat(room / unit.length() + 1).substring(0, room) + LAST_PARAGRAPH;
	}

	/** Whole lines only: a cut line could change the shape, so the rest of the length widens the first line. */
	private static String lines(String start, String end, String line, int length) {
		int room = length - LAST_PARAGRAPH.length() - start.length() - end.length();
		return start + "a".repeat(room % line.length()) + end + line.repeat(room / line.length()) + LAST_PARAGRAPH;
	}
}
