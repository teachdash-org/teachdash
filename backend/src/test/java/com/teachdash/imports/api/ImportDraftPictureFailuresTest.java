package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.awt.Color;
import java.awt.image.BufferedImage;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;

import com.teachdash.common.ApiException;
import com.teachdash.imports.domain.CropRect;
import com.teachdash.imports.domain.ImportCropService;
import com.teachdash.imports.support.CropFixtures;
import com.teachdash.imports.support.ImportDraftSaveTestBase;

/** content-import R35: what a page with pictures saves when the provider, a limit or a commit fails it. */
class ImportDraftPictureFailuresTest extends ImportDraftSaveTestBase {

	private static final String FREE = "free-text";

	private static final String LIBRARY_FULL = "LIBRARY_FULL";

	@Autowired
	private ImportCropService cropper;

	private static String picture(String rect) {
		return block("picture", rect);
	}

	@Test
	@DisplayName("[content-import/R35-S4] An outage or a stop on a page with pictures saves nothing")
	void anOutageOrAStopOnAPageWithPicturesSavesNothing() {
		// given three pages with a picture in the lower half, on no block, and another teacher's page of a theory
		// block and 21 pictures, over the limit
		byte[] bands = bandedPage(400, 200, 2);
		Desk a = deskWithPages("a@example.com", bands, bands, bands);
		String lower = picture("0.25,0.6,0.25,0.25");
		willLayOut(block("theory", "0,0,1,0.5"), lower);
		willFail("LLM_TIMEOUT");
		willLayOut(block("unknown", "0,0,1,0.5"), lower);
		willLayOut(block("theory", "0,0,1,0.5"), lower);
		llm.willFail(new ApiException(HttpStatus.TOO_MANY_REQUESTS, "LLM_LIMIT_REACHED"));
		Desk b = deskWithPages("b@example.com", bands);
		List<String> overLimit = new ArrayList<>(List.of(block("theory", "0,0,1,0.5")));
		for (int i = 0; i < 21; i++) {
			overLimit.add(picture((i % 7 / 8.0) + "," + (0.5 + i / 7 / 8.0) + ",0.1,0.1"));
		}

		// when
		String draft = draftAndRun(a, a.lesson(), 1, 2, 3);
		int requests = provider.requests().size();
		willLayOut(overLimit.toArray(String[]::new));
		willFail("LLM_TIMEOUT");
		String overLimitDraft = draftAndRun(b, b.lesson(), 1);

		// then
		assertAll(
				() -> assertEquals(List.of("Page 2"), partTitles(a.lesson()), "parts"),
				() -> assertEquals(List.of("image", "image"), typesOf(partTitled(a.lesson(), "Page 2")), "page 2"),
				() -> {
					List<ItemRow> items = itemsOf(partTitled(a.lesson(), "Page 2"));
					assertImage(items.get(0), a.teacher(), 400, 200, Color.RED);
					assertImage(items.get(1), a.teacher(), 100, 100, Color.GREEN);
				},
				() -> {
					UUID second = partTitled(a.lesson(), "Page 2");
					assertEquals(draftView("failed", failedPage(1, "LLM_TIMEOUT"),
							pageView(2, "done", second, 1, 1, 0, List.of(itemsOf(second).get(0).id()), null),
							failedPage(3, "LLM_LIMIT_REACHED")), read(a, draft));
				},
				() -> assertEquals(2, mediaRows().size(), "media rows"),
				() -> assertEquals(2, mediaFiles().size(), "media files"),
				() -> assertEquals(5, requests, "provider requests"),
				() -> assertEquals(draftView("done", failedPage(1, "LLM_TIMEOUT")), read(b, overLimitDraft),
						"over the limit"),
				() -> assertEquals(List.of(), partTitles(b.lesson()), "parts over the limit"),
				() -> assertEquals(requests + 2, provider.requests().size(), "provider requests over the limit"));
	}

	// ----- R35-S5

	/** A white page of 400 by 400 pixels with noise in {@code noisy} and then grey in {@code plain}, each or null. */
	private static byte[] page(CropRect noisy, CropRect plain) {
		BufferedImage image = CropFixtures.solid(400, 400, Color.WHITE);
		if (noisy != null) {
			var at = noisy.pixels(400, 400);
			var graphics = image.createGraphics();
			graphics.drawImage(CropFixtures.noise(at.width, at.height), at.x, at.y, null);
			graphics.dispose();
		}
		if (plain != null) {
			var at = plain.pixels(400, 400);
			CropFixtures.fill(image, Color.GRAY, at.x, at.y, at.width, at.height);
		}
		return CropFixtures.jpegOf(image);
	}

	/** The bytes of the image the page saver cuts of this rectangle. */
	private long cropBytes(Desk desk, CropRect rect) {
		return cropper.cut(desk.teacher(), desk.importId(), 1, rect).length;
	}

	/** One drafted case: its desk, the draft as read, and the library before and after. */
	private record Case(
			Desk desk,
			Object read,
			long before,
			long free,
			long after) {
	}

	private Case drafted(Desk desk, long free, Runnable script) {
		fillLibraryLeaving(desk.teacher(), free);
		long before = libraryBytes(desk.teacher());
		llm.reset();
		script.run();
		String draft = draftAndRun(desk, desk.lesson(), 1);
		return new Case(desk, read(desk, draft), before, free, libraryBytes(desk.teacher()));
	}

	/** Each item as its type, and an image with its size. */
	private List<String> items(Desk desk) {
		return itemsOf(partTitled(desk.lesson(), "Page 1")).stream()
				.map(item -> "image".equals(item.type()) ? "image " + storedPicture(item) : item.type())
				.toList();
	}

	/**
	 * The page is {@code failed} with {@code LIBRARY_FULL}, keeps its part with these items and counts; the image
	 * items of failed blocks are those at {@code imageItems}.
	 */
	private void assertPartial(String label, Case one, List<String> expected, int saved, int asImage, int failed,
			List<Integer> imageItems) {
		assertEquals(expected, items(one.desk()), label + " items");
		UUID part = partTitled(one.desk().lesson(), "Page 1");
		List<ItemRow> rows = itemsOf(part);
		assertEquals(draftView("done", pageView(1, "failed", part, saved, asImage, failed,
				imageItems.stream().map(at -> rows.get(at).id()).toList(), LIBRARY_FULL)), one.read(), label);
	}

	private static void assertQuota(String label, Case one) {
		assertTrue(one.after() <= one.before() + one.free(),
				label + " used " + one.after() + " of " + (one.before() + one.free()));
	}

	@Test
	@DisplayName("[content-import/R35-S5] A full library saves failed blocks first and counts a picture that does not "
			+ "fit, also a task's")
	void aFullLibrarySavesFailedBlocksFirstAndCountsAPictureThatDoesNotFit() {
		// given (a) to (e), each in a library of its own with the free bytes computed from the crops themselves
		CropRect p1 = new CropRect(0.25, 0.05, 0.25, 0.25);
		CropRect f = new CropRect(0, 0.375, 1, 0.25);
		CropRect p2 = new CropRect(0.25, 0.7, 0.25, 0.25);
		String blockF = block("theory", "0,0.375,1,0.25");
		CropRect upper = new CropRect(0, 0, 1, 0.5);
		CropRect inside = new CropRect(0.25, 0.1, 0.25, 0.25);
		String upperTheory = block("theory", "0,0,1,0.5");
		String insidePicture = picture("0.25,0.1,0.25,0.25");

		Desk a = deskWithPages("a@example.com", page(p2, null));
		// P2 is noise, so it is larger than what F and P1 leave: nothing
		long aF = cropBytes(a, f);
		long aP1 = cropBytes(a, p1);
		assertTrue(cropBytes(a, p2) > aP1, "P2 is the larger picture");
		Desk b = deskWithPages("b@example.com", page(null, null));
		long bF = cropBytes(b, f);
		long bP1 = cropBytes(b, p1);
		Desk c = deskWithPages("c@example.com", page(null, null));
		Desk d = deskWithPages("d@example.com", page(upper, inside));
		long dPicture = cropBytes(d, inside);
		assertTrue(cropBytes(d, upper) > dPicture, "F is larger than the picture");
		Desk e = deskWithPages("e@example.com", page(null, null));

		// when
		Map<String, Case> cases = new LinkedHashMap<>();
		cases.put("a", drafted(a, aF + aP1, () -> {
			willLayOut(picture("0.25,0.05,0.25,0.25"), blockF, picture("0.25,0.7,0.25,0.25"));
			willAnswer(EMPTY_ANSWER);
		}));
		cases.put("b", drafted(b, Math.max(bF, bP1), () -> {
			willLayOut(picture("0.25,0.05,0.25,0.25"), blockF);
			willAnswer(EMPTY_ANSWER);
		}));
		cases.put("c", drafted(c, 0, () -> willLayOut(picture("0,0,1,0.95"))));
		cases.put("d", drafted(d, dPicture, () -> {
			willLayOut(upperTheory, insidePicture);
			willAnswer(EMPTY_ANSWER);
		}));
		String task = "Write what the grey box holds.";
		cases.put("e", drafted(e, 0, () -> {
			willLayOut(block(FREE, "0,0,1,0.5"), insidePicture);
			willExtract(Map.of("prompt", task), "suggested");
		}));

		// then
		List<Executable> checks = new ArrayList<>();
		checks.add(() -> assertPartial("(a)", cases.get("a"), List.of("image 100x100", "image 400x100"), 1, 1, 1,
				List.of(1)));
		checks.add(() -> assertPartial("(b)", cases.get("b"), List.of("image 400x100"), 0, 1, 1, List.of(0)));
		checks.add(() -> {
			Map<?, ?> read = (Map<?, ?>) cases.get("c").read();
			Map<?, ?> page = (Map<?, ?>) ((List<?>) read.get("pages")).get(0);
			assertEquals("failed LIBRARY_FULL null",
					page.get("status") + " " + page.get("failureCode") + " " + page.get("partId"), "(c)");
			assertEquals(List.of(), partTitles(c.lesson()), "(c) parts");
		});
		checks.add(() -> assertPartial("(d)", cases.get("d"), List.of("image 100x100"), 1, 0, 1, List.of()));
		checks.add(() -> assertPartial("(e)", cases.get("e"), List.of(FREE), 1, 0, 1, List.of()));
		checks.add(() -> assertEquals(visible(FREE, Map.of("prompt", task)),
				seen(partTitled(e.lesson(), "Page 1")).get(0), "(e) the task"));
		cases.forEach((label, one) -> checks.add(() -> assertQuota("(" + label + ")", one)));
		// the files of (a), (b) and (d), and none more
		checks.add(() -> assertEquals(4, mediaFiles().size(), "media files"));
		assertAll(checks);
	}

	@Test
	@DisplayName("[content-import/R35-S6] A commit that fails once saves each picture once")
	void aCommitThatFailsOnceSavesEachPictureOnce() {
		// given a queued two-page draft, page 1 with a theory block and two pictures inside it, and queuing the next
		// job fails once
		BufferedImage image = CropFixtures.solid(400, 400, Color.RED);
		CropFixtures.fill(image, Color.GREEN, 40, 40, 100, 100);
		CropFixtures.fill(image, Color.BLUE, 240, 40, 100, 100);
		Desk a = deskWithPages("a@example.com", CropFixtures.jpegOf(image), bandedPage(400, 200, 2));
		draft(a).pages(PageSpec.pending(1), PageSpec.pending(2)).insert();
		String text = "The two squares hang over the door.";
		for (int run = 0; run < 2; run++) {
			willLayOut(block("theory", "0,0,1,0.5"), picture("0.1,0.1,0.25,0.25"), picture("0.6,0.1,0.25,0.25"));
			willExtractTheory(text);
		}
		willDraftTheoryPage("The door is closed at night.");
		AtomicBoolean refused = failNextDraftEnqueue("enqueue refused by the test");

		// when
		runJobs();
		boolean refusedOnce = refused.get();
		List<PartRow> partsAfterFirst = partsOf(a.lesson());
		long itemsAfterFirst = countRows("items");
		List<MediaRow> rowsAfterFirst = mediaRows();
		advance(RETRY_DELAY);
		runJobs();

		// then
		assertAll(
				() -> assertTrue(refusedOnce, "the next job was queued and refused"),
				() -> assertEquals(List.of(), partsAfterFirst, "parts after the first run"),
				() -> assertEquals(0, itemsAfterFirst, "items after the first run"),
				() -> assertEquals(List.of(), rowsAfterFirst, "media rows after the first run"),
				() -> assertEquals(List.of("Page 1", "Page 2"), partTitles(a.lesson()), "parts"),
				() -> assertEquals(List.of("image", "image", "theory"),
						typesOf(partTitled(a.lesson(), "Page 1")), "items of page 1"),
				() -> {
					List<ItemRow> items = itemsOf(partTitled(a.lesson(), "Page 1"));
					assertImage(items.get(0), a.teacher(), 100, 100, Color.GREEN);
					assertImage(items.get(1), a.teacher(), 100, 100, Color.BLUE);
				},
				() -> assertEquals(2, mediaRows().size(), "media rows"),
				() -> assertEquals(6, provider.requests().size(), "provider requests: page 1 twice, page 2 once"));
	}
}
