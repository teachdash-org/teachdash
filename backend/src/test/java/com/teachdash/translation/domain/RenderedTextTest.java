package com.teachdash.translation.domain;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.stream.Stream;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import com.teachdash.translation.support.HostilePatterns;

/** translation R1: the cost of the rendered form. */
class RenderedTextTest {

	private static final int SHORT = 10_000;

	private static final int LONG = 20_000;

	/**
	 * Counts the units read, without a clock. A read that leaves the sequence through {@code toString} or
	 * {@code subSequence} counts as many units as it takes; {@code chars} reads through {@code charAt}.
	 */
	private static final class Counting implements CharSequence {

		private final String text;

		private long reads;

		private Counting(String text) {
			this.text = text;
		}

		@Override
		public int length() {
			return text.length();
		}

		@Override
		public char charAt(int index) {
			reads++;
			return text.charAt(index);
		}

		@Override
		public CharSequence subSequence(int start, int end) {
			reads += end - start;
			return text.substring(start, end);
		}

		@Override
		public String toString() {
			reads += text.length();
			return text;
		}
	}

	private record Rendered(
			String output,
			long reads) {
	}

	private static Rendered render(String text) {
		Counting source = new Counting(text);
		String output = RenderedText.of(source);
		return new Rendered(output, source.reads);
	}

	@Test
	@DisplayName("[translation/R1-S24] Rendering hostile Markdown does bounded work")
	void renderingHostileMarkdownDoesBoundedWork() {
		// given
		Stream<Executable> checks = HostilePatterns.all().entrySet().stream().map(pattern -> {
			String shorter = pattern.getValue().apply(SHORT);
			String longer = pattern.getValue().apply(LONG);
			assertEquals(SHORT, shorter.length(), pattern.getKey());
			assertEquals(LONG, longer.length(), pattern.getKey());

			// when
			Rendered small = render(shorter);
			Rendered large = render(longer);

			// then
			return () -> assertAll("pattern '" + pattern.getKey() + "'",
					() -> assertTrue(large.output().contains("unbreakable"),
							"pattern '" + pattern.getKey() + "': no 'unbreakable'"),
					() -> assertTrue(large.reads() <= 64L * LONG,
							"pattern '" + pattern.getKey() + "': " + large.reads() + " reads"),
					() -> assertTrue(large.reads() <= 2.2 * small.reads(),
							"pattern '" + pattern.getKey() + "': " + large.reads() + " reads after " + small.reads()));
		});

		assertAll(checks);
	}
}
