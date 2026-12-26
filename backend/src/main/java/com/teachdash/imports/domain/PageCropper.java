package com.teachdash.imports.domain;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.Rectangle;
import java.awt.RenderingHints;
import java.awt.color.ColorSpace;
import java.awt.image.BufferedImage;
import java.awt.image.ColorModel;
import java.awt.image.Raster;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.IdentityHashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Set;
import java.util.concurrent.Semaphore;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageReadParam;
import javax.imageio.ImageReader;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageInputStream;
import javax.imageio.stream.ImageOutputStream;
import javax.imageio.stream.MemoryCacheImageInputStream;
import javax.imageio.stream.MemoryCacheImageOutputStream;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.InputStreamSource;
import org.springframework.stereotype.Component;

import com.teachdash.common.ApiException;
import com.teachdash.common.FieldErrorCodes;
import com.teachdash.common.FieldErrorDetail;

/**
 * Cuts a rectangle out of a JPEG or PNG page and gives it as a JPEG with no metadata of the page. Only the rectangle is
 * decoded, and at most {@value #PARALLEL_CROPS} crops run at once, to bound the memory. EXIF orientation is ignored.
 */
@Component
public class PageCropper {

	private static final int PARALLEL_CROPS = 2;

	/*
	 * The JDK reads a cut JPEG as a complete one with grey pixels and only warns. libjpeg reports only its first
	 * warning, so after another warning an early end of the data is not said; the missing end marker then stands for it.
	 */
	private static final String EARLY_END = "premature end of data segment";

	private static final String NO_END_MARKER = "Missing EOI marker";

	/** A warning of the Java reader about the colour profile, not of the decoder about the data. */
	private static final String BAD_COLOUR_PROFILE = "Embedded color profile";

	private final Semaphore permits = new Semaphore(PARALLEL_CROPS);
	private final int maxSide;
	private final int jpegQuality;

	PageCropper(
			@Value("${teachdash.import.extract-max-side:2000}") int maxSide,
			@Value("${teachdash.import.extract-jpeg-quality:85}") int jpegQuality) {
		if (maxSide < CropRect.MIN_SIDE) {
			throw new IllegalArgumentException(
					"teachdash.import.extract-max-side must be at least " + CropRect.MIN_SIDE + ", got " + maxSide);
		}
		if (jpegQuality < 1 || jpegQuality > 100) {
			throw new IllegalArgumentException(
					"teachdash.import.extract-jpeg-quality must be from 1 to 100, got " + jpegQuality);
		}
		this.maxSide = maxSide;
		this.jpegQuality = jpegQuality;
	}

	/**
	 * The rectangle of the page as JPEG bytes. Refuses a page that cannot be decoded, and a rectangle with a side under
	 * {@value CropRect#MIN_SIDE} pixels of the page.
	 */
	public byte[] crop(InputStreamSource page, CropRect rect) {
		// Taken before the page is read, so a waiting call holds no image data.
		permits.acquireUninterruptibly();
		try {
			return encode(scaled(page, rect));
		}
		finally {
			permits.release();
		}
	}

	/** STUB (content-import R21): both rectangles of the page stacked into one JPEG, {@code first} on top. */
	public byte[] crop(InputStreamSource page, CropRect first, CropRect second) {
		throw new UnsupportedOperationException("STUB: stacked crop");
	}

	private BufferedImage scaled(InputStreamSource page, CropRect rect) {
		try (InputStream in = page.getInputStream();
				ImageInputStream stream = new MemoryCacheImageInputStream(in)) {
			Iterator<ImageReader> readers = ImageIO.getImageReaders(stream);
			if (!readers.hasNext()) {
				throw ApiException.pageUnreadable();
			}
			ImageReader reader = readers.next();
			try {
				List<String> warnings = new ArrayList<>();
				// Before the header is read: the decoder may give its only warning there.
				reader.addIIOReadWarningListener((source, warning) -> warnings.add(warning));
				reader.setInput(stream, true, true);
				Rectangle region = region(reader, rect);
				BufferedImage decoded = decode(reader, region, warnings);
				return draw(decoded, region.width, region.height);
			}
			finally {
				reader.removeAllIIOReadWarningListeners();
				reader.dispose();
			}
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	/** The rectangle in pixels of the page, refused when too small. */
	private static Rectangle region(ImageReader reader, CropRect rect) {
		int pageWidth;
		int pageHeight;
		try {
			pageWidth = reader.getWidth(0);
			pageHeight = reader.getHeight(0);
		}
		catch (IOException | RuntimeException e) {
			throw unreadable(e);
		}
		Rectangle region = rect.pixels(pageWidth, pageHeight);
		List<FieldErrorDetail> tooSmall = new ArrayList<>();
		if (region.width < CropRect.MIN_SIDE) {
			tooSmall.add(new FieldErrorDetail("rect.width", FieldErrorCodes.INVALID_FORMAT));
		}
		if (region.height < CropRect.MIN_SIDE) {
			tooSmall.add(new FieldErrorDetail("rect.height", FieldErrorCodes.INVALID_FORMAT));
		}
		if (!tooSmall.isEmpty()) {
			throw ApiException.fields(tooSmall);
		}
		return region;
	}

	private BufferedImage decode(ImageReader reader, Rectangle region, List<String> warnings) {
		ImageReadParam param = reader.getDefaultReadParam();
		param.setSourceRegion(region);
		int longSide = Math.max(region.width, region.height);
		if (longSide > 2L * maxSide) {
			// The decoded long side stays at least the cap.
			int factor = longSide / maxSide;
			param.setSourceSubsampling(factor, factor, 0, 0);
		}
		BufferedImage decoded;
		try {
			decoded = reader.read(0, param);
		}
		catch (IOException | RuntimeException e) {
			throw unreadable(e);
		}
		if (dataMissing(warnings)) {
			throw ApiException.pageUnreadable();
		}
		return decoded;
	}

	private static boolean dataMissing(List<String> warnings) {
		if (warnings.stream().anyMatch(warning -> warning.contains(EARLY_END))) {
			return true;
		}
		return warnings.stream().anyMatch(warning -> warning.contains(NO_END_MARKER))
				&& warnings.stream().anyMatch(
						warning -> !warning.contains(NO_END_MARKER) && !warning.contains(BAD_COLOUR_PROFILE));
	}

	/** The refusal of a page that the reader failed on; a lack of memory is a fault of the server and is thrown as is. */
	private static ApiException unreadable(Exception failure) {
		Set<Throwable> seen = Collections.newSetFromMap(new IdentityHashMap<>());
		for (Throwable cause = failure; cause != null && seen.add(cause); cause = cause.getCause()) {
			if (cause instanceof OutOfMemoryError noMemory) {
				throw noMemory;
			}
		}
		return ApiException.pageUnreadable();
	}

	/** The decoded pixels on white, in the size of the rectangle or scaled down to the cap. */
	private BufferedImage draw(BufferedImage decoded, int width, int height) {
		int longSide = Math.max(width, height);
		if (longSide > maxSide) {
			width = scaledSide(width, longSide);
			height = scaledSide(height, longSide);
		}
		BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
		Graphics2D graphics = image.createGraphics();
		try {
			graphics.setColor(Color.WHITE);
			graphics.fillRect(0, 0, width, height);
			graphics.setRenderingHint(
					RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
			graphics.drawImage(isGreyWithAlpha(decoded) ? greyOnWhite(decoded) : decoded, 0, 0, width, height, null);
		}
		finally {
			graphics.dispose();
		}
		return image;
	}

	private int scaledSide(int side, int longSide) {
		return (int) Math.max(1, Math.round((double) side * maxSide / longSide));
	}

	private static boolean isGreyWithAlpha(BufferedImage image) {
		ColorModel model = image.getColorModel();
		return model.hasAlpha() && model.getColorSpace().getType() == ColorSpace.TYPE_GRAY;
	}

	/** By hand, from the raw samples: drawImage renders grey with alpha too light. */
	private static BufferedImage greyOnWhite(BufferedImage source) {
		Raster raster = source.getRaster();
		double greyMax = (1 << raster.getSampleModel().getSampleSize(0)) - 1;
		double alphaMax = (1 << raster.getSampleModel().getSampleSize(1)) - 1;
		int width = source.getWidth();
		BufferedImage result = new BufferedImage(width, source.getHeight(), BufferedImage.TYPE_INT_RGB);
		int[] row = new int[width];
		for (int y = 0; y < source.getHeight(); y++) {
			for (int x = 0; x < width; x++) {
				double grey = raster.getSample(x, y, 0) * 255 / greyMax;
				double alpha = raster.getSample(x, y, 1) / alphaMax;
				int value = (int) Math.round(grey * alpha + 255 * (1 - alpha));
				row[x] = value << 16 | value << 8 | value;
			}
			result.setRGB(0, y, width, 1, row, 0, width);
		}
		return result;
	}

	private byte[] encode(BufferedImage image) {
		ByteArrayOutputStream bytes = new ByteArrayOutputStream();
		ImageWriter writer = ImageIO.getImageWritersByFormatName("jpeg").next();
		try (ImageOutputStream out = new MemoryCacheImageOutputStream(bytes)) {
			ImageWriteParam param = writer.getDefaultWriteParam();
			param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
			param.setCompressionQuality(jpegQuality / 100f);
			writer.setOutput(out);
			writer.write(null, new IIOImage(image, null, null), param);
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
		finally {
			writer.dispose();
		}
		return bytes.toByteArray();
	}
}
