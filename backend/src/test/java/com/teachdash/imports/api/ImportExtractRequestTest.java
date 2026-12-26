package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.imports.support.ImportExtractApiTest;
import com.teachdash.imports.support.ImportFixtures;
import com.teachdash.imports.support.PdfFixtures;
import com.teachdash.imports.support.PdfImportRows;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** content-import R6: the request, its check order and what it leaves unstored. */
class ImportExtractRequestTest extends ImportExtractApiTest {

	@Test
	@DisplayName("[content-import/R6-S1] A draft comes back and no content is stored")
	void aDraftComesBackAndNoContentIsStored() {
		// given teacher A with an en course, a lesson part, an import of a 400 by 200 page and a valid answer
		Scene a = scene("a@example.com");
		UUID lesson = createLesson(a.teacherId(), a.course(), "Unit 1", 1);
		createPart(a.teacherId(), lesson, "Part", 1);
		willAnswer(theory("# Present simple"));
		List<ImportRow> importsBefore = importRows();
		List<PageRow> pagesBefore = pageRows();
		List<String> keysBefore = storedKeys();
		byte[] pageBefore = storedBytes(keysBefore.get(0));

		// when
		Response response = a.client().post(a.path(), extractBody(a.course(), "0,0,0.5,0.5", "theory"));

		// then
		assertEquals("200", outcome(response), response.asString());
		assertEquals(Set.of("type", "payload", "answerSource", "title"), response.jsonPath().getMap("$").keySet());
		assertEquals("theory", response.jsonPath().getString("type"));
		assertEquals(Map.of("text", "# Present simple"), response.jsonPath().getMap("payload"));
		assertNull(response.jsonPath().get("answerSource"));
		assertNull(response.jsonPath().get("title"));
		assertEquals("no-store", response.header("Cache-Control"));
		assertNothingStored();
		assertEquals(0, countRows("items"));
		assertEquals(importsBefore, importRows());
		assertEquals(pagesBefore, pageRows());
		assertEquals(keysBefore, storedKeys());
		assertArrayEquals(pageBefore, storedBytes(keysBefore.get(0)));
	}

	@Test
	@DisplayName("[content-import/R6-S2] Only a signed-in active teacher with a CSRF token is served")
	void onlyASignedInActiveTeacherWithACsrfTokenIsServed() {
		// given teacher A's import, an admin, a student of A, no session and teacher D deactivated while logged in
		Scene a = scene("a@example.com");
		TestClient admin = loggedInAdmin();
		UUID student = createStudent("student@example.com", "student-pass-1");
		assignStudent(a.teacherId(), student);
		TestClient studentClient = loggedInAs("student@example.com");
		Scene d = scene("d@example.com");
		jdbc.sql("update users set active = false where id = :id").param("id", d.teacherId()).update();
		TestClient withoutCsrf = loggedInAs("a@example.com").withoutCsrfHeader();

		// when
		List<String> refused = new ArrayList<>();
		refused.add(outcome(newClient().post(a.path(), a.body())));
		refused.add(outcome(admin.post(a.path(), a.body())));
		refused.add(outcome(studentClient.post(a.path(), a.body())));
		refused.add(outcome(d.extract()));
		refused.add(outcome(withoutCsrf.post(a.path(), a.body())));
		int providerCallsForRefused = llm.requests().size();
		willAnswer(theory("text"));
		Response served = a.extract();

		// then
		assertEquals(List.of("401 UNAUTHENTICATED", "403 FORBIDDEN", "403 FORBIDDEN", "401 UNAUTHENTICATED",
				"403 CSRF_INVALID"), refused);
		assertEquals("200", outcome(served), served.asString());
		assertEquals(0, providerCallsForRefused);
		assertEquals(1, llm.requests().size());
	}

	@Test
	@DisplayName("[content-import/R6-S3] Another teacher's or unknown import, page or course is not found")
	void anotherTeachersOrUnknownImportPageOrCourseIsNotFound() {
		// given teacher A with an import, a course and a second import without its bytes, and teacher B
		Scene a = scene("a@example.com");
		ImportRow noBytes = createImport(a.teacherId(), ImportFixtures.png(300, 200), "image/png", 300, 200);
		try {
			Files.delete(importRoot().resolve(noBytes.storageKey()));
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
		Scene b = scene("b@example.com");

		// when
		Map<String, Response> responses = new LinkedHashMap<>();
		responses.put("B, A's import", b.client().post(a.path(), b.body()));
		responses.put("B's course", a.client().post(a.path(), extractBody(b.course(), FULL, "theory")));
		responses.put("random course", a.client().post(a.path(), extractBody(UUID.randomUUID(), FULL, "theory")));
		responses.put("random import", a.client().post(extractPath(UUID.randomUUID(), 1), a.body()));
		responses.put("not a uuid", a.client().post(extractPath("not-a-uuid", 1), a.body()));
		responses.put("page 2", a.client().post(extractPath(a.importId(), 2), a.body()));
		responses.put("page 0", a.client().post(extractPath(a.importId(), 0), a.body()));
		responses.put("page x", a.client().post(extractPath(a.importId(), "x"), a.body()));
		responses.put("no bytes", a.client().post(extractPath(noBytes.id(), 1), a.body()));

		// then every answer is 404 NOT_FOUND with no errors
		Map<String, String> expected = new LinkedHashMap<>();
		Map<String, String> actual = new LinkedHashMap<>();
		responses.forEach((label, response) -> {
			expected.put(label, "404 NOT_FOUND");
			actual.put(label, outcome(response));
		});
		assertEquals(expected, actual);
		// and teacher B's is the unknown id's apart from instance
		Map<String, Object> ofB = responses.get("B, A's import").jsonPath().getMap("$");
		Map<String, Object> ofUnknown = responses.get("random import").jsonPath().getMap("$");
		ofB.remove("instance");
		ofUnknown.remove("instance");
		assertEquals(ofUnknown, ofB);
		assertEquals(0, llm.requests().size());
	}

	@Test
	@DisplayName("[content-import/R6-S4] A body that is missing, mistyped or out of range is refused and names the field")
	void aBadBodyIsRefusedAndNamesTheField() {
		// given teacher A with an import and a course
		Scene a = scene("a@example.com");
		String course = "\"courseId\":\"" + a.course() + "\",";
		String rect = "\"rect\":{\"x\":0,\"y\":0,\"width\":1,\"height\":1},";
		String type = "\"type\":\"theory\"";
		String path = a.path();
		List<List<String>> cases = new ArrayList<>();
		// label, path, body, expected
		String invalid = "400 VALIDATION_FAILED ";
		cases.add(List.of("empty", path, "{}", invalid + "[courseId:REQUIRED, rect:REQUIRED, type:REQUIRED]"));
		cases.add(List.of("courseId blank", path, "{\"courseId\":\"\"," + rect + type + "}",
				invalid + "[courseId:REQUIRED]"));
		cases.add(List.of("courseId abc", path, "{\"courseId\":\"abc\"," + rect + type + "}",
				invalid + "[courseId:INVALID_FORMAT]"));
		cases.add(List.of("courseId 5", path, "{\"courseId\":5," + rect + type + "}",
				invalid + "[courseId:INVALID_TYPE]"));
		cases.add(List.of("type blank", path, "{" + course + rect + "\"type\":\"\"}", invalid + "[type:REQUIRED]"));
		cases.add(List.of("type 5", path, "{" + course + rect + "\"type\":5}", invalid + "[type:INVALID_TYPE]"));
		cases.add(List.of("only y and width", path, "{" + course + "\"rect\":{\"y\":0,\"width\":1}," + type + "}",
				invalid + "[rect.height:REQUIRED, rect.x:REQUIRED]"));
		cases.add(List.of("x string", path, extractBody(a.course(), "\"0.1\",0,0.5,1", "theory"),
				invalid + "[rect.x:INVALID_TYPE]"));
		cases.add(List.of("x -0.1", path, extractBody(a.course(), "-0.1,0,1,1", "theory"),
				invalid + "[rect.x:INVALID_FORMAT]"));
		cases.add(List.of("width 0", path, extractBody(a.course(), "0,0,0,1", "theory"),
				invalid + "[rect.width:INVALID_FORMAT]"));
		cases.add(List.of("height 1.1", path, extractBody(a.course(), "0,0,1,1.1", "theory"),
				invalid + "[rect.height:INVALID_FORMAT]"));
		cases.add(List.of("x and width over", path, extractBody(a.course(), "0.5,0,0.6,1", "theory"),
				invalid + "[rect.width:INVALID_FORMAT]"));
		cases.add(List.of("y and height over", path, extractBody(a.course(), "0,0.5,1,0.6", "theory"),
				invalid + "[rect.height:INVALID_FORMAT]"));
		cases.add(List.of("broken JSON", path, "{\"courseId\":", "400 MALFORMED_REQUEST"));
		cases.add(List.of("x -0.1, unknown import", extractPath(UUID.randomUUID(), 1),
				extractBody(a.course(), "-0.1,0,1,1", "theory"), invalid + "[rect.x:INVALID_FORMAT]"));
		cases.add(List.of("sum over, not a uuid", extractPath("not-a-uuid", 1),
				extractBody(a.course(), "0.5,0,0.6,1", "theory"), "404 NOT_FOUND"));
		// the body is checked before the state of the import
		UUID processing = processingImportOf(a.teacherId());
		cases.add(List.of("x -0.1, processing import", extractPath(processing, 1),
				extractBody(a.course(), "-0.1,0,1,1", "theory"), invalid + "[rect.x:INVALID_FORMAT]"));
		cases.add(List.of("sum over, processing import", extractPath(processing, 1),
				extractBody(a.course(), "0.5,0,0.6,1", "theory"), invalid + "[rect.width:INVALID_FORMAT]"));

		// when
		Map<String, String> expected = new LinkedHashMap<>();
		Map<String, String> actual = new LinkedHashMap<>();
		for (List<String> request : cases) {
			expected.put(request.get(0), request.get(3));
			actual.put(request.get(0), outcome(a.client().post(request.get(1), request.get(2))));
		}
		int providerCallsForRefused = llm.requests().size();
		willAnswer(theory("text"));
		Response last = a.client().post(path, extractBody(a.course(), "0.7,0,0.30000000000000004,1", "theory"));

		// then
		assertEquals(expected, actual);
		assertEquals("200", outcome(last), last.asString());
		assertEquals(0, providerCallsForRefused);
		assertEquals(1, llm.requests().size());
	}

	@Test
	@DisplayName("[content-import/R6-S5] A type without an extractor is refused before access")
	void aTypeWithoutAnExtractorIsRefusedBeforeAccess() {
		// given teacher A with an import and a course
		Scene a = scene("a@example.com");

		// when
		List<String> actual = new ArrayList<>();
		for (String type : List.of("video", "no-such-type", "THEORY")) {
			actual.add(outcome(a.client().post(a.path(), extractBody(a.course(), FULL, type))));
		}
		actual.add(outcome(a.client().post(extractPath(UUID.randomUUID(), 1),
				extractBody(UUID.randomUUID(), FULL, "video"))));
		actual.add(outcome(a.client().post(extractPath("not-a-uuid", 1), extractBody(a.course(), FULL, "video"))));
		// the type is checked before the state of the import
		String notReady = outcome(a.client()
				.post(extractPath(processingImportOf(a.teacherId()), 1), extractBody(a.course(), FULL, "video")));

		// then
		String unknown = "400 VALIDATION_FAILED [type:UNKNOWN_TYPE]";
		assertEquals(List.of(unknown, unknown, unknown, unknown, "404 NOT_FOUND"), actual);
		assertEquals(unknown, notReady);
		assertEquals(0, llm.requests().size());
	}

	@Test
	@DisplayName("[content-import/R6-S6] A rectangle under 32 pixels of the page is refused")
	void aRectangleUnder32PixelsOfThePageIsRefused() {
		// given teacher A with a course and an import of a 200 by 4000 pixel page
		Scene a = scene("a@example.com");
		UUID tall = importOf(a.teacherId(), ImportFixtures.png(200, 4000), 200, 4000);

		// when
		List<String> refused = new ArrayList<>();
		for (String rect : List.of("0,0,0.155,0.5", "0,0,0.5,0.0077", "0,0,0.155,0.0077")) {
			refused.add(outcome(a.extract(tall, rect)));
		}
		refused.add(outcome(a.extract(UUID.randomUUID(), "0,0,0.155,0.5")));
		int providerCallsForRefused = llm.requests().size();
		willAnswer(theory("text"));
		Response last = a.extract(tall, "0,0,0.16,0.008");

		// then
		assertEquals(List.of(
				"400 VALIDATION_FAILED [rect.width:INVALID_FORMAT]",
				"400 VALIDATION_FAILED [rect.height:INVALID_FORMAT]",
				"400 VALIDATION_FAILED [rect.height:INVALID_FORMAT, rect.width:INVALID_FORMAT]",
				"404 NOT_FOUND"), refused);
		assertEquals("200", outcome(last), last.asString());
		assertEquals(0, providerCallsForRefused);
		assertEquals(1, llm.requests().size());
	}

	private UUID processingImportOf(UUID teacherId) {
		return new PdfImportRows(jdbc, clock, importRoot()).processing(teacherId, PdfFixtures.onePage()).id();
	}
}
