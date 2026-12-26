package com.teachdash.imports.support;

import java.awt.Color;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.function.Predicate;

import javax.imageio.ImageIO;

/** Looks at the colours of a rendered page; JPEG is lossy, so the colour tests are loose. */
public final class Pixels {

	public static final Predicate<Color> RED = c -> c.getRed() > 180 && c.getGreen() < 90 && c.getBlue() < 90;

	public static final Predicate<Color> GREEN = c -> c.getGreen() > 180 && c.getRed() < 90 && c.getBlue() < 90;

	public static final Predicate<Color> BLUE = c -> c.getBlue() > 180 && c.getRed() < 90 && c.getGreen() < 90;

	public static final Predicate<Color> DARK = c -> c.getRed() < 100 && c.getGreen() < 100 && c.getBlue() < 100;

	public static final Predicate<Color> WHITE = c -> c.getRed() > 230 && c.getGreen() > 230 && c.getBlue() > 230;

	private Pixels() {
	}

	public static BufferedImage decode(byte[] image) {
		try {
			BufferedImage decoded = ImageIO.read(new ByteArrayInputStream(image));
			if (decoded == null) {
				throw new AssertionError("Not an image that can be read");
			}
			return decoded;
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	/** The share, from 0 to 1, of the pixels of the area that have the colour. */
	public static double share(BufferedImage image, PdfFixtures.Area area, Predicate<Color> colour) {
		int left = (int) (area.x() * image.getWidth());
		int top = (int) (area.y() * image.getHeight());
		int right = Math.min(image.getWidth(), left + Math.max(1, (int) (area.width() * image.getWidth())));
		int bottom = Math.min(image.getHeight(), top + Math.max(1, (int) (area.height() * image.getHeight())));
		long matching = 0;
		for (int y = top; y < bottom; y++) {
			for (int x = left; x < right; x++) {
				if (colour.test(new Color(image.getRGB(x, y)))) {
					matching++;
				}
			}
		}
		return (double) matching / ((long) (right - left) * (bottom - top));
	}

	/** The share of the whole image. */
	public static double share(BufferedImage image, Predicate<Color> colour) {
		return share(image, new PdfFixtures.Area(0, 0, 1, 1), colour);
	}
}
