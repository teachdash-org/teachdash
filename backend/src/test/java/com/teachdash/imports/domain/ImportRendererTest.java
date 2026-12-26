package com.teachdash.imports.domain;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.io.TempDir;

import com.teachdash.imports.domain.render.ChildProcessPdfRenderer;
import com.teachdash.imports.domain.render.RenderLimits;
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
