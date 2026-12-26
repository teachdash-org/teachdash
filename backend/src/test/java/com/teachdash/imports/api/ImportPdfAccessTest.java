package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import com.teachdash.imports.support.ImportExtractApiTest;
import com.teachdash.imports.support.ImportFixtures;
import com.teachdash.imports.support.PdfFixtures;
import com.teachdash.imports.support.PdfImportRows;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** content-import R5-S18: who reaches a PDF import in each of its states. */
class ImportPdfAccessTest extends ImportExtractApiTest {

	private static final String NOT_READY = "409 IMPORT_NOT_READY";

	private static final Set<String> DETAIL = Set.of("id", "status", "pageCount", "pages", "createdAt", "expiresAt",
			"fileName");

	@Test
	@DisplayName("[content-import/R5-S18] Only the owner reaches a PDF import in any state")
	void onlyTheOwnerReachesAPdfImportInAnyState() {
		// given a ready, a processing and a failed PDF import of teacher A, with a course, and the other callers
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		TestClient a = loggedInAs("a@example.com");
		TestClient b = loggedInAs("b@example.com");
		UUID courseA = createCourse(teacherA, "English B1", "en", null);
		UUID courseB = createCourse(teacherB, "English A2", "en", null);
		TestClient admin = loggedInAdmin();
		UUID student = createStudent("s@example.com", "student-pass-1");
		assignStudent(teacherA, student);
		TestClient studentClient = loggedInAs("s@example.com");
		TestClient anonymous = newClient();
		PdfImportRows pdfRows = new PdfImportRows(jdbc, clock, importRoot());
		byte[] page = ImportFixtures.jpeg(20, 10);
		UUID ready = pdfRows.ready(teacherA, page).id();
		UUID processing = pdfRows.processing(teacherA, PdfFixtures.onePage()).id();
		UUID failed = pdfRows.failed(teacherA, "PDF_UNREADABLE").id();
		List<UUID> ids = List.of(ready, processing, failed);
		List<PdfImportRows.Row> rowsBefore = pdfRows.readAll();
		List<PageRow> pagesBefore = pageRows();
		List<String> keysBefore = storedKeys();

		// when teacher A reads each import and its image, and posts crops and extractions of the two that are not ready
		Map<UUID, Response> details = new LinkedHashMap<>();
		Map<UUID, Response> images = new LinkedHashMap<>();
		for (UUID id : ids) {
			details.put(id, a.get(IMPORTS + "/" + id));
			images.put(id, a.get(imagePath(id)));
		}
		Map<String, String> notReady = new LinkedHashMap<>();
		notReady.put("crop processing", told(a.post(cropPath(processing, 1), rect("0", "0", "1", "1"))));
		notReady.put("extract processing", told(a.post(extractPath(processing, 1), body(courseA))));
		notReady.put("crop failed", told(a.post(cropPath(failed, 1), rect("0", "0", "1", "1"))));
		notReady.put("extract failed", told(a.post(extractPath(failed, 1), body(courseA))));
		notReady.put("crop failed page 9", told(a.post(cropPath(failed, 9), rect("0", "0", "1", "1"))));
		notReady.put("extract failed page 9, unknown course",
				told(a.post(extractPath(failed, 9), body(UUID.randomUUID()))));
		// and teacher B reads each, posts to the two that are not ready and deletes each
		Map<String, Response> ofB = new LinkedHashMap<>();
		for (UUID id : ids) {
			ofB.put("read " + id, b.get(IMPORTS + "/" + id));
			ofB.put("image " + id, b.get(imagePath(id)));
		}
		for (UUID id : List.of(processing, failed)) {
			ofB.put("crop " + id, b.post(cropPath(id, 1), rect("0", "0", "1", "1")));
			ofB.put("extract " + id, b.post(extractPath(id, 1), body(courseB)));
		}
		for (UUID id : ids) {
			ofB.put("delete " + id, b.delete(IMPORTS + "/" + id));
		}
		// and the admin, the student and the client with no session read and delete each
		List<String> ofOthers = new ArrayList<>();
		List<String> expectedOfOthers = new ArrayList<>();
		Map<TestClient, String> others = new LinkedHashMap<>();
		others.put(admin, "403 FORBIDDEN");
		others.put(studentClient, "403 FORBIDDEN");
		others.put(anonymous, "401 UNAUTHENTICATED");
		others.forEach((client, refusal) -> {
			for (UUID id : ids) {
				ofOthers.add(told(client.get(IMPORTS + "/" + id)));
				ofOthers.add(told(client.get(imagePath(id))));
				ofOthers.add(told(client.delete(IMPORTS + "/" + id)));
				expectedOfOthers.addAll(List.of(refusal, refusal, refusal));
			}
		});

		// then teacher A reads each state as it is, and nobody else reaches or changes anything
		List<Executable> claims = new ArrayList<>();
		claims.add(() -> assertDetail(details.get(ready), "ready", 1,
				List.of(Map.of("n", 1, "width", 20, "height", 10)), Map.of()));
		claims.add(() -> assertEquals("200", told(images.get(ready))));
		claims.add(() -> assertEquals("image/jpeg", images.get(ready).contentType()));
		claims.add(() -> assertArrayEquals(page, images.get(ready).asByteArray()));
		claims.add(() -> assertDetail(details.get(processing), "processing", null, List.of(),
				Map.of("pagesRendered", 0)));
		claims.add(() -> assertDetail(details.get(failed), "failed", null, List.of(),
				Map.of("failureCode", "PDF_UNREADABLE")));
		claims.add(() -> assertEquals("404 NOT_FOUND", told(images.get(processing))));
		claims.add(() -> assertEquals("404 NOT_FOUND", told(images.get(failed))));
		notReady.forEach((label, answer) -> claims.add(() -> assertEquals(NOT_READY, answer, label)));
		ofB.forEach((label, response) -> claims.add(() -> assertHidden(label, response, ids)));
		claims.add(() -> assertEquals(expectedOfOthers, ofOthers));
		claims.add(() -> assertEquals(rowsBefore, pdfRows.readAll()));
		claims.add(() -> assertEquals(pagesBefore, pageRows()));
		claims.add(() -> assertEquals(keysBefore, storedKeys()));
		claims.add(this::assertNothingStored);
		claims.add(() -> assertEquals(List.of(), llm.requests()));
		assertAll(claims);
	}

	private static String imagePath(UUID id) {
		return IMPORTS + "/" + id + "/pages/1/image";
	}

	private static String body(UUID course) {
		return extractBody(course, FULL, "theory");
	}

	/** As {@code outcome}, for any success too: its status alone. */
	private static String told(Response response) {
		return response.statusCode() < 300 ? String.valueOf(response.statusCode()) : outcome(response);
	}

	private static void assertDetail(Response response, String status, Integer pageCount, List<?> pages,
			Map<String, Object> extra) {
		assertEquals(200, response.statusCode(), response.asString());
		Map<String, Object> body = response.jsonPath().getMap("$");
		Set<String> keys = new java.util.HashSet<>(DETAIL);
		keys.addAll(extra.keySet());
		assertEquals(keys, body.keySet());
		assertEquals(status, body.get("status"));
		assertEquals(pageCount, body.get("pageCount"));
		assertEquals(pages, body.get("pages"));
		extra.forEach((key, value) -> assertEquals(value, body.get(key), key));
	}

	/** A 404 whose body, apart from the request path, holds nothing of an import. */
	private static void assertHidden(String label, Response response, List<UUID> ids) {
		assertEquals("404 NOT_FOUND", told(response), label);
		Map<String, Object> body = new HashMap<>(response.jsonPath().getMap("$"));
		body.remove("instance");
		for (String property : List.of("id", "contentType", "sizeBytes", "pageCount", "pages", "failureCode",
				"createdAt", "fileName")) {
			assertFalse(body.containsKey(property), label + ": " + property);
		}
		ids.forEach(id -> assertFalse(body.toString().contains(id.toString()), label));
	}
}
