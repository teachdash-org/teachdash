package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import com.teachdash.imports.support.ImportApiTest;
import com.teachdash.imports.support.ImportFixtures;
import com.teachdash.imports.support.PdfFixtures;
import com.teachdash.imports.support.PdfImportRows;
import com.teachdash.jobs.support.JobRows;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** content-import R1-S23, R1-S24 and R4-S1: what the upload takes for a PDF, its limits and what it leaves behind. */
class ImportPdfUploadTest extends ImportApiTest {

	private static final Set<String> SUMMARY = Set.of("id", "contentType", "sizeBytes", "status", "pageCount",
			"createdAt", "expiresAt", "fileName");

	@Test
	@DisplayName("[content-import/R1-S23] A PDF is told by its first 1024 bytes, after the image signatures")
	void aPdfIsToldByItsFirstBytesAfterTheImageSignatures() {
		// given a logged-in teacher A and four files under 1500 bytes
		TestClient teacher = loggedInTeacher("a@example.com");
		Map<String, byte[]> files = new LinkedHashMap<>();
		files.put("marker at the start", PdfFixtures.ofSize(100));
		files.put("marker at 1019", PdfFixtures.markerAt(1019));
		files.put("GIF header, then the marker", PdfFixtures.gifHeaderThenMarker());
		files.put("PNG with the marker", PdfFixtures.pngWithMarker());

		// when teacher A uploads each as page.png of type image/png, deleting each import before the next
		Map<String, String> answers = new LinkedHashMap<>();
		List<Integer> deletes = new ArrayList<>();
		files.forEach((name, bytes) -> {
			Response response = upload(teacher, "page.png", "image/png", bytes);
			answers.put(name, response.statusCode() + " " + response.jsonPath().getString("contentType") + " "
					+ response.jsonPath().getString("status"));
			if (response.statusCode() == 201) {
				deletes.add(teacher.delete(IMPORTS + "/" + response.jsonPath().getString("id")).statusCode());
			}
		});

		// then the first three are processing PDFs and the PNG is a ready PNG
		Map<String, String> expected = new LinkedHashMap<>();
		expected.put("marker at the start", "201 application/pdf processing");
		expected.put("marker at 1019", "201 application/pdf processing");
		expected.put("GIF header, then the marker", "201 application/pdf processing");
		expected.put("PNG with the marker", "201 image/png ready");
		assertEquals(expected, answers);
		assertEquals(List.of(204, 204, 204, 204), deletes);
	}

	@Test
	@DisplayName("[content-import/R1-S23] An image signature with an unreadable header is never a PDF")
	void anImageSignatureWithAnUnreadableHeaderIsNeverAPdf() {
		// given a damaged JPEG and a cut PNG, each with %PDF- within its first bytes
		TestClient teacher = loggedInTeacher("a@example.com");
		byte[] marker = "%PDF-1.7\n".getBytes(StandardCharsets.US_ASCII);
		byte[] jpeg = join(new byte[] { (byte) 0xFF, (byte) 0xD8, (byte) 0xFF }, marker);
		byte[] png = join(ImportFixtures.pngWithoutCompleteHeader(), marker);
		JobRows jobs = new JobRows(jdbc, clock);
		Left before = left(jobs);

		// when teacher A uploads each as a PDF
		Response damagedJpeg = upload(teacher, "a.pdf", "application/pdf", jpeg);
		Response cutPng = upload(teacher, "b.pdf", "application/pdf", png);

		// then both are refused as an unsupported type and nothing is stored or queued
		assertAll(
				() -> assertEquals(415, damagedJpeg.statusCode(), damagedJpeg.asString()),
				() -> assertEquals("UNSUPPORTED_FILE_TYPE", damagedJpeg.jsonPath().getString("code")),
				() -> assertEquals(415, cutPng.statusCode(), cutPng.asString()),
				() -> assertEquals("UNSUPPORTED_FILE_TYPE", cutPng.jsonPath().getString("code")),
				() -> assertEquals(before, left(jobs)));
	}

	private static byte[] join(byte[] head, byte[] tail) {
		byte[] joined = Arrays.copyOf(head, head.length + tail.length);
		System.arraycopy(tail, 0, joined, head.length, tail.length);
		return joined;
	}

	@Test
	@DisplayName("[content-import/R1-S24] The size limit and the quota of a PDF are checked at the upload")
	void theSizeLimitAndTheQuotaOfAPdfAreCheckedAtTheUpload() {
		// given the PDF limit of 1500 bytes and the quota of 5000, a logged-in teacher A and files of 1500 and 1501 bytes
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");
		JobRows jobs = new JobRows(jdbc, clock);
		byte[] atLimit = PdfFixtures.ofSize(1500);
		byte[] overLimit = PdfFixtures.ofSize(1501);

		// when teacher A uploads the 1500 byte file and deletes it, then the 1501 byte file
		Response accepted = upload(teacher, "a.pdf", "application/pdf", atLimit);
		if (accepted.statusCode() == 201) {
			assertEquals(204, teacher.delete(IMPORTS + "/" + accepted.jsonPath().getString("id")).statusCode());
		}
		Left beforeTooLarge = left(jobs);
		Response tooLarge = upload(teacher, "b.pdf", "application/pdf", overLimit);
		Left afterTooLarge = left(jobs);
		// and then, holding 4000 bytes, the 1500 byte file again
		createImport(teacherA, new byte[2000], "image/png", 10, 10);
		createImport(teacherA, new byte[2000], "image/png", 10, 10);
		Left beforeOverQuota = left(jobs);
		Response overQuota = upload(teacher, "c.pdf", "application/pdf", atLimit);
		Left afterOverQuota = left(jobs);

		// then 201 with sizeBytes 1500, 413 with the PDF limit and 409 with the quota; the refusals leave nothing
		assertAll(
				() -> assertEquals(201, accepted.statusCode(), accepted.asString()),
				() -> assertEquals(Integer.valueOf(1500), accepted.jsonPath().get("sizeBytes")),
				() -> assertEquals(413, tooLarge.statusCode(), tooLarge.asString()),
				() -> assertEquals("FILE_TOO_LARGE", tooLarge.jsonPath().getString("code")),
				() -> assertEquals(Integer.valueOf(1500), tooLarge.jsonPath().get("limitBytes")),
				() -> assertEquals(beforeTooLarge, afterTooLarge),
				() -> assertEquals(409, overQuota.statusCode(), overQuota.asString()),
				() -> assertEquals("IMPORT_QUOTA_EXCEEDED", overQuota.jsonPath().getString("code")),
				() -> assertEquals(Integer.valueOf(5000), overQuota.jsonPath().get("limitBytes")),
				() -> assertEquals(Integer.valueOf(3), overQuota.jsonPath().get("maxImports")),
				() -> assertEquals(beforeOverQuota, afterOverQuota),
				() -> assertEquals(List.of(), tempFiles()));
	}

	/** What an upload can leave behind. */
	private record Left(
			long rows,
			long jobs,
			List<String> keys,
			List<String> temps) {
	}

	private Left left(JobRows jobs) {
		return new Left(countRows("import_files"), jobs.count(), storedKeys(), tempFiles());
	}

	@Test
	@DisplayName("[content-import/R4-S1] A PDF upload answers processing and queues one job")
	void aPdfUploadAnswersProcessingAndQueuesOneJob() {
		// given a logged-in teacher A and a one-page PDF of N bytes, N at most 1500
		TestClient teacher = loggedInTeacher("a@example.com");
		byte[] pdf = PdfFixtures.onePage();
		assertTrue(pdf.length <= 1500, "the fixture has " + pdf.length + " bytes");
		PdfImportRows pdfRows = new PdfImportRows(jdbc, clock, importRoot());

		// when teacher A uploads it and no job has run
		Response response = upload(teacher, "page.pdf", "application/pdf", pdf);
		Response list = teacher.get(IMPORTS);
		Response limits = teacher.get(IMPORTS + "/limits");

		// then the response, the row, the job, the list and the usage describe a processing import
		List<PdfImportRows.Row> rows = pdfRows.readAll();
		List<JobRows.Row> jobs = pdfRows.jobs().readAll();
		List<Executable> claims = new ArrayList<>();
		claims.add(() -> assertEquals(201, response.statusCode(), response.asString()));
		claims.add(() -> assertSummary(response.jsonPath().getMap("$"), pdf.length));
		claims.add(() -> assertEquals(1, rows.size()));
		claims.add(() -> assertEquals("processing", rows.get(0).status()));
		claims.add(() -> assertEquals("application/pdf", rows.get(0).contentType()));
		claims.add(() -> assertEquals(pdf.length, rows.get(0).sizeBytes()));
		claims.add(() -> assertEquals(sha256Hex(pdf), rows.get(0).sha256()));
		claims.add(() -> assertEquals(List.of(rows.get(0).storageKey()), storedKeys()));
		claims.add(() -> assertArrayEquals(pdf, storedBytes(rows.get(0).storageKey())));
		claims.add(() -> assertEquals(0, countRows("import_pages")));
		claims.add(() -> assertEquals(1, jobs.size()));
		claims.add(() -> assertEquals("import.render", jobs.get(0).type()));
		claims.add(() -> assertEquals("queued", jobs.get(0).status()));
		claims.add(() -> assertEquals(Set.of("importId"), Set.copyOf(jobs.get(0).payload().propertyNames())));
		claims.add(() -> assertEquals(rows.get(0).id().toString(), jobs.get(0).payload().get("importId").asString()));
		claims.add(() -> assertEquals(response.jsonPath().getString("id"), rows.get(0).id().toString()));
		claims.add(() -> assertEquals(jobs.get(0).id(), rows.get(0).renderJobId()));
		claims.add(() -> assertEquals(1, list.jsonPath().getList("items").size()));
		claims.add(() -> assertSummary(list.jsonPath().getMap("items[0]"), pdf.length));
		claims.add(() -> assertEquals(pdf.length, limits.jsonPath().getInt("usedBytes")));
		assertAll(claims);
	}

	private static void assertSummary(Map<String, Object> summary, int size) {
		assertEquals(SUMMARY, summary.keySet());
		assertNotNull(summary.get("id"));
		assertEquals("application/pdf", summary.get("contentType"));
		assertEquals(Integer.valueOf(size), summary.get("sizeBytes"));
		assertEquals("processing", summary.get("status"));
		assertNull(summary.get("pageCount"));
		assertNotNull(summary.get("createdAt"));
		assertNotNull(summary.get("expiresAt"));
		assertEquals("page.pdf", summary.get("fileName"));
	}
}
