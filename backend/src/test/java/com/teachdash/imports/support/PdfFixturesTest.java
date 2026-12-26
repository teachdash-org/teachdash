package com.teachdash.imports.support;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.awt.image.BufferedImage;
import java.io.IOException;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.rendering.ImageType;
import org.apache.pdfbox.rendering.PDFRenderer;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** The fixtures hold what the render tests assume of them, drawn by PDFBox in the test JVM. */
class PdfFixturesTest {

	@Test
	@DisplayName("The JBIG2 fixture is drawn with its black areas and is not blank")
	void jbig2IsNotBlank() throws IOException {
		// given
		byte[] pdf = PdfFixtures.jbig2();

		// when
		BufferedImage page = draw(pdf, 0);

		// then
		assertTrue(Pixels.share(page, PdfFixtures.JBIG2_BLACK_1, Pixels.DARK) > 0.95);
		assertTrue(Pixels.share(page, PdfFixtures.JBIG2_BLACK_2, Pixels.DARK) > 0.95);
		assertTrue(Pixels.share(page, PdfFixtures.JBIG2_WHITE, Pixels.WHITE) > 0.95);
	}

	@Test
	@DisplayName("The JPEG 2000 fixture is drawn with its red area and is not blank")
	void jpeg2000IsNotBlank() throws IOException {
		// given
		byte[] pdf = PdfFixtures.jpeg2000();

		// when
		BufferedImage page = draw(pdf, 0);

		// then
		assertTrue(Pixels.share(page, PdfFixtures.JPX_RED, Pixels.RED) > 0.95);
		assertTrue(Pixels.share(page, PdfFixtures.JPX_WHITE, Pixels.WHITE) > 0.95);
	}

	@Test
	@DisplayName("Loading the certificate-encrypted fixture without BouncyCastle throws NoClassDefFoundError")
	void certificateFileNeedsBouncyCastle() {
		// given
		byte[] pdf = PdfFixtures.certificateEncrypted();

		// when
		NoClassDefFoundError error = assertThrows(NoClassDefFoundError.class, () -> Loader.loadPDF(pdf).close());

		// then
		assertTrue(error.getMessage().contains("org/bouncycastle/"), error.getMessage());
	}

	private static BufferedImage draw(byte[] pdf, int page) throws IOException {
		try (PDDocument document = Loader.loadPDF(pdf)) {
			return new PDFRenderer(document).renderImageWithDPI(page, 150, ImageType.RGB);
		}
	}
}
