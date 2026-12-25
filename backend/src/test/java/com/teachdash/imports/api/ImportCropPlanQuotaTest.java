package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.imports.support.ImportCropApiTest;
import com.teachdash.imports.support.ImportFixtures;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** plans R8-S4: a stored region crop is checked against the teacher's tier. */
class ImportCropPlanQuotaTest extends ImportCropApiTest {

	private static final int FREE = 1073741824;

	/** A logged-in teacher on the tier whose library holds 1073741824 bytes (a large row with a one-byte file). */
	private TestClient teacherOn(String tier, String email) {
		TestClient client = loggedInTeacher(email);
		UUID teacher = jdbc.sql("select id from users where email = :email")
				.param("email", email)
				.query(UUID.class)
				.single();
		testPlans().set(teacher, tier);
		jdbc.sql("update media_files set size_bytes = :size where id = :id")
				.param("size", (long) FREE)
				.param("id", createLibraryFile(teacher, 1).id())
				.update();
		return client;
	}

	private UUID importOf(String email) {
		UUID teacher = jdbc.sql("select id from users where email = :email")
				.param("email", email)
				.query(UUID.class)
				.single();
		return createImport(teacher, ImportFixtures.png(100, 100), "image/png", 100, 100).id();
	}

	@Test
	@DisplayName("[plans/R8-S4] A region crop is checked against the tier")
	void regionCropIsCheckedAgainstTheTier() {
		// given teacher A on free and B on standard, each with 1073741824 library bytes and an own imported page
		TestClient a = teacherOn("free", "a@example.com");
		TestClient b = teacherOn("standard", "b@example.com");
		UUID importOfA = importOf("a@example.com");
		UUID importOfB = importOf("b@example.com");
		List<MediaRow> rowsBefore = mediaRows();
		List<String> filesBefore = mediaFiles();

		// when each of them saves a region crop of the own page over HTTP
		Response ofA = crop(a, importOfA, rect("0", "0", "0.5", "0.5"));
		List<MediaRow> rowsAfterA = mediaRows();
		List<String> filesAfterA = mediaFiles();
		Response ofB = crop(b, importOfB, rect("0", "0", "0.5", "0.5"));

		// then A is refused at the free quota, with no row and no stored file for it, and B's answer is 201
		assertProblemWithoutErrors(ofA, 409, "MEDIA_QUOTA_EXCEEDED");
		assertEquals((Object) FREE, ofA.jsonPath().get("limitBytes"), ofA.asString());
		assertEquals(rowsBefore, rowsAfterA);
		assertEquals(filesBefore, filesAfterA);
		assertEquals(201, ofB.statusCode(), ofB.asString());
	}
}
