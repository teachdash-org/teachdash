package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.function.Executable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.util.unit.DataSize;

import com.teachdash.imports.domain.render.ImportRepairService;
import com.teachdash.imports.domain.render.PdfRenderer;
import com.teachdash.imports.domain.render.RenderListener;
import com.teachdash.imports.support.ImportFixtures;
import com.teachdash.imports.support.ImportRenderTestBase;
import com.teachdash.imports.support.PdfFixtures;
import com.teachdash.imports.support.PdfImportRows;
import com.teachdash.imports.support.RenderProcesses;
import com.teachdash.imports.support.TestRenderLimits;
import com.teachdash.jobs.support.JobRows;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** content-import R5: a render that fails or dies, and what it leaves. */
@Timeout(value = 5, unit = TimeUnit.MINUTES)
class ImportRenderFailureJobTest extends ImportRenderTestBase {

	private static final long QUOTA = 10_000_000;

	@Autowired
	private ImportRepairService repair;

	@Test
	@DisplayName("[content-import/R5-S1] An encrypted or unreadable PDF fails with its code")
	void anEncryptedOrUnreadablePdfFailsWithItsCode() {
		// given teacher A and six PDFs that cannot be opened or have no drawable page
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		TestClient a = loggedInAs("a@example.com");
		Map<String, byte[]> files = new LinkedHashMap<>();
		files.put("user password", PdfFixtures.userPassword());
		files.put("owner password", PdfFixtures.ownerPasswordOnly());
		files.put("certificate", PdfFixtures.certificateEncrypted());
		files.put("text", PdfFixtures.textWithPdfHeader());
		files.put("no page", PdfFixtures.noPages());
		files.put("no area", PdfFixtures.pageWithoutArea());
		Map<String, PdfImportRows.Row> uploaded = new LinkedHashMap<>();
		files.forEach((name, pdf) -> uploaded.put(name, pdfRows.processing(teacher, pdf)));
		renderer.onEveryRun(run -> run.delegate(childRenderer));

		// when each job runs
		worker.runDue();

		// then each import failed with its code, holds nothing and is still counted
		Response limits = a.get(IMPORTS + "/limits");
		List<Map<String, Object>> listed = a.get(IMPORTS).jsonPath().getList("items");
		List<Executable> claims = new ArrayList<>();
		claims.add(() -> assertEquals(Collections.nCopies(6, "0 null false"),
				listed.stream()
						.map(item -> item.get("sizeBytes") + " " + item.get("pageCount") + " "
								+ item.containsKey("pagesRendered"))
						.toList()));
		uploaded.forEach((name, row) -> {
			String code = Set.of("user password", "owner password", "certificate").contains(name)
					? "PDF_ENCRYPTED"
					: "PDF_UNREADABLE";
			claims.add(() -> assertFailed(a, row, code, name));
		});
		claims.add(() -> assertEquals(List.of(), storedKeys()));
		claims.add(() -> assertEquals(0, limits.jsonPath().getLong("usedBytes")));
		claims.add(() -> assertEquals(6, limits.jsonPath().getLong("usedImports")));
		claims.add(() -> assertEquals(List.of(), workDirEntries()));
		assertAll(claims);
	}

	@Test
	@DisplayName("[content-import/R5-S2] Exactly the page limit passes and one page more fails")
	void exactlyThePageLimitPasses() {
		// given a limit of 2 pages and PDFs of 2 and of 3 pages
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		TestClient a = loggedInAs("a@example.com");
		PdfImportRows.Row two = pdfRows.processing(teacher, PdfFixtures.pages(2));
		PdfImportRows.Row three = pdfRows.processing(teacher, PdfFixtures.pages(3));
		Map<UUID, List<Integer>> drawn = new LinkedHashMap<>();
		renderer.onEveryRun(run -> run.delegate(recording(drawn, idIn(run.call().pdfBytes(), two, three)),
				TestRenderLimits.pages(2)));

		// when both are rendered
		worker.runDue();

		// then the first is ready and the second failed before any page was drawn
		Response detail = a.get(IMPORTS + "/" + two.id());
		assertAll(
				() -> assertEquals("ready", pdfRows.read(two.id()).status()),
				() -> assertEquals(2, detail.jsonPath().<Integer>get("pageCount")),
				() -> assertFailed(a, three, "PDF_TOO_MANY_PAGES", "three pages"),
				() -> assertEquals(Map.of(two.id(), List.of(1, 2)), drawn),
				() -> assertEquals(pdfRows.pagesOf(two.id()).stream().map(PageRow::storageKey).sorted().toList(),
						storedKeys()));
	}

	@Test
	@DisplayName("[content-import/R5-S3] A page that cannot be drawn fails the whole import")
	void aPageThatCannotBeDrawnFailsTheWholeImport() {
		// given PDFs whose page 1 is good and whose page 2 cannot be drawn, in four ways
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		TestClient a = loggedInAs("a@example.com");
		Map<String, PdfImportRows.Row> uploaded = new LinkedHashMap<>();
		uploaded.put("unknown filter", pdfRows.processing(teacher, PdfFixtures.unknownFilterOnPage2()));
		uploaded.put("garbage JPEG 2000", pdfRows.processing(teacher, PdfFixtures.garbageJpeg2000OnPage2()));
		uploaded.put("missing image", pdfRows.processing(teacher, PdfFixtures.missingImageOnPage2()));
		uploaded.put("broken content", pdfRows.processing(teacher, PdfFixtures.brokenContentOnPage2()));
		PdfImportRows.Row[] rows = uploaded.values().toArray(PdfImportRows.Row[]::new);
		Map<UUID, List<Integer>> drawn = new LinkedHashMap<>();
		renderer.onEveryRun(
				run -> run.delegate(recording(drawn, idIn(run.call().pdfBytes(), rows)), run.call().limits()));

		// when each is rendered
		worker.runDue();

		// then each failed as unreadable, after page 1 was drawn, and nothing of it remains
		List<Executable> claims = new ArrayList<>();
		uploaded.forEach((name, row) -> {
			claims.add(() -> assertFailed(a, row, "PDF_UNREADABLE", name));
			claims.add(() -> assertEquals(List.of(1), drawn.get(row.id()), name));
		});
		claims.add(() -> assertEquals(List.of(), storedKeys()));
		assertAll(claims);
	}

	@Test
	@DisplayName("[content-import/R5-S4] A time limit kills the render process")
	void aTimeLimitKillsTheRenderProcess() {
		// given two imports of an endless page, one rendered with a page limit of 2 s and one with a run limit of 2 s
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		TestClient a = loggedInAs("a@example.com");
		PdfImportRows.Row first = pdfRows.processing(teacher, PdfFixtures.endless());
		PdfImportRows.Row second = pdfRows.processing(teacher, PdfFixtures.endless());
		renderer.onRun(1, run -> run.delegate(childRenderer,
				TestRenderLimits.timeouts(Duration.ofSeconds(2), Duration.ofMinutes(30))));
		renderer.onRun(2, run -> run.delegate(childRenderer,
				TestRenderLimits.timeouts(Duration.ofMinutes(2), Duration.ofSeconds(2))));

		// when its job runs
		join(runDueInBackground(worker));

		// then both failed as unreadable after one attempt and no render process is left
		assertAll(
				() -> assertFailed(a, first, "PDF_UNREADABLE", "first"),
				() -> assertFailed(a, second, "PDF_UNREADABLE", "second"),
				() -> assertEquals(2, renderer.calls().size()),
				() -> RenderProcesses.assertNoneWithin(Duration.ofSeconds(5)),
				() -> assertEquals(List.of(), storedKeys()));
	}

	@Test
	@DisplayName("[content-import/R5-S5] The memory limit kills the render process and not the backend")
	void theMemoryLimitKillsTheRenderProcess() {
		// given a render heap of 64 MB and a small PDF whose image needs more
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		TestClient a = loggedInAs("a@example.com");
		byte[] pdf = PdfFixtures.largeBlankImage();
		assertTrue(pdf.length < 100_000, "the file has " + pdf.length + " bytes");
		PdfImportRows.Row row = pdfRows.processing(teacher, pdf);
		renderer.onEveryRun(run -> run.delegate(childRenderer, TestRenderLimits.heap(DataSize.ofMegabytes(64))));

		// when its job runs
		join(runDueInBackground(worker));

		// then it failed as unreadable after one attempt, and the backend answers the next request
		Response next = a.get(IMPORTS);
		assertAll(
				() -> assertFailed(a, row, "PDF_UNREADABLE", "large image"),
				() -> assertEquals(200, next.statusCode()));
	}

	@Test
	@DisplayName("[content-import/R5-S6] Rendered pages that pass the quota fail the import")
	void renderedPagesThatPassTheQuotaFailTheImport() {
		// given two teachers whose other imports leave room for exactly the two rendered pages, and one byte less
		byte[] pdf = PdfFixtures.pages(2);
		byte[] one = ImportFixtures.jpeg(20, 10, 2000);
		byte[] two = ImportFixtures.jpeg(20, 10, 3000);
		long rendered = one.length + (long) two.length;
		assertTrue(pdf.length <= rendered, "the PDF alone must fit where the pages fit");
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		TestClient a = loggedInAs("a@example.com");
		TestClient b = loggedInAs("b@example.com");
		ImportRow otherA = otherImportOfSize(teacherA, QUOTA - rendered);
		ImportRow otherB = otherImportOfSize(teacherB, QUOTA - rendered + 1);
		PdfImportRows.Row fits = pdfRows.processing(teacherA, pdf);
		PdfImportRows.Row tooLarge = pdfRows.processing(teacherB, pdf);
		renderer.onEveryRun(run -> {
			run.pages(2);
			run.page(1, one, 20, 10);
			run.page(2, two, 20, 10);
		});

		// when the PDF is rendered in each state
		worker.runDue();

		// then the first is ready and fills the quota, the second failed and none of its bytes remains
		Response limitsA = a.get(IMPORTS + "/limits");
		Response limitsB = b.get(IMPORTS + "/limits");
		assertAll(
				() -> assertEquals("ready", pdfRows.read(fits.id()).status()),
				() -> assertEquals(QUOTA, limitsA.jsonPath().getLong("usedBytes")),
				() -> assertFailed(b, tooLarge, "IMPORT_QUOTA_EXCEEDED", "one byte less"),
				() -> assertEquals(QUOTA - rendered + 1, limitsB.jsonPath().getLong("usedBytes")),
				() -> assertEquals(
						Stream.concat(Stream.of(otherA.storageKey(), otherB.storageKey()),
								pdfRows.pagesOf(fits.id()).stream().map(PageRow::storageKey)).sorted().toList(),
						storedKeys()));
	}

	@Test
	@DisplayName("[content-import/R5-S8] A render that dies is retried and fails after the last attempt")
	void aRenderThatDiesIsRetriedAndFailsAfterTheLastAttempt() {
		// given an import whose render process is killed from outside in the first run and whose renderer fails in
		// every later run
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		TestClient a = loggedInAs("a@example.com");
		PdfImportRows.Row row = pdfRows.processing(teacher, PdfFixtures.endless());
		renderer.onRun(1, run -> run.delegate(childRenderer));
		renderer.onEveryRun(run -> {
			run.pages(2);
			run.page(1);
			throw new IllegalStateException("the renderer is broken");
		});

		// when the job runs each time it is due, five times
		List<String> states = new ArrayList<>();
		Future<?> firstRun = runDueInBackground(worker);
		Executable killed = kill(firstRun);
		join(firstRun);
		states.add(state(row));
		for (int i = 2; i <= 5; i++) {
			advance(Duration.ofHours(1));
			worker.runDue();
			states.add(state(row));
		}

		// then it stays processing with a queued job four times and fails after the fifth, holding nothing
		assertAll(
				killed,
				() -> assertEquals(List.of("processing queued", "processing queued", "processing queued",
						"processing queued", "failed failed"), states),
				() -> assertEquals(5, renderer.calls().size()),
				() -> assertFailedRow(a, row, "IMPORT_RENDER_FAILED", "after five runs"),
				() -> assertEquals(List.of(), storedKeys()),
				() -> assertEquals(List.of(), workDirEntries()));
	}

	@Test
	@DisplayName("[content-import/R5-S9] An import whose job ended without it is failed by the repair run")
	void anImportWhoseJobEndedWithoutItIsFailedByTheRepairRun() {
		// given imports whose jobs are running with no attempt left, failed, deleted, queued and running within lease
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		TestClient a = loggedInAs("a@example.com");
		PdfImportRows.Row exhausted = pdfRows.processing(teacher, PdfFixtures.onePage(),
				job -> job.status("running").attempts(5).lockedUntil(clock.instant().minusSeconds(1)), 5);
		PdfImportRows.Row failed = pdfRows.processing(teacher, PdfFixtures.onePage(),
				job -> job.status("failed").attempts(5), 5);
		PdfImportRows.Row deleted = pdfRows.processing(teacher, PdfFixtures.onePage(), null, 1);
		PdfImportRows.Row queued = pdfRows.processing(teacher, PdfFixtures.onePage(),
				job -> job.runAt(clock.instant().plusSeconds(600)), null);
		PdfImportRows.Row running = pdfRows.processing(teacher, PdfFixtures.onePage(),
				job -> job.status("running").attempts(1).lockedUntil(clock.instant().plusSeconds(300)), 1);
		List<PdfImportRows.Row> over = List.of(exhausted, failed, deleted);
		List<PdfImportRows.Row> alive = List.of(queued, running);
		Map<UUID, PageRow> pages = new LinkedHashMap<>();
		Stream.concat(over.stream(), alive.stream()).forEach(row -> pages.put(row.id(),
				pdfRows.addPage(row.id(), 1, ImportFixtures.jpeg(20, 10), 20, 10)));
		List<PdfImportRows.Row> aliveBefore = alive.stream().map(row -> pdfRows.read(row.id())).toList();

		// when a worker claims due jobs and then the repair run happens
		worker.runDue();
		repair.run();

		// then the first three are failed with no page or byte, and the last two are unchanged
		List<Executable> claims = new ArrayList<>();
		over.forEach(row -> claims.add(() -> assertFailedRow(a, row, "IMPORT_RENDER_FAILED", "job over")));
		claims.add(() -> assertEquals(aliveBefore, alive.stream().map(row -> pdfRows.read(row.id())).toList()));
		claims.add(() -> assertEquals(alive.stream().map(row -> List.of(pages.get(row.id()))).toList(),
				alive.stream().map(row -> pdfRows.pagesOf(row.id())).toList()));
		claims.add(() -> assertEquals(
				alive.stream().flatMap(row -> Stream.of(row.storageKey(), pages.get(row.id()).storageKey()))
						.sorted()
						.toList(),
				storedKeys()));
		claims.add(() -> assertEquals(List.of(), renderer.calls()));
		assertAll(claims);
	}

	@Test
	@DisplayName("[content-import/R5-S19] The render of a deactivated teacher ends and stays unreadable to them")
	void theRenderOfADeactivatedTeacherEnds() {
		// given a processing import of teacher A, who is deactivated before the job runs
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		TestClient a = loggedInAs("a@example.com");
		PdfImportRows.Row row = pdfRows.processing(teacher, PdfFixtures.onePage());
		jdbc.sql("update users set active = false where id = :id").param("id", teacher).update();

		// when the job runs
		worker.runDue();

		// then the import is ready with its page and teacher A's requests for it are refused
		String path = IMPORTS + "/" + row.id();
		List<Response> answers = List.of(a.get(path), a.get(path + "/pages/1/image"), a.delete(path));
		assertAll(
				() -> assertEquals("ready", pdfRows.read(row.id()).status()),
				() -> assertEquals(1, pdfRows.pagesOf(row.id()).size()),
				() -> assertEquals(pdfRows.pagesOf(row.id()).stream().map(PageRow::storageKey).toList(),
						storedKeys()),
				() -> assertEquals(List.of("401 UNAUTHENTICATED", "401 UNAUTHENTICATED", "401 UNAUTHENTICATED"),
						answers.stream()
								.map(answer -> answer.statusCode() + " " + answer.jsonPath().getString("code"))
								.toList()));
	}

	@Test
	@DisplayName("[content-import/R5-S8] A page that cannot be saved leaves no bytes of its own")
	void aPageThatCannotBeSavedLeavesNoBytes() {
		// given a render that gives page 1 twice, so that the second save fails on the page's key
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		PdfImportRows.Row row = pdfRows.processing(teacher, PdfFixtures.pages(2));
		renderer.onEveryRun(run -> {
			run.pages(2);
			run.page(1);
			run.page(1);
		});

		// when the job runs once
		worker.runDue();

		// then the import waits for the next run and only the PDF and the stored page have bytes
		List<String> expected = Stream
				.concat(Stream.of(row.storageKey()), pdfRows.pagesOf(row.id()).stream().map(PageRow::storageKey))
				.sorted()
				.toList();
		assertAll(
				() -> assertEquals("processing queued", state(row)),
				() -> assertEquals(1, pdfRows.pagesOf(row.id()).size()),
				() -> assertEquals(expected, storedKeys()));
	}

	@Test
	@DisplayName("[content-import/R5-S8] A render that ends without all its pages is not ready")
	void aRenderThatEndsWithoutAllItsPagesIsNotReady() {
		// given a render that reports two pages and ends after one
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		PdfImportRows.Row row = pdfRows.processing(teacher, PdfFixtures.pages(2));
		renderer.onEveryRun(run -> {
			run.pages(2);
			run.page(1);
		});

		// when the job runs once
		worker.runDue();

		// then the import is still processing with its PDF, and the job will run again
		assertAll(
				() -> assertEquals("processing queued", state(row)),
				() -> assertEquals(row.storageKey(), pdfRows.read(row.id()).storageKey()));
	}

	@Test
	@DisplayName("[content-import/R5-S9] An import that the repair run cannot fail does not stop the others")
	void oneImportThatCannotBeFailedDoesNotStopTheRepair() {
		// given two imports whose jobs failed, and a database that refuses the first failure it is asked to write
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		List<PdfImportRows.Row> over = List.of(
				pdfRows.processing(teacher, PdfFixtures.onePage(), job -> job.status("failed").attempts(5), 5),
				pdfRows.processing(teacher, PdfFixtures.onePage(), job -> job.status("failed").attempts(5), 5));
		jdbc.sql("create sequence repair_test_calls").update();
		try {
			jdbc.sql("""
					create function repair_test_refuse() returns trigger language plpgsql as $$
					begin
					    if nextval('repair_test_calls') = 1 then
					        raise exception 'Simulated failure of one import';
					    end if;
					    return new;
					end $$
					""").update();
			jdbc.sql("""
					create trigger repair_test_refuse before update on import_files
					for each row when (new.status = 'failed') execute function repair_test_refuse()
					""").update();

			// when the repair run happens
			repair.run();
		}
		finally {
			jdbc.sql("drop trigger if exists repair_test_refuse on import_files").update();
			jdbc.sql("drop function if exists repair_test_refuse").update();
			jdbc.sql("drop sequence repair_test_calls").update();
		}

		// then one import is failed and the other is as it was
		assertEquals(List.of("failed", "processing"),
				over.stream().map(row -> pdfRows.read(row.id()).status()).sorted().toList());
	}

	/** A failed import as the API and the rows show it, with its job failed after one attempt. */
	private void assertFailed(TestClient teacher, PdfImportRows.Row uploaded, String code, String label) {
		JobRows.Row job = pdfRows.jobs().read(uploaded.renderJobId());
		assertAll(label,
				() -> assertFailedRow(teacher, uploaded, code, label),
				() -> assertEquals("failed", job.status(), label),
				() -> assertEquals(1, job.attempts(), label));
	}

	/** A failed import as the API and the rows show it. */
	private void assertFailedRow(TestClient teacher, PdfImportRows.Row uploaded, String code, String label) {
		PdfImportRows.Row row = pdfRows.read(uploaded.id());
		Map<String, Object> detail = teacher.get(IMPORTS + "/" + uploaded.id()).jsonPath().getMap("$");
		assertAll(label,
				() -> assertEquals("failed", row.status(), label),
				() -> assertEquals(code, row.failureCode(), label),
				() -> assertEquals(0, row.sizeBytes(), label),
				() -> assertEquals(null, row.storageKey(), label),
				() -> assertEquals("failed", detail.get("status"), label),
				() -> assertEquals(code, detail.get("failureCode"), label),
				() -> assertEquals(null, detail.get("pageCount"), label),
				() -> assertEquals(List.of(), detail.get("pages"), label),
				() -> assertTrue(!detail.containsKey("pagesRendered"), label),
				() -> assertEquals(List.of(), pdfRows.pagesOf(uploaded.id()), label));
	}

	private String state(PdfImportRows.Row row) {
		return pdfRows.read(row.id()).status() + " " + pdfRows.jobs().read(row.renderJobId()).status();
	}

	/** Kills the render process of the run; the result fails when none was seen. */
	private static Executable kill(Future<?> run) {
		try {
			RenderProcesses.awaitOne(run).destroyForcibly();
			return () -> {
			};
		}
		catch (AssertionError e) {
			return () -> {
				throw e;
			};
		}
	}

	/** The real renderer, noting the numbers of the pages it gives for the import. */
	private PdfRenderer recording(Map<UUID, List<Integer>> drawn, UUID importId) {
		return (pdf, runDir, limits, listener) -> childRenderer.render(pdf, runDir, limits, new RenderListener() {

			@Override
			public void pageCount(int count) {
				listener.pageCount(count);
			}

			@Override
			public void page(int n, java.nio.file.Path file, int width, int height) {
				drawn.computeIfAbsent(importId, id -> new ArrayList<>()).add(n);
				listener.page(n, file, width, height);
			}

			@Override
			public boolean stillWanted() {
				return listener.stillWanted();
			}
		});
	}

	/** Which of the imports the renderer was given, told by the bytes of its PDF. */
	private static UUID idIn(byte[] pdf, PdfImportRows.Row... rows) {
		String sha256 = sha256Hex(pdf);
		return Stream.of(rows).filter(row -> row.sha256().equals(sha256)).findFirst().orElseThrow().id();
	}

	/** An earlier import of the teacher that counts the given bytes in the quota. */
	private ImportRow otherImportOfSize(UUID teacher, long sizeBytes) {
		ImportRow other = createImport(teacher, ImportFixtures.png(10, 10), "image/png", 10, 10);
		jdbc.sql("update import_files set size_bytes = :size where id = :id")
				.param("size", sizeBytes)
				.param("id", other.id())
				.update();
		return other;
	}
}
