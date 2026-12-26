package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.function.Executable;
import org.springframework.beans.factory.annotation.Autowired;

import com.teachdash.answers.support.HeldLock;
import com.teachdash.imports.domain.render.ImportRepairService;
import com.teachdash.imports.support.ImportFixtures;
import com.teachdash.imports.support.ImportRenderTestBase;
import com.teachdash.imports.support.PdfFixtures;
import com.teachdash.imports.support.PdfImportRows;
import com.teachdash.imports.support.ScriptedPdfRenderer;
import com.teachdash.imports.support.StreamGate;
import com.teachdash.media.support.LogCapture;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/**
 * content-import R5: what a render does when another transaction or a newer run gets in its way. The order is made by
 * row locks held by the test and by holds in the renderer and in the storage.
 */
@Timeout(value = 5, unit = TimeUnit.MINUTES)
class ImportRenderRaceTest extends ImportRenderTestBase {

	private static final long QUOTA = 10_000_000;

	private static final String LOCK_IMPORT = "select id from import_files where id = ? for update";

	@Autowired
	private ImportRepairService repair;

	/** What a run taken over does when it wakes. */
	private enum Late {
		PAGE, REFUSAL, FINISH
	}

	/** The row of an import, its page rows and every stored file with the hash of its bytes. */
	private record State(
			PdfImportRows.Row row,
			List<PageRow> pages,
			Map<String, String> files) {
	}

	@Test
	@DisplayName("[content-import/R5-S7] A page save waits for the teacher and counts what was taken meanwhile")
	void aPageSaveWaitsForTheTeacherAndCountsWhatWasTaken() throws SQLException {
		// given a running render about to save a page larger than its PDF, and a session that holds the teacher's row
		// and adds an import that fills the quota
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		TestClient a = loggedInAs("a@example.com");
		byte[] pdf = PdfFixtures.onePage();
		byte[] page = ImportFixtures.jpeg(20, 10, pdf.length + 500);
		PdfImportRows.Row uploaded = pdfRows.processing(teacher, pdf);
		ScriptedPdfRenderer.Hold hold = renderer.newHold();
		renderer.onEveryRun(run -> {
			run.pages(1);
			hold.here();
			run.page(1, page, 20, 10);
		});
		Future<?> job = runDueInBackground(worker);
		Executable aboutToSave = held(hold, job);
		long filling = QUOTA - pdf.length;
		String otherKey = pdfRows.store(new byte[] { 1 });
		boolean waited;
		try (HeldLock lock = new HeldLock(dataSource, "select id from users where id = ? for update", teacher)) {
			lock.execute("""
					insert into import_files (id, teacher_id, content_type, size_bytes, sha256, storage_key, status,
					                          created_at)
					values (?, ?, 'image/png', ?, ?, ?, 'ready', ?)
					""", UUID.randomUUID(), teacher, filling, sha256Hex(new byte[] { 1 }), otherKey,
					Timestamp.from(clock.instant()));

			// when the page save runs and the other session then commits
			hold.release();
			waited = waitsOrEnds(lock, job);
			lock.commit();
		}
		join(job);

		// then the save waited, the import failed over the quota and the usage never passed it
		PdfImportRows.Row row = pdfRows.read(uploaded.id());
		long used = a.get(IMPORTS + "/limits").jsonPath().getLong("usedBytes");
		assertAll(
				aboutToSave,
				() -> assertTrue(waited, "the page save did not wait for the teacher's row"),
				() -> assertEquals("failed", row.status()),
				() -> assertEquals("IMPORT_QUOTA_EXCEEDED", row.failureCode()),
				() -> assertEquals(0, row.sizeBytes()),
				() -> assertEquals(List.of(), pdfRows.pagesOf(uploaded.id())),
				() -> assertEquals(filling, used),
				() -> assertEquals(List.of(otherKey), storedKeys()),
				() -> assertEquals("failed 1", job(uploaded)));
	}

	@Test
	@DisplayName("[content-import/R5-S12] A page save waits for a delete and then writes nothing")
	void aPageSaveWaitsForADeleteAndWritesNothing() throws SQLException {
		// given a running render about to save a page, and a session that holds the import row and has deleted it
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		PdfImportRows.Row uploaded = pdfRows.processing(teacher, PdfFixtures.pages(2));
		ScriptedPdfRenderer.Hold hold = renderer.newHold();
		renderer.onEveryRun(run -> {
			run.pages(2);
			hold.here();
			run.page(1);
			run.page(2);
		});
		Future<?> job = runDueInBackground(worker);
		Executable aboutToSave = held(hold, job);
		boolean waited;
		try (HeldLock lock = new HeldLock(dataSource, LOCK_IMPORT, uploaded.id())) {
			lock.execute("delete from import_files where id = ?", uploaded.id());

			// when the page save runs and the session then commits
			hold.release();
			waited = waitsOrEnds(lock, job);
			lock.commit();
		}
		join(job);

		// then the save waited and wrote nothing, its page bytes are deleted and the job is done after one attempt
		assertAll(
				aboutToSave,
				() -> assertTrue(waited, "the page save did not wait for the import row"),
				() -> assertFalse(rowExists(uploaded.id()), "the import came back"),
				() -> assertFalse(pagesExist(uploaded.id()), "a page row was written"),
				// the session deleted the rows only, so the PDF bytes are all that may be left
				() -> assertEquals(List.of(uploaded.storageKey()), storedKeys()),
				() -> assertEquals("done 1", job(uploaded)),
				() -> assertEquals(List.of(), workDirEntries()));
	}

	@Test
	@DisplayName("[content-import/R5-S13] A delete waits for a page being saved and removes its bytes too")
	void aDeleteWaitsForAPageBeingSaved() throws SQLException {
		// given a processing import, and a session that holds the import row as a page save does and adds a page
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		TestClient a = loggedInAs("a@example.com");
		PdfImportRows.Row uploaded = pdfRows.processing(teacher, PdfFixtures.pages(2), job -> job, 1);
		byte[] page = ImportFixtures.jpeg(20, 10);
		String pageKey = pdfRows.store(page);
		Future<Response> delete;
		boolean waited;
		boolean answeredEarly;
		try (HeldLock lock = new HeldLock(dataSource, LOCK_IMPORT, uploaded.id())) {
			lock.execute("""
					insert into import_pages (import_id, n, width, height, storage_key, size_bytes)
					values (?, 1, 20, 10, ?, ?)
					""", uploaded.id(), pageKey, (long) page.length);

			// when the owner deletes the import and the session then commits
			delete = callInBackground(() -> a.delete(IMPORTS + "/" + uploaded.id()));
			waited = waitsOrEnds(lock, delete);
			answeredEarly = delete.isDone();
			lock.commit();
		}
		Response answer = join(delete);

		// then the delete is 204 after the commit and neither rows nor bytes remain
		assertAll(
				() -> assertTrue(waited, "the delete did not wait for the import row"),
				() -> assertFalse(answeredEarly, "the delete was answered before the commit"),
				() -> assertEquals(204, answer.statusCode()),
				() -> assertFalse(rowExists(uploaded.id())),
				() -> assertFalse(pagesExist(uploaded.id())),
				() -> assertEquals(List.of(), storedKeys()));
	}

	@Test
	@DisplayName("[content-import/R5-S14] A run that was taken over writes nothing")
	void aRunThatWasTakenOverWritesNothing() {
		// given, twice, a render held in a first worker whose lease expired and that a second worker then completed
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		List<Executable> claims = new ArrayList<>();

		for (Late late : List.of(Late.PAGE, Late.REFUSAL)) {
			String label = "late " + late;
			byte[] pdf = PdfFixtures.pages(2);
			PdfImportRows.Row uploaded = pdfRows.processing(teacher, pdf);
			List<String> keysBefore = keysWithout(uploaded.storageKey());
			ScriptedPdfRenderer.Hold hold = renderer.newHold();
			int firstCall = renderer.calls().size() + 1;
			renderer.onRun(firstCall, run -> {
				run.pages(2);
				run.page(1);
				hold.here();
				if (late == Late.PAGE) {
					run.pageWithoutAsking(2);
				}
				else {
					run.refuse("PDF_UNREADABLE");
				}
			});
			renderer.onRun(firstCall + 1, run -> {
				run.pages(2);
				run.page(1, ImportFixtures.jpeg(30, 15), 30, 15);
				run.page(2, ImportFixtures.jpeg(40, 20), 40, 20);
			});
			Future<?> first = runDueInBackground(worker);
			Executable heldFirst = held(hold, first);
			expireLease();
			join(runDueInBackground(newWorker()));
			State completed = state(uploaded);

			// when the first render is released and gives a further page or a failure
			hold.release();
			join(first);
			State after = state(uploaded);

			// then the import stays ready with the pages of the second run and no file of the first remains
			claims.add(heldFirst);
			claims.add(() -> assertEquals("ready", after.row().status(), label));
			claims.add(() -> assertEquals(completed, after, label));
			claims.add(() -> assertEquals(List.of("1: 30x15", "2: 40x20"), sizesOf(after.pages()), label));
			claims.add(() -> assertEquals(keysOf(after.pages()), newKeys(keysBefore, after), label));
			claims.add(() -> assertEquals("done 2", job(uploaded), label));
		}
		claims.add(() -> assertEquals(List.of(), workDirEntries()));
		assertAll(claims);
	}

	@Test
	@DisplayName("[content-import/R5-S20] A late older run writes nothing and deletes nothing of the newer one")
	void aLateOlderRunWritesAndDeletesNothing() throws InterruptedException {
		// given a two page import whose first run is held while it reads the stored PDF, and whose lease then expired,
		// so that a second worker claimed the job and is held after storing one page
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		PdfImportRows.Row uploaded = pdfRows.processing(teacher, PdfFixtures.pages(2));
		ScriptedPdfRenderer.Hold hold = renderer.newHold();
		renderer.onEveryRun(run -> {
			run.pages(2);
			run.page(1);
			run.page(2);
		});
		renderer.onRun(1, run -> {
			run.pages(2);
			run.page(1, ImportFixtures.jpeg(30, 15), 30, 15);
			hold.here();
			run.page(2, ImportFixtures.jpeg(40, 20), 40, 20);
		});
		StreamGate gate = storage.holdNextOpen();
		Future<?> first = runDueInBackground(worker);
		boolean reading = gate.awaitReaderOf(first);
		expireLease();
		Future<?> second = runDueInBackground(newWorker());
		Executable heldSecond = held(hold, second);
		State held = state(uploaded);

		// when the first run is released and ends, and then the second is released
		gate.release();
		join(first);
		State after = state(uploaded);
		int rendersAfterFirst = renderer.calls().size();
		hold.release();
		join(second);
		State done = state(uploaded);

		// then the first rendered nothing and changed nothing, and the second completed the import
		assertAll(
				() -> assertTrue(reading, "the first run did not read the stored PDF"),
				heldSecond,
				() -> assertEquals(1, rendersAfterFirst, "the renderer calls when the first run had ended"),
				() -> assertEquals(Integer.valueOf(2), after.row().renderAttempt()),
				() -> assertEquals("processing", after.row().status()),
				() -> assertEquals(1, after.pages().size()),
				() -> assertEquals(held, after),
				() -> assertEquals("ready", done.row().status()),
				() -> assertEquals(List.of("1: 30x15", "2: 40x20"), sizesOf(done.pages())),
				() -> assertEquals(keysOf(done.pages()), List.copyOf(done.files().keySet())),
				() -> assertEquals(1, renderer.calls().size()),
				() -> assertEquals("done 2", job(uploaded)),
				() -> assertEquals(List.of(), workDirEntries()));
	}

	@Test
	@DisplayName("[content-import/R5-S23] An older run woken while the newer one renders changes nothing")
	void anOlderRunWokenWhileTheNewerOneRendersChangesNothing() {
		// given, three times, a two page import whose first run is held after storing a page and whose lease then
		// expired, so that a second worker claimed the job and is held after storing the same number of pages
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		List<Executable> claims = new ArrayList<>();

		for (Late late : Late.values()) {
			String label = "late " + late;
			byte[] pdf = PdfFixtures.pages(2);
			// larger than the PDF, so any change of the page rows shows in the size
			byte[] one = ImportFixtures.jpeg(30, 15, pdf.length + 100);
			byte[] two = ImportFixtures.jpeg(40, 20, pdf.length + 200);
			int storedBeforeWake = late == Late.FINISH ? 2 : 1;
			PdfImportRows.Row uploaded = pdfRows.processing(teacher, pdf);
			List<String> keysBefore = keysWithout(uploaded.storageKey());
			ScriptedPdfRenderer.Hold holdFirst = renderer.newHold();
			ScriptedPdfRenderer.Hold holdSecond = renderer.newHold();
			int firstCall = renderer.calls().size() + 1;
			renderer.onRun(firstCall, run -> {
				run.pages(2);
				run.page(1);
				if (late == Late.FINISH) {
					run.page(2);
				}
				holdFirst.here();
				if (late == Late.PAGE) {
					run.pageWithoutAsking(2);
				}
				else if (late == Late.REFUSAL) {
					run.refuse("PDF_UNREADABLE");
				}
			});
			renderer.onRun(firstCall + 1, run -> {
				run.pages(2);
				run.page(1, one, 30, 15);
				if (late == Late.FINISH) {
					run.page(2, two, 40, 20);
					holdSecond.here();
				}
				else {
					holdSecond.here();
					run.page(2, two, 40, 20);
				}
			});
			Future<?> first = runDueInBackground(worker);
			Executable heldFirst = held(holdFirst, first);
			expireLease();
			Future<?> second = runDueInBackground(newWorker());
			Executable heldSecond = held(holdSecond, second);
			State held = state(uploaded);

			// when the first run is released and ends, and then the second is released
			holdFirst.release();
			join(first);
			State after = state(uploaded);
			holdSecond.release();
			join(second);
			State done = state(uploaded);

			// then the first changed nothing and left no file, and the second completed the import
			claims.add(heldFirst);
			claims.add(heldSecond);
			claims.add(() -> assertEquals("processing", after.row().status(), label));
			claims.add(() -> assertEquals(Integer.valueOf(2), after.row().renderAttempt(), label));
			claims.add(() -> assertEquals(storedBeforeWake, after.pages().size(), label));
			claims.add(() -> assertEquals(held, after, label));
			claims.add(() -> assertEquals("ready", done.row().status(), label));
			claims.add(() -> assertEquals(List.of("1: 30x15", "2: 40x20"), sizesOf(done.pages()), label));
			claims.add(() -> assertEquals(keysOf(done.pages()), newKeys(keysBefore, done), label));
			claims.add(() -> assertEquals("done 2", job(uploaded), label));
		}
		claims.add(() -> assertEquals(List.of(), workDirEntries()));
		assertAll(claims);
	}

	@Test
	@DisplayName("[content-import/R5-S20] The start of a run waits for the row and sees a newer run")
	void theStartOfARunWaitsForTheRow() throws Exception {
		// given a run held while it reads the stored PDF, and a session that holds the import row as a newer run does,
		// with its attempt and its first page
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		PdfImportRows.Row uploaded = pdfRows.processing(teacher, PdfFixtures.pages(2));
		byte[] page = ImportFixtures.jpeg(20, 10);
		String pageKey = pdfRows.store(page);
		StreamGate gate = storage.holdNextOpen();
		Future<?> job = runDueInBackground(worker);
		boolean reading = gate.awaitReaderOf(job);
		boolean waited;
		try (HeldLock lock = new HeldLock(dataSource, LOCK_IMPORT, uploaded.id())) {
			lock.execute("update import_files set render_attempt = 2 where id = ?", uploaded.id());
			lock.execute("""
					insert into import_pages (import_id, n, width, height, storage_key, size_bytes)
					values (?, 1, 20, 10, ?, ?)
					""", uploaded.id(), pageKey, (long) page.length);

			// when the run goes on to take the import and the session then commits
			gate.release();
			waited = waitsOrEnds(lock, job);
			lock.commit();
		}
		join(job);

		// then it waited, rendered nothing and left the newer run's attempt and page
		PdfImportRows.Row row = pdfRows.read(uploaded.id());
		assertAll(
				() -> assertTrue(reading, "the run did not read the stored PDF"),
				() -> assertTrue(waited, "the start did not wait for the import row"),
				() -> assertEquals(List.of(), renderer.calls()),
				() -> assertEquals("processing", row.status()),
				() -> assertEquals(Integer.valueOf(2), row.renderAttempt()),
				() -> assertEquals(List.of(pageKey),
						pdfRows.pagesOf(uploaded.id()).stream().map(PageRow::storageKey).toList()),
				() -> assertEquals("done 1", job(uploaded)));
	}

	@Test
	@DisplayName("[content-import/R5-S23] The finish of a run waits for the row and sees a newer run")
	void theFinishOfARunWaitsForTheRow() throws SQLException {
		aLateEndWaitsForTheRow(run -> {
		});
	}

	@Test
	@DisplayName("[content-import/R5-S23] The failure of a run waits for the row and sees a newer run")
	void theFailureOfARunWaitsForTheRow() throws SQLException {
		aLateEndWaitsForTheRow(run -> run.refuse("PDF_UNREADABLE"));
	}

	/**
	 * A run that stored all its pages ends, by returning or by the given refusal, while a session holds the import row
	 * and gives it the attempt of a newer run.
	 */
	private void aLateEndWaitsForTheRow(Consumer<ScriptedPdfRenderer.Run> end) throws SQLException {
		// given a run held after its last page
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		PdfImportRows.Row uploaded = pdfRows.processing(teacher, PdfFixtures.onePage());
		ScriptedPdfRenderer.Hold hold = renderer.newHold();
		renderer.onEveryRun(run -> {
			run.pages(1);
			run.page(1);
			hold.here();
			end.accept(run);
		});
		Future<?> job = runDueInBackground(worker);
		Executable heldRun = held(hold, job);
		State before = state(uploaded);
		boolean waited;
		try (HeldLock lock = new HeldLock(dataSource, LOCK_IMPORT, uploaded.id())) {
			lock.execute("update import_files set render_attempt = 2 where id = ?", uploaded.id());

			// when the run ends and the session then commits
			hold.release();
			waited = waitsOrEnds(lock, job);
			lock.commit();
		}
		join(job);

		// then it waited and changed nothing: the newer run's import, its pages and every file are still there
		State after = state(uploaded);
		assertAll(
				heldRun,
				() -> assertTrue(waited, "the end of the run did not wait for the import row"),
				() -> assertEquals("processing", after.row().status()),
				() -> assertEquals(Integer.valueOf(2), after.row().renderAttempt()),
				() -> assertEquals(before.pages(), after.pages()),
				() -> assertEquals(before.files(), after.files()),
				() -> assertEquals("done 1", job(uploaded)));
	}

	@Test
	@DisplayName("[content-import/R5-S9] The repair run waits for the row and leaves an import that became ready")
	void theRepairRunLeavesAnImportThatBecameReady() throws SQLException {
		// given a processing import whose job failed, and a session that holds the import row as its last run does and
		// finishes it
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		PdfImportRows.Row uploaded = pdfRows.processing(teacher, PdfFixtures.onePage(),
				job -> job.status("failed").attempts(5), 5);
		byte[] page = ImportFixtures.jpeg(20, 10);
		String pageKey = pdfRows.store(page);
		boolean waited;
		Future<?> repairRun;
		try (HeldLock lock = new HeldLock(dataSource, LOCK_IMPORT, uploaded.id())) {
			finishInTheHeldSession(lock, uploaded, page, pageKey);

			// when the repair run happens and the session then commits
			repairRun = inBackground(repair::run);
			waited = waitsOrEnds(lock, repairRun);
			lock.commit();
		}
		join(repairRun);

		// then it waited and the import is ready with its page and the page's bytes
		PdfImportRows.Row row = pdfRows.read(uploaded.id());
		assertAll(
				() -> assertTrue(waited, "the repair run did not wait for the import row"),
				() -> assertEquals("ready", row.status()),
				() -> assertEquals(1, pdfRows.pagesOf(uploaded.id()).size()),
				() -> assertTrue(storedKeys().contains(pageKey), "the page bytes are gone"));
	}

	@Test
	@DisplayName("[content-import/R5-S17] The retention run waits for the row and counts what a finish left")
	void theRetentionRunWaitsForTheRow() throws SQLException {
		// given an expired processing import, and a session that holds the import row as its run does and finishes it
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		byte[] pdf = PdfFixtures.onePage();
		PdfImportRows.Row uploaded = pdfRows.processing(teacher, pdf);
		pdfRows.setCreatedAt(uploaded.id(), clock.instant().minus(RETENTION).minus(Duration.ofDays(1)));
		byte[] page = ImportFixtures.jpeg(20, 10, pdf.length + 100);
		String pageKey = pdfRows.store(page);
		List<String> lines;
		boolean waited;
		try (LogCapture log = new LogCapture()) {
			Future<?> retention;
			try (HeldLock lock = new HeldLock(dataSource, LOCK_IMPORT, uploaded.id())) {
				finishInTheHeldSession(lock, uploaded, page, pageKey);

				// when the cleanup run happens and the session then commits
				retention = inBackground(cleanup::run);
				waited = waitsOrEnds(lock, retention);
				lock.commit();
			}
			join(retention);
			lines = log.infoMessages(CLEANUP_SERVICE);
		}

		// then it waited, counted the page as freed and deleted its bytes
		assertAll(
				() -> assertTrue(waited, "the cleanup did not wait for the import row"),
				() -> assertFalse(rowExists(uploaded.id())),
				() -> assertEquals(1, lines.size()),
				() -> assertEquals(List.of(1L, 0L, 0L, (long) page.length), numbersIn(lines.get(0))),
				// the session removed the key of the PDF and not its bytes, which the sweep takes later
				() -> assertEquals(List.of(uploaded.storageKey()), storedKeys()));
	}

	/** The writes of a finish after one page, uncommitted in the held session. */
	private static void finishInTheHeldSession(HeldLock lock, PdfImportRows.Row uploaded, byte[] page, String pageKey)
			throws SQLException {
		lock.execute("""
				insert into import_pages (import_id, n, width, height, storage_key, size_bytes)
				values (?, 1, 20, 10, ?, ?)
				""", uploaded.id(), pageKey, (long) page.length);
		lock.execute("""
				update import_files
				set status = 'ready', size_bytes = ?, storage_key = null, render_job_id = null, render_attempt = null
				where id = ?
				""", (long) page.length, uploaded.id());
	}

	private State state(PdfImportRows.Row uploaded) {
		Map<String, String> files = new TreeMap<>();
		storedKeys().forEach(key -> files.put(key, sha256Hex(storedBytes(key))));
		return new State(pdfRows.read(uploaded.id()), pdfRows.pagesOf(uploaded.id()), files);
	}

	private List<String> keysWithout(String key) {
		return storedKeys().stream().filter(stored -> !stored.equals(key)).toList();
	}

	private static List<String> newKeys(List<String> before, State state) {
		return state.files().keySet().stream().filter(key -> !before.contains(key)).toList();
	}

	private static List<String> keysOf(List<PageRow> pages) {
		return pages.stream().map(PageRow::storageKey).sorted().toList();
	}

	private static List<String> sizesOf(List<PageRow> pages) {
		return pages.stream().map(page -> page.n() + ": " + page.width() + "x" + page.height()).toList();
	}

	/** The status and the attempts of the import's job. */
	private String job(PdfImportRows.Row row) {
		var job = pdfRows.jobs().read(row.renderJobId());
		return job.status() + " " + job.attempts();
	}
}
