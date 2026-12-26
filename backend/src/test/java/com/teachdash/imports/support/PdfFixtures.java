package com.teachdash.imports.support;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Random;
import java.util.zip.CRC32;
import java.util.zip.DeflaterOutputStream;

import javax.imageio.ImageIO;

import org.apache.pdfbox.cos.COSDictionary;
import org.apache.pdfbox.cos.COSName;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.PDResources;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.common.PDStream;
import org.apache.pdfbox.pdmodel.encryption.AccessPermission;
import org.apache.pdfbox.pdmodel.encryption.StandardProtectionPolicy;
import org.apache.pdfbox.pdmodel.font.PDFont;
import org.apache.pdfbox.pdmodel.font.PDType0Font;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.apache.pdfbox.pdmodel.graphics.color.PDColorSpace;
import org.apache.pdfbox.pdmodel.graphics.color.PDDeviceGray;
import org.apache.pdfbox.pdmodel.graphics.color.PDDeviceRGB;
import org.apache.pdfbox.pdmodel.graphics.form.PDFormXObject;
import org.apache.pdfbox.pdmodel.graphics.image.CCITTFactory;
import org.apache.pdfbox.pdmodel.graphics.image.PDImageXObject;

/**
 * PDF files built in the test from invented English and Russian text (design D-12). No binary fixture is committed.
 * Areas are fractions of the drawn page, from its top left corner, so they hold at any resolution.
 */
public final class PdfFixtures {

	public static final String ENGLISH = "The cat sleeps.";

	public static final String RUSSIAN = "Кот спит дома.";

	/** A part of a page image, in fractions of its width and height. */
	public record Area(
			double x,
			double y,
			double width,
			double height) {
	}

	/** {@link #bilingual()} page 1 (144 by 72 pt): inside the red mark and where the English sentence lies. */
	public static final Area BILINGUAL_1_MARK = new Area(0.08, 0.14, 0.07, 0.14);
	public static final Area BILINGUAL_1_TEXT = new Area(0.05, 0.58, 0.55, 0.18);

	/** {@link #bilingual()} page 2 (72 by 144 pt): inside the blue mark and where the Russian sentence lies. */
	public static final Area BILINGUAL_2_MARK = new Area(0.14, 0.07, 0.15, 0.07);
	public static final Area BILINGUAL_2_TEXT = new Area(0.10, 0.52, 0.80, 0.09);

	/** {@link #croppedAndRotated()} as drawn: red top left, blue top right, the lower half white, no green. */
	public static final Area ROTATED_RED = new Area(0.07, 0.035, 0.2, 0.1);
	public static final Area ROTATED_BLUE = new Area(0.73, 0.035, 0.2, 0.1);
	public static final Area ROTATED_WHITE = new Area(0.05, 0.5, 0.9, 0.45);

	/** {@link #jbig2()}: two black areas and a white one. */
	public static final Area JBIG2_BLACK_1 = new Area(0.15, 0.15, 0.2, 0.2);
	public static final Area JBIG2_BLACK_2 = new Area(0.65, 0.65, 0.2, 0.2);
	public static final Area JBIG2_WHITE = new Area(0.65, 0.15, 0.2, 0.2);

	/** {@link #jpeg2000()}: a red area on the left, white on the right. */
	public static final Area JPX_RED = new Area(0.15, 0.25, 0.2, 0.5);
	public static final Area JPX_WHITE = new Area(0.65, 0.25, 0.2, 0.5);

	private PdfFixtures() {
	}

	// readable files

	/** One small page with an English sentence, in Helvetica; under 1500 bytes. */
	public static byte[] onePage() {
		return pages(1);
	}

	/** Pages of 100 by 100 pt, each with one short English line. */
	public static byte[] pages(int count) {
		return build(document -> {
			PDFont font = helvetica();
			for (int i = 1; i <= count; i++) {
				text(document, page(document, 100, 100), font, "Page " + i + ".", 10, 50);
			}
		});
	}

	/** The two pages of R4-S3: a red mark and an English sentence, a blue mark and a Russian one. */
	public static byte[] bilingual() {
		return build(document -> {
			PDPage first = page(document, 144, 72);
			try (PDPageContentStream content = new PDPageContentStream(document, first)) {
				fill(content, Color.RED, 8, 48, 20, 16);
				write(content, helvetica(), ENGLISH, 8, 20);
			}
			PDPage second = page(document, 72, 144);
			PDFont cyrillic;
			try (InputStream ttf = PDDocument.class
					.getResourceAsStream("/org/apache/pdfbox/resources/ttf/LiberationSans-Regular.ttf")) {
				cyrillic = PDType0Font.load(document, ttf);
			}
			try (PDPageContentStream content = new PDPageContentStream(document, second)) {
				fill(content, Color.BLUE, 8, 124, 16, 14);
				write(content, cyrillic, RUSSIAN, 7, 62);
			}
		});
	}

	/** R4-S4: 288 by 216 pt, crop box 144 by 72 pt at (72, 72), rotation 90; green outside the crop box. */
	public static byte[] croppedAndRotated() {
		return build(document -> {
			PDPage page = page(document, 288, 216);
			page.setCropBox(new PDRectangle(72, 72, 144, 72));
			page.setRotation(90);
			try (PDPageContentStream content = new PDPageContentStream(document, page)) {
				fill(content, Color.GREEN, 0, 0, 288, 216);
				fill(content, Color.WHITE, 71, 71, 146, 74);
				// Turned clockwise, the lower left corner of the crop box comes to the top left.
				fill(content, Color.RED, 72, 72, 24, 24);
				fill(content, Color.BLUE, 72, 120, 24, 24);
			}
		});
	}

	/** One page of the given size with a filled black rectangle over its lower left quarter (R4-S5). */
	public static byte[] pageOfSize(float width, float height) {
		return build(document -> {
			try (PDPageContentStream content = new PDPageContentStream(document, page(document, width, height))) {
				fill(content, Color.BLACK, 0, 0, width / 2, height / 2);
			}
		});
	}

	public static byte[] huge() {
		return pageOfSize(14400, 14400);
	}

	public static byte[] thin() {
		return pageOfSize(14400, 1);
	}

	/** R4-S5: the {@link #huge()} page, then the {@link #thin()} one, in one file. */
	public static byte[] hugeAndThin() {
		return build(document -> {
			page(document, 14400, 14400);
			page(document, 14400, 1);
		});
	}

	public static byte[] square200() {
		return pageOfSize(200, 200);
	}

	/** R4-S9: page 1 has no content, page 2 has text and a restore with nothing to restore. */
	public static byte[] blankAndStrayRestore() {
		return build(document -> {
			page(document, 100, 100);
			try (PDPageContentStream content = new PDPageContentStream(document, page(document, 100, 100))) {
				content.restoreGraphicsState();
				write(content, helvetica(), ENGLISH, 5, 50);
			}
		});
	}

	// images

	/** One page that holds only a JBIG2 image. */
	public static byte[] jbig2() {
		return build(document -> addJbig2Page(document));
	}

	/** One page that holds only a JPEG 2000 image. */
	public static byte[] jpeg2000() {
		return build(document -> addJpxPage(document));
	}

	/** R4-S6: a JBIG2 page, then a JPEG 2000 page. */
	public static byte[] jbig2AndJpeg2000() {
		return build(document -> {
			addJbig2Page(document);
			addJpxPage(document);
		});
	}

	/** R4-S7: a text page, a JBIG2 page and a JPEG 2000 page. */
	public static byte[] textJbig2AndJpeg2000() {
		return build(document -> {
			text(document, page(document, 100, 100), helvetica(), ENGLISH, 5, 50);
			addJbig2Page(document);
			addJpxPage(document);
		});
	}

	/** R5-S5: a file under 100 KB whose one white image takes 81 MB to decode. */
	public static byte[] largeBlankImage() {
		int side = 9000;
		ByteArrayOutputStream packed = new ByteArrayOutputStream();
		byte[] row = new byte[side];
		Arrays.fill(row, (byte) 0xFF);
		try (DeflaterOutputStream deflater = new DeflaterOutputStream(packed)) {
			for (int i = 0; i < side; i++) {
				deflater.write(row);
			}
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
		return build(document -> drawImage(document, page(document, 100, 100), image(document,
				packed.toByteArray(), COSName.FLATE_DECODE, side, side, PDDeviceGray.INSTANCE)));
	}

	// files that are refused

	public static byte[] userPassword() {
		return encrypted("owner-secret", "user-secret");
	}

	public static byte[] ownerPasswordOnly() {
		return encrypted("owner-secret", "");
	}

	/** Hand written: the trailer names the certificate security handler, which needs BouncyCastle. */
	public static byte[] certificateEncrypted() {
		List<String> objects = List.of(
				"<</Type/Catalog/Pages 2 0 R>>",
				"<</Type/Pages/Kids[]/Count 0>>",
				"<</Filter/Adobe.PubSec/SubFilter/adbe.pkcs7.s4/V 2/R 3/Length 128/Recipients[<00>]>>");
		StringBuilder pdf = new StringBuilder("%PDF-1.6\n");
		List<Integer> offsets = new ArrayList<>();
		for (int i = 0; i < objects.size(); i++) {
			offsets.add(pdf.length());
			pdf.append(i + 1).append(" 0 obj\n").append(objects.get(i)).append("\nendobj\n");
		}
		int xref = pdf.length();
		pdf.append("xref\n0 4\n0000000000 65535 f \n");
		offsets.forEach(offset -> pdf.append("%010d 00000 n \n".formatted(offset)));
		pdf.append("trailer\n<</Size 4/Root 1 0 R/Encrypt 3 0 R/ID[<00><00>]>>\nstartxref\n")
				.append(xref).append("\n%%EOF\n");
		return ascii(pdf.toString());
	}

	/** Text that starts with the PDF header and is no PDF. */
	public static byte[] textWithPdfHeader() {
		return ascii("%PDF-1.7\nThis is a note about a cat, not a document.\n");
	}

	public static byte[] noPages() {
		return build(document -> {
		});
	}

	/** One page whose boxes have no area. */
	public static byte[] pageWithoutArea() {
		return build(document -> document.addPage(new PDPage(new PDRectangle(0, 0))));
	}

	// a good page 1 and a page 2 that cannot be drawn (R5-S3)

	public static byte[] unknownFilterOnPage2() {
		return goodThenBad(document -> drawImage(document, page(document, 100, 100), image(document,
				ascii("not an image"), COSName.getPDFName("UnheardOfDecode"), 10, 10, PDDeviceGray.INSTANCE)));
	}

	public static byte[] garbageJpeg2000OnPage2() {
		byte[] garbage = new byte[200];
		new Random(7).nextBytes(garbage);
		return goodThenBad(document -> drawImage(document, page(document, 100, 100),
				image(document, garbage, COSName.JPX_DECODE, 10, 10, PDDeviceRGB.INSTANCE)));
	}

	public static byte[] missingImageOnPage2() {
		return goodThenBad(document -> raw(document, page(document, 100, 100), "q 100 0 0 100 0 0 cm /Gone Do Q\n"));
	}

	/** More than 64 bytes of content with no operator that exists. */
	public static byte[] brokenContentOnPage2() {
		return goodThenBad(document -> raw(document, page(document, 100, 100), "zzq qzz ".repeat(20)));
	}

	/** R5-S4: one page whose form draws itself twice, so drawing it never ends. */
	public static byte[] endless() {
		return build(document -> {
			PDPage page = page(document, 100, 100);
			PDFormXObject form = new PDFormXObject(document);
			form.setBBox(new PDRectangle(100, 100));
			PDResources inner = new PDResources();
			inner.put(COSName.getPDFName("F"), form);
			form.setResources(inner);
			try (OutputStream out = form.getContentStream().createOutputStream()) {
				out.write(ascii("/F Do /F Do\n"));
			}
			PDResources resources = new PDResources();
			resources.put(COSName.getPDFName("F"), form);
			page.setResources(resources);
			raw(document, page, "/F Do\n");
		});
	}

	/**
	 * R4-S12: a page whose text, font name and image name are the given words (letters only). With
	 * {@code brokenFilter} a word, a second page follows whose image needs a filter of that name, so it cannot be
	 * drawn.
	 */
	public static byte[] marked(String textMark, String fontMark, String imageMark, String brokenFilter) {
		return build(document -> {
			PDPage page = page(document, 100, 100);
			COSDictionary font = new COSDictionary();
			font.setItem(COSName.TYPE, COSName.FONT);
			font.setItem(COSName.SUBTYPE, COSName.TYPE1);
			font.setName(COSName.BASE_FONT, fontMark);
			COSDictionary fonts = new COSDictionary();
			fonts.setItem(COSName.getPDFName("F1"), font);
			PDResources resources = new PDResources();
			resources.getCOSObject().setItem(COSName.FONT, fonts);
			resources.put(COSName.getPDFName(imageMark),
					image(document, new byte[100], null, 10, 10, PDDeviceGray.INSTANCE));
			page.setResources(resources);
			raw(document, page, "BT /F1 10 Tf 5 50 Td (" + textMark + ") Tj ET q 20 0 0 20 0 0 cm /" + imageMark
					+ " Do Q\n");
			if (brokenFilter != null) {
				drawImage(document, page(document, 100, 100), image(document, ascii("not an image"),
						COSName.getPDFName(brokenFilter), 10, 10, PDDeviceGray.INSTANCE));
			}
		});
	}

	// hand written page trees, whose counts and kids PDFBox's writer would not let a test choose

	/** Three blank pages of 100 by 100 pt under a root that reports only one. */
	public static byte[] countBelowThePages() {
		String page = "<</Type/Page/Parent 2 0 R/MediaBox[0 0 100 100]>>";
		return handWritten("<</Type/Pages/Kids[3 0 R 4 0 R 5 0 R]/Count 1>>", page, page, page);
	}

	/**
	 * Three blank pages of 100 by 100 pt, reported as three: one under the root, two in a branch below it, of which
	 * the last has no {@code /Type}. The branch also names the root again, after its pages.
	 */
	public static byte[] nestedCyclicPageTree() {
		return handWritten("<</Type/Pages/Kids[3 0 R 4 0 R]/Count 3>>",
				"<</Type/Page/Parent 2 0 R/MediaBox[0 0 100 100]>>",
				"<</Type/Pages/Parent 2 0 R/Kids[5 0 R 6 0 R 2 0 R]/Count 2>>",
				"<</Type/Page/Parent 4 0 R/MediaBox[0 0 100 100]>>",
				"<</Parent 4 0 R/MediaBox[0 0 100 100]>>");
	}

	/** Three kids of a root that reports three, of which the second names an object the file does not hold. */
	public static byte[] missingPageObject() {
		String page = "<</Type/Page/Parent 2 0 R/MediaBox[0 0 100 100]>>";
		return handWritten("<</Type/Pages/Kids[3 0 R 99 0 R 4 0 R]/Count 3>>", page, page);
	}

	/** Two blank pages of 100 by 100 pt, reported as two, in a branch that has no {@code /Type}. */
	public static byte[] untypedBranch() {
		String page = "<</Type/Page/Parent 3 0 R/MediaBox[0 0 100 100]>>";
		return handWritten("<</Type/Pages/Kids[3 0 R]/Count 2>>", "<</Parent 2 0 R/Kids[4 0 R 5 0 R]/Count 2>>",
				page, page);
	}

	/** A file of a catalog, object 1, and the given objects from number 2 on, the first of them the page tree root. */
	private static byte[] handWritten(String... fromPageTreeRoot) {
		List<String> objects = new ArrayList<>();
		objects.add("<</Type/Catalog/Pages 2 0 R>>");
		objects.addAll(List.of(fromPageTreeRoot));
		StringBuilder pdf = new StringBuilder("%PDF-1.6\n");
		List<Integer> offsets = new ArrayList<>();
		for (int i = 0; i < objects.size(); i++) {
			offsets.add(pdf.length());
			pdf.append(i + 1).append(" 0 obj\n").append(objects.get(i)).append("\nendobj\n");
		}
		int xref = pdf.length();
		int size = objects.size() + 1;
		pdf.append("xref\n0 ").append(size).append("\n0000000000 65535 f \n");
		offsets.forEach(offset -> pdf.append("%010d 00000 n \n".formatted(offset)));
		pdf.append("trailer\n<</Size ").append(size).append("/Root 1 0 R>>\nstartxref\n")
				.append(xref).append("\n%%EOF\n");
		return ascii(pdf.toString());
	}

	// bytes for the upload checks; nothing parses them

	/** The same file made longer with spaces after its end, to exactly the size. */
	public static byte[] padTo(byte[] pdf, int size) {
		if (pdf.length > size) {
			throw new IllegalArgumentException("The file already has " + pdf.length + " bytes, more than " + size);
		}
		byte[] result = Arrays.copyOf(pdf, size);
		Arrays.fill(result, pdf.length, size, (byte) ' ');
		return result;
	}

	/** A file of exactly the size that starts with {@code %PDF-}. */
	public static byte[] ofSize(int size) {
		return padTo(ascii("%PDF-1.7\n"), size);
	}

	/** A file whose {@code %PDF-} starts at the offset. */
	public static byte[] markerAt(int offset) {
		byte[] head = new byte[offset];
		Arrays.fill(head, (byte) 'x');
		return concat(head, ascii("%PDF-1.7\n"));
	}

	public static byte[] gifHeaderThenMarker() {
		return ascii("GIF89a%PDF-1.7\n");
	}

	/** A readable 10 by 10 PNG with {@code %PDF-} in a text chunk right after its header. */
	public static byte[] pngWithMarker() {
		byte[] png = ImportFixtures.png(10, 10);
		byte[] typeAndData = ascii("tEXt%PDF-1.7");
		CRC32 crc = new CRC32();
		crc.update(typeAndData);
		int header = 33;
		return concat(Arrays.copyOf(png, header), be32(typeAndData.length - 4), typeAndData, be32(crc.getValue()),
				Arrays.copyOfRange(png, header, png.length));
	}

	// building

	@FunctionalInterface
	private interface Content {

		void add(PDDocument document) throws IOException;
	}

	private static byte[] build(Content content) {
		try (PDDocument document = new PDDocument()) {
			content.add(document);
			ByteArrayOutputStream out = new ByteArrayOutputStream();
			document.save(out);
			return out.toByteArray();
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	private static byte[] encrypted(String ownerPassword, String userPassword) {
		return build(document -> {
			text(document, page(document, 100, 100), helvetica(), ENGLISH, 5, 50);
			StandardProtectionPolicy policy = new StandardProtectionPolicy(ownerPassword, userPassword,
					new AccessPermission());
			policy.setEncryptionKeyLength(128);
			document.protect(policy);
		});
	}

	private static byte[] goodThenBad(Content bad) {
		return build(document -> {
			text(document, page(document, 100, 100), helvetica(), ENGLISH, 5, 50);
			bad.add(document);
		});
	}

	private static PDPage page(PDDocument document, float width, float height) {
		PDPage page = new PDPage(new PDRectangle(width, height));
		document.addPage(page);
		return page;
	}

	private static PDFont helvetica() {
		return new PDType1Font(Standard14Fonts.FontName.HELVETICA);
	}

	private static void text(PDDocument document, PDPage page, PDFont font, String text, float x, float y)
			throws IOException {
		try (PDPageContentStream content = new PDPageContentStream(document, page)) {
			write(content, font, text, x, y);
		}
	}

	private static void write(PDPageContentStream content, PDFont font, String text, float x, float y)
			throws IOException {
		content.beginText();
		content.setNonStrokingColor(Color.BLACK);
		content.setFont(font, 9);
		content.newLineAtOffset(x, y);
		content.showText(text);
		content.endText();
	}

	private static void fill(PDPageContentStream content, Color color, float x, float y, float width, float height)
			throws IOException {
		content.setNonStrokingColor(color);
		content.addRect(x, y, width, height);
		content.fill();
	}

	private static void raw(PDDocument document, PDPage page, String operators) throws IOException {
		PDStream stream = new PDStream(document);
		try (OutputStream out = stream.createOutputStream()) {
			out.write(ascii(operators));
		}
		page.setContents(stream);
	}

	/** An image of already encoded bytes; a null filter means raw samples. */
	private static PDImageXObject image(PDDocument document, byte[] encoded, COSName filter, int width, int height,
			PDColorSpace colorSpace) throws IOException {
		return new PDImageXObject(document, new java.io.ByteArrayInputStream(encoded), filter, width, height, 8,
				colorSpace);
	}

	private static void drawImage(PDDocument document, PDPage page, PDImageXObject image) throws IOException {
		try (PDPageContentStream content = new PDPageContentStream(document, page)) {
			PDRectangle box = page.getMediaBox();
			content.drawImage(image, 0, 0, box.getWidth(), box.getHeight());
		}
	}

	private static void addJbig2Page(PDDocument document) throws IOException {
		int side = 200;
		BufferedImage source = new BufferedImage(side, side, BufferedImage.TYPE_BYTE_BINARY);
		Graphics2D graphics = source.createGraphics();
		graphics.setColor(Color.WHITE);
		graphics.fillRect(0, 0, side, side);
		graphics.setColor(Color.BLACK);
		graphics.fillRect(20, 20, 60, 60);
		graphics.fillRect(120, 120, 60, 60);
		graphics.dispose();
		byte[] g4;
		try (InputStream in = CCITTFactory.createFromImage(document, source).getCOSObject().createRawInputStream()) {
			g4 = in.readAllBytes();
		}
		PDImageXObject image = image(document, jbig2Segments(side, side, g4), COSName.JBIG2_DECODE, side, side,
				PDDeviceGray.INSTANCE);
		image.setBitsPerComponent(1);
		drawImage(document, page(document, 100, 100), image);
	}

	/** The embedded JBIG2 form of a PDF: a page information segment and one immediate generic region coded with MMR. */
	private static byte[] jbig2Segments(int width, int height, byte[] g4) {
		byte[] pageInfo = concat(be32(width), be32(height), be32(0), be32(0), new byte[] { 0, 0, 0 });
		byte[] region = concat(be32(width), be32(height), be32(0), be32(0), new byte[] { 0, 1 }, g4);
		return concat(segment(0, 48, pageInfo), segment(1, 38, region));
	}

	private static byte[] segment(int number, int type, byte[] data) {
		return concat(be32(number), new byte[] { (byte) type, 0, 1 }, be32(data.length), data);
	}

	private static void addJpxPage(PDDocument document) throws IOException {
		int side = 100;
		BufferedImage source = new BufferedImage(side, side, BufferedImage.TYPE_3BYTE_BGR);
		Graphics2D graphics = source.createGraphics();
		graphics.setColor(Color.WHITE);
		graphics.fillRect(0, 0, side, side);
		graphics.setColor(Color.RED);
		graphics.fillRect(10, 10, 40, 80);
		graphics.dispose();
		ByteArrayOutputStream encoded = new ByteArrayOutputStream();
		if (!ImageIO.write(source, "jpeg2000", encoded)) {
			throw new IllegalStateException("No JPEG 2000 writer: is the codec on the test classpath?");
		}
		drawImage(document, page(document, 100, 100), image(document, encoded.toByteArray(), COSName.JPX_DECODE,
				side, side, PDDeviceRGB.INSTANCE));
	}

	private static byte[] ascii(String text) {
		return text.getBytes(StandardCharsets.US_ASCII);
	}

	private static byte[] be32(long value) {
		return new byte[] { (byte) (value >> 24), (byte) (value >> 16), (byte) (value >> 8), (byte) value };
	}

	private static byte[] concat(byte[]... parts) {
		ByteArrayOutputStream out = new ByteArrayOutputStream();
		for (byte[] part : parts) {
			out.writeBytes(part);
		}
		return out.toByteArray();
	}
}
