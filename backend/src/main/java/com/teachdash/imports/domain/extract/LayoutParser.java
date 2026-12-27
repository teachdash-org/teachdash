package com.teachdash.imports.domain.extract;

import java.awt.Rectangle;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import com.teachdash.imports.domain.CropRect;

import tools.jackson.databind.JsonNode;

/**
 * Reads the model's answer {@code {"blocks": [{type, rect, continues}]}} into the blocks of one page;
 * {@code continues} is optional and holds where the block goes on. The answer is untrusted text: a rejected one gives an
 * empty result, never an exception, and nothing of it is logged. Areas, overlap and order are computed in whole numbers
 * on the pixel rectangles of the page.
 *
 * <p>Entries of the type {@code picture} are taken out first: the rules on the other blocks run without them, and the
 * pictures are then put in between those blocks, which they never change.
 */
final class LayoutParser {

	/** A side above this is in pixels or percent, not a fraction. */
	private static final double MAX_SIDE = 2;

	static final String PICTURE = "picture";

	/** A page with more pictures than this is kept as one image of the page. */
	private static final int MAX_PICTURES = 20;

	/**
	 * The items one part holds, {@code teachdash.items.max-per-part} of the application: more pictures and blocks than
	 * this cannot be saved as one page.
	 */
	private static final int PART_SIZE = 50;

	/**
	 * A block of the page; {@code continues} is null when it does not go on elsewhere, the type when it is neither
	 * {@code picture} nor a code of an extractor. A picture has no {@code continues}.
	 */
	record Block(
			CropRect rect,
			CropRect continues,
			String type) {
	}

	/**
	 * The blocks in reading order, and numbers. {@code leftOut} is 0 unless the page has more pictures than can be kept:
	 * then there is no picture among the blocks, and it counts them. The other two say what became of the continuations,
	 * for the log.
	 */
	record Parsed(
			List<Block> blocks,
			int leftOut,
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

	/** The blocks that are no pictures, in reading order, with their continuation counts. */
	private record Read(
			List<Placed> blocks,
			int ignoredContinuations,
			int droppedByContinuations) {
	}

	private record Overlapped(
			List<Placed> blocks,
			int droppedByContinuations) {
	}

	private LayoutParser() {
	}

	/**
	 * The blocks in reading order, none for an empty list. No result when the answer is not an object with a
	 * {@code blocks} array, when it has entries other than pictures and none of them can be used, or when it has only
	 * pictures and none of those can be used. With no block but pictures, they stay only if one of them covers over 90%
	 * of the page.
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
		List<JsonNode> others = new ArrayList<>();
		List<JsonNode> listed = new ArrayList<>();
		for (JsonNode entry : entries) {
			JsonNode type = entry.path("type");
			(type.isString() && PICTURE.equals(type.asString()) ? listed : others).add(entry);
		}
		List<Placed> pictures = pictures(listed, pageWidth, pageHeight);
		Optional<Read> read = read(others, pageWidth, pageHeight, maxBlocks, types);
		if (read.isEmpty() || (others.isEmpty() && !listed.isEmpty() && pictures.isEmpty())) {
			return Optional.empty();
		}
		Read text = read.get();
		List<Placed> kept = withoutRepeats(pictures);
		int room = PART_SIZE - text.blocks().size();
		if (!kept.isEmpty() && (kept.size() > MAX_PICTURES || kept.size() > room)) {
			// one place of the part is for the image of the page
			Read fitting = read(others, pageWidth, pageHeight, Math.min(maxBlocks, PART_SIZE - 1), types)
					.orElse(new Read(List.of(), 0, 0));
			return Optional.of(parsed(fitting.blocks(), kept.size(), fitting));
		}
		return Optional.of(parsed(withPictures(text.blocks(), kept, pageWidth, pageHeight), 0, text));
	}

	private static Parsed parsed(List<Placed> blocks, int leftOut, Read read) {
		List<Block> found = blocks.stream()
				.map(block -> new Block(block.rect().rect(),
						block.continues() == null ? null : block.continues().rect(), block.type()))
				.toList();
		return new Parsed(found, leftOut, read.ignoredContinuations(), read.droppedByContinuations());
	}

	/** The entries that are no pictures. No result when there are some and none of them can be used. */
	private static Optional<Read> read(
			List<JsonNode> entries, int pageWidth, int pageHeight, int maxBlocks, Set<String> types) {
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
		return Optional.of(new Read(inReadingOrder(overlapped.blocks(), pageWidth), ignored,
				overlapped.droppedByContinuations()));
	}

	/** Each usable rectangle of a picture entry, in listing order: the two of one entry are not stacked. */
	private static List<Placed> pictures(List<JsonNode> entries, int pageWidth, int pageHeight) {
		List<Placed> pictures = new ArrayList<>();
		for (JsonNode entry : entries) {
			for (String name : List.of("rect", "continues")) {
				Area area = area(entry.path(name), pageWidth, pageHeight);
				if (area != null) {
					pictures.add(new Placed(area, null, false, PICTURE));
				}
			}
		}
		return pictures;
	}

	/** Largest first, a picture goes when at least 90% of it lies on a kept one. The order stays. */
	private static List<Placed> withoutRepeats(List<Placed> pictures) {
		List<Placed> kept = new ArrayList<>();
		for (Placed picture : pictures.stream()
				.sorted(Comparator.comparingLong(Placed::listedArea).reversed())
				.toList()) {
			Rectangle pixels = picture.rect().pixels();
			boolean repeat = kept.stream().anyMatch(other -> {
				Rectangle common = pixels.intersection(other.rect().pixels());
				return !common.isEmpty() && 10L * common.width * common.height >= 9 * picture.rect().size();
			});
			if (!repeat) {
				kept.add(picture);
			}
		}
		return pictures.stream().filter(picture -> kept.stream().anyMatch(other -> other == picture)).toList();
	}

	/** The blocks with each picture put before one of them, or after the last. */
	private static List<Placed> withPictures(
			List<Placed> blocks, List<Placed> pictures, int pageWidth, int pageHeight) {
		if (blocks.isEmpty()) {
			long pageArea = (long) pageWidth * pageHeight;
			boolean wholePage = pictures.stream().anyMatch(picture -> isPageSized(picture.rect(), pageArea));
			return wholePage ? inReadingOrder(pictures, pageWidth) : List.of();
		}
		Map<Integer, List<Placed>> gaps = pictures.stream()
				.collect(Collectors.groupingBy(picture -> gap(picture, blocks, pageWidth)));
		List<Placed> merged = new ArrayList<>();
		for (int i = 0; i <= blocks.size(); i++) {
			merged.addAll(inReadingOrder(gaps.getOrDefault(i, List.of()), pageWidth));
			if (i < blocks.size()) {
				merged.add(blocks.get(i));
			}
		}
		return merged;
	}

	/** The index of the block the picture stands before; the number of blocks for the end. */
	private static int gap(Placed picture, List<Placed> blocks, int pageWidth) {
		Rectangle pixels = picture.rect().pixels();
		for (int i = 0; i < blocks.size(); i++) {
			Placed block = blocks.get(i);
			if (block.rectangles().stream().anyMatch(rectangle -> mostlyOn(pixels, rectangle))
					|| mostlyOn(block.rect().pixels(), pixels)) {
				return i;
			}
		}
		// the band: up to the first separator that ends below the picture's centre, from the one before it; with no
		// such separator, the blocks after the last one
		int start = 0;
		int end = 0;
		while (end < blocks.size()
				&& !(isSeparator(blocks.get(end), pageWidth) && endsBelow(blocks.get(end), picture))) {
			if (isSeparator(blocks.get(end), pageWidth)) {
				start = end + 1;
			}
			end++;
		}
		List<Integer> band = IntStream.range(start, end).boxed().toList();
		boolean left = picture.doubledCentreX() < pageWidth;
		List<Integer> column = band.stream()
				.filter(i -> blocks.get(i).doubledCentreX() < pageWidth == left)
				.toList();
		List<Integer> list = isSeparator(picture, pageWidth) || column.isEmpty() ? band : column;
		if (list.isEmpty()) {
			return end;
		}
		return list.stream()
				.filter(i -> endsBelow(blocks.get(i), picture))
				.findFirst()
				.orElse(list.getLast() + 1);
	}

	private static boolean endsBelow(Placed block, Placed picture) {
		Rectangle pixels = block.rect().pixels();
		return 2L * (pixels.y + pixels.height) > picture.doubledCentreY();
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
