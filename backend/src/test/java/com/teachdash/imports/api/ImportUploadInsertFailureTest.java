package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.Import;

import com.teachdash.imports.support.FailingImportInsertRepositoryConfig;
import com.teachdash.imports.support.ImportApiTest;
import com.teachdash.imports.support.ImportFixtures;
import com.teachdash.imports.support.PdfFixtures;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** content-import R1-S12, with a repository whose insert of the import rows throws. */
@Import(FailingImportInsertRepositoryConfig.class)
class ImportUploadInsertFailureTest extends ImportApiTest {

	@Test
	@DisplayName("[content-import/R1-S12] A failed row insert leaves no row and no bytes")
	void failedInsertLeavesNoRowAndNoBytes() {
		// given a logged-in teacher A and a repository whose insert of the import rows throws
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A uploads a valid PNG
		Response response = upload(teacher, "a.png", "image/png", ImportFixtures.png(20, 10, 500));

		// then the response is 500 INTERNAL_ERROR without a stack trace, and no row, usage or bytes remain
		assertEquals(500, response.statusCode());
		assertEquals("INTERNAL_ERROR", response.jsonPath().getString("code"));
		assertFalse(response.asString().contains("Exception"));
		assertFalse(response.asString().contains("at com.teachdash"));
		assertEquals(0, countRows("import_files"));
		assertEquals(0, countRows("import_pages"));
		assertEquals(0, usedBytes(teacherA));
		assertEquals(List.of(), storedKeys());
		assertEquals(List.of(), tempFiles());
	}

	@Test
	@DisplayName("[content-import/R4-S2] An upload that fails leaves no row, job or bytes")
	void failedPdfInsertLeavesNoRowJobOrBytes() {
		// given a logged-in teacher A with one import, and a repository whose insert of the import row throws
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");
		createImport(teacherA, ImportFixtures.png(20, 10, 300), "image/png", 20, 10);
		List<String> keysBefore = storedKeys();

		// when teacher A uploads a PDF
		Response response = upload(teacher, "a.pdf", "application/pdf", PdfFixtures.onePage());

		// then the response is 500 INTERNAL_ERROR, and no row, job, file or usage is added
		assertEquals(500, response.statusCode(), response.asString());
		assertEquals("INTERNAL_ERROR", response.jsonPath().getString("code"));
		assertEquals(1, countRows("import_files"));
		assertEquals(0, countRows("jobs"));
		assertEquals(keysBefore, storedKeys());
		assertEquals(List.of(), tempFiles());
		assertEquals(300, usedBytes(teacherA));
	}
}
