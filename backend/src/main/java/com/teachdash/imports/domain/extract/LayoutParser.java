package com.teachdash.imports.domain.extract;

import java.awt.Rectangle;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import com.teachdash.imports.domain.CropRect;

import tools.jackson.databind.JsonNode;

/**
 * Reads the model's answer {@code {"blocks": [{type, rect}]}} into the blocks of one page. The answer is untrusted text:
 * a rejected one gives an empty result, never an exception, and nothing of it is logged. Areas, overlap and centres are
 * computed in whole numbers on the pixel rectangles of the page.
 */
final class LayoutParser {

	/** A side above this is in pixels or percent, not a fraction. */
	private static final double MAX_SIDE = 2;

	/** A block of the page; the type is null when it is no code of an extractor. */
	record Block(
			CropRect rect,
			String type) {
	}

	private record Placed(
			Block block,
			Rectangle pixels) {

		long area() {
			return (long) pixels.width * pixels.height;
		}

		/** Twice the centre, to stay in whole numbers. */
		long doubledCentreY() {
			return 2L * pixels.y + pixels.height;
		}
	}

	private LayoutParser() {
	}

	/**
	 * The blocks in reading order, empty for an empty list. No result when the answer is not an object with a
	 * {@code blocks} array, or when the array has entries and none of them can be used.
	 */
	static Optional<List<Block>> parse(
			String answer, int pageWidth, int pageHeight, int maxBlocks, Set<String> types) {
		JsonNode entries;
		try {
			entries = AnswerJson.read(answer).path("blocks");
		}
		catch (RuntimeException e) {
			// not kept: its message and trace may quote the answer
			return Optional.empty();
		}
		if (!entries.isArray()) {
			return Optional.empty();
		}
		List<Placed> usable = new ArrayList<>();
		// cut first: the overlap step below is quadratic
		for (int i = 0; i < Math.min(entries.size(), maxBlocks); i++) {
			placed(entries.get(i), pageWidth, pageHeight, types).ifPresent(usable::add);
		}
		if (usable.isEmpty() && !entries.isEmpty()) {
			return Optional.empty();
		}
		List<Placed> kept = withoutOverlaps(withoutPageSized(usable, (long) pageWidth * pageHeight));
		return Optional.of(inReadingOrder(kept).stream().map(Placed::block).toList());
	}

	/** The entry with its rectangle clamped to the page, or nothing when the rectangle cannot be used. */
	private static Optional<Placed> placed(JsonNode entry, int pageWidth, int pageHeight, Set<String> types) {
		JsonNode rect = entry.path("rect");
		double x = number(rect.path("x"));
		double y = number(rect.path("y"));
		double width = number(rect.path("width"));
		double height = number(rect.path("height"));
		if (!Double.isFinite(x) || !Double.isFinite(y) || !isSide(width) || !isSide(height)) {
			return Optional.empty();
		}
		double left = Math.max(0, x);
		double top = Math.max(0, y);
		double right = Math.min(1, x + width);
		double bottom = Math.min(1, y + height);
		if (left >= right || top >= bottom) {
			return Optional.empty();
		}
		CropRect clamped = new CropRect(left, top, right - left, bottom - top);
		Rectangle pixels = clamped.pixels(pageWidth, pageHeight);
		if (pixels.width < CropRect.MIN_SIDE || pixels.height < CropRect.MIN_SIDE) {
			return Optional.empty();
		}
		JsonNode type = entry.path("type");
		String code = type.isString() && types.contains(type.asString()) ? type.asString() : null;
		return Optional.of(new Placed(new Block(clamped, code), pixels));
	}

	/** NaN for anything that is not a JSON number. */
	private static double number(JsonNode node) {
		return node.isNumber() ? node.numberValue().doubleValue() : Double.NaN;
	}

	private static boolean isSide(double side) {
		return side > 0 && side <= MAX_SIDE;
	}

	/** Drops the blocks over 90% of the page when at least two others are not. */
	private static List<Placed> withoutPageSized(List<Placed> blocks, long pageArea) {
		List<Placed> smaller = blocks.stream().filter(block -> block.area() * 10 <= pageArea * 9).toList();
		return smaller.size() >= 2 ? smaller : blocks;
	}

	/** Largest first, a block goes when over half of the smaller area lies on a kept one. The order stays. */
	private static List<Placed> withoutOverlaps(List<Placed> blocks) {
		List<Placed> kept = new ArrayList<>();
		blocks.stream()
				.sorted(Comparator.comparingLong(Placed::area).reversed())
				.forEach(block -> {
					if (kept.stream().noneMatch(other -> overlaps(block, other))) {
						kept.add(block);
					}
				});
		return blocks.stream().filter(block -> kept.stream().anyMatch(other -> other == block)).toList();
	}

	private static boolean overlaps(Placed a, Placed b) {
		Rectangle common = a.pixels().intersection(b.pixels());
		if (common.isEmpty()) {
			return false;
		}
		return 2L * common.width * common.height > Math.min(a.area(), b.area());
	}

	/** Rows by centre, each left to right. Rows, because a comparator with a tolerance is not transitive. */
	private static List<Placed> inReadingOrder(List<Placed> blocks) {
		List<Placed> waiting = new ArrayList<>(blocks);
		waiting.sort(Comparator.comparingLong(Placed::doubledCentreY));
		List<Placed> ordered = new ArrayList<>();
		while (!waiting.isEmpty()) {
			Placed first = waiting.getFirst();
			List<Placed> row = waiting.stream()
					.filter(block -> Math.abs(block.doubledCentreY() - first.doubledCentreY()) <= first.pixels().height)
					.sorted(Comparator.comparingInt(block -> block.pixels().x))
					.toList();
			ordered.addAll(row);
			waiting.removeIf(block -> row.stream().anyMatch(other -> other == block));
		}
		return ordered;
	}
}
