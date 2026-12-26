package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.stream.Stream;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;

import com.teachdash.imports.domain.render.PdfRenderer;
import com.teachdash.imports.domain.render.RenderListener;
import com.teachdash.imports.support.ImportFixtures;
import com.teachdash.imports.support.ImportRenderTestBase;
import com.teachdash.imports.support.PdfFixtures;
import com.teachdash.imports.support.PdfImportRows;
import com.teachdash.imports.support.RenderProcesses;
import com.teachdash.imports.support.TestRenderLimits;
import com.teachdash.media.support.LogCapture;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** content-import R5: what a delete and the daily cleanup do with PDF imports and with what a render left. */
@Timeout(value = 5, unit = TimeUnit.MINUTES)
class ImportRenderCleanupTest extends ImportRenderTestBase {

	@Test
	@DisplayName("[content-import/R5-S10] Deleting an import stops its running render")
	void deletingAnImportStopsItsRunningRender() {
		// given teacher A and a PDF import whose render process runs on a page that never ends, with the default limits
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		TestClient a = loggedInAs("a@example.com");
		PdfImportRows.Row uploaded = pdfRows.processing(teacher, PdfFixtures.endless());
		CountDownLatch opened = new CountDownLatch(1);
		renderer.onEveryRun(run -> run.delegate(telling(opened), TestRenderLimits.defaults()));
		Future<?> job = runDueInBackground(worker);
		try {
			awaitDoneOr(job, () -> opened.getCount() == 0);
			boolean rendering = opened.getCount() == 0 && !job.isDone() && !RenderProcesses.live().isEmpty();

			// when teacher A deletes the import
			Response deleted = a.delete(IMPORTS + "/" + uploaded.id());
			boolean endedInTime = endsWithin(job, Duration.ofSeconds(5));

			// then the job is done, no render process is left and nothing of the import exists
			assertAll(
					() -> assertTrue(rendering, "no render process was running when the import was deleted"),
					() -> assertEquals(204, deleted.statusCode()),
					() -> assertTrue(endedInTime, "the job did not end within 5 seconds of the delete"),
					() -> assertEquals("done", pdfRows.jobs().read(uploaded.renderJobId()).status()),
					() -> RenderProcesses.assertNoneWithin(Duration.ofSeconds(5)),
					() -> assertFalse(rowExists(uploaded.id())),
					() -> assertFalse(pagesExist(uploaded.id())),
					() -> assertEquals(List.of(), storedKeys()),
					() -> assertEquals(List.of(), workDirEntries()));
		}
		finally {
			// a render that nothing stopped would outlive the test
			RenderProcesses.destroyAll();
			join(job);
		}
	}

	@Test
	@DisplayName("[content-import/R5-S11] Deleting a queued import leaves nothing and the job does nothing")
	void deletingAQueuedImportLeavesNothing() {
		// given teacher A and a PDF import whose job has not run
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		TestClient a = loggedInAs("a@example.com");
		PdfImportRows.Row uploaded = pdfRows.processing(teacher, PdfFixtures.onePage());

		// when teacher A deletes it and the job then runs
		Response deleted = a.delete(IMPORTS + "/" + uploaded.id());
		worker.runDue();

		// then the job is done, no render was started and no row or stored file exists
		assertAll(
				() -> assertEquals(204, deleted.statusCode()),
				() -> assertEquals("done", pdfRows.jobs().read(uploaded.renderJobId()).status()),
				() -> assertEquals(List.of(), renderer.calls()),
				() -> assertFalse(rowExists(uploaded.id())),
				() -> assertFalse(pagesExist(uploaded.id())),
				() -> assertEquals(List.of(), storedKeys()),
				() -> assertEquals(List.of(), workDirEntries()));
	}

	@Test
	@DisplayName("[content-import/R5-S11] Deleting a ready or a failed PDF import, which has no stored PDF, leaves nothing")
	void deletingAReadyOrFailedImportLeavesNothing() {
		// given teacher A with a ready two page PDF import and a failed one
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		TestClient a = loggedInAs("a@example.com");
		PdfImportRows.Row ready = pdfRows.ready(teacher, ImportFixtures.jpeg(20, 10), ImportFixtures.jpeg(20, 10));
		PdfImportRows.Row failed = pdfRows.failed(teacher, "PDF_UNREADABLE");

		// when teacher A deletes both
		Response deletedReady = a.delete(IMPORTS + "/" + ready.id());
		Response deletedFailed = a.delete(IMPORTS + "/" + failed.id());

		// then both are 204 and neither rows nor page bytes remain
		assertAll(
				() -> assertEquals(204, deletedReady.statusCode()),
				() -> assertEquals(204, deletedFailed.statusCode()),
				() -> assertFalse(rowExists(ready.id())),
				() -> assertFalse(rowExists(failed.id())),
				() -> assertFalse(pagesExist(ready.id())),
				() -> assertEquals(List.of(), storedKeys()));
	}

	@Test
	@DisplayName("[content-import/R5-S15] A byte delete that fails is swept later")
	void aByteDeleteThatFailsIsSweptLater() {
		// given a storage whose delete throws while one PDF import is rendered and another one fails after a page
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		PdfImportRows.Row good = pdfRows.processing(teacher, PdfFixtures.onePage());
		PdfImportRows.Row bad = pdfRows.processing(teacher, PdfFixtures.pages(2));
		renderer.onEveryRun(run -> {
			if (sha256Hex(run.call().pdfBytes()).equals(good.sha256())) {
				run.pages(1);
				run.page(1);
			}
			else {
				run.pages(2);
				run.page(1);
				run.refuse("PDF_UNREADABLE");
			}
		});
		storage.failAllDeletes();
		worker.runDue();
		PdfImportRows.Row ready = pdfRows.read(good.id());
		PdfImportRows.Row failed = pdfRows.read(bad.id());
		List<String> pageKeys = pdfRows.pagesOf(good.id()).stream().map(PageRow::storageKey).toList();
		int leftByTheFailedDeletes = storedKeys().size() - pageKeys.size();

		// when the storage is repaired and a cleanup run happens after the grace
		storage.reset();
		advance(Duration.ofDays(2));
		cleanup.run();

		// then both renders ended as usual with no key on their rows, and no byte of the PDFs or the failure remains
		assertAll(
				() -> assertEquals("ready", ready.status()),
				() -> assertEquals(null, ready.storageKey()),
				() -> assertEquals("failed", failed.status()),
				() -> assertEquals("PDF_UNREADABLE", failed.failureCode()),
				() -> assertEquals(null, failed.storageKey()),
				() -> assertEquals("done", pdfRows.jobs().read(good.renderJobId()).status()),
				() -> assertEquals("failed", pdfRows.jobs().read(bad.renderJobId()).status()),
				// the two PDFs and the page of the failed import
				() -> assertEquals(3, leftByTheFailedDeletes),
				() -> assertEquals(1, pageKeys.size()),
				() -> assertEquals(pageKeys, storedKeys()));
	}

	@Test
	@DisplayName("[content-import/R5-S16] The daily cleanup removes run directories left behind")
	void theDailyCleanupRemovesRunDirectoriesLeftBehind() throws IOException {
		// given an old and a young run directory, and an old directory and an old file of other names
		Duration old = Duration.ofDays(2);
		Path left = runDirectory("render-run-" + UUID.randomUUID(), old);
		Path young = runDirectory("render-run-" + UUID.randomUUID(), Duration.ofMinutes(5));
		Path other = runDirectory("render-run-notes", old);
		Path file = Files.writeString(workDir().resolve("notes.txt"), "not ours");
		setAge(file, old);
		try {
			// when a cleanup run happens
			List<String> lines;
			try (LogCapture log = new LogCapture()) {
				cleanup.run();
				lines = log.infoMessages(CLEANUP_SERVICE);
			}

			// then only the older run directory is gone, with its files, and the counted line says nothing of it
			assertAll(
					() -> assertFalse(Files.exists(left), "the old run directory is still there"),
					() -> assertTrue(Files.isRegularFile(young.resolve("source.pdf")), "the young run directory"),
					() -> assertTrue(Files.isRegularFile(other.resolve("source.pdf")), "the other directory"),
					() -> assertTrue(Files.isRegularFile(file), "the other file"),
					() -> assertEquals(1, lines.size()),
					() -> assertEquals(List.of(0L, 0L, 0L, 0L), numbersIn(lines.get(0))));
		}
		finally {
			deleteContent(workDir());
		}
	}

	@Test
	@DisplayName("[content-import/R5-S16] A cleanup run with no work directory, as before any render, ends as usual")
	void aCleanupRunWithoutAWorkDirectoryEndsAsUsual() throws IOException {
		// given no work directory
		Files.delete(workDir());
		try {
			// when a cleanup run happens
			Throwable thrown;
			List<String> lines;
			try (LogCapture log = new LogCapture()) {
				thrown = runCatching();
				lines = log.infoMessages(CLEANUP_SERVICE);
			}

			// then the run ends with its counted line
			assertAll(
					() -> assertNull(thrown),
					() -> assertEquals(1, lines.size()),
					() -> assertEquals(List.of(0L, 0L, 0L, 0L), numbersIn(lines.get(0))));
		}
		finally {
			Files.createDirectories(workDir());
		}
	}

	@Test
	@DisplayName("[content-import/R5-S17] The retention run deletes a ready and a failed PDF import, with no stored PDF")
	void theRetentionRunDeletesAReadyAndAFailedImport() {
		// given a ready two page PDF import of teacher A and a failed one of teacher B, both older than the retention
		byte[] one = ImportFixtures.jpeg(20, 10);
		byte[] two = ImportFixtures.jpeg(20, 10);
		PdfImportRows.Row ready = pdfRows.ready(createTeacher("a@example.com", "teacher-pass-1"), one, two);
		PdfImportRows.Row failed = pdfRows.failed(createTeacher("b@example.com", "teacher-pass-1"),
				"PDF_UNREADABLE");
		Instant expired = clock.instant().minus(RETENTION).minus(Duration.ofDays(1));
		pdfRows.setCreatedAt(ready.id(), expired);
		pdfRows.setCreatedAt(failed.id(), expired);

		// when a cleanup run happens
		Throwable thrown;
		List<String> lines;
		try (LogCapture log = new LogCapture()) {
			thrown = runCatching();
			lines = log.infoMessages(CLEANUP_SERVICE);
		}

		// then the run ends, both are gone with the page bytes and their sizes are counted as freed
		assertAll(
				() -> assertNull(thrown),
				() -> assertFalse(rowExists(ready.id())),
				() -> assertFalse(rowExists(failed.id())),
				() -> assertFalse(pagesExist(ready.id())),
				() -> assertEquals(List.of(), storedKeys()),
				() -> assertEquals(1, lines.size()),
				() -> assertEquals(List.of(2L, 0L, 0L, one.length + (long) two.length), numbersIn(lines.get(0))));
	}

	@Test
	@DisplayName("[content-import/R5-S17] The retention run deletes a processing import")
	void theRetentionRunDeletesAProcessingImport() {
		// given a processing PDF import older than the retention with two pages that together are larger than the PDF
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		byte[] pdf = PdfFixtures.pages(2);
		PdfImportRows.Row uploaded = pdfRows.processing(teacher, pdf);
		byte[] one = ImportFixtures.jpeg(20, 10, pdf.length + 100);
		byte[] two = ImportFixtures.jpeg(20, 10, pdf.length + 200);
		pdfRows.addPage(uploaded.id(), 1, one, 20, 10);
		pdfRows.addPage(uploaded.id(), 2, two, 20, 10);
		pdfRows.setCreatedAt(uploaded.id(), clock.instant().minus(RETENTION).minus(Duration.ofDays(1)));
		long pages = one.length + (long) two.length;
		assertEquals(pages, pdfRows.read(uploaded.id()).sizeBytes());

		// when a cleanup run happens and then its job runs
		List<String> lines;
		try (LogCapture log = new LogCapture()) {
			cleanup.run();
			lines = log.infoMessages(CLEANUP_SERVICE);
		}
		boolean rowGone = !rowExists(uploaded.id());
		worker.runDue();

		// then everything is gone and counted once, the job is done and nothing came back
		assertAll(
				() -> assertTrue(rowGone, "the row survived the run"),
				() -> assertEquals(1, lines.size()),
				() -> assertEquals(List.of(1L, 0L, 0L, pages), numbersIn(lines.get(0))),
				() -> assertEquals("done", pdfRows.jobs().read(uploaded.renderJobId()).status()),
				() -> assertEquals(List.of(), renderer.calls()),
				() -> assertFalse(rowExists(uploaded.id())),
				() -> assertFalse(pagesExist(uploaded.id())),
				() -> assertEquals(List.of(), storedKeys()));
	}

	@Test
	@DisplayName("[content-import/R5-S16] A stored page leaves no file in the run directory")
	void aStoredPageLeavesNoFileInTheRunDirectory() {
		// given a two page render that looks for the file of page 1 once the page is taken
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		PdfImportRows.Row uploaded = pdfRows.processing(teacher, PdfFixtures.pages(2));
		List<Boolean> fileLeft = new ArrayList<>();
		renderer.onEveryRun(run -> {
			run.pages(2);
			run.page(1);
			fileLeft.add(Files.exists(run.call().runDir().resolve("page-1.jpg")));
			run.page(2);
		});

		// when the job runs
		worker.runDue();

		// then the file was gone while the run directory was still in use, and the import is ready
		assertAll(
				() -> assertEquals(List.of(false), fileLeft),
				() -> assertEquals("ready", pdfRows.read(uploaded.id()).status()));
	}

	/** The real renderer, counting down the latch once the child has opened the file. */
	private PdfRenderer telling(CountDownLatch opened) {
		return (pdf, runDir, limits, listener) -> childRenderer.render(pdf, runDir, limits, new RenderListener() {

			@Override
			public void pageCount(int count) {
				listener.pageCount(count);
				opened.countDown();
			}

			@Override
			public void page(int n, Path file, int width, int height) {
				listener.page(n, file, width, height);
			}

			@Override
			public boolean stillWanted() {
				return listener.stillWanted();
			}
		});
	}

	private static boolean endsWithin(Future<?> work, Duration limit) {
		try {
			work.get(limit.toMillis(), TimeUnit.MILLISECONDS);
			return true;
		}
		catch (TimeoutException e) {
			return false;
		}
		catch (ExecutionException e) {
			throw new AssertionError("A background run failed: " + e.getCause(), e.getCause());
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			throw new AssertionError(e);
		}
	}

	/** A directory of the work directory with one file, last modified the given age before the clock. */
	private Path runDirectory(String name, Duration age) throws IOException {
		Path directory = Files.createDirectory(workDir().resolve(name));
		setAge(Files.writeString(directory.resolve("source.pdf"), "left"), age);
		setAge(directory, age);
		return directory;
	}

	private void setAge(Path path, Duration age) throws IOException {
		Files.setLastModifiedTime(path, FileTime.from(clock.instant().minus(age)));
	}

	private static void deleteContent(Path root) throws IOException {
		try (Stream<Path> paths = Files.walk(root)) {
			for (Path path : paths.sorted(Comparator.reverseOrder()).toList()) {
				if (!path.equals(root)) {
					Files.delete(path);
				}
			}
		}
	}
}
