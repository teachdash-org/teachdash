package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.imports.support.ImportApiTest;
import com.teachdash.imports.support.ImportFixtures;
import com.teachdash.support.Parallel;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** content-import R1-S15 to R1-S20: the size limit, the multipart cap, the byte quota and the count limit. */
class ImportUploadLimitsTest extends ImportApiTest {

	private static void assertLimitError(Response response, int status, String code, int limitBytes) {
		assertEquals(status, response.statusCode());
		assertEquals(code, response.jsonPath().getString("code"));
		assertEquals(limitBytes, response.jsonPath().getInt("limitBytes"));
		assertFalse(response.jsonPath().getMap("$").containsKey("errors"));
	}

	private static void assertQuotaError(Response response) {
		assertLimitError(response, 409, "IMPORT_QUOTA_EXCEEDED", 5000);
		assertEquals(3, response.jsonPath().getInt("maxImports"));
	}

	private long importCount(UUID teacherId) {
		return jdbc.sql("select count(*) from import_files where teacher_id = :teacher")
				.param("teacher", teacherId)
				.query(Long.class)
				.single();
	}

	@Test
	@DisplayName("[content-import/R1-S15] An image exactly at the size limit is accepted, one byte over is rejected with the limit")
	void imageAtTheSizeLimit() {
		// given the test profile limits, a logged-in teacher A, a valid PNG of exactly 1000 bytes and one of 1001 bytes
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");
		byte[] atLimit = ImportFixtures.png(20, 10, 1000);
		byte[] overLimit = ImportFixtures.png(20, 10, 1001);

		// when teacher A uploads each of them
		Response accepted = upload(teacher, "a.png", "image/png", atLimit);
		long rowsAfterFirst = countRows("import_files");
		List<String> keysAfterFirst = storedKeys();
		long usedAfterFirst = usedBytes(teacherA);
		Response refused = upload(teacher, "b.png", "image/png", overLimit);

		// then the first response is 201 with sizeBytes 1000 and is stored
		assertEquals(201, accepted.statusCode());
		assertEquals(1000, accepted.jsonPath().getLong("sizeBytes"));
		assertEquals(1, rowsAfterFirst);
		assertEquals(1, keysAfterFirst.size());
		// and the second is 413 FILE_TOO_LARGE with limitBytes 1000 and no errors property
		assertLimitError(refused, 413, "FILE_TOO_LARGE", 1000);
		// and for it no row, stored file or temp file exists and usedBytes is unchanged
		assertEquals(rowsAfterFirst, countRows("import_files"));
		assertEquals(keysAfterFirst, storedKeys());
		assertEquals(List.of(), tempFiles());
		assertEquals(usedAfterFirst, usedBytes(teacherA));
	}

	@Test
	@DisplayName("[content-import/R1-S16] A request over the multipart limit is 413 with the import limit, on the real server")
	void requestOverMultipartLimitIsRejected() {
		// given a logged-in teacher A and a valid PNG padded to 2600 bytes
		TestClient teacher = loggedInTeacher("a@example.com");
		byte[] png = ImportFixtures.png(20, 10, 2600);

		// when teacher A uploads the file to the running server
		Response response = upload(teacher, "a.png", "image/png", png);

		// then the response is 413 FILE_TOO_LARGE with limitBytes 1500 (the PDF limit, not a media one), no errors
		assertLimitError(response, 413, "FILE_TOO_LARGE", 1500);
		// and no row, stored file or temp file exists
		assertEquals(0, countRows("import_files"));
		assertEquals(List.of(), storedKeys());
		assertEquals(List.of(), tempFiles());
	}

	@Test
	@DisplayName("[content-import/R1-S17] An upload over the byte quota is a conflict, reaching it exactly is accepted")
	void uploadOverTheByteQuota() {
		// given a logged-in teacher A whose imports hold 4900 bytes in 2 imports
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");
		createImport(teacherA, new byte[2450], "image/png", 10, 10);
		createImport(teacherA, new byte[2450], "image/png", 10, 10);
		long rowsBefore = countRows("import_files");
		List<String> keysBefore = storedKeys();

		// when teacher A uploads a valid PNG of 101 bytes, and then a valid PNG of 100 bytes
		Response over = upload(teacher, "a.png", "image/png", ImportFixtures.png(1, 1, 101));
		long rowsAfterOver = countRows("import_files");
		List<String> keysAfterOver = storedKeys();
		long usedAfterOver = usedBytes(teacherA);
		Response exact = upload(teacher, "b.png", "image/png", ImportFixtures.png(1, 1, 100));

		// then the first is 409 IMPORT_QUOTA_EXCEEDED with limitBytes 5000, maxImports 3 and no errors property
		assertQuotaError(over);
		// and nothing new was stored for it and usedBytes is still 4900
		assertEquals(rowsBefore, rowsAfterOver);
		assertEquals(keysBefore, keysAfterOver);
		assertEquals(4900, usedAfterOver);
		assertEquals(List.of(), tempFiles());
		// and the second is 201, after which usedBytes is exactly 5000
		assertEquals(201, exact.statusCode());
		assertEquals(5000, usedBytes(teacherA));
	}

	@Test
	@DisplayName("[content-import/R1-S18] An upload over the count limit is a conflict, whatever the size")
	void uploadOverTheCountLimit() {
		// given a logged-in teacher A with 3 imports of 100 bytes each (the test limit of 3)
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");
		List<ImportRow> imports = new ArrayList<>();
		for (int i = 0; i < 3; i++) {
			imports.add(createImport(teacherA, ImportFixtures.png(1, 1, 100), "image/png", 1, 1));
		}
		List<String> keysBefore = storedKeys();
		byte[] png = ImportFixtures.png(1, 1, 100);

		// when teacher A uploads a valid PNG of 100 bytes
		Response over = upload(teacher, "a.png", "image/png", png);

		// then the response is 409 IMPORT_QUOTA_EXCEEDED with limitBytes 5000, maxImports 3 and no errors property
		assertQuotaError(over);
		// and no row or stored file exists for it
		assertEquals(3, importCount(teacherA));
		assertEquals(keysBefore, storedKeys());
		assertEquals(List.of(), tempFiles());
		// and after teacher A deletes one import the same upload is 201
		assertEquals(204, teacher.delete(IMPORTS + "/" + imports.get(0).id()).statusCode());
		assertEquals(201, upload(teacher, "a.png", "image/png", png).statusCode());
	}

	@Test
	@DisplayName("[content-import/R1-S19] The quota counts only the caller's own imports")
	void quotaCountsOnlyOwnImports() {
		// given teacher B whose imports hold 5000 bytes in 3 imports, and a logged-in teacher A with no imports
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		createImport(teacherB, new byte[2000], "image/png", 10, 10);
		createImport(teacherB, new byte[2000], "image/png", 10, 10);
		createImport(teacherB, new byte[1000], "image/png", 10, 10);
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A uploads a valid PNG of 100 bytes
		Response response = upload(teacher, "a.png", "image/png", ImportFixtures.png(1, 1, 100));

		// then the response is 201
		assertEquals(201, response.statusCode());
		// and the usage of teacher B is still 5000 bytes and 3 imports
		assertEquals(5000, usedBytes(teacherB));
		assertEquals(3, importCount(teacherB));
		// and that of teacher A is 100 bytes and 1 import
		assertEquals(100, usedBytes(teacherA));
		assertEquals(1, importCount(teacherA));
	}

	@Test
	@DisplayName("[content-import/R1-S20] Parallel uploads cannot exceed the quota")
	void parallelUploadsCannotExceedTheQuota() throws Exception {
		// given a logged-in teacher A whose imports hold 4750 bytes in 1 import, and 6 valid PNG files of 100 bytes
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");
		createImport(teacherA, new byte[4750], "image/png", 10, 10);
		byte[] png = ImportFixtures.png(1, 1, 100);
		long keysBefore = storedKeys().size();

		// when teacher A uploads the 6 files in parallel
		List<Response> responses = Parallel.run(uploads(teacher, png, 6));

		// then exactly 2 responses are 201, the other 4 are 409 IMPORT_QUOTA_EXCEEDED, and none is 500
		assertEquals(2, responses.stream().filter(response -> response.statusCode() == 201).count());
		assertEquals(4, responses.stream().filter(response -> response.statusCode() == 409).count());
		for (Response response : responses) {
			if (response.statusCode() == 409) {
				assertEquals("IMPORT_QUOTA_EXCEEDED", response.jsonPath().getString("code"));
			}
		}
		// and usedBytes is 4950, and the import storage holds exactly 2 new files, with no temp file left
		assertEquals(4950, usedBytes(teacherA));
		assertEquals(keysBefore + 2, storedKeys().size());
		assertEquals(List.of(), tempFiles());
	}

	@Test
	@DisplayName("[content-import/R1-S20] Parallel uploads cannot exceed the count limit")
	void parallelUploadsCannotExceedTheCountLimit() throws Exception {
		// given a logged-in teacher B with 1 import of 100 bytes (limit 3), and 6 valid PNG files of 100 bytes
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("b@example.com");
		byte[] png = ImportFixtures.png(1, 1, 100);
		createImport(teacherB, png, "image/png", 1, 1);

		// when teacher B uploads the 6 files in parallel
		List<Response> responses = Parallel.run(uploads(teacher, png, 6));

		// then exactly 2 responses are 201 and 4 are 409 IMPORT_QUOTA_EXCEEDED
		assertEquals(2, responses.stream().filter(response -> response.statusCode() == 201).count());
		assertEquals(4, responses.stream().filter(response -> response.statusCode() == 409).count());
		assertTrue(responses.stream()
				.filter(response -> response.statusCode() == 409)
				.allMatch(response -> "IMPORT_QUOTA_EXCEEDED".equals(response.jsonPath().getString("code"))));
		// and the teacher holds 3 imports
		assertEquals(3, importCount(teacherB));
	}

	private static List<Callable<Response>> uploads(TestClient teacher, byte[] png, int count) {
		List<Callable<Response>> calls = new ArrayList<>();
		for (int i = 0; i < count; i++) {
			calls.add(() -> upload(teacher, "a.png", "image/png", png));
		}
		return calls;
	}
}
