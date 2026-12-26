package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.Files;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.function.Executable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.util.unit.DataSize;

import com.teachdash.imports.domain.render.RenderLimits;
import com.teachdash.imports.support.ImportFixtures;
import com.teachdash.imports.support.ImportRenderTestBase;
import com.teachdash.imports.support.PdfFixtures;
import com.teachdash.imports.support.PdfImportRows;
import com.teachdash.imports.support.Pixels;
import com.teachdash.imports.support.ScriptedPdfRenderer;
import com.teachdash.jobs.support.JobLogCapture;
import com.teachdash.jobs.support.JobRows;
import com.teachdash.support.FakeLlmClient;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** content-import R4: what the render job makes of a PDF import. */
@Timeout(value = 5, unit = TimeUnit.MINUTES)
class ImportRenderJobTest extends ImportRenderTestBase {

	private static final Set<String> SUMMARY = Set.of("id", "contentType", "sizeBytes", "status", "pageCount",
			"createdAt", "expiresAt", "fileName");

	@Autowired
	private FakeLlmClient llm;

	@BeforeEach
	void resetProvider() {
		llm.reset();
	}

	@Test
	@DisplayName("[content-import/R4-S3] A two page PDF in English and Russian becomes two page images in order")
	void aBilingualPdfBecomesTwoPageImages() {
		// given teacher A and a processing import of a PDF with a red mark and an English sentence on page 1 and a
		// blue mark and a Russian sentence on page 2
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		TestClient a = loggedInAs("a@example.com");
		PdfImportRows.Row uploaded = pdfRows.processing(teacher, PdfFixtures.bilingual());
		renderer.onEveryRun(run -> run.delegate(childRenderer));

		// when the job runs
		worker.runDue();

		// then the import is ready with its two pages, their images, their sizes counted and the PDF gone
		PdfImportRows.Row row = pdfRows.read(uploaded.id());
		List<PageRow> pages = pdfRows.pagesOf(uploaded.id());
		long total = pages.stream().mapToLong(PageRow::sizeBytes).sum();
		Response detail = a.get(IMPORTS + "/" + uploaded.id());
		Response list = a.get(IMPORTS);
		Response limits = a.get(IMPORTS + "/limits");
		assertAll(
				() -> assertEquals("ready", row.status()),
				() -> assertEquals("ready", detail.jsonPath().getString("status")),
				() -> assertEquals(2, detail.jsonPath().<Integer>get("pageCount")),
				() -> assertEquals(List.of(
						Map.of("n", 1, "width", 300, "height", 150),
						Map.of("n", 2, "width", 150, "height", 300)), detail.jsonPath().getList("pages")),
				() -> assertPageImage(a, uploaded.id(), 1, 300, 150, PdfFixtures.BILINGUAL_1_MARK, "red",
						PdfFixtures.BILINGUAL_1_TEXT),
				() -> assertPageImage(a, uploaded.id(), 2, 150, 300, PdfFixtures.BILINGUAL_2_MARK, "blue",
						PdfFixtures.BILINGUAL_2_TEXT),
				() -> assertEquals(2, pages.size()),
				() -> assertEquals(total, row.sizeBytes()),
				() -> assertEquals(total, list.jsonPath().getLong("items[0].sizeBytes")),
				() -> assertEquals(total, limits.jsonPath().getLong("usedBytes")),
				() -> assertFalse(bytesExist(uploaded.storageKey()), "the PDF bytes are still stored"),
				() -> assertNull(row.storageKey()),
				() -> assertEquals(pages.stream().map(PageRow::storageKey).sorted().toList(), storedKeys()),
				() -> assertEquals("done", jobStatus(uploaded)),
				() -> assertEquals(List.of(), workDirEntries()),
				// the renderer was given the configured limits
				() -> assertEquals(List.of(new RenderLimits(39, 150, 2400, 39_000_000, DataSize.ofMegabytes(700),
						Duration.ofSeconds(110), Duration.ofMinutes(29))),
						renderer.calls().stream().map(ScriptedPdfRenderer.Call::limits).toList()));
	}

	@Test
	@DisplayName("[content-import/R4-S8] A processing import shows its progress and no page")
	void aProcessingImportShowsItsProgressAndNoPage() {
		// given teacher A with a course and a three page import whose render is held after the first page, a page
		// larger than the PDF
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		TestClient a = loggedInAs("a@example.com");
		UUID course = createCourse(teacher, "English B1", "en", null);
		byte[] pdf = PdfFixtures.pages(3);
		byte[] first = ImportFixtures.jpeg(20, 10, pdf.length + 500);
		PdfImportRows.Row uploaded = pdfRows.processing(teacher, pdf);
		ScriptedPdfRenderer.Hold hold = renderer.newHold();
		renderer.onEveryRun(run -> {
			run.pages(3);
			run.page(1, first, 20, 10);
			hold.here();
			run.page(2);
			run.page(3);
		});
		Future<?> job = runDueInBackground(worker);
		Executable heldAfterPageOne = held(hold, job);
		String path = IMPORTS + "/" + uploaded.id();

		// when teacher A reads the list and the import, requests the image, and posts a crop and an extraction
		Response detail = a.get(path);
		Response list = a.get(IMPORTS);
		Response limits = a.get(IMPORTS + "/limits");
		Response image = a.get(path + "/pages/1/image");
		Response crop = a.post(path + "/pages/1/crop", "{\"rect\":{\"x\":0,\"y\":0,\"width\":1,\"height\":1}}");
		Response extraction = a.post(path + "/pages/1/extract", "{\"courseId\":\"" + course
				+ "\",\"rect\":{\"x\":0,\"y\":0,\"width\":1,\"height\":1},\"type\":\"theory\"}");
		hold.release();
		join(job);
		Response after = a.get(path);

		// then the import shows its progress and no page, nothing was made of it, and it ends ready
		assertAll(
				heldAfterPageOne,
				() -> assertEquals(Set.of("id", "status", "pageCount", "pages", "pagesRendered", "createdAt",
						"expiresAt", "fileName"), detail.jsonPath().getMap("$").keySet()),
				() -> assertNull(detail.jsonPath().get("fileName")),
				() -> assertEquals("processing", detail.jsonPath().getString("status")),
				() -> assertNull(detail.jsonPath().get("pageCount")),
				() -> assertEquals(List.of(), detail.jsonPath().getList("pages")),
				() -> assertEquals(1, detail.jsonPath().<Integer>get("pagesRendered")),
				() -> assertEquals(SUMMARY, list.jsonPath().getMap("items[0]").keySet()),
				() -> assertNull(list.jsonPath().get("items[0].pageCount")),
				() -> assertNull(list.jsonPath().get("items[0].fileName")),
				() -> assertEquals(first.length, list.jsonPath().getLong("items[0].sizeBytes")),
				() -> assertEquals(first.length, limits.jsonPath().getLong("usedBytes")),
				() -> assertEquals("404 NOT_FOUND", told(image)),
				() -> assertEquals("409 IMPORT_NOT_READY", told(crop)),
				() -> assertFalse(crop.jsonPath().getMap("$").containsKey("errors")),
				() -> assertEquals("409 IMPORT_NOT_READY", told(extraction)),
				() -> assertFalse(extraction.jsonPath().getMap("$").containsKey("errors")),
				() -> assertEquals(List.of(), llm.requests()),
				() -> assertEquals(0, countRows("media_files")),
				() -> assertEquals("ready", after.jsonPath().getString("status")),
				() -> assertEquals(3, after.jsonPath().<Integer>get("pageCount")),
				() -> assertFalse(after.jsonPath().getMap("$").containsKey("pagesRendered")),
				() -> assertFalse(after.jsonPath().getMap("$").containsKey("failureCode")));
	}

	@Test
	@DisplayName("[content-import/R4-S10] Only one render runs at a time")
	void onlyOneRenderRunsAtATime() {
		// given processing imports of two teachers, two workers and a renderer that holds each render
		PdfImportRows.Row ofA = pdfRows.processing(createTeacher("a@example.com", "teacher-pass-1"),
				PdfFixtures.onePage());
		PdfImportRows.Row ofB = pdfRows.processing(createTeacher("b@example.com", "teacher-pass-1"),
				PdfFixtures.onePage());
		ScriptedPdfRenderer.Hold first = renderer.newHold();
		ScriptedPdfRenderer.Hold second = renderer.newHold();
		renderer.onRun(1, run -> {
			run.pages(1);
			first.here();
			run.page(1);
		});
		renderer.onRun(2, run -> {
			run.pages(1);
			second.here();
			run.page(1);
		});

		// when both workers take due jobs
		Future<?> one = runDueInBackground(worker);
		Executable firstHeld = held(first, one);
		Future<?> other = runDueInBackground(newWorker());
		awaitDoneOr(other, () -> renderer.calls().size() > 1);
		int rendersWhileHeld = renderer.calls().size();
		List<String> jobsWhileHeld = Arrays.asList(jobStatus(ofA), jobStatus(ofB)).stream().sorted().toList();
		first.release();
		Executable secondHeld = held(second, one);
		second.release();
		join(one);
		join(other);

		// then one render ran and the other job stayed queued; after the first ended, the second ran
		assertAll(
				firstHeld,
				() -> assertEquals(1, rendersWhileHeld),
				() -> assertEquals(List.of("queued", "running"), jobsWhileHeld),
				secondHeld,
				() -> assertEquals(2, renderer.calls().size()),
				() -> assertEquals("ready", pdfRows.read(ofA.id()).status()),
				() -> assertEquals("ready", pdfRows.read(ofB.id()).status()),
				() -> assertEquals("done", jobStatus(ofA)),
				() -> assertEquals("done", jobStatus(ofB)));
	}

	@Test
	@DisplayName("[content-import/R4-S10] A render that outlasts its first lease stays the only one")
	void aRenderThatOutlastsItsFirstLeaseStaysTheOnlyOne() {
		// given processing imports of two teachers and a render of two pages, held before and after its first page
		PdfImportRows.Row ofA = pdfRows.processing(createTeacher("a@example.com", "teacher-pass-1"),
				PdfFixtures.pages(2));
		PdfImportRows.Row ofB = pdfRows.processing(createTeacher("b@example.com", "teacher-pass-1"),
				PdfFixtures.onePage());
		ScriptedPdfRenderer.Hold opened = renderer.newHold();
		ScriptedPdfRenderer.Hold saved = renderer.newHold();
		renderer.onRun(1, run -> {
			run.pages(2);
			opened.here();
			run.page(1);
			saved.here();
			run.page(2);
		});

		// when the first page takes 4 minutes, and 4 more minutes later a second worker takes due jobs
		Future<?> one = runDueInBackground(worker);
		Executable heldBeforePageOne = held(opened, one);
		advance(Duration.ofMinutes(4));
		opened.release();
		Executable heldAfterPageOne = held(saved, one);
		List<Instant> leases = Stream.of(ofA, ofB)
				.map(row -> pdfRows.jobs().read(row.renderJobId()))
				.filter(job -> "running".equals(job.status()))
				.map(JobRows.Row::lockedUntil)
				.toList();
		Instant extended = JobRows.micros(clock.instant().plus(Duration.ofMinutes(5)));
		advance(Duration.ofMinutes(4));
		join(runDueInBackground(newWorker()));
		int rendersWhileHeld = renderer.calls().size();
		List<String> jobsWhileHeld = Stream.of(ofA, ofB)
				.map(row -> pdfRows.jobs().read(row.renderJobId()))
				.map(job -> job.status() + " " + job.attempts())
				.sorted()
				.toList();
		saved.release();
		join(one);

		// then the saved page moved the lease on, so nothing was claimed, and both imports end ready
		assertAll(
				heldBeforePageOne,
				heldAfterPageOne,
				() -> assertEquals(List.of(extended), leases, "the lease after the first page"),
				() -> assertEquals(1, rendersWhileHeld),
				() -> assertEquals(List.of("queued 0", "running 1"), jobsWhileHeld),
				() -> assertEquals("ready", pdfRows.read(ofA.id()).status()),
				() -> assertEquals("ready", pdfRows.read(ofB.id()).status()));
	}

	@Test
	@DisplayName("[content-import/R4-S11] A run after a crash removes partial pages and gives the same result")
	void aRunAfterACrashRemovesPartialPages() throws IOException {
		// given a two page import whose job is running with an expired lease, with a page larger than the PDF left by
		// the dead run, and no work directory, as in a new container
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		TestClient a = loggedInAs("a@example.com");
		byte[] pdf = PdfFixtures.pages(2);
		byte[] first = ImportFixtures.jpeg(20, 10);
		assertTrue(first.length < pdf.length, "the first page of this run is to be smaller than the PDF");
		PdfImportRows.Row crashed = pdfRows.processing(teacher, pdf,
				job -> job.status("running").attempts(1).lockedUntil(clock.instant().minusSeconds(1)), 1);
		PageRow left = pdfRows.addPage(crashed.id(), 1, ImportFixtures.jpeg(30, 30, pdf.length + 500), 30, 30);
		ScriptedPdfRenderer.Hold started = renderer.newHold();
		ScriptedPdfRenderer.Hold saved = renderer.newHold();
		renderer.onEveryRun(run -> {
			run.pages(2);
			started.here();
			run.page(1, first, 20, 10);
			saved.here();
			run.page(2, ImportFixtures.jpeg(10, 20), 10, 20);
		});
		Files.delete(workDir());
		try {
			// when the job is claimed again and runs
			Future<?> run = runDueInBackground(worker);
			Executable heldAtStart = held(started, run);
			long sizeAtStart = pdfRows.read(crashed.id()).sizeBytes();
			long usedAtStart = a.get(IMPORTS + "/limits").jsonPath().getLong("usedBytes");
			started.release();
			Executable heldAfterPageOne = held(saved, run);
			long sizeAfterPageOne = pdfRows.read(crashed.id()).sizeBytes();
			long usedAfterPageOne = a.get(IMPORTS + "/limits").jsonPath().getLong("usedBytes");
			saved.release();
			join(run);

			// then the PDF was counted while its pages were smaller, and the import is ready with the two pages of
			// this run only
			List<PageRow> pages = pdfRows.pagesOf(crashed.id());
			JobRows.Row job = pdfRows.jobs().read(crashed.renderJobId());
			assertAll(
					heldAtStart,
					() -> assertEquals(pdf.length, sizeAtStart, "the size after the dead run's page was removed"),
					() -> assertEquals(pdf.length, usedAtStart, "the usage after the dead run's page was removed"),
					heldAfterPageOne,
					() -> assertEquals(pdf.length, sizeAfterPageOne, "the size with a page smaller than the PDF"),
					() -> assertEquals(pdf.length, usedAfterPageOne, "the usage with a page smaller than the PDF"),
					() -> assertEquals("ready", pdfRows.read(crashed.id()).status()),
					() -> assertEquals(List.of("1: 20x10", "2: 10x20"),
							pages.stream().map(page -> page.n() + ": " + page.width() + "x" + page.height())
									.toList()),
					() -> assertFalse(bytesExist(left.storageKey()), "the bytes of the dead run are still stored"),
					() -> assertEquals(pages.stream().map(PageRow::storageKey).sorted().toList(), storedKeys()),
					() -> assertEquals("done", job.status()),
					() -> assertEquals(2, job.attempts()));
		}
		finally {
			Files.createDirectories(workDir());
		}
	}

	@Test
	@DisplayName("[content-import/R4-S12] The logs of a render hold ids, counts and outcomes only")
	void theLogsOfARenderHoldIdsCountsAndOutcomesOnly() {
		// given a PDF whose text, font name, image name and file name are marked words, and one with a broken page
		createTeacher("a@example.com", "teacher-pass-1");
		TestClient a = loggedInAs("a@example.com");
		byte[] good = PdfFixtures.marked("Zqxtextmark", "Zqxfontmark", "Zqximagemark", null);
		byte[] broken = PdfFixtures.marked("Zqxtextmark", "Zqxfontmark", "Zqximagemark", "Zqxfiltermark");
		renderer.onEveryRun(run -> run.delegate(childRenderer));

		// when both are uploaded and rendered
		Response uploadedGood;
		Response uploadedBroken;
		List<String> lines;
		List<String> keys = new ArrayList<>();
		try (JobLogCapture log = new JobLogCapture()) {
			uploadedGood = upload(a, "zqxfilemark.pdf", "application/pdf", good);
			uploadedBroken = upload(a, "zqxfilemark.pdf", "application/pdf", broken);
			pdfRows.readAll().forEach(row -> keys.add(row.storageKey()));
			worker.runDue();
			pdfRows.readAll().forEach(row -> pdfRows.pagesOf(row.id()).forEach(page -> keys.add(page.storageKey())));
			lines = log.lines();
		}

		// then one line per run names the import, the attempt, the outcome, the page count and the time
		List<String> renderLines = lines.stream().filter(line -> line.startsWith("Render of import")).toList();
		String goodId = uploadedGood.jsonPath().getString("id");
		String brokenId = uploadedBroken.jsonPath().getString("id");
		assertAll(
				() -> assertEquals(201, uploadedGood.statusCode()),
				() -> assertEquals(201, uploadedBroken.statusCode()),
				() -> assertEquals(2, renderLines.size(), renderLines.toString()),
				() -> assertOneLine(renderLines, "Render of import " + goodId
						+ " attempt 1: outcome ready, 1 pages, \\d+ ms"),
				() -> assertOneLine(renderLines, "Render of import " + brokenId
						+ " attempt 1: outcome PDF_UNREADABLE, \\d+ pages, \\d+ ms"),
				// and no line holds a marked word, a storage key or a library message
				() -> assertNoLine(lines, "zqx"),
				() -> assertNoLine(lines, "[0-9a-f]{2}/[0-9a-f]{2}/[0-9a-f]{8}-[0-9a-f]{4}-"),
				() -> keys.forEach(key -> assertNoLine(lines, Pattern.quote(key.substring(key.lastIndexOf('/') + 1)))),
				() -> assertNoLine(lines, "org\\.apache\\.(pdfbox|fontbox)|cosname|exception:|error:|\\tat "));
	}

	private void assertPageImage(TestClient teacher, UUID id, int n, int width, int height, PdfFixtures.Area mark,
			String colour, PdfFixtures.Area sentence) {
		Response response = teacher.get(IMPORTS + "/" + id + "/pages/" + n + "/image");
		assertEquals(200, response.statusCode(), "page " + n);
		assertEquals("image/jpeg", response.contentType());
		assertArrayEquals(storedBytes(pdfRows.pagesOf(id).get(n - 1).storageKey()), response.asByteArray());
		BufferedImage page = Pixels.decode(response.asByteArray());
		assertEquals(width + "x" + height, page.getWidth() + "x" + page.getHeight());
		assertTrue(Pixels.share(page, mark, "red".equals(colour) ? Pixels.RED : Pixels.BLUE) > 0.9,
				"no " + colour + " mark on page " + n);
		assertTrue(Pixels.share(page, sentence, Pixels.DARK) > 0.03, "no sentence on page " + n);
	}

	private String jobStatus(PdfImportRows.Row row) {
		return pdfRows.jobs().read(row.renderJobId()).status();
	}

	private static String told(Response response) {
		return response.statusCode() < 300
				? String.valueOf(response.statusCode())
				: response.statusCode() + " " + response.jsonPath().getString("code");
	}

	private static void assertOneLine(List<String> lines, String pattern) {
		assertEquals(1, lines.stream().filter(line -> line.matches(pattern)).count(),
				"no single line " + pattern + " in " + lines);
	}

	private static void assertNoLine(List<String> lines, String pattern) {
		Pattern found = Pattern.compile(pattern, Pattern.CASE_INSENSITIVE);
		assertEquals(List.of(), lines.stream().filter(line -> found.matcher(line).find()).toList(), pattern);
	}
}
