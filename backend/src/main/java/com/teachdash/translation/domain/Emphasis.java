package com.teachdash.translation.domain;

import java.util.Arrays;
import java.util.BitSet;

/**
 * The runs of {@code *} and {@code _} of one block, paired by CommonMark's delimiter stack algorithm. Only the
 * characters that are paired are dropped.
 */
final class Emphasis {

	private static final class Run {

		private final char mark;

		private final int order;

		private final int originalLength;

		private final boolean canOpen;

		private final boolean canClose;

		/** The characters not paired yet: an opener gives them up from its end, a closer from its start. */
		private int start;

		private int length;

		private Run previous;

		private Run next;

		private Run(char mark, int order, int start, int length, boolean canOpen, boolean canClose) {
			this.mark = mark;
			this.order = order;
			this.start = start;
			this.length = length;
			this.originalLength = length;
			this.canOpen = canOpen;
			this.canClose = canClose;
		}
	}

	private Run first;

	private Run last;

	private int count;

	void add(char mark, int start, int length, boolean canOpen, boolean canClose) {
		Run run = new Run(mark, count++, start, length, canOpen, canClose);
		run.previous = last;
		if (last == null) {
			first = run;
		}
		else {
			last.next = run;
		}
		last = run;
	}

	/** Adds the paired characters to {@code dropped}. */
	void pair(BitSet dropped) {
		// The order of the run below which there is no opener, by the kind of closer
		int[] bottom = new int[12];
		Arrays.fill(bottom, -1);
		Run closer = first;
		while (closer != null) {
			if (!closer.canClose) {
				closer = closer.next;
				continue;
			}
			int kind = (closer.mark == '*' ? 0 : 6) + (closer.canOpen ? 3 : 0) + closer.originalLength % 3;
			Run opener = opener(closer, bottom[kind]);
			if (opener == null) {
				bottom[kind] = closer.previous == null ? -1 : closer.previous.order;
				Run next = closer.next;
				if (!closer.canOpen) {
					remove(closer);
				}
				closer = next;
				continue;
			}
			int used = closer.length >= 2 && opener.length >= 2 ? 2 : 1;
			opener.length -= used;
			dropped.set(opener.start + opener.length, opener.start + opener.length + used);
			dropped.set(closer.start, closer.start + used);
			closer.start += used;
			closer.length -= used;
			// The runs between the pair can pair with nothing any more
			opener.next = closer;
			closer.previous = opener;
			if (opener.length == 0) {
				remove(opener);
			}
			if (closer.length == 0) {
				Run next = closer.next;
				remove(closer);
				closer = next;
			}
		}
	}

	private static Run opener(Run closer, int bottom) {
		for (Run opener = closer.previous; opener != null && opener.order > bottom; opener = opener.previous) {
			boolean ruleOfThree = (closer.canOpen || opener.canClose) && closer.originalLength % 3 != 0
					&& (opener.originalLength + closer.originalLength) % 3 == 0;
			if (opener.mark == closer.mark && opener.canOpen && !ruleOfThree) {
				return opener;
			}
		}
		return null;
	}

	private void remove(Run run) {
		if (run.previous == null) {
			first = run.next;
		}
		else {
			run.previous.next = run.next;
		}
		if (run.next == null) {
			last = run.previous;
		}
		else {
			run.next.previous = run.previous;
		}
	}
}
