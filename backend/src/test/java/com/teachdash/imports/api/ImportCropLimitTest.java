package com.teachdash.imports.api;

import static com.teachdash.imports.support.SentRequests.answers;
import static com.teachdash.imports.support.SentRequests.openedBeforeAnswer;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.awt.Color;
import java.io.IOException;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;

import javax.sql.DataSource;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;

import com.teachdash.answers.support.HeldLock;
import com.teachdash.imports.support.BlockingImportStorageConfig;
import com.teachdash.imports.support.BlockingImportStorageConfig.BlockingImportStorage;
import com.teachdash.imports.support.CropFixtures;
import com.teachdash.imports.support.ImportCropApiTest;
import com.teachdash.imports.support.ImportFixtures;
import com.teachdash.imports.support.PdfFixtures;
import com.teachdash.imports.support.PdfImportRows;
import com.teachdash.imports.support.SentRequests;
import com.teachdash.imports.support.StreamGate;
import com.teachdash.media.support.LeakyStorageConfig;
import com.teachdash.media.support.LeakyStorageConfig.LeakyStorage;
import com.teachdash.support.TestClient;
import com.teachdash.support.TestPlans;

import io.restassured.response.Response;

/** content-import R19-S1 to S3: the running crops of one teacher, with the test media limits. */
@Import({ BlockingImportStorageConfig.class, LeakyStorageConfig.class })
class ImportCropLimitTest extends ImportCropApiTest {

	private static final String REFUSED = "429 RATE_LIMITED, Retry-After 30";

	/** 32 by 32 pixels of a 200 by 200 page. */
	private static final String SMALLEST = rect("0", "0", "0.16", "0.16");

	/** 20 by 20 pixels of a 200 by 200 page. */
	private static final String TOO_SMALL = rect("0", "0", "0.1", "0.1");

	@Autowired
	private BlockingImportStorage storage;

	@Autowired
	private LeakyStorage mediaStorage;

	@Autowired
	private DataSource dataSource;

	@Override
	protected String newTeacherTier() {
		return TestPlans.QUOTA_5000;
	}

	@BeforeEach
	void resetStorages() {
		storage.reset();
		mediaStorage.reset();
	}

	private ImportRow pageOf(UUID teacherId, byte[] content, String contentType) {
		return createImport(teacherId, content, contentType, 200, 200);
	}

	private ImportRow readablePageOf(UUID teacherId) {
		return pageOf(teacherId, ImportFixtures.png(200, 200), "image/png");
	}

	private ImportRow cutPageOf(UUID teacherId) {
		byte[] cut = CropFixtures.cutPng(CropFixtures.pngOf(CropFixtures.noise(200, 200)));
		return pageOf(teacherId, cut, "image/png");
	}

	private ImportRow pageWithoutBytesOf(UUID teacherId) throws IOException {
		ImportRow imported = readablePageOf(teacherId);
		Files.delete(importRoot().resolve(imported.storageKey()));
		return imported;
	}

	/** A crop of the page that is seen waiting on the gate, so it is running. */
	private static CompletableFuture<Response> heldCrop(
			SentRequests sent,
			StreamGate gate,
			TestClient client,
			UUID importId) throws InterruptedException {
		CompletableFuture<Response> crop = sent.post(client, cropPath(importId, 1), SMALLEST);
		assertTrue(gate.awaitReaderOf(crop), "the crop was not held on its page stream");
		return crop;
	}

	@Test
	@DisplayName("[content-import/R19-S1] A third running crop of one teacher is refused")
	void aThirdRunningCropOfOneTeacherIsRefused() throws Exception {
		// given teachers A and B with their pages, and page streams of A's readable import that block
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		TestClient a = loggedInAs("a@example.com");
		TestClient b = loggedInAs("b@example.com");
		ImportRow readable = readablePageOf(teacherA);
		ImportRow damaged = cutPageOf(teacherA);
		ImportRow noBytes = pageWithoutBytesOf(teacherA);
		ImportRow ofB = readablePageOf(teacherB);
		UUID processing = new PdfImportRows(jdbc, clock, importRoot())
				.processing(teacherA, PdfFixtures.onePage())
				.id();
		StreamGate gate = storage.hold(readable.storageKey());

		// when
		List<String> notReady;
		List<String> overLimit;
		List<String> otherRefusals;
		List<MediaRow> rowsWhileHeld;
		List<String> filesWhileHeld;
		boolean cropOfBLetThrough;
		List<String> afterRelease;
		List<String> last;
		try (SentRequests sent = new SentRequests(storage::reset)) {
			CompletableFuture<Response> first = heldCrop(sent, gate, a, readable.id());
			CompletableFuture<Response> second = heldCrop(sent, gate, a, readable.id());
			overLimit = answers(List.of(
					sent.post(a, cropPath(readable.id(), 1), SMALLEST),
					sent.post(a, cropPath(damaged.id(), 1), SMALLEST),
					sent.post(a, cropPath(readable.id(), 1), TOO_SMALL),
					sent.post(a, cropPath(noBytes.id(), 1), SMALLEST)));
			otherRefusals = answers(List.of(
					sent.post(a, cropPath(UUID.randomUUID(), 1), SMALLEST),
					sent.post(a, cropPath(readable.id(), 2), SMALLEST),
					sent.post(a, cropPath(ofB.id(), 1), SMALLEST),
					sent.post(a, cropPath(readable.id(), 1), "{}")));
			notReady = answers(List.of(sent.post(a, cropPath(processing, 1), SMALLEST)));
			rowsWhileHeld = mediaRows();
			filesWhileHeld = mediaFiles();
			// B's crop waits for the cropper behind A's two, so the open of its page shows that it was let through
			CompletableFuture<Void> opened = storage.nextOpenOf(ofB.storageKey());
			CompletableFuture<Response> cropOfB = sent.post(b, cropPath(ofB.id(), 1), SMALLEST);
			cropOfBLetThrough = openedBeforeAnswer(opened, cropOfB);
			gate.release();
			afterRelease = answers(List.of(cropOfB, first, second));
			last = answers(List.of(sent.post(a, cropPath(readable.id(), 1), SMALLEST)));
		}

		// then
		assertEquals(Collections.nCopies(4, REFUSED), overLimit);
		assertEquals(
				List.of("404 NOT_FOUND", "404 NOT_FOUND", "404 NOT_FOUND", "400 VALIDATION_FAILED"),
				otherRefusals);
		assertEquals(List.of(), rowsWhileHeld);
		assertEquals(List.of(), filesWhileHeld);
		assertTrue(cropOfBLetThrough, "teacher B's crop was refused or never opened its page");
		assertEquals(List.of("201", "201", "201"), afterRelease);
		assertEquals(List.of("201"), last);
		// an import that is not ready is refused before the limit (R17)
		assertEquals(List.of("409 IMPORT_NOT_READY"), notReady);
	}

	@Test
	@DisplayName("[content-import/R19-S2] A crop counts as running until its image is stored")
	void aCropCountsAsRunningUntilItsImageIsStored() throws Exception {
		// given teacher A with a readable page, and another transaction that holds the lock of A's users row
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient a = loggedInAs("a@example.com");
		String path = cropPath(readablePageOf(teacherA).id(), 1);

		// when
		Set<Integer> waitingCrops = new HashSet<>();
		Set<Integer> waitingAfterThird;
		List<String> third;
		List<String> afterRelease;
		List<String> last;
		try (SentRequests sent = new SentRequests(() -> {
		});
				HeldLock lock = new HeldLock(dataSource, "select id from users where id = ? for update", teacherA)) {
			CompletableFuture<Response> first = sent.post(a, path, SMALLEST);
			lock.awaitNewWaiter(jdbc, waitingCrops, "the first crop", first);
			CompletableFuture<Response> second = sent.post(a, path, SMALLEST);
			lock.awaitNewWaiter(jdbc, waitingCrops, "the second crop", second);
			third = answers(List.of(sent.post(a, path, SMALLEST)));
			waitingAfterThird = lock.waiters(jdbc);
			lock.release();
			afterRelease = answers(List.of(first, second));
			last = answers(List.of(sent.post(a, path, SMALLEST)));
		}

		// then
		assertEquals(List.of(REFUSED), third);
		assertEquals(waitingCrops, waitingAfterThird, "the two crops no longer wait to store their images");
		assertEquals(List.of("201", "201"), afterRelease);
		assertEquals(List.of("201"), last);
		assertEquals(List.of(teacherA, teacherA, teacherA), mediaRows().stream().map(MediaRow::teacherId).toList());
	}

	@Test
	@DisplayName("[content-import/R19-S3] Every outcome frees the place of the crop")
	void everyOutcomeFreesThePlaceOfTheCrop() throws Exception {
		// given teacher A with a page for each outcome
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient a = loggedInAs("a@example.com");
		ImportRow readable = pageOf(
				teacherA, CropFixtures.pngOf(CropFixtures.solid(200, 200, Color.BLUE)), "image/png");
		ImportRow noise = createImport(
				teacherA, CropFixtures.pngOf(CropFixtures.noise(100, 100)), "image/png", 100, 100);
		ImportRow threeBytes = pageOf(
				teacherA, new byte[] { (byte) 0xFF, (byte) 0xD8, (byte) 0xFF }, "image/jpeg");
		ImportRow damaged = cutPageOf(teacherA);
		ImportRow noBytes = pageWithoutBytesOf(teacherA);

		// when one crop after another, and then two held at once and a third
		List<String> oneAfterAnother = new ArrayList<>();
		List<String> third;
		List<String> held;
		try (SentRequests sent = new SentRequests(storage::reset)) {
			oneAfterAnother.addAll(answers(List.of(sent.post(a, cropPath(readable.id(), 1), SMALLEST))));
			oneAfterAnother.addAll(answers(List.of(sent.post(a, cropPath(threeBytes.id(), 1), SMALLEST))));
			oneAfterAnother.addAll(answers(List.of(sent.post(a, cropPath(damaged.id(), 1), SMALLEST))));
			oneAfterAnother.addAll(answers(List.of(sent.post(a, cropPath(readable.id(), 1), TOO_SMALL))));
			oneAfterAnother.addAll(answers(List.of(sent.post(a, cropPath(noBytes.id(), 1), SMALLEST))));
			oneAfterAnother.addAll(answers(List.of(sent.post(a, cropPath(noise.id(), 1), rect("0", "0", "1", "1")))));
			MediaRow filler = createLibraryFile(teacherA, 4900);
			oneAfterAnother.addAll(answers(List.of(sent.post(a, cropPath(readable.id(), 1), SMALLEST))));
			jdbc.sql("delete from media_files where id = :id").param("id", filler.id()).update();
			Files.delete(mediaRoot().resolve(filler.storageKey()));
			mediaStorage.failPut();
			oneAfterAnother.addAll(answers(List.of(sent.post(a, cropPath(readable.id(), 1), SMALLEST))));
			mediaStorage.reset();

			StreamGate gate = storage.hold(readable.storageKey());
			CompletableFuture<Response> first = heldCrop(sent, gate, a, readable.id());
			CompletableFuture<Response> second = heldCrop(sent, gate, a, readable.id());
			third = answers(List.of(sent.post(a, cropPath(readable.id(), 1), SMALLEST)));
			gate.release();
			held = answers(List.of(first, second));
		}

		// then
		assertEquals(
				List.of(
						"201",
						"422 PAGE_UNREADABLE",
						"422 PAGE_UNREADABLE",
						"400 VALIDATION_FAILED",
						"404 NOT_FOUND",
						"413 FILE_TOO_LARGE",
						"409 MEDIA_QUOTA_EXCEEDED",
						"500 INTERNAL_ERROR"),
				oneAfterAnother);
		assertEquals(List.of("201", "201"), held);
		assertEquals(List.of(REFUSED), third);
	}
}
