package com.teachdash.imports.render;

import java.awt.image.BufferedImage;
import java.io.FileDescriptor;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.ArrayDeque;
import java.util.Collections;
import java.util.Deque;
import java.util.IdentityHashMap;
import java.util.Set;
import java.util.concurrent.Semaphore;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.FileImageOutputStream;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.cos.COSArray;
import org.apache.pdfbox.cos.COSBase;
import org.apache.pdfbox.cos.COSDictionary;
import org.apache.pdfbox.cos.COSName;
import org.apache.pdfbox.io.IOUtils;
import org.apache.pdfbox.io.RandomAccessReadBufferedFile;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.encryption.InvalidPasswordException;
import org.apache.pdfbox.rendering.ImageType;

/**
 * The render process of a PDF import: a JVM of its own, so that a hostile file can be bounded in memory and killed.
 * Arguments: the PDF, the directory for the page files, max pages, dpi, max side, max pixels.
 *
 * <p>
 * Standard output carries only the protocol: {@code pages <count>}, then for every {@code next} line read from standard
 * input {@code page <n> <width> <height>}, or {@code fail <code>}. The process halts when its standard input ends, also
 * in the middle of a page. Exit code 3 is out of memory (a JVM flag), 4 a page file that could not be written.
 */
public final class PdfRenderMain {

	private static final int PAGE_NOT_WRITTEN_EXIT = 4;

	private static final String ENCRYPTED = "PDF_ENCRYPTED";

	private static final String UNREADABLE = "PDF_UNREADABLE";

	private static final String TOO_MANY_PAGES = "PDF_TOO_MANY_PAGES";

	private static final float JPEG_QUALITY = 0.85f;

	private PdfRenderMain() {
	}

	public static void main(String[] args) {
		PrintStream protocol = new PrintStream(new FileOutputStream(FileDescriptor.out), false,
				StandardCharsets.US_ASCII);
		// nothing but the protocol may reach the pipe
		System.setOut(new PrintStream(OutputStream.nullOutputStream()));
		Semaphore requests = new Semaphore(0);
		Thread input = readRequests(requests);
		try {
			render(args, protocol, requests);
			// the parent closes the input after the last page; the reader then halts the process
			input.join();
		}
		catch (PageNotWritten e) {
			Runtime.getRuntime().halt(PAGE_NOT_WRITTEN_EXIT);
		}
		catch (Refused e) {
			send(protocol, "fail " + e.code);
		}
		catch (Throwable e) {
			// no message: it may quote the file
			send(protocol, "fail " + UNREADABLE);
		}
		Runtime.getRuntime().halt(0);
	}

	/** One permit per line of standard input; its end, or an error on it, halts the process. */
	private static Thread readRequests(Semaphore requests) {
		Thread reader = new Thread(() -> {
			try (InputStream in = new FileInputStream(FileDescriptor.in)) {
				for (int b = in.read(); b >= 0; b = in.read()) {
					if (b == '\n') {
						requests.release();
					}
				}
			}
			catch (IOException e) {
				// the same as the end of the input
			}
			Runtime.getRuntime().halt(0);
		}, "requests");
		reader.setDaemon(true);
		reader.start();
		return reader;
	}

	private static void send(PrintStream protocol, String line) {
		protocol.print(line + "\n");
		protocol.flush();
	}

	private static void render(String[] args, PrintStream protocol, Semaphore requests)
			throws IOException, InterruptedException {
		Path source = Path.of(args[0]);
		Path pageDir = Path.of(args[1]);
		int maxPages = Integer.parseInt(args[2]);
		int dpi = Integer.parseInt(args[3]);
		int maxSide = Integer.parseInt(args[4]);
		long maxPixels = Long.parseLong(args[5]);
		// the JBIG2 and JPEG 2000 codecs sit in nested jars of the packaged application
		ImageIO.scanForPlugins();

		try (PDDocument document = open(source)) {
			if (document.isEncrypted()) {
				throw new Refused(ENCRYPTED);
			}
			int count = document.getNumberOfPages();
			if (count < 1) {
				throw new Refused(UNREADABLE);
			}
			if (count > maxPages) {
				throw new Refused(TOO_MANY_PAGES);
			}
			// the reported count is the file's own word; pages it leaves out must not be lost silently
			int found = pagesInTree(document.getPages().getCOSObject(), maxPages);
			if (found > maxPages) {
				throw new Refused(TOO_MANY_PAGES);
			}
			if (found != count) {
				throw new Refused(UNREADABLE);
			}
			float[] scales = new float[count];
			for (int i = 0; i < count; i++) {
				scales[i] = scale(document.getPage(i), dpi, maxSide, maxPixels);
			}
			StrictPdfRenderer renderer = new StrictPdfRenderer(document);
			send(protocol, "pages " + count);
			for (int i = 0; i < count; i++) {
				requests.acquire();
				BufferedImage image = renderer.renderImage(i, scales[i], ImageType.RGB);
				renderer.checkContentWasUnderstood(document.getPage(i));
				write(image, pageDir.resolve("page-" + (i + 1) + ".jpg"));
				send(protocol, "page " + (i + 1) + " " + image.getWidth() + " " + image.getHeight());
			}
		}
	}

	private static PDDocument open(Path source) throws IOException {
		try {
			return Loader.loadPDF(new RandomAccessReadBufferedFile(source), IOUtils.createTempFileOnlyStreamCache());
		}
		catch (InvalidPasswordException e) {
			throw new Refused(ENCRYPTED);
		}
		catch (NoClassDefFoundError e) {
			// a certificate-encrypted file needs BouncyCastle, which is not there
			if (e.getMessage() != null && e.getMessage().startsWith("org/bouncycastle/")) {
				throw new Refused(ENCRYPTED);
			}
			throw e;
		}
	}

	/**
	 * The pages the tree under the root really holds, counted up to one past the limit. A node counts as PDFBox's
	 * page lookup counts it: with kids it is a branch, else a dictionary or a null is a page. Each branch is entered
	 * once, so a cycle ends. A null is a missing page object, which would be drawn blank: unless the count passes the
	 * limit, it refuses the file.
	 */
	private static int pagesInTree(COSDictionary root, int maxPages) {
		Set<COSDictionary> entered = Collections.newSetFromMap(new IdentityHashMap<>());
		Deque<COSDictionary> branches = new ArrayDeque<>();
		branches.push(root);
		entered.add(root);
		int pages = 0;
		boolean missing = false;
		while (!branches.isEmpty() && pages <= maxPages) {
			COSArray kids = branches.pop().getCOSArray(COSName.KIDS);
			for (int i = 0; kids != null && i < kids.size() && pages <= maxPages; i++) {
				COSBase kid = kids.getObject(i);
				if (kid instanceof COSDictionary node && isBranch(node)) {
					if (entered.add(node)) {
						branches.push(node);
					}
				}
				else if (kid == null || kid instanceof COSDictionary) {
					missing |= kid == null;
					pages++;
				}
			}
		}
		if (missing && pages <= maxPages) {
			throw new Refused(UNREADABLE);
		}
		return pages;
	}

	private static boolean isBranch(COSDictionary node) {
		return COSName.PAGES.equals(node.getCOSName(COSName.TYPE)) || node.containsKey(COSName.KIDS);
	}

	/** Pixels per point: the dpi, lowered so that the long side and the pixel count stay within their limits. */
	private static float scale(PDPage page, int dpi, int maxSide, long maxPixels) {
		PDRectangle box = page.getCropBox();
		double width = box.getWidth();
		double height = box.getHeight();
		if (!(width > 0 && height > 0)) {
			throw new Refused(UNREADABLE);
		}
		// a rotation swaps the sides, which changes neither the long side nor the area
		double longSide = Math.max(width, height);
		// a side is at least one pixel, so for a thin page the long side alone must respect the pixel count
		float scale = (float) Math.min(dpi / 72.0,
				Math.min(Math.min(maxSide, maxPixels) / longSide, Math.sqrt(maxPixels / (width * height))));
		if (!(scale > 0)) {
			throw new Refused(UNREADABLE);
		}
		// float rounding must not take the image a pixel over the count
		while (pixels(box.getWidth(), scale) * pixels(box.getHeight(), scale) > maxPixels) {
			scale = Math.nextDown(scale);
		}
		return scale;
	}

	/** The pixels of one side, as PDFBox counts them. */
	private static long pixels(float points, float scale) {
		return (long) Math.max(Math.floor(points * scale), 1);
	}

	private static void write(BufferedImage image, Path file) {
		try {
			ImageWriter writer = ImageIO.getImageWritersByFormatName("jpeg").next();
			ImageWriteParam param = writer.getDefaultWriteParam();
			param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
			param.setCompressionQuality(JPEG_QUALITY);
			try (FileImageOutputStream out = new FileImageOutputStream(file.toFile())) {
				writer.setOutput(out);
				writer.write(null, new IIOImage(image, null, null), param);
			}
			finally {
				writer.dispose();
			}
		}
		catch (IOException | RuntimeException e) {
			throw new PageNotWritten();
		}
	}

	/** The file is refused with this code. */
	private static final class Refused extends RuntimeException {

		private final String code;

		private Refused(String code) {
			this.code = code;
		}
	}

	private static final class PageNotWritten extends RuntimeException {
	}
}
