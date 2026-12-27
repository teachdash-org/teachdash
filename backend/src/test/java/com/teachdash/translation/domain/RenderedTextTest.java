package com.teachdash.translation.domain;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.stream.Stream;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import com.teachdash.translation.support.HostilePatterns;

/** translation R1: the cost of the rendered form, and words it must not make. */
class RenderedTextTest {

	private static final int SHORT = 10_000;

	private static final int LONG = 20_000;

	/**
	 * Counts the units read, without a clock. {@code toString} and {@code subSequence} count as many units as
	 * they take, and a {@code toString} or a {@code subSequence} of the whole source is also counted as a copy of
	 * it, after which reads are out of sight. A copy made char by char is not seen; the review covers that.
	 */
	private static final class Counting implements CharSequence {

		private final String text;

		private long reads;

		private int copies;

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
			if (start == 0 && end == text.length()) {
				copies++;
			}
			return text.substring(start, end);
		}

		@Override
		public String toString() {
			reads += text.length();
			copies++;
			return text;
		}
	}

	private record Rendered(
			String output,
			long reads,
			int copies) {
	}

	private static Rendered render(String text) {
		Counting source = new Counting(text);
		String output = RenderedText.of(source);
		return new Rendered(output, source.reads, source.copies);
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
					() -> assertTrue(small.output().contains("unbreakable"),
							"pattern '" + pattern.getKey() + "': no 'unbreakable' at " + SHORT),
					() -> assertEquals(0, small.copies() + large.copies(),
							"pattern '" + pattern.getKey() + "': toString or whole subSequence of the source"),
					() -> assertTrue(large.output().contains("unbreakable"),
							"pattern '" + pattern.getKey() + "': no 'unbreakable'"),
					() -> assertTrue(large.reads() <= 64L * LONG,
							"pattern '" + pattern.getKey() + "': " + large.reads() + " reads"),
					() -> assertTrue(large.reads() <= 2.2 * small.reads(),
							"pattern '" + pattern.getKey() + "': " + large.reads() + " reads after " + small.reads()));
		});

		assertAll(checks);
	}

	/** A text and a word of no page block and of no stored word, which one rule of the reducer keeps out. */
	private record MadeUp(
			String rule,
			String source,
			String word) {
	}

	@Test
	@DisplayName("[translation/R1-S22] A word is not joined where the page does not join it: found by comparing with "
			+ "the page")
	void aWordThatThePageDoesNotShowIsNotMade() {
		// given
		Stream<MadeUp> cases = Stream.of(
				new MadeUp("unknown entity name", "&caron;b*b*", "bb"),
				new MadeUp("unknown invisible entity name", "b*c&ZeroWidthSpace;a*", "bc"),
				new MadeUp("web link with an empty label", "a*b*[](http://x.example)c", "ab"),
				new MadeUp("web address without a host", "b[a](http://)b", "ba"),
				new MadeUp("autolink next to a word", "*b*b<bp:>", "bb"),
				new MadeUp("autolink before an image", "<ab:b>![a](b)c", "ac"),
				new MadeUp("autolink after U+FEFF", "**c**a\ufeff<bb:>", "ca"),
				new MadeUp("NUL next to emphasis", "b*a\u0000*d", "ba"),
				new MadeUp("quote marks with two indents", "- b\r\r  >*a\n>b*c", "bc"),
				new MadeUp("reference defined elsewhere", "[b]:b\n\n[b]*c*b", "cb"),
				new MadeUp("code span with spaces at both ends", "`a`b` b `", "ab"),
				new MadeUp("heading line that heads a table", "# a*b||*\n-|-|-", "ab"),
				new MadeUp("cell that starts with U+FEFF", " |\ufeff*\u00b0a*b*a|b\n -|-", "aba"),
				new MadeUp("list item of signs only", "  1. ___\n    `d`c", "dc"),
				new MadeUp("email autolink that starts with punctuation", "<*a*b@c.de>", "ab"),
				new MadeUp("web port of five digits", "b[a](http://b.io:99999)b", "ba"),
				new MadeUp("last label of a web host starts with a digit", "b[a](http://1.2.3.999)b", "ba"),
				new MadeUp("user info in a web address", "b[a](http://a.io@)b", "ba"),
				new MadeUp("entity in an address that shows no web scheme", "b[a](&#104;ttp://b.io)b", "bab"),
				new MadeUp("web link labelled with a Hangul filler", "a*b*[\u3164](http://x.example)c", "ab\u3164"),
				new MadeUp("link address that holds brackets", "[h](/u(x)b*c*d)", "bcd"),
				new MadeUp("rule of three for runs that open and close", "un**a*b", "ab"),
				new MadeUp("run lengths that have their own bottom", "*b**a*a**", "ba"),
				new MadeUp("runs between a pair", "_c*c_*", "cc"),
				new MadeUp("table row with a cell too many", "a|b\n-|-\nx|y|e*f*g", "efg"),
				new MadeUp("escaped pipe in a table", "a|b\n-|-\n*x\\|b*c*d", "bcd"),
				new MadeUp("number other than 1 after a paragraph", "*a\n2. b*c*d", "bcd"),
				new MadeUp("list numbers of two indents", "1. *a\n   2. b*c*d", "bcd"),
				new MadeUp("bullet and number in one list", "- *a\n  2. b*c*d", "bcd"),
				new MadeUp("more than four spaces after a marker", "-      b*c*d", "bcd"),
				new MadeUp("indented text above a list", "    a*b*c\n- d", "abc"),
				new MadeUp("list item whose text is a heading", "- # *a\n  b*c*d", "bc"),
				new MadeUp("quote that holds a list", "> *a\n> - b*c*d", "bc"),
				new MadeUp("backtick in the opening line of a fence", "``` `\n```\n\nb*c*d", "bcd"),
				new MadeUp("closing fence shorter than the opening", "````\n```\n\nb*c*d", "bcd"),
				new MadeUp("text after a closing fence", "```\n```x\n\nb*c*d", "bcd"),
				new MadeUp("bracket in a link address", "b[a](()", "ba"),
				new MadeUp("supplementary letter next to an underscore", "_a_\ud835\udc00", "a\ud835\udc00"),
				new MadeUp("reference to an invalid code point", "b&#0;d", "bd"));

		// when, then
		assertAll(cases.map(made -> () -> {
			String rendered = RenderedText.of(made.source());
			assertFalse(TranslationWords.of(TranslationWords.clean(rendered)).contains(made.word()),
					made.rule() + ": " + made.word());
		}));
	}

	@Test
	@DisplayName("[translation/R1-S16] A web link to a host that the page may refuse stays as stored")
	void aWebLinkToAHostThatThePageMayRefuseStaysAsStored() {
		// given: punycode, an empty label and a host that is not ASCII, which only some browsers may refuse
		Stream<String> sources = Stream.of("b[a](http://xn--a)b", "b[a](http://a..io)b", "b[a](http://\u00e9.io)b");

		// when, then
		assertAll(sources.map(source -> () -> assertEquals(source, RenderedText.of(source))));
	}

	@Test
	@DisplayName("[translation/R1-S16] A link with a line break in its title stays as stored")
	void aLinkWithALineBreakInItsTitleStaysAsStored() {
		// given
		String source = "[a](/b \"x\ny\")c";

		// when, then
		assertEquals(source, assertDoesNotThrow(() -> RenderedText.of(source)));
	}
}
