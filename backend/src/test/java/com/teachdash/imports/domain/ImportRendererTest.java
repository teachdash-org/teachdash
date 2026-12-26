package com.teachdash.imports.domain;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.concurrent.TimeUnit;

import org.apache.pdfbox.cos.COSArray;
import org.apache.pdfbox.cos.COSBoolean;
import org.apache.pdfbox.cos.COSDictionary;
import org.apache.pdfbox.cos.COSName;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.common.PDStream;
import org.apache.pdfbox.pdmodel.common.function.PDFunctionType2;
import org.apache.pdfbox.pdmodel.graphics.color.PDDeviceRGB;
import org.apache.pdfbox.pdmodel.graphics.shading.PDShading;
import org.apache.pdfbox.pdmodel.graphics.shading.PDShadingType2;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.io.TempDir;

import com.teachdash.imports.domain.render.ChildProcessPdfRenderer;
import com.teachdash.imports.domain.render.RenderLimits;
import com.teachdash.imports.domain.render.RenderRefusedException;
import com.teachdash.imports.support.JpegSegments;
import com.teachdash.imports.support.PdfFixtures;
import com.teachdash.imports.support.Pixels;
import com.teachdash.imports.support.RecordingRenderListener;
import com.teachdash.imports.support.RenderProcesses;
import com.teachdash.imports.support.TestRenderLimits;

/** content-import R4: what the render process draws; the real child JVM, no Spring. */
@Timeout(value = 5, unit = TimeUnit.MINUTES)
class ImportRendererTest {

	@TempDir
	private Path temp;

	private final ChildProcessPdfRenderer renderer = new ChildProcessPdfRenderer(
			System.getProperty("java.class.path"));

	@AfterEach
	void stopRenderProcesses() {
		renderer.shutdown();
		RenderProcesses.destroyAll();
	}

	@Test
	@DisplayName("[content-import/R4-S4] The crop box and the rotation of a page are applied")
	void cropBoxAndRotationAreApplied() throws IOException {
		// given a page of 288 by 216 pt with a crop box of 144 by 72 pt and a rotation of 90 degrees
		byte[] pdf = PdfFixtures.croppedAndRotated();

		// when it is rendered at 150 dpi
		RecordingRenderListener rendered = render(renderer, pdf, TestRenderLimits.defaults());

		// then the page image is 150 by 300 pixels
		assertEquals(List.of("1: 150x300"), sizes(rendered));
		// and shows only what lies inside the crop box, turned
		BufferedImage page = rendered.pages().get(0).image();
		assertAll(
				() -> assertTrue(Pixels.share(page, PdfFixtures.ROTATED_RED, Pixels.RED) > 0.95, "red top left"),
				() -> assertTrue(Pixels.share(page, PdfFixtures.ROTATED_BLUE, Pixels.BLUE) > 0.95, "blue top right"),
				() -> assertTrue(Pixels.share(page, PdfFixtures.ROTATED_WHITE, Pixels.WHITE) > 0.95, "white below"),
				() -> assertTrue(Pixels.share(page, Pixels.GREEN) < 0.001, "green lies outside the crop box"));
	}

	@Test
	@DisplayName("[content-import/R4-S5] A huge or thin page is capped by the long side and by the pixel count")
	void hugeAndThinPagesAreCapped() throws IOException {
		// given pages of 14400 by 14400 pt, of 14400 by 1 pt and of 200 by 200 pt
		byte[] large = PdfFixtures.hugeAndThin();
		byte[] square = PdfFixtures.square200();

		// when the first two are rendered with a long side of 2500 and 40000000 pixels, and the third at 150 dpi
		// with 10000 pixels
		RecordingRenderListener bySide = render(renderer, large, TestRenderLimits.sizes(150, 2500, 40_000_000));
		RecordingRenderListener byPixels = render(renderer, square, TestRenderLimits.sizes(150, 2500, 10_000));

		// then the images are 2500 by 2500, 2500 by 1 and 100 by 100 pixels
		assertAll(
				() -> assertEquals(List.of("1: 2500x2500", "2: 2500x1"), sizes(bySide)),
				() -> assertEquals(List.of("1: 100x100"), sizes(byPixels)));
	}

	@Test
	@DisplayName("[content-import/R4-S6] JBIG2 and JPEG 2000 pages are not blank")
	void jbig2AndJpeg2000PagesAreNotBlank() throws IOException {
		// given page 1 holds only a JBIG2 image and page 2 only a JPEG 2000 image
		byte[] pdf = PdfFixtures.jbig2AndJpeg2000();

		// when it is rendered by the render process
		RecordingRenderListener rendered = render(renderer, pdf, TestRenderLimits.defaults());

		// then both page images have the dark or coloured pixels where the source images have them
		assertEquals(List.of("1: 208x208", "2: 208x208"), sizes(rendered));
		assertJbig2(rendered.pages().get(0).image());
		assertJpeg2000(rendered.pages().get(1).image());
	}

	@Test
	@DisplayName("[content-import/R4-S7] The render process works from the packaged application jar")
	void rendersFromThePackagedApplicationJar() throws IOException {
		// given the boot jar, named relative to the working directory as in production, and a text page, a JBIG2
		// page and a JPEG 2000 page
		Path jar = Path.of("").toAbsolutePath().relativize(Path.of(System.getProperty("teachdash.test.boot-jar")));
		assertFalse(jar.isAbsolute());
		assertTrue(Files.isRegularFile(jar), "no boot jar at " + jar);
		ChildProcessPdfRenderer packaged = new ChildProcessPdfRenderer(jar.toString());
		byte[] pdf = PdfFixtures.textJbig2AndJpeg2000();

		// when that renderer renders it
		RecordingRenderListener rendered;
		try {
			rendered = render(packaged, pdf, TestRenderLimits.defaults());
		}
		finally {
			packaged.shutdown();
		}

		// then it gives three page images, none of them blank
		assertEquals(List.of("1: 208x208", "2: 208x208", "3: 208x208"), sizes(rendered));
		assertTrue(Pixels.share(rendered.pages().get(0).image(), Pixels.DARK) > 0.002, "the text page is blank");
		assertJbig2(rendered.pages().get(1).image());
		assertJpeg2000(rendered.pages().get(2).image());
	}

	@Test
	@DisplayName("[content-import/R4-S9] A blank page and harmless stray operators are accepted")
	void blankPageAndStrayOperatorsAreAccepted() throws IOException {
		// given a page with no content and a page with text and a restore with nothing to restore
		byte[] pdf = PdfFixtures.blankAndStrayRestore();

		// when it is rendered
		RecordingRenderListener rendered = render(renderer, pdf, TestRenderLimits.defaults());

		// then both pages are images and the first is white
		assertEquals(List.of("1: 208x208", "2: 208x208"), sizes(rendered));
		assertTrue(Pixels.share(rendered.pages().get(0).image(), Pixels.WHITE) > 0.999, "page 1 is not white");
		// and the text of page 2, which follows the stray restore, is drawn
		assertTrue(Pixels.share(rendered.pages().get(1).image(), Pixels.DARK) > 0.002, "page 2 is blank");
	}

	@Test
	@DisplayName("[content-import/R5-S1] A page tree that holds more pages than it reports is unreadable")
	void aPageTreeWithMorePagesThanReportedIsRefused() throws IOException {
		// given three pages under a root that reports one
		Path runDir = Files.createTempDirectory(temp, "run");
		Path source = Files.write(runDir.resolve("source.pdf"), PdfFixtures.countBelowThePages());
		RecordingRenderListener rendered = new RecordingRenderListener();

		// when it is rendered
		RenderRefusedException refused = assertThrows(RenderRefusedException.class,
				() -> renderer.render(source, runDir, TestRenderLimits.defaults(), rendered));

		// then the file is refused before any page, so that none is lost
		assertEquals("PDF_UNREADABLE", refused.code());
		assertEquals(List.of(), sizes(rendered));
	}

	@Test
	@DisplayName("[content-import/R5-S1] A page tree that names a missing page object is unreadable")
	void aMissingPageObjectIsRefused() throws IOException {
		// given three reported pages, of which the second is an object the file does not hold
		Path runDir = Files.createTempDirectory(temp, "run");
		Path source = Files.write(runDir.resolve("source.pdf"), PdfFixtures.missingPageObject());
		RecordingRenderListener rendered = new RecordingRenderListener();

		// when it is rendered
		RenderRefusedException refused = assertThrows(RenderRefusedException.class,
				() -> renderer.render(source, runDir, TestRenderLimits.defaults(), rendered));

		// then the file is refused before any page, so that none is drawn blank
		assertEquals("PDF_UNREADABLE", refused.code());
		assertEquals(List.of(), sizes(rendered));
	}

	@Test
	@DisplayName("[content-import/R5-S2] Pages in a branch without a type are counted and rendered")
	void pagesInAnUntypedBranchAreRendered() throws IOException {
		// given a limit of two pages and two pages in a branch that has kids and no type
		byte[] pdf = PdfFixtures.untypedBranch();

		// when it is rendered
		RecordingRenderListener rendered = render(renderer, pdf, TestRenderLimits.pages(2));

		// then both pages are there
		assertEquals(List.of("1: 208x208", "2: 208x208"), sizes(rendered));
	}

	@Test
	@DisplayName("[content-import/R5-S2] Pages past the limit that the tree does not report fail by the limit")
	void unreportedPagesPastTheLimitFailByTheLimit() throws IOException {
		// given a limit of two pages and three pages under a root that reports one
		Path runDir = Files.createTempDirectory(temp, "run");
		Path source = Files.write(runDir.resolve("source.pdf"), PdfFixtures.countBelowThePages());
		RecordingRenderListener rendered = new RecordingRenderListener();

		// when it is rendered
		RenderRefusedException refused = assertThrows(RenderRefusedException.class,
				() -> renderer.render(source, runDir, TestRenderLimits.pages(2), rendered));

		// then it is refused for its number of pages, before any page
		assertEquals("PDF_TOO_MANY_PAGES", refused.code());
		assertEquals(List.of(), sizes(rendered));
	}

	@Test
	@DisplayName("[content-import/R5-S2] A nested page tree with a cycle and exactly the page limit is rendered")
	void aNestedCyclicPageTreeAtTheLimitIsRendered() throws IOException {
		// given a limit of three pages and three pages in two levels, one without a type, and a cycle to the root
		byte[] pdf = PdfFixtures.nestedCyclicPageTree();

		// when it is rendered
		RecordingRenderListener rendered = render(renderer, pdf, TestRenderLimits.pages(3));

		// then all three pages are there
		assertEquals(List.of("1: 208x208", "2: 208x208", "3: 208x208"), sizes(rendered));
	}

	@Test
	@DisplayName("[content-import/R4-S3] The page images are JPEG files of quality 85")
	void pageImagesAreJpegOfQuality85() throws IOException {
		// given a page with text and colour
		byte[] pdf = PdfFixtures.bilingual();

		// when it is rendered
		RecordingRenderListener rendered = render(renderer, pdf, TestRenderLimits.defaults());

		// then each page has the quantisation tables the JDK writes at quality 85
		var expected = JpegSegments.quantisationTables(JpegSegments.jdkJpegOfQuality(85));
		assertEquals(List.of(expected, expected), rendered.pages().stream()
				.map(page -> JpegSegments.quantisationTables(page.bytes()))
				.toList());
	}

	@Test
	@DisplayName("[content-import/R5-S3] A shading that the resources do not hold fails its page")
	void aMissingShadingFailsThePage() throws IOException {
		// given page 1 with a red shading that is there and page 2 that names a shading that is not
		byte[] pdf = shadingAndMissingShading();
		Path runDir = Files.createTempDirectory(temp, "run");
		Path source = Files.write(runDir.resolve("source.pdf"), pdf);
		RecordingRenderListener rendered = new RecordingRenderListener();

		// when it is rendered
		RenderRefusedException refused = assertThrows(RenderRefusedException.class,
				() -> renderer.render(source, runDir, TestRenderLimits.defaults(), rendered));

		// then page 1 was drawn with its shading and page 2 refused the file
		assertEquals("PDF_UNREADABLE", refused.code());
		assertEquals(List.of("1: 208x208"), sizes(rendered));
		assertTrue(Pixels.share(rendered.pages().get(0).image(), Pixels.RED) > 0.95, "page 1 is not red");
	}

	@Test
	@DisplayName("[content-import/R5-S22] A run directory with a Cyrillic name is rendered")
	void aRunDirectoryWithACyrillicNameIsRendered() throws IOException {
		// given a run directory whose path is not ASCII
		Path runDir = Files.createDirectory(temp.resolve("папка-запуска"));
		Path source = Files.write(runDir.resolve("source.pdf"), PdfFixtures.blankAndStrayRestore());
		RecordingRenderListener rendered = new RecordingRenderListener();

		// when it is rendered by the child, which gets no locale of the backend
		renderer.render(source, runDir, TestRenderLimits.defaults(), rendered);

		// then both pages are there
		assertEquals(List.of("1: 208x208", "2: 208x208"), sizes(rendered));
	}

	private static byte[] shadingAndMissingShading() throws IOException {
		try (PDDocument document = new PDDocument()) {
			PDPage first = new PDPage(new PDRectangle(100, 100));
			PDPage second = new PDPage(new PDRectangle(100, 100));
			document.addPage(first);
			document.addPage(second);
			try (PDPageContentStream content = new PDPageContentStream(document, first)) {
				content.shadingFill(redShading());
			}
			second.setContents(new PDStream(document,
					new ByteArrayInputStream("/Nope sh\n".getBytes(StandardCharsets.US_ASCII))));
			ByteArrayOutputStream out = new ByteArrayOutputStream();
			document.save(out);
			return out.toByteArray();
		}
	}

	/** An axial shading over the whole page whose two ends are red. */
	private static PDShading redShading() {
		PDFunctionType2 red = new PDFunctionType2(new COSDictionary());
		red.getCOSObject().setInt(COSName.FUNCTION_TYPE, 2);
		red.getCOSObject().setInt(COSName.N, 1);
		red.getCOSObject().setItem(COSName.DOMAIN, floats(0, 1));
		red.getCOSObject().setItem(COSName.C0, floats(1, 0, 0));
		red.getCOSObject().setItem(COSName.C1, floats(1, 0, 0));
		PDShadingType2 shading = new PDShadingType2(new COSDictionary());
		shading.setShadingType(PDShading.SHADING_TYPE2);
		shading.setColorSpace(PDDeviceRGB.INSTANCE);
		shading.setCoords(floats(0, 0, 100, 0));
		shading.setFunction(red);
		COSArray extend = new COSArray();
		extend.add(COSBoolean.TRUE);
		extend.add(COSBoolean.TRUE);
		shading.setExtend(extend);
		return shading;
	}

	private static COSArray floats(float... values) {
		COSArray array = new COSArray();
		array.setFloatArray(values);
		return array;
	}

	private RecordingRenderListener render(ChildProcessPdfRenderer with, byte[] pdf, RenderLimits limits)
			throws IOException {
		Path runDir = Files.createTempDirectory(temp, "run");
		Path source = Files.write(runDir.resolve("source.pdf"), pdf);
		RecordingRenderListener listener = new RecordingRenderListener();
		with.render(source, runDir, limits, listener);
		return listener;
	}

	/** One entry per reported page: its number and size, checked against the image itself. */
	private static List<String> sizes(RecordingRenderListener rendered) {
		return rendered.pages().stream().map(page -> {
			BufferedImage image = page.image();
			assertEquals(image.getWidth() + "x" + image.getHeight(), page.width() + "x" + page.height(),
					"the reported size of page " + page.n());
			return page.n() + ": " + page.width() + "x" + page.height();
		}).toList();
	}

	private static void assertJbig2(BufferedImage page) {
		assertAll(
				() -> assertTrue(Pixels.share(page, PdfFixtures.JBIG2_BLACK_1, Pixels.DARK) > 0.95, "black 1"),
				() -> assertTrue(Pixels.share(page, PdfFixtures.JBIG2_BLACK_2, Pixels.DARK) > 0.95, "black 2"),
				() -> assertTrue(Pixels.share(page, PdfFixtures.JBIG2_WHITE, Pixels.WHITE) > 0.95, "white"));
	}

	private static void assertJpeg2000(BufferedImage page) {
		assertAll(
				() -> assertTrue(Pixels.share(page, PdfFixtures.JPX_RED, Pixels.RED) > 0.95, "red"),
				() -> assertTrue(Pixels.share(page, PdfFixtures.JPX_WHITE, Pixels.WHITE) > 0.95, "white"));
	}
}
