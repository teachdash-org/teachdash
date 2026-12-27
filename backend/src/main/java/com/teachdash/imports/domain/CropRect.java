package com.teachdash.imports.domain;

import java.awt.Rectangle;

/** A rectangle of a page in fractions of its width and height. */
public record CropRect(
		double x,
		double y,
		double width,
		double height) {

	/** The smallest side, in pixels of the page, of a rectangle that can be cut out. */
	public static final int MIN_SIDE = 32;

	/** The side of the grid on which a share of a rectangle is measured without a page. */
	private static final int GRID = 10_000;

	/**
	 * At least 90% of the area of {@code part} lies on {@code whole}: when a picture is on a block. The request of an
	 * open task and the saver of a page both ask here, so they cannot disagree.
	 */
	public static boolean mostlyOn(CropRect part, CropRect whole) {
		Rectangle inner = part.pixels(GRID, GRID);
		Rectangle common = inner.intersection(whole.pixels(GRID, GRID));
		return !common.isEmpty() && 10L * common.width * common.height >= 9L * inner.width * inner.height;
	}

	/**
	 * The rectangle in pixels of a page of this size: each edge is rounded, so that neighbouring rectangles share it, and
	 * the far edges stop at the page.
	 */
	public Rectangle pixels(int pageWidth, int pageHeight) {
		int left = (int) Math.round(x * pageWidth);
		int top = (int) Math.round(y * pageHeight);
		int right = (int) Math.min(pageWidth, Math.round((x + width) * pageWidth));
		int bottom = (int) Math.min(pageHeight, Math.round((y + height) * pageHeight));
		return new Rectangle(left, top, right - left, bottom - top);
	}
}
