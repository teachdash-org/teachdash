package com.teachdash.imports.domain.draft;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.awt.Color;
import java.awt.image.BufferedImage;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Supplier;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.opentest4j.AssertionFailedError;
import org.springframework.beans.factory.annotation.Autowired;

import com.teachdash.imports.domain.CropRect;
import com.teachdash.imports.domain.extract.PageAnalysis;
import com.teachdash.imports.support.CropFixtures;
import com.teachdash.imports.support.ImportDraftSaveTestBase;

/**
 * The page saver on a built analysis (design D-6 steps 4 to 7, D-7), for the saving scenarios of content-import R15
 * and for R35-S3, whose refused payload no request can produce. The R15 display names start with "PageSaver", so the
 * scenario coverage check does not count them: their scenario tests are those of the api package. R35-S3 starts with
 * its scenario ID, as this is its only test.
 */
class PageSaverTest extends ImportDraftSaveTestBase {

	@Autowired
	private PageSaver saver;

	/** What a call gave, or what it threw, so that a test fails in its THEN. */
	private static <T> Supplier<T> attempt(Supplier<T> call) {
		try {
			T value = call.get();
			return () -> value;
		}
		catch (RuntimeException e) {
			return () -> {
				throw new AssertionFailedError("expected a result, got " + e, e);
			};
		}
	}

	private Supplier<PageSaver.Saved> save(Desk desk, int n, PageAnalysis analysis, Map<Integer, byte[]> crops) {
		return attempt(() -> saver.save(desk.teacher(), desk.course(), desk.lesson(), n, analysis, crops));
	}

	private Supplier<PageSaver.Prepared> prepare(Desk desk, int n, PageAnalysis analysis, Runnable afterCrop) {
		return attempt(() -> saver.prepare(desk.teacher(), desk.importId(), n, analysis, afterCrop));
	}

	private static PageSaver.Saved savedAs(UUID part, int saved, int asImage, int failed, List<UUID> images,
			String code) {
		return new PageSaver.Saved(part, saved, asImage, failed, images, code);
	}

	private static byte[] jpeg(int width, int height, Color colour) {
		return CropFixtures.jpegOf(CropFixtures.solid(width, height, colour));
	}

	/** The prepared page goes on to be saved: each block as "index status". */
	private static List<String> statuses(PageSaver.Prepared prepared) {
		assertEquals(null, prepared.failureCode(), "failureCode");
		return prepared.analysis()
				.blocks()
				.stream()
				.map(block -> block.index() + " " + block.status())
				.toList();
	}

	@Test
	@DisplayName("PageSaver: content-import/R15-S1 pages become parts after the existing ones, items in order")
	void pagesBecomePartsAfterTheExistingOnes() {
		// given a lesson with the part "Warm-up" and the analyses of two pages
		Desk a = desk("a@example.com", 2);
		UUID warmUp = createPart(a.teacher(), a.lesson(), "Warm-up", 1);
		createItem(a.teacher(), warmUp, "theory", "{\"text\":\"Say hello to the baker.\"}", 1);
		List<ItemRow> warmUpBefore = itemsOf(warmUp);
		PageAnalysis one = analysisOf(extractedBlock(0, cropRect(0, 0.5), "theory", BAKERY_THEORY),
				extractedBlock(1, cropRect(0.5, 0.5), "gap-fill", BAKERY_GAPS_STORED));
		PageAnalysis two = analysisOf(extractedBlock(0, cropRect(0, 1), "true-false", BAKERY_STATEMENTS_STORED));

		// when
		Supplier<PageSaver.Saved> first = save(a, 1, one, Map.of());
		Supplier<PageSaver.Saved> second = save(a, 2, two, Map.of());

		// then
		PageSaver.Saved savedOne = first.get();
		PageSaver.Saved savedTwo = second.get();
		assertEquals(List.of("Warm-up", "Page 1", "Page 2"), partTitles(a.lesson()));
		assertEquals(List.of(1, 2, 3), partPositions(a.lesson()));
		assertEquals(savedAs(partTitled(a.lesson(), "Page 1"), 2, 0, 0, List.of(), null), savedOne);
		assertEquals(savedAs(partTitled(a.lesson(), "Page 2"), 1, 0, 0, List.of(), null), savedTwo);
		assertEquals(List.of(visible("theory", BAKERY_THEORY), visible("gap-fill", BAKERY_GAPS_STORED)),
				seen(savedOne.partId()));
		assertEquals(List.of(visible("true-false", BAKERY_STATEMENTS_STORED)), seen(savedTwo.partId()));
		assertEquals(warmUpBefore, itemsOf(warmUp));
	}

	@Test
	@DisplayName("PageSaver: content-import/R15-S2 Russian content is saved unchanged")
	void russianContentIsSavedUnchanged() {
		// given the analysis of a page with invented Russian text
		Desk a = desk("a@example.com", 1);
		PageAnalysis page = analysisOf(extractedBlock(0, cropRect(0, 0.5), "theory", RUSSIAN_THEORY),
				extractedBlock(1, cropRect(0.5, 0.5), "matching", RUSSIAN_PAIRS));

		// when
		Supplier<PageSaver.Saved> saved = save(a, 1, page, Map.of());

		// then
		UUID part = saved.get().partId();
		assertEquals(List.of("Page 1"), partTitles(a.lesson()));
		assertEquals(List.of(visible("theory", RUSSIAN_THEORY), visible("matching", RUSSIAN_PAIRS)), seen(part));
	}

	@Test
	@DisplayName("PageSaver: content-import/R15-S3 every failed block becomes an image of its rectangle")
	void everyFailedBlockBecomesAnImage() {
		// given a page of eight bands: one extracted block and one for each way to fail
		Desk a = deskWithPages("a@example.com", bandedPage(400, 100, 8));
		List<String> codes = List.of("NOTHING_RECOGNISED", "NOT_THIS_TYPE", "EXTRACTION_INVALID", "LLM_TIMEOUT",
				"LLM_PROVIDER_ERROR", "UNKNOWN_TYPE", "CALL_LIMIT");
		List<PageAnalysis.Block> blocks = new ArrayList<>();
		blocks.add(extractedBlock(0, cropRect(0, 0.125), "theory", BAKERY_THEORY));
		for (int i = 0; i < codes.size(); i++) {
			String type = "UNKNOWN_TYPE".equals(codes.get(i)) ? null : "theory";
			blocks.add(failedBlock(i + 1, cropRect((i + 1) * 0.125, 0.125), type, codes.get(i)));
		}
		AtomicInteger afterCrop = new AtomicInteger();

		// when
		Supplier<PageSaver.Prepared> prepared = prepare(a, 1, new PageAnalysis(blocks, null, null, null),
				afterCrop::incrementAndGet);
		Supplier<PageSaver.Saved> saved = attempt(() -> saver.save(a.teacher(), a.course(), a.lesson(), 1,
				prepared.get().analysis(), prepared.get().crops()));

		// then
		assertEquals(Set.of(1, 2, 3, 4, 5, 6, 7), new TreeSet<>(prepared.get().crops().keySet()));
		assertEquals(7, afterCrop.get(), "runs after a crop");
		for (int band = 1; band < 8; band++) {
			assertColour(400, 100, BAND_COLOURS.get(band), prepared.get().crops().get(band));
		}
		UUID part = saved.get().partId();
		List<ItemRow> items = itemsOf(part);
		assertEquals(List.of("theory", "image", "image", "image", "image", "image", "image", "image"), typesOf(part));
		for (int band = 1; band < 8; band++) {
			assertImage(items.get(band), a.teacher(), 400, 100, BAND_COLOURS.get(band));
		}
		assertEquals(savedAs(part, 1, 7, 0, items.stream().skip(1).map(ItemRow::id).toList(), null), saved.get());
	}

	@Test
	@DisplayName("PageSaver: content-import/R15-S4 a page without usable blocks is one image of the whole page")
	void aPageWithoutUsableBlocksIsOneImage() {
		// given a 400 by 600 page, red above and blue below, whose layout had no block
		Desk a = deskWithPages("a@example.com", stripes(400, 300, Color.RED, Color.BLUE));

		// when
		Supplier<PageSaver.Prepared> prepared = prepare(a, 1,
				new PageAnalysis(List.of(), null, "LAYOUT_INVALID", null), () -> {
				});
		Supplier<PageSaver.Saved> saved = attempt(() -> saver.save(a.teacher(), a.course(), a.lesson(), 1,
				prepared.get().analysis(), prepared.get().crops()));

		// then
		assertEquals(List.of("0 FAILED"), statuses(prepared.get()));
		BufferedImage image = CropFixtures.decode(prepared.get().crops().get(0));
		assertEquals("400x600", image.getWidth() + "x" + image.getHeight());
		assertEquals(true, new Color(image.getRGB(200, 100)).getRed() > 200, "red above");
		assertEquals(true, new Color(image.getRGB(200, 500)).getBlue() > 200, "blue below");
		UUID part = saved.get().partId();
		assertEquals(List.of("image"), typesOf(part));
		assertEquals(savedAs(part, 0, 1, 0, List.of(itemsOf(part).get(0).id()), null), saved.get());
	}

	@Test
	@DisplayName("PageSaver: content-import/R15-S8 a full lesson gets no part")
	void aFullLessonGetsNoPart() {
		// given a lesson with 19 of 20 parts
		Desk a = desk("a@example.com", 2);
		for (int i = 1; i <= 19; i++) {
			createPart(a.teacher(), a.lesson(), "Part " + i, i);
		}
		PageAnalysis page = analysisOf(extractedBlock(0, cropRect(0, 1), "theory", BAKERY_THEORY));

		// when
		Supplier<PageSaver.Saved> first = save(a, 1, page, Map.of());
		Supplier<PageSaver.Saved> second = save(a, 2, page, Map.of());

		// then
		PageSaver.Saved last = first.get();
		assertEquals(savedAs(partTitled(a.lesson(), "Page 1"), 1, 0, 0, List.of(), null), last);
		assertEquals(savedAs(null, 0, 0, 0, List.of(), "LESSON_FULL"), second.get());
		assertEquals(20, partsOf(a.lesson()).size(), "parts");
		assertEquals(1, countRows("items"), "items");
	}

	@Test
	@DisplayName("PageSaver: content-import/R15-S10 a full library saves what fits")
	void aFullLibrarySavesWhatFits() {
		// given a large crop, an extracted block and a small crop, and room for the small one only
		Desk a = desk("a@example.com", 1);
		byte[] large = CropFixtures.jpegOf(CropFixtures.noise(400, 400));
		byte[] small = jpeg(400, 100, Color.GREEN);
		long free = small.length + 100;
		assertEquals(true, large.length > free, "the large crop does not fit");
		fillLibraryLeaving(a.teacher(), free);
		PageAnalysis page = analysisOf(failedBlock(0, cropRect(0, 0.5), "theory", "NOTHING_RECOGNISED"),
				extractedBlock(1, cropRect(0.5, 0.25), "theory", BAKERY_THEORY),
				failedBlock(2, cropRect(0.75, 0.25), "theory", "NOTHING_RECOGNISED"));

		// when
		Supplier<PageSaver.Saved> saved = save(a, 1, page, Map.of(0, large, 2, small));

		// then
		UUID part = saved.get().partId();
		assertEquals(List.of("Page 1"), partTitles(a.lesson()));
		assertEquals(List.of("theory", "image"), typesOf(part));
		assertImage(itemsOf(part).get(1), a.teacher(), 400, 100, Color.GREEN);
		assertEquals(savedAs(part, 1, 1, 1, List.of(itemsOf(part).get(1).id()), "LIBRARY_FULL"), saved.get());
		assertEquals(1, mediaFiles().size(), "stored files");
	}

	@Test
	@DisplayName("PageSaver: content-import/R15-S10 images are taken in order while they still fit")
	void imagesAreTakenInOrderWhileTheyFit() {
		// given two small crops and room for either of them, not for both
		Desk a = desk("a@example.com", 1);
		byte[] first = jpeg(400, 100, Color.GREEN);
		byte[] second = jpeg(400, 100, Color.BLUE);
		long free = first.length + second.length - 1;
		fillLibraryLeaving(a.teacher(), free);
		PageAnalysis page = analysisOf(failedBlock(0, cropRect(0, 0.5), "theory", "NOTHING_RECOGNISED"),
				failedBlock(1, cropRect(0.5, 0.5), "theory", "NOTHING_RECOGNISED"));

		// when
		Supplier<PageSaver.Saved> saved = save(a, 1, page, Map.of(0, first, 1, second));

		// then
		UUID part = saved.get().partId();
		assertEquals(List.of("image"), typesOf(part));
		assertImage(itemsOf(part).get(0), a.teacher(), 400, 100, Color.GREEN);
		assertEquals(savedAs(part, 0, 1, 1, List.of(itemsOf(part).get(0).id()), "LIBRARY_FULL"), saved.get());
		assertEquals(1, mediaFiles().size(), "stored files");
	}

	@Test
	@DisplayName("PageSaver: content-import/R15-S6 a page whose blocks were never sent is saved as images")
	void aPageOfUnsentBlocksOnlyIsSavedAsImages() {
		// given a page of an unknown block and one past the call limit, so no block was sent
		Desk a = deskWithPages("a@example.com", stripes(400, 200, Color.RED, Color.BLUE));
		PageAnalysis page = analysisOf(failedBlock(0, cropRect(0, 0.5), null, "UNKNOWN_TYPE"),
				failedBlock(1, cropRect(0.5, 0.5), "theory", "CALL_LIMIT"));

		// when
		Supplier<PageSaver.Prepared> prepared = prepare(a, 1, page, () -> {
		});

		// then
		assertEquals(List.of("0 FAILED", "1 FAILED"), statuses(prepared.get()));
		assertEquals(Set.of(0, 1), prepared.get().crops().keySet());
		assertColour(400, 200, Color.RED, prepared.get().crops().get(0));
		assertColour(400, 200, Color.BLUE, prepared.get().crops().get(1));
	}

	@Test
	@DisplayName("PageSaver: content-import/R15-S11 a page of which nothing fits makes no part")
	void aPageOfWhichNothingFitsMakesNoPart() {
		// given a library with no free byte, a page of two images and a page of one extracted block
		Desk a = desk("a@example.com", 2);
		fillLibraryLeaving(a.teacher(), 0);
		PageAnalysis images = analysisOf(failedBlock(0, cropRect(0, 0.5), "theory", "NOTHING_RECOGNISED"),
				failedBlock(1, cropRect(0.5, 0.5), "theory", "NOTHING_RECOGNISED"));
		PageAnalysis text = analysisOf(extractedBlock(0, cropRect(0, 1), "theory", BAKERY_THEORY));
		byte[] crop = jpeg(400, 200, Color.GREEN);

		// when
		Supplier<PageSaver.Saved> first = save(a, 1, images, Map.of(0, crop, 1, crop));
		Supplier<PageSaver.Saved> second = save(a, 2, text, Map.of());

		// then
		assertEquals(savedAs(null, 0, 0, 0, List.of(), "LIBRARY_FULL"), first.get());
		assertEquals(savedAs(partTitled(a.lesson(), "Page 2"), 1, 0, 0, List.of(), null), second.get());
		assertEquals(List.of("Page 2"), partTitles(a.lesson()));
		assertEquals(List.of(), mediaFiles());
	}

	@Test
	@DisplayName("PageSaver: content-import/R15-S13 a payload the item rules refuse becomes an image")
	void aRefusedPayloadBecomesAnImage() {
		// given an extracted block with blank text, which the item rules refuse, and a valid one
		Desk a = deskWithPages("a@example.com", stripes(400, 200, Color.RED, Color.BLUE));
		PageAnalysis page = analysisOf(extractedBlock(0, cropRect(0, 0.5), "theory", Map.of("text", "")),
				extractedBlock(1, cropRect(0.5, 0.5), "theory", BAKERY_THEORY));

		// when
		Supplier<PageSaver.Prepared> prepared = prepare(a, 1, page, () -> {
		});
		Supplier<PageSaver.Saved> saved = attempt(() -> saver.save(a.teacher(), a.course(), a.lesson(), 1,
				prepared.get().analysis(), prepared.get().crops()));

		// then
		assertEquals(List.of("0 FAILED", "1 EXTRACTED"), statuses(prepared.get()));
		assertEquals(Set.of(0), prepared.get().crops().keySet());
		UUID part = saved.get().partId();
		List<ItemRow> items = itemsOf(part);
		assertEquals(List.of("image", "theory"), typesOf(part));
		assertImage(items.get(0), a.teacher(), 400, 200, Color.RED);
		assertEquals(visible("theory", BAKERY_THEORY), seen(part).get(1));
		assertEquals(savedAs(part, 1, 1, 0, List.of(items.get(0).id()), null), saved.get());
	}

	/** A picture block; the status by name, so that the test compiles without it. Call it inside the captured call. */
	private static PageAnalysis.Block pictureOf(int index, CropRect rect) {
		return new PageAnalysis.Block(index, rect, null, "picture", PageAnalysis.Status.valueOf("PICTURE"), null, null,
				null);
	}

	@Test
	@DisplayName("[content-import/R35-S3] A refused payload takes the pictures on its block, and each crop runs the "
			+ "callback")
	void aRefusedPayloadTakesThePicturesOnItsBlock() {
		// given a theory block over the upper half with a payload the item rules refuse, a picture inside it and one
		// below on no block
		BufferedImage page = CropFixtures.solid(400, 400, Color.WHITE);
		CropFixtures.fill(page, Color.RED, 0, 0, 400, 200);
		CropFixtures.fill(page, Color.GREEN, 100, 40, 100, 80);
		CropFixtures.fill(page, Color.BLUE, 0, 240, 100, 100);
		Desk a = deskWithPages("a@example.com", CropFixtures.jpegOf(page));
		AtomicInteger afterCrop = new AtomicInteger();

		// when the page is prepared and saved
		Supplier<PageSaver.Saved> saved = attempt(() -> {
			PageAnalysis analysis = analysisOf(
					pictureOf(0, new CropRect(0.25, 0.1, 0.25, 0.2)),
					extractedBlock(1, cropRect(0, 0.5), "theory", Map.of("text", "")),
					pictureOf(2, new CropRect(0, 0.6, 0.25, 0.25)));
			PageSaver.Prepared ready = saver.prepare(a.teacher(), a.importId(), 1, analysis,
					afterCrop::incrementAndGet);
			return saver.save(a.teacher(), a.course(), a.lesson(), 1, ready.analysis(), ready.crops());
		});

		// then
		UUID part = saved.get().partId();
		assertEquals(3, afterCrop.get(), "runs after a crop");
		List<ItemRow> items = itemsOf(part);
		assertEquals(List.of("image", "image"), typesOf(part));
		assertEquals("400x200 RED GREEN", storedPicture(items.get(0), new int[] { 20, 20 }, new int[] { 150, 80 }),
				"the block");
		assertImage(items.get(1), a.teacher(), 100, 100, Color.BLUE);
		assertEquals(savedAs(part, 1, 1, 0, List.of(items.get(0).id()), null), saved.get());
		assertEquals(2, mediaFiles().size(), "stored files");
	}
}
