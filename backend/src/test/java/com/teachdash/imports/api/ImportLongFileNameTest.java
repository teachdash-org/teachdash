package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.test.context.TestPropertySource;

import com.teachdash.imports.support.ImportApiTest;
import com.teachdash.imports.support.ImportFixtures;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/**
 * content-import R33-S11 and S12: long names in the part header. The multipart limits are raised, so that only the
 * limit of a part header is measured.
 */
@TestPropertySource(properties = {
		"spring.servlet.multipart.max-file-size=100000",
		"spring.servlet.multipart.max-request-size=100000" })
class ImportLongFileNameTest extends ImportApiTest {

	private static final String YA = "\u044F";

	private static Response uploadNamed(TestClient teacher, String name) {
		return teacher.postMultipartUtf8(IMPORTS, "file", name, "image/png", ImportFixtures.png(10, 10));
	}

	@Test
	@DisplayName("[content-import/R33-S11] A long name in a part header of at most 8 KB does not refuse the upload")
	void aLongNameDoesNotRefuseTheUpload() {
		// given a logged-in teacher A and two long names
		TestClient teacher = loggedInTeacher("a@example.com");
		String expected = YA.repeat(196) + ".png";

		// when teacher A uploads a valid PNG under each
		List<Executable> claims = new ArrayList<>();
		for (int length : new int[] { 300, 3800 }) {
			Response response = uploadNamed(teacher, YA.repeat(length) + ".png");

			// then each response is 201 with the name cut to 200
			String label = length + " letters";
			claims.add(() -> assertEquals(201, response.statusCode(), label));
			claims.add(() -> assertEquals(expected, response.jsonPath().getString("fileName"), label));
		}
		assertAll(claims);
	}

	@Test
	@DisplayName("[content-import/R33-S12] A part header above 8 KB is refused as too large and stores nothing")
	void aHeaderAboveEightKilobytesIsRefused() {
		// given a logged-in teacher A and a name of 8400 bytes
		TestClient teacher = loggedInTeacher("a@example.com");

		// when teacher A uploads a valid PNG under it
		Response response = uploadNamed(teacher, YA.repeat(4200) + ".png");

		// then the response is 413 with the largest import limit, and nothing is stored
		assertAll(
				() -> assertEquals(413, response.statusCode()),
				() -> assertEquals("FILE_TOO_LARGE", response.jsonPath().getString("code")),
				() -> assertEquals(1500, response.jsonPath().getLong("limitBytes")),
				() -> assertFalse(response.jsonPath().getMap("$").containsKey("errors")),
				() -> assertEquals(0, countRows("import_files")),
				() -> assertEquals(0, countRows("import_pages")),
				() -> assertEquals(List.of(), storedKeys()),
				() -> assertEquals(List.of(), tempFiles()));
	}
}
