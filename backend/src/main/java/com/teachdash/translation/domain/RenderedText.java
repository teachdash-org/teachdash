package com.teachdash.translation.domain;

import java.util.ArrayList;
import java.util.BitSet;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * The words of a Markdown string as the page shows them, for the match of a selection's context. It is no full
 * Markdown renderer: whatever it does not surely understand stays as stored, which can only refuse a context.
 *
 * <p>The unit is a run of lines between blank lines. The source is read in place through {@code charAt} and
 * {@code length}, never copied, so that the cost stays linear and can be counted; the result is built once. The inline
 * content of a block is read by {@link InlineText}.
 */
public final class RenderedText {

	/** A line without its line break. */
	private record Line(
			int start,
			int end) {
	}

	/** A list marker line: {@code delimiter} is {@code 0} for a bullet, else {@code .} or {@code )}. */
	private record Marker(
			int indent,
			char delimiter,
			int number,
			int textStart) {
	}

	private final CharSequence source;

	private final BitSet dropped = new BitSet();

	private final Map<Integer, String> inserted = new HashMap<>();

	/** Whether a reference definition may stand anywhere, so that brackets in another block may be a link. */
	private final boolean mayDefineReferences;

	private RenderedText(CharSequence source) {
		this.source = source;
		this.mayDefineReferences = contains(0, source.length(), "]:");
	}

	public static String of(CharSequence source) {
		RenderedText text = new RenderedText(source);
		text.reduceRuns(text.lines());
		return text.output();
	}

	private List<Line> lines() {
		List<Line> lines = new ArrayList<>();
		int length = source.length();
		int start = 0;
		for (int i = 0; i < length; i++) {
			char c = source.charAt(i);
			if (c == '\n' || c == '\r') {
				lines.add(new Line(start, i));
				if (c == '\r' && i + 1 < length && source.charAt(i + 1) == '\n') {
					i++;
				}
				start = i + 1;
			}
		}
		lines.add(new Line(start, length));
		return lines;
	}

	private String output() {
		int length = source.length();
		StringBuilder out = new StringBuilder(length);
		for (int i = 0; i < length; i++) {
			String insertion = inserted.get(i);
			if (insertion != null) {
				out.append(insertion);
			}
			if (!dropped.get(i)) {
				out.append(source.charAt(i));
			}
		}
		return out.toString();
	}

	// Runs and fences

	private void reduceRuns(List<Line> lines) {
		int from = 0;
		while (from < lines.size()) {
			if (isBlank(lines.get(from))) {
				from++;
				continue;
			}
			int to = runEnd(lines, from);
			if (!holdsFenceSign(lines, from, to)) {
				reduceRun(lines.subList(from, to));
				from = to;
				continue;
			}
			int afterFence = endOfFence(lines, from);
			if (afterFence < 0) {
				return;
			}
			from = afterFence;
		}
	}

	private int runEnd(List<Line> lines, int from) {
		int to = from;
		while (to < lines.size() && !isBlank(lines.get(to))) {
			to++;
		}
		return to;
	}

	/** Only spaces and tabs. */
	private boolean isBlank(Line line) {
		for (int i = line.start(); i < line.end(); i++) {
			char c = source.charAt(i);
			if (c != ' ' && c != '\t') {
				return false;
			}
		}
		return true;
	}

	private boolean holdsFenceSign(List<Line> lines, int from, int to) {
		if (from == to) {
			return false;
		}
		int end = lines.get(to - 1).end();
		int start = lines.get(from).start();
		return contains(start, end, "```") || contains(start, end, "~~~");
	}

	/**
	 * The line after the fence that opens the run at {@code from} and after the rest of its closing line's run, or
	 * {@code -1} when everything from the run on stays literal: the page may not end the fence where it seems to.
	 */
	private int endOfFence(List<Line> lines, int from) {
		Line opening = lines.get(from);
		int start = opening.start();
		char sign = start < opening.end() ? source.charAt(start) : ' ';
		int length = rowEnd(start, opening.end(), sign) - start;
		if ((sign != '`' && sign != '~') || length < 3
				|| sign == '`' && contains(start + length, opening.end(), "`")) {
			return -1;
		}
		for (int i = from + 1; i < lines.size(); i++) {
			if (isClosingLine(lines.get(i), sign, length)) {
				int to = runEnd(lines, i + 1);
				return holdsFenceSign(lines, i + 1, to) ? -1 : to;
			}
		}
		return -1;
	}

	private boolean isClosingLine(Line line, char sign, int openingLength) {
		int start = afterSpaces(line.start(), line.end());
		int end = rowEnd(start, line.end(), sign);
		if (start - line.start() > 3 || end - start < openingLength) {
			return false;
		}
		return isBlank(new Line(end, line.end()));
	}

	// One run

	private void reduceRun(List<Line> run) {
		int start = run.getFirst().start();
		int end = run.getLast().end();
		if (contains(start, end, "$$") || contains(start, end, "]:") || contains(start, end, "\t")) {
			return;
		}
		int headings = 0;
		while (headings < run.size() && headingTextStart(run.get(headings)) >= 0 && !mayHeadTable(run, headings)) {
			Line heading = run.get(headings++);
			reduceBlock(List.of(new Line(headingTextStart(heading), heading.end())));
		}
		if (headings < run.size()) {
			reduceShape(run.subList(headings, run.size()));
		}
	}

	/** A line with a pipe above a sign line may be a table header on the page, whatever it starts with. */
	private boolean mayHeadTable(List<Line> run, int at) {
		Line line = run.get(at);
		return at + 1 < run.size() && isSignLine(run.get(at + 1)) && contains(line.start(), line.end(), "|");
	}

	private void reduceShape(List<Line> lines) {
		boolean table = isTable(lines);
		for (int i = 0; i < lines.size(); i++) {
			if (!(table && i == 1) && isSignLine(lines.get(i))) {
				return;
			}
		}
		if (table) {
			reduceTable(lines);
		}
		else if (lines.stream().allMatch(line -> quoteTextStart(line) >= 0)) {
			reduceQuote(lines);
		}
		else if (lines.stream().allMatch(this::isPlain)) {
			reduceParagraph(lines);
		}
		else {
			reduceList(lines);
		}
	}

	/** Where the text of a heading line starts, or {@code -1}. */
	private int headingTextStart(Line line) {
		int start = afterSpaces(line.start(), line.end());
		int end = rowEnd(start, line.end(), '#');
		if (start - line.start() > 3 || end == start || end - start > 6 || !holds(end, line.end(), ' ')) {
			return -1;
		}
		return end + 1;
	}

	/** Only the characters of setext underlines, thematic breaks and delimiter rows; in a quote, after its mark. */
	private boolean isSignLine(Line line) {
		int quoted = quoteTextStart(line);
		return holdsSignsOnly(quoted >= 0 ? quoted : line.start(), line.end());
	}

	private boolean holdsSignsOnly(int start, int end) {
		boolean sign = false;
		for (int i = start; i < end; i++) {
			char c = source.charAt(i);
			if (c != ' ') {
				if ("=-*_+|:".indexOf(c) < 0) {
					return false;
				}
				sign = true;
			}
		}
		return sign;
	}

	/** After its leading spaces it does not start with a heading mark, a quote mark or a list marker. */
	private boolean isPlain(Line line) {
		return startsPlain(afterSpaces(line.start(), line.end()), line.end());
	}

	private boolean startsPlain(int start, int end) {
		return !holds(start, end, '#') && !holds(start, end, '>') && markerEnd(start, end) < 0;
	}

	private int indent(Line line) {
		return afterSpaces(line.start(), line.end()) - line.start();
	}

	// Paragraph

	private void reduceParagraph(List<Line> lines) {
		if (indent(lines.getFirst()) <= 3) {
			reduceBlock(withoutIndent(lines));
		}
	}

	private List<Line> withoutIndent(List<Line> lines) {
		return lines.stream().map(line -> new Line(afterSpaces(line.start(), line.end()), line.end())).toList();
	}

	// List

	private void reduceList(List<Line> lines) {
		List<Integer> items = new ArrayList<>();
		List<Marker> markers = new ArrayList<>();
		for (int i = 0; i < lines.size(); i++) {
			Marker marker = itemMarker(lines.get(i));
			if (marker != null) {
				items.add(i);
				markers.add(marker);
			}
			else if (!isPlain(lines.get(i))) {
				return;
			}
		}
		if (items.isEmpty() || !oneList(markers, items.getFirst() > 0)
				|| items.getFirst() > 0 && indent(lines.getFirst()) > 3) {
			return;
		}
		if (items.getFirst() > 0) {
			reduceBlock(withoutIndent(lines.subList(0, items.getFirst())));
		}
		for (int i = 0; i < items.size(); i++) {
			int item = items.get(i);
			int next = i + 1 < items.size() ? items.get(i + 1) : lines.size();
			List<Line> block = new ArrayList<>();
			block.add(new Line(markers.get(i).textStart(), lines.get(item).end()));
			block.addAll(withoutIndent(lines.subList(item + 1, next)));
			reduceBlock(block);
		}
	}

	/** Bullets, or numbers of one delimiter and indent; a number other than 1 cannot interrupt a paragraph. */
	private static boolean oneList(List<Marker> markers, boolean interrupts) {
		Marker first = markers.getFirst();
		if (first.delimiter() == 0) {
			return markers.stream().allMatch(marker -> marker.delimiter() == 0);
		}
		return (!interrupts || first.number() == 1) && markers.stream()
				.allMatch(marker -> marker.delimiter() == first.delimiter() && marker.indent() == first.indent());
	}

	/**
	 * The marker of a line that starts a list item with text, or {@code null}. Text of signs only may be a thematic
	 * break in the item, after which the next line need not continue the item.
	 */
	private Marker itemMarker(Line line) {
		int start = afterSpaces(line.start(), line.end());
		int markerEnd = markerEnd(start, line.end());
		if (start - line.start() > 3 || markerEnd < 0) {
			return null;
		}
		int text = afterSpaces(markerEnd, line.end());
		if (text - markerEnd < 1 || text - markerEnd > 4 || text == line.end() || !startsPlain(text, line.end())
				|| holdsSignsOnly(text, line.end())) {
			return null;
		}
		int number = 0;
		for (int i = start; i < markerEnd - 1; i++) {
			number = number * 10 + source.charAt(i) - '0';
		}
		char delimiter = isDigit(source.charAt(start)) ? source.charAt(markerEnd - 1) : 0;
		return new Marker(start - line.start(), delimiter, number, text);
	}

	/** The position after a list marker at {@code start}, or {@code -1}. */
	private int markerEnd(int start, int end) {
		int i = start;
		if (holds(i, end, '-') || holds(i, end, '*') || holds(i, end, '+')) {
			i++;
		}
		else {
			while (i < end && i - start < 9 && isDigit(source.charAt(i))) {
				i++;
			}
			if (i == start || !(holds(i, end, '.') || holds(i, end, ')'))) {
				return -1;
			}
			i++;
		}
		return i == end || holds(i, end, ' ') ? i : -1;
	}

	// Quote

	/** Where the text of a quote line starts, or {@code -1}. */
	private int quoteTextStart(Line line) {
		int mark = afterSpaces(line.start(), line.end());
		if (mark - line.start() > 3 || !holds(mark, line.end(), '>')) {
			return -1;
		}
		return holds(mark + 1, line.end(), ' ') ? mark + 2 : mark + 1;
	}

	/**
	 * Lines without text separate parts, and each part is a paragraph. The marks have one indent: after a list item,
	 * a line with another indent may belong to another quote.
	 */
	private void reduceQuote(List<Line> lines) {
		if (lines.stream().mapToInt(this::indent).distinct().count() > 1) {
			return;
		}
		List<List<Line>> parts = new ArrayList<>();
		List<Line> part = new ArrayList<>();
		for (Line line : lines) {
			Line text = new Line(quoteTextStart(line), line.end());
			if (!isBlank(text)) {
				part.add(text);
			}
			else if (!part.isEmpty()) {
				parts.add(part);
				part = new ArrayList<>();
			}
		}
		if (!part.isEmpty()) {
			parts.add(part);
		}
		boolean paragraphs = parts.stream()
				.allMatch(text -> indent(text.getFirst()) <= 3 && text.stream().allMatch(this::isPlain));
		if (paragraphs) {
			parts.forEach(this::reduceParagraph);
		}
	}

	// Table

	/** Header and delimiter row, with every line a row of as many cells and the same indent. */
	private boolean isTable(List<Line> lines) {
		if (lines.size() < 2) {
			return false;
		}
		Line delimiterRow = lines.get(1);
		List<Line> delimiters = cells(delimiterRow);
		if (!delimiters.stream().allMatch(this::isDelimiterCell)) {
			return false;
		}
		int indent = indent(lines.getFirst());
		return indent <= 3 && lines.stream().allMatch(line -> indent(line) == indent
				&& isPlain(line)
				&& !hasOuterWhiteSpace(line)
				&& contains(line.start(), line.end(), "|")
				&& !contains(line.start(), line.end(), "\\|")
				&& cells(line).size() == delimiters.size());
	}

	/** The line without outer spaces and one outer pipe at each end, split at every pipe. */
	private List<Line> cells(Line line) {
		int start = afterSpaces(line.start(), line.end());
		int end = beforeSpaces(start, line.end());
		if (holds(start, end, '|')) {
			start++;
		}
		if (end > start && source.charAt(end - 1) == '|') {
			end--;
		}
		List<Line> cells = new ArrayList<>();
		for (int i = start; i < end; i++) {
			if (source.charAt(i) == '|') {
				cells.add(new Line(start, i));
				start = i + 1;
			}
		}
		cells.add(new Line(start, end));
		return cells;
	}

	private boolean isDelimiterCell(Line cell) {
		int i = afterSpaces(cell.start(), cell.end());
		if (holds(i, cell.end(), ':')) {
			i++;
		}
		int dashes = rowEnd(i, cell.end(), '-');
		if (dashes == i) {
			return false;
		}
		int end = holds(dashes, cell.end(), ':') ? dashes + 1 : dashes;
		return afterSpaces(end, cell.end()) == cell.end();
	}

	private boolean hasOuterWhiteSpace(Line line) {
		int start = afterSpaces(line.start(), line.end());
		int end = beforeSpaces(start, line.end());
		return start < end && (InlineText.isWhiteSpace(source.charAt(start))
				|| InlineText.isWhiteSpace(source.charAt(end - 1)));
	}

	private void reduceTable(List<Line> lines) {
		for (int i = 0; i < lines.size(); i++) {
			if (i != 1) {
				cells(lines.get(i)).forEach(cell -> reduceBlock(List.of(cell)));
			}
		}
	}

	// A block

	/** Reduces the inline content of one block, given as the parts of its lines. */
	private void reduceBlock(List<Line> lines) {
		int length = lines.size() - 1;
		for (Line line : lines) {
			length += line.end() - line.start();
		}
		int[] positions = new int[length];
		int at = 0;
		for (int part = 0; part < lines.size(); part++) {
			Line line = lines.get(part);
			if (part > 0) {
				positions[at++] = InlineText.LINE_BREAK;
			}
			for (int i = line.start(); i < line.end(); i++) {
				positions[at++] = i;
			}
		}
		new InlineText(source, positions, mayDefineReferences).reduce(dropped, inserted);
	}

	// Searches in the source

	private boolean holds(int at, int end, char c) {
		return at < end && source.charAt(at) == c;
	}

	private boolean contains(int start, int end, String sought) {
		for (int i = start; i + sought.length() <= end; i++) {
			int matched = 0;
			while (matched < sought.length() && source.charAt(i + matched) == sought.charAt(matched)) {
				matched++;
			}
			if (matched == sought.length()) {
				return true;
			}
		}
		return false;
	}

	/** The end of the row of {@code c} that starts at {@code start}. */
	private int rowEnd(int start, int end, char c) {
		int i = start;
		while (holds(i, end, c)) {
			i++;
		}
		return i;
	}

	private int afterSpaces(int start, int end) {
		return rowEnd(start, end, ' ');
	}

	private int beforeSpaces(int start, int end) {
		int i = end;
		while (i > start && source.charAt(i - 1) == ' ') {
			i--;
		}
		return i;
	}

	private static boolean isDigit(char c) {
		return c >= '0' && c <= '9';
	}
}
