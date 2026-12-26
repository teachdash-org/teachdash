package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.imports.support.ImportApiTest;
import com.teachdash.imports.support.ImportFixtures;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** content-import R2-S3, R2-S5, R2-S6, R2-S7 and R2-S10: the detail, the page image and the 404 cases. */
class ImportReadTest extends ImportApiTest {

	private static void assertPlainNotFound(Response response) {
		assertEquals(404, response.statusCode());
		assertEquals("NOT_FOUND", response.jsonPath().getString("code"));
		assertFalse(response.jsonPath().getMap("$").containsKey("errors"));
	}

	@Test
	@DisplayName("[content-import/R2-S3] An import is read with its status and its pages")
	void importIsReadWithItsPages() {
		// given teacher A with an import of a 20 by 10 JPEG
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");
		ImportRow imported = createImport(teacherA, ImportFixtures.jpeg(20, 10), "image/jpeg", 20, 10);
		jdbc.sql("update import_files set file_name = 'lesson 3.jpg' where id = :id")
				.param("id", imported.id())
				.update();

		// when teacher A requests the import
		Response response = teacher.get(IMPORTS + "/" + imported.id());

		// then the response is 200 with exactly id, status ready, pageCount 1, pages [{n 1, width 20, height 10}], createdAt, expiresAt, fileName
		assertEquals(200, response.statusCode());
		assertEquals(Set.of("id", "status", "pageCount", "pages", "createdAt", "expiresAt", "fileName"),
				response.jsonPath().getMap("$").keySet());
		assertEquals("lesson 3.jpg", response.jsonPath().getString("fileName"));
		assertEquals(imported.id().toString(), response.jsonPath().getString("id"));
		assertEquals("ready", response.jsonPath().getString("status"));
		assertEquals(1, response.jsonPath().getInt("pageCount"));
		assertEquals(List.of(Map.of("n", 1, "width", 20, "height", 10)), response.jsonPath().getList("pages"));
		assertTrue(response.jsonPath().getString("createdAt") != null);
		assertTrue(response.jsonPath().getString("expiresAt") != null);
		// and no storage key, sha256 or teacher id appears
		String body = response.asString();
		assertFalse(body.contains(imported.storageKey()));
		assertFalse(body.contains(imported.sha256()));
		assertFalse(body.contains(teacherA.toString()));
	}

	@Test
	@DisplayName("[content-import/R2-S5] The page image is the stored bytes with the safe headers")
	void pageImageIsTheStoredBytesWithSafeHeaders() {
		// given teacher A with a stored JPEG import and a stored PNG import (the PNG was uploaded as image/jpeg)
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");
		byte[] jpeg = ImportFixtures.jpeg(20, 10, 400);
		byte[] png = ImportFixtures.png(20, 10, 300);
		ImportRow jpegImport = createImport(teacherA, jpeg, "image/jpeg", 20, 10);
		ImportRow pngImport = createImport(teacherA, png, "image/png", 20, 10);

		// when teacher A requests the page image of each, the first also with a Range header
		Response jpegResponse = teacher.get(IMPORTS + "/" + jpegImport.id() + "/pages/1/image");
		Response pngResponse = teacher.get(IMPORTS + "/" + pngImport.id() + "/pages/1/image");
		Response ranged = teacher.get(IMPORTS + "/" + jpegImport.id() + "/pages/1/image", Map.of("Range", "bytes=0-9"));

		// then each is 200 with exactly the stored bytes and the content type from the bytes
		assertEquals(200, jpegResponse.statusCode());
		assertEquals(200, pngResponse.statusCode());
		assertArrayEquals(jpeg, jpegResponse.asByteArray());
		assertArrayEquals(png, pngResponse.asByteArray());
		assertEquals("image/jpeg", jpegResponse.contentType());
		assertEquals("image/png", pngResponse.contentType());
		// and the safe headers are set and there is no ETag
		for (Response response : List.of(jpegResponse, pngResponse, ranged)) {
			assertEquals("nosniff", response.header("X-Content-Type-Options"));
			assertEquals("sandbox; default-src 'none'", response.header("Content-Security-Policy"));
			assertEquals("private, no-store", response.header("Cache-Control"));
			assertNull(response.header("ETag"));
		}
		// and the request with a Range header is also 200 with the whole file
		assertEquals(200, ranged.statusCode());
		assertArrayEquals(jpeg, ranged.asByteArray());
	}

	@Test
	@DisplayName("[content-import/R2-S6] An unknown or malformed id and a page that does not exist are 404")
	void unknownIdsAndPagesAreNotFound() {
		// given teacher A who owns an import with one page, and a second import that is then deleted
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");
		ImportRow owned = createImport(teacherA, ImportFixtures.png(10, 10, 100), "image/png", 10, 10);
		ImportRow deleted = createImport(teacherA, ImportFixtures.png(11, 11, 100), "image/png", 11, 11);
		jdbc.sql("delete from import_files where id = :id").param("id", deleted.id()).update();
		String unknown = UUID.randomUUID().toString();

		// when teacher A requests the import and its image with an unknown and a malformed id, the image with other n, and the deleted import
		List<Response> responses = List.of(
				teacher.get(IMPORTS + "/" + unknown),
				teacher.get(IMPORTS + "/" + unknown + "/pages/1/image"),
				teacher.get(IMPORTS + "/not-a-uuid"),
				teacher.get(IMPORTS + "/not-a-uuid/pages/1/image"),
				teacher.get(IMPORTS + "/" + owned.id() + "/pages/2/image"),
				teacher.get(IMPORTS + "/" + owned.id() + "/pages/0/image"),
				teacher.get(IMPORTS + "/" + owned.id() + "/pages/-1/image"),
				teacher.get(IMPORTS + "/" + owned.id() + "/pages/x/image"),
				teacher.get(IMPORTS + "/" + deleted.id()),
				teacher.get(IMPORTS + "/" + deleted.id() + "/pages/1/image"));

		// then each response is 404 NOT_FOUND with no errors property
		for (Response response : responses) {
			assertPlainNotFound(response);
		}
	}

	@Test
	@DisplayName("[content-import/R2-S7] Another teacher's import is 404 on the list, the detail and the page image")
	void anotherTeachersImportIsNotFound() {
		// given an import I of teacher A and a logged-in teacher B with an import of their own
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		TestClient teacherBClient = loggedInAs("b@example.com");
		ImportRow imported = createImport(teacherA, ImportFixtures.png(10, 10, 200), "image/png", 10, 10);
		ImportRow ofB = createImport(teacherB, ImportFixtures.jpeg(12, 12), "image/jpeg", 12, 12);
		jdbc.sql("update import_files set file_name = 'secret.png' where id = :id")
				.param("id", imported.id())
				.update();
		String unknown = UUID.randomUUID().toString();

		// when teacher B requests the detail and the page image of I, the same for an unknown id, and lists
		Response detail = teacherBClient.get(IMPORTS + "/" + imported.id());
		Response image = teacherBClient.get(IMPORTS + "/" + imported.id() + "/pages/1/image");
		Response unknownDetail = teacherBClient.get(IMPORTS + "/" + unknown);
		Response unknownImage = teacherBClient.get(IMPORTS + "/" + unknown + "/pages/1/image");
		Response list = teacherBClient.get(IMPORTS);

		// then the detail and the page image are 404 NOT_FOUND with no errors property
		assertPlainNotFound(detail);
		assertPlainNotFound(image);
		// and their bodies equal those for an unknown id apart from instance, with no bytes and no content type of I
		assertEquals(withoutInstance(unknownDetail), withoutInstance(detail));
		assertEquals(withoutInstance(unknownImage), withoutInstance(image));
		assertNotEquals("image/png", image.contentType());
		assertFalse(withoutInstance(image).toString().contains(imported.id().toString()));
		// and no file name of I
		assertFalse(detail.asString().contains("secret.png"), detail.asString());
		assertFalse(image.asString().contains("secret.png"), image.asString());
		// and the list holds only the import of teacher B with total 1
		assertEquals(200, list.statusCode());
		assertEquals(List.of(ofB.id().toString()), list.jsonPath().getList("items.id"));
		assertEquals(1, list.jsonPath().getInt("total"));
	}

	@Test
	@DisplayName("[content-import/R2-S10] An import whose bytes are missing from the storage is a 404 for the page image")
	void missingBytesAreNotFoundForTheImage() throws IOException {
		// given teacher A with an import whose row exists and whose bytes were removed from the import storage
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");
		ImportRow imported = createImport(teacherA, ImportFixtures.png(10, 10, 100), "image/png", 10, 10);
		Files.delete(importRoot().resolve(imported.storageKey()));

		// when teacher A requests the page image, the import and the list
		Response image = teacher.get(IMPORTS + "/" + imported.id() + "/pages/1/image");
		Response detail = teacher.get(IMPORTS + "/" + imported.id());
		Response list = teacher.get(IMPORTS);

		// then the page image is 404 NOT_FOUND without an exception or a stack trace
		assertPlainNotFound(image);
		assertFalse(image.asString().contains("Exception"));
		assertFalse(image.asString().contains("at com.teachdash"));
		// and the import and the list are 200 and still show it
		assertEquals(200, detail.statusCode());
		assertEquals(imported.id().toString(), detail.jsonPath().getString("id"));
		assertEquals(200, list.statusCode());
		assertEquals(List.of(imported.id().toString()), list.jsonPath().getList("items.id"));
	}

	private static Map<String, Object> withoutInstance(Response response) {
		Map<String, Object> body = new java.util.HashMap<>(response.jsonPath().getMap("$"));
		body.remove("instance");
		return body;
	}
}
