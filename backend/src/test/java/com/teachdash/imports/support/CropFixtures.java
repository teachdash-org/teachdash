package com.teachdash.imports.support;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.Arrays;
import java.util.Random;

import javax.imageio.ImageIO;

/**
 * Page images for the crop tests, and damaged copies of them. Every damaged copy is cut at a position computed from
 * the file's own segments or chunks, so it has the stated property with any JDK version of the writers.
 */
public final class CropFixtures {

	private static final int PNG_SIGNATURE = 8;

	private static final int PNG_CHUNK_OVERHEAD = 12;

	private CropFixtures() {
	}

	/** An opaque image of one colour. */
	public static BufferedImage solid(int width, int height, Color color) {
		BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
		fill(image, color, 0, 0, width, height);
		return image;
	}

	public static void fill(BufferedImage image, Color color, int x, int y, int width, int height) {
		Graphics2D graphics = image.createGraphics();
		graphics.setColor(color);
		graphics.fillRect(x, y, width, height);
		graphics.dispose();
	}

	/** Random colour pixels from a fixed seed: does not compress, so its files have long pixel data. */
	public static BufferedImage noise(int width, int height) {
		Random random = new Random(593);
		BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
		for (int y = 0; y < height; y++) {
			for (int x = 0; x < width; x++) {
				image.setRGB(x, y, random.nextInt(0x1000000));
			}
		}
		return image;
	}

	public static byte[] pngOf(BufferedImage image) {
		return write(image, "png");
	}

	public static byte[] jpegOf(BufferedImage image) {
		return write(image, "jpg");
	}

	public static BufferedImage decode(byte[] bytes) {
		try {
			BufferedImage image = ImageIO.read(new ByteArrayInputStream(bytes));
			if (image == null) {
				throw new AssertionError("Not an image: " + bytes.length + " bytes");
			}
			return image;
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	/**
	 * The size of the image and the colour at each point {x, y}, as "200x100 RED WHITE". A pixel within 60 of a named
	 * colour in every channel has its name, as JPEG is lossy.
	 */
	public static String picture(byte[] bytes, int[]... points) {
		BufferedImage image = decode(bytes);
		StringBuilder text = new StringBuilder(image.getWidth() + "x" + image.getHeight());
		for (int[] point : points) {
			boolean inside = point[0] < image.getWidth() && point[1] < image.getHeight();
			text.append(' ').append(inside ? colourName(new Color(image.getRGB(point[0], point[1]))) : "outside");
		}
		return text.toString();
	}

	private static String colourName(Color found) {
		Color[] colours = { Color.RED, Color.GREEN, Color.BLUE, Color.BLACK, Color.YELLOW, Color.MAGENTA, Color.CYAN,
				Color.WHITE };
		String[] names = { "RED", "GREEN", "BLUE", "BLACK", "YELLOW", "MAGENTA", "CYAN", "WHITE" };
		for (int i = 0; i < colours.length; i++) {
			if (Math.abs(found.getRed() - colours[i].getRed()) < 60
					&& Math.abs(found.getGreen() - colours[i].getGreen()) < 60
					&& Math.abs(found.getBlue() - colours[i].getBlue()) < 60) {
				return names[i];
			}
		}
		return found.getRed() + "," + found.getGreen() + "," + found.getBlue();
	}

	public static boolean isJpeg(byte[] bytes) {
		return bytes.length > 3 && bytes[0] == (byte) 0xFF && bytes[1] == (byte) 0xD8 && bytes[2] == (byte) 0xFF;
	}

	/** The offset of the scan marker (FF DA), found by walking the segments after SOI. */
	public static int scanMarker(byte[] jpeg) {
		int at = 2;
		while (jpeg[at] == (byte) 0xFF && jpeg[at + 1] != (byte) 0xDA) {
			at += 2 + be16(jpeg, at + 2);
		}
		if (jpeg[at] != (byte) 0xFF) {
			throw new IllegalArgumentException("No marker at " + at);
		}
		return at;
	}

	/** Keeps the headers and the first half of the entropy-coded data: the size reads, the pixels end early. */
	public static byte[] cutJpeg(byte[] jpeg) {
		int scan = scanMarker(jpeg);
		int data = scan + 2 + be16(jpeg, scan + 2);
		return Arrays.copyOf(jpeg, data + (jpeg.length - 2 - data) / 2);
	}

	/** As {@link #cutJpeg(byte[])}, but closed with the end marker FF D9: only the data ends early. */
	public static byte[] cutJpegWithEndMarker(byte[] jpeg) {
		byte[] cut = cutJpeg(jpeg);
		byte[] result = Arrays.copyOf(cut, cut.length + 2);
		result[cut.length] = (byte) 0xFF;
		result[cut.length + 1] = (byte) 0xD9;
		return result;
	}

	/** Three zero bytes before the scan marker: the decoder warns of extraneous bytes, the pixels are all there. */
	public static byte[] jpegWithExtraBytesBeforeScan(byte[] jpeg) {
		return insert(jpeg, scanMarker(jpeg), new byte[3]);
	}

	/** The whole JPEG without its last two bytes, the end marker FF D9. */
	public static byte[] jpegWithoutEndMarker(byte[] jpeg) {
		if (jpeg[jpeg.length - 2] != (byte) 0xFF || jpeg[jpeg.length - 1] != (byte) 0xD9) {
			throw new IllegalArgumentException("The JPEG does not end with its end marker");
		}
		return Arrays.copyOf(jpeg, jpeg.length - 2);
	}

	/** Keeps the header and the chunks up to the middle of all IDAT data: the size reads, the pixels end early. */
	public static byte[] cutPng(byte[] png) {
		int total = 0;
		for (int at = PNG_SIGNATURE; at < png.length; at += PNG_CHUNK_OVERHEAD + be32(png, at)) {
			if (isIdat(png, at)) {
				total += be32(png, at);
			}
		}
		int left = total / 2;
		for (int at = PNG_SIGNATURE; at < png.length; at += PNG_CHUNK_OVERHEAD + be32(png, at)) {
			if (!isIdat(png, at)) {
				continue;
			}
			if (left < be32(png, at)) {
				return Arrays.copyOf(png, at + 8 + left);
			}
			left -= be32(png, at);
		}
		throw new IllegalArgumentException("No pixel data to cut");
	}

	private static boolean isIdat(byte[] png, int at) {
		return png[at + 4] == 'I' && png[at + 5] == 'D' && png[at + 6] == 'A' && png[at + 7] == 'T';
	}

	private static byte[] insert(byte[] bytes, int at, byte[] added) {
		byte[] result = new byte[bytes.length + added.length];
		System.arraycopy(bytes, 0, result, 0, at);
		System.arraycopy(added, 0, result, at, added.length);
		System.arraycopy(bytes, at, result, at + added.length, bytes.length - at);
		return result;
	}

	private static int be16(byte[] bytes, int at) {
		return ((bytes[at] & 0xFF) << 8) | (bytes[at + 1] & 0xFF);
	}

	private static int be32(byte[] bytes, int at) {
		return (be16(bytes, at) << 16) | be16(bytes, at + 2);
	}

	private static byte[] write(BufferedImage image, String format) {
		ByteArrayOutputStream out = new ByteArrayOutputStream();
		try {
			if (!ImageIO.write(image, format, out)) {
				throw new IllegalStateException("No image writer for " + format);
			}
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
		return out.toByteArray();
	}
}
