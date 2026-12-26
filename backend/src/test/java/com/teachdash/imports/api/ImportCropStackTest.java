package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.ByteArrayInputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.InputStreamSource;

import com.teachdash.imports.domain.CropRect;
import com.teachdash.imports.domain.PageCropper;
import com.teachdash.imports.support.Attempt;
import com.teachdash.imports.support.CropFixtures;
import com.teachdash.imports.support.ImportCropLargeApiTest;
import com.teachdash.imports.support.ImportFixtures;
import com.teachdash.imports.support.RecordingImageReaders;
import com.teachdash.imports.support.StreamGate;

/** content-import R21-S8 and S9: the crop helper on two rectangles of one page. */
class ImportCropStackTest extends ImportCropLargeApiTest {

	private static final CropRect LOWER_LEFT = new CropRect(0, 0.5, 0.5, 0.25);

	private static final CropRect UPPER_RIGHT = new CropRect(0.5, 0, 0.5, 0.25);

	@Autowired
	private PageCropper cropper;

	@Test
	@DisplayName("[content-import/R21-S8] Both parts are decoded one after the other under one crop permit")
	void bothPartsAreDecodedOneAfterTheOtherUnderOnePermit() throws Exception {
		// given a page of 1000 by 1000 pixels, a recording image reader and three page streams that block
		byte[] page = ImportFixtures.png(1000, 1000);
		StreamGate gate = new StreamGate();
		ExecutorService executor = Executors.newCachedThreadPool(Thread.ofPlatform().daemon().factory());
		Attempt<byte[]> one;
		List<String> events;
		boolean oneReading;
		boolean twoReading;
		boolean threeReading;
		List<Attempt<byte[]>> together = new ArrayList<>();
		try {
			// when one stacked crop is made, and then three run in parallel and are released
			try (RecordingImageReaders readers = RecordingImageReaders.install()) {
				one = stacked(executor, source(page), LOWER_LEFT, UPPER_RIGHT).get(15, TimeUnit.SECONDS);
				events = readers.events();
			}
			List<CompletableFuture<Attempt<byte[]>>> calls = new ArrayList<>();
			for (int i = 0; i < 3; i++) {
				calls.add(stacked(executor, () -> gate.wrap(new ByteArrayInputStream(page)), LOWER_LEFT,
						UPPER_RIGHT));
			}
			CompletableFuture<Void> all = CompletableFuture.allOf(calls.toArray(CompletableFuture[]::new));
			oneReading = gate.awaitReaderOf(all);
			twoReading = gate.awaitReaderOf(all);
			threeReading = gate.anotherReaderWithin(500);
			gate.release();
			for (CompletableFuture<Attempt<byte[]>> call : calls) {
				together.add(call.get(30, TimeUnit.SECONDS));
			}
		}
		finally {
			gate.release();
			executor.shutdownNow();
		}

		// then
		assertAll(
				() -> assertEquals(
						List.of("begin 0,500 500x250", "end 0,500 500x250", "begin 500,0 500x250",
								"end 500,0 500x250"),
						events),
				() -> assertTrue(oneReading && twoReading, "two calls never read their pages at once"),
				() -> assertFalse(threeReading, "a third call read its page while two were decoding"),
				() -> assertEquals("JPEG 500x500", jpeg(one.returned())),
				() -> together.forEach(call -> assertEquals("JPEG 500x500", jpeg(call.returned()))),
				() -> assertNothingStored());
	}

	@Test
	@DisplayName("[content-import/R21-S9] A part that cannot be decoded fails the whole image")
	void aPartThatCannotBeDecodedFailsTheWholeImage() throws Exception {
		// given a page cut off in the middle of its pixel data; a JPEG, as the PNG reader of the JDK gives no
		// region at all of a cut file, so no part of it would be whole
		byte[] cut = CropFixtures.cutJpeg(CropFixtures.jpegOf(CropFixtures.noise(400, 400)));
		CropRect whole = new CropRect(0, 0, 0.5, 0.25);
		CropRect alsoWhole = new CropRect(0.5, 0, 0.5, 0.25);
		CropRect missing = new CropRect(0, 0.75, 0.5, 0.25);
		StreamGate gate = new StreamGate();
		InputStreamSource held = () -> gate.wrap(new ByteArrayInputStream(cut));
		ExecutorService executor = Executors.newCachedThreadPool(Thread.ofPlatform().daemon().factory());
		Attempt<byte[]> failed;
		boolean oneReading;
		boolean twoReading;
		List<Attempt<byte[]>> others = new ArrayList<>();
		try {
			// when the stacked crop is made, and then two more at once of two rectangles in the whole part
			failed = stacked(executor, source(cut), whole, missing).get(15, TimeUnit.SECONDS);
			List<CompletableFuture<Attempt<byte[]>>> calls = List.of(
					stacked(executor, held, whole, alsoWhole),
					stacked(executor, held, alsoWhole, whole));
			CompletableFuture<Void> all = CompletableFuture.allOf(calls.toArray(CompletableFuture[]::new));
			oneReading = gate.awaitReaderOf(all);
			twoReading = gate.awaitReaderOf(all);
			gate.release();
			for (CompletableFuture<Attempt<byte[]>> call : calls) {
				others.add(call.get(15, TimeUnit.SECONDS));
			}
		}
		finally {
			gate.release();
			executor.shutdownNow();
		}

		// then
		assertAll(
				() -> failed.refusedWith("PAGE_UNREADABLE"),
				() -> assertNull(failed.value(), "an image of the failed call"),
				() -> assertTrue(oneReading && twoReading, "the failed call kept a crop permit"),
				() -> others.forEach(call -> assertEquals("200x200", CropFixtures.picture(call.returned()))));
	}

	private static String jpeg(byte[] bytes) {
		return (CropFixtures.isJpeg(bytes) ? "JPEG " : "not a JPEG ") + CropFixtures.picture(bytes);
	}

	private static InputStreamSource source(byte[] page) {
		return () -> new ByteArrayInputStream(page);
	}

	private CompletableFuture<Attempt<byte[]>> stacked(ExecutorService executor, InputStreamSource page,
			CropRect first, CropRect second) {
		return CompletableFuture.supplyAsync(() -> Attempt.of(() -> cropper.crop(page, first, second)), executor);
	}
}
