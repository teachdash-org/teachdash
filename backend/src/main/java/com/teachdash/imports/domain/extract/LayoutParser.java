package com.teachdash.imports.domain.extract;

import java.awt.Rectangle;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import com.teachdash.imports.domain.CropRect;

import tools.jackson.databind.JsonNode;

/**
 * Reads the model's answer {@code {"blocks": [{type, rect, continues}]}} into the blocks of one page;
 * {@code continues} is optional and holds where the block goes on. The answer is untrusted text: a rejected one gives an
 * empty result, never an exception, and nothing of it is logged. Areas, overlap and order are computed in whole numbers
 * on the pixel rectangles of the page.
 */
final class LayoutParser {

	/** A side above this is in pixels or percent, not a fraction. */
	private static final double MAX_SIDE = 2;

	/**
	 * A block of the page; {@code continues} is null when it does not go on elsewhere, the type when it is no code of an
	 * extractor.
	 */
	record Block(
			CropRect rect,
			CropRect continues,
			String type) {
	}

	/** The blocks in reading order, and what became of the continuations: two numbers for the log. */
	record Parsed(
			List<Block> blocks,
			int ignoredContinuations,
			int droppedByContinuations) {
	}

	/** A usable rectangle, clamped to the page, in fractions and in pixels. */
	private record Area(
			CropRect rect,
			Rectangle pixels) {

		long size() {
			return (long) pixels.width * pixels.height;
		}
	}

	/** A usable entry; {@code substituted} says that {@code rect} is its continuation, for want of a usable rect. */
	private record Placed(
			Area rect,
			Area continues,
			boolean substituted,
			String type) {

		Placed withContinues(Area other) {
			return new Placed(rect, other, substituted, type);
		}

		/** What the model listed. */
		List<Rectangle> rectangles() {
			return continues == null ? List.of(rect.pixels()) : List.of(rect.pixels(), continues.pixels());
		}

		long listedArea() {
			return rect.size() + (continues == null ? 0 : continues.size());
		}

		/** Twice the centre, to stay in whole numbers. */
		long doubledCentreX() {
			return 2L * rect.pixels().x + rect.pixels().width;
		}

		long doubledCentreY() {
			return 2L * rect.pixels().y + rect.pixels().height;
		}
	}

	/** A block that stays, with the rectangles of its continuation side: the listed one and those it absorbed. */
	private record Kept(
			Placed block,
			List<Rectangle> continuation) {
	}

	/** The kept block a rectangle lies on, and whether on its continuation side. */
	private record Cover(
			Kept kept,
			boolean continuationSide) {
	}

	private record Overlapped(
			List<Placed> blocks,
			int droppedByContinuations) {
	}

	private LayoutParser() {
	}

	/**
	 * The blocks in reading order, none for an empty list. No result when the answer is not an object with a
	 * {@code blocks} array, or when the array has entries and none of them can be used.
	 */
	static Optional<Parsed> parse(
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
		long pageArea = (long) pageWidth * pageHeight;
		List<Placed> usable = new ArrayList<>();
		int ignored = 0;
		// cut first: the steps below are quadratic
		for (int i = 0; i < Math.min(entries.size(), maxBlocks); i++) {
			JsonNode entry = entries.get(i);
			Area rect = area(entry.path("rect"), pageWidth, pageHeight);
			JsonNode given = entry.path("continues");
			Area continues = area(given, pageWidth, pageHeight);
			if (continues == null && !given.isMissingNode() && !given.isNull()) {
				ignored++;
			}
			if (rect != null) {
				usable.add(new Placed(rect, continues, false, type(entry, types)));
			}
			else if (continues != null) {
				usable.add(new Placed(continues, null, true, type(entry, types)));
			}
		}
		ignored += dropInsideOrPageSized(usable, pageArea);
		ignored += dropOverOthers(usable);
		if (usable.isEmpty() && !entries.isEmpty()) {
			return Optional.empty();
		}
		Overlapped overlapped = withoutOverlaps(withoutPageSized(usable, pageArea), pageWidth, pageHeight);
		List<Block> blocks = inReadingOrder(overlapped.blocks(), pageWidth)
				.stream()
				.map(block -> new Block(block.rect().rect(),
						block.continues() == null ? null : block.continues().rect(), block.type()))
				.toList();
		return Optional.of(new Parsed(blocks, ignored, overlapped.droppedByContinuations()));
	}

	/** The rectangle clamped to the page, or null when it cannot be used. */
	private static Area area(JsonNode rect, int pageWidth, int pageHeight) {
		double x = number(rect.path("x"));
		double y = number(rect.path("y"));
		double width = number(rect.path("width"));
		double height = number(rect.path("height"));
		if (!Double.isFinite(x) || !Double.isFinite(y) || !isSide(width) || !isSide(height)) {
			return null;
		}
		double left = Math.max(0, x);
		double top = Math.max(0, y);
		double right = Math.min(1, x + width);
		double bottom = Math.min(1, y + height);
		if (left >= right || top >= bottom) {
			return null;
		}
		CropRect clamped = new CropRect(left, top, right - left, bottom - top);
		Rectangle pixels = clamped.pixels(pageWidth, pageHeight);
		if (pixels.width < CropRect.MIN_SIDE || pixels.height < CropRect.MIN_SIDE) {
			return null;
		}
		return new Area(clamped, pixels);
	}

	private static String type(JsonNode entry, Set<String> types) {
		JsonNode type = entry.path("type");
		return type.isString() && types.contains(type.asString()) ? type.asString() : null;
	}

	/** NaN for anything that is not a JSON number. */
	private static double number(JsonNode node) {
		return node.isNumber() ? node.numberValue().doubleValue() : Double.NaN;
	}

	private static boolean isSide(double side) {
		return side > 0 && side <= MAX_SIDE;
	}

	private static boolean isPageSized(Area area, long pageArea) {
		return area.size() * 10 > pageArea * 9;
	}

	/**
	 * Removes a continuation that lies inside its own rect, and one over 90% of the page beside two blocks that are not.
	 * The count of the second kind.
	 */
	private static int dropInsideOrPageSized(List<Placed> blocks, long pageArea) {
		long smaller = blocks.stream().filter(block -> !isPageSized(block.rect(), pageArea)).count();
		int ignored = 0;
		for (int i = 0; i < blocks.size(); i++) {
			Placed block = blocks.get(i);
			if (block.continues() == null) {
				continue;
			}
			if (block.rect().pixels().contains(block.continues().pixels())) {
				blocks.set(i, block.withContinues(null));
			}
			else if (smaller >= 2 && isPageSized(block.continues(), pageArea)) {
				blocks.set(i, block.withContinues(null));
				ignored++;
			}
		}
		return ignored;
	}

	/**
	 * Removes each continuation that covers two or more other blocks, with the block itself when the continuation was its
	 * only rectangle. All are judged before the first one goes. The count of them.
	 */
	private static int dropOverOthers(List<Placed> blocks) {
		List<Placed> before = List.copyOf(blocks);
		blocks.clear();
		int ignored = 0;
		for (Placed block : before) {
			Area continuation = block.substituted() ? block.rect() : block.continues();
			boolean overOthers = continuation != null && before.stream()
					.filter(other -> other != block)
					.filter(other -> other.rectangles()
							.stream()
							.allMatch(rectangle -> mostlyOn(rectangle, continuation.pixels())))
					.count() >= 2;
			if (!overOthers) {
				blocks.add(block);
				continue;
			}
			ignored++;
			if (!block.substituted()) {
				blocks.add(block.withContinues(null));
			}
		}
		return ignored;
	}

	/** Drops the blocks over 90% of the page when at least two others are not. */
	private static List<Placed> withoutPageSized(List<Placed> blocks, long pageArea) {
		List<Placed> smaller = blocks.stream().filter(block -> !isPageSized(block.rect(), pageArea)).toList();
		return smaller.size() >= 2 ? smaller : blocks;
	}

	/**
	 * Largest listed area first, a block goes when each of its rectangles has over half of its area on one rectangle of a
	 * kept block; what lies on a continuation side is added to that side. The order stays.
	 */
	private static Overlapped withoutOverlaps(List<Placed> blocks, int pageWidth, int pageHeight) {
		List<Kept> kept = new ArrayList<>();
		int droppedByContinuations = 0;
		for (Placed block : blocks.stream()
				.sorted(Comparator.comparingLong(Placed::listedArea).reversed())
				.toList()) {
			List<Rectangle> rectangles = block.rectangles();
			// all judged before any is absorbed
			List<Optional<Cover>> covers = rectangles.stream().map(rectangle -> cover(rectangle, kept)).toList();
			if (covers.stream().anyMatch(Optional::isEmpty)) {
				kept.add(new Kept(block, new ArrayList<>(rectangles.subList(1, rectangles.size()))));
				continue;
			}
			boolean byContinuation = false;
			for (int i = 0; i < rectangles.size(); i++) {
				Cover cover = covers.get(i).orElseThrow();
				if (cover.continuationSide()) {
					cover.kept().continuation().add(rectangles.get(i));
					byContinuation = true;
				}
			}
			if (byContinuation) {
				droppedByContinuations++;
			}
		}
		List<Placed> remaining = blocks.stream()
				.flatMap(block -> kept.stream()
						.filter(other -> other.block() == block)
						.map(other -> grown(other, pageWidth, pageHeight)))
				.toList();
		return new Overlapped(remaining, droppedByContinuations);
	}

	/** The first kept block with a rectangle that holds over half of this one; its rect counts before the rest. */
	private static Optional<Cover> cover(Rectangle rectangle, List<Kept> kept) {
		for (Kept other : kept) {
			if (mostlyOn(rectangle, other.block().rect().pixels())) {
				return Optional.of(new Cover(other, false));
			}
			if (other.continuation().stream().anyMatch(side -> mostlyOn(rectangle, side))) {
				return Optional.of(new Cover(other, true));
			}
		}
		return Optional.empty();
	}

	private static boolean mostlyOn(Rectangle part, Rectangle other) {
		Rectangle common = part.intersection(other);
		return !common.isEmpty() && 2L * common.width * common.height > (long) part.width * part.height;
	}

	/** The block, its continuation grown to the rectangle that bounds what it absorbed: for the image only. */
	private static Placed grown(Kept kept, int pageWidth, int pageHeight) {
		if (kept.continuation().size() < 2) {
			return kept.block();
		}
		Rectangle bounds = kept.continuation().stream().reduce(Rectangle::union).orElseThrow();
		CropRect rect = new CropRect(
				(double) bounds.x / pageWidth,
				(double) bounds.y / pageHeight,
				(double) bounds.width / pageWidth,
				(double) bounds.height / pageHeight);
		return kept.block().withContinues(new Area(rect, bounds));
	}

	/** Over the middle: it starts left of 0.45 and ends right of 0.55 of the page width. */
	private static boolean isSeparator(Placed block, int pageWidth) {
		Rectangle pixels = block.rect().pixels();
		return 100L * pixels.x < 45L * pageWidth && 100L * (pixels.x + pixels.width) > 55L * pageWidth;
	}

	/**
	 * Band by band between the separators, which go by top edge and then x; in a band the left column, then the right
	 * one.
	 */
	private static List<Placed> inReadingOrder(List<Placed> blocks, int pageWidth) {
		List<Placed> separators = blocks.stream()
				.filter(block -> isSeparator(block, pageWidth))
				.sorted(Comparator.<Placed>comparingInt(block -> block.rect().pixels().y)
						.thenComparingInt(block -> block.rect().pixels().x))
				.toList();
		Map<Integer, List<Placed>> bands = blocks.stream()
				.filter(block -> !isSeparator(block, pageWidth))
				.collect(Collectors.groupingBy(block -> band(block, separators)));
		List<Placed> ordered = new ArrayList<>();
		for (int i = 0; i <= separators.size(); i++) {
			Map<Boolean, List<Placed>> columns = bands.getOrDefault(i, List.of())
					.stream()
					.collect(Collectors.partitioningBy(block -> block.doubledCentreX() < pageWidth));
			ordered.addAll(inRows(columns.get(true)));
			ordered.addAll(inRows(columns.get(false)));
			if (i < separators.size()) {
				ordered.add(separators.get(i));
			}
		}
		return ordered;
	}

	/** The index of the first separator the block goes before: beside it on the left, or above it. */
	private static int band(Placed block, List<Placed> separators) {
		for (int i = 0; i < separators.size(); i++) {
			Placed separator = separators.get(i);
			Rectangle pixels = separator.rect().pixels();
			boolean besideOnTheLeft = block.doubledCentreY() >= 2L * pixels.y
					&& block.doubledCentreY() <= 2L * (pixels.y + pixels.height)
					&& block.doubledCentreX() < separator.doubledCentreX();
			boolean above = 2L * pixels.y > block.doubledCentreY();
			if (besideOnTheLeft || above) {
				return i;
			}
		}
		return separators.size();
	}

	/** Rows by centre, each left to right. Rows, because a comparator with a tolerance is not transitive. */
	private static List<Placed> inRows(List<Placed> blocks) {
		List<Placed> waiting = new ArrayList<>(blocks);
		waiting.sort(Comparator.comparingLong(Placed::doubledCentreY));
		List<Placed> ordered = new ArrayList<>();
		while (!waiting.isEmpty()) {
			Placed first = waiting.getFirst();
			List<Placed> row = waiting.stream()
					.filter(block -> Math.abs(block.doubledCentreY() - first.doubledCentreY()) <= first.rect()
							.pixels().height)
					.sorted(Comparator.comparingInt(block -> block.rect().pixels().x))
					.toList();
			ordered.addAll(row);
			waiting.removeIf(block -> row.stream().anyMatch(other -> other == block));
		}
		return ordered;
	}
}
