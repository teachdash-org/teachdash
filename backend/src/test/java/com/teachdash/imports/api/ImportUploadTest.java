package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.imports.support.ImportApiTest;
import com.teachdash.imports.support.ImportFixtures;
import com.teachdash.imports.support.PdfFixtures;
import com.teachdash.imports.support.RecordingImageReaders;
import com.teachdash.support.ImageFixtures;
import com.teachdash.support.MediaFixtures;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** content-import R1-S1 to R1-S10: the upload, its type, pixel and name rules, and who may upload. */
class ImportUploadTest extends ImportApiTest {

	private static final String NAME_WITH_TEXT = "Страница учебника, стр. 42.png";

	private static void assertUnsupportedType(Response response) {
		assertEquals(415, response.statusCode());
		assertEquals("UNSUPPORTED_FILE_TYPE", response.jsonPath().getString("code"));
		assertFalse(response.jsonPath().getMap("$").containsKey("errors"));
	}

	private static Map<String, Object> bodyWithoutInstance(Response response) {
		Map<String, Object> body = new LinkedHashMap<>(response.jsonPath().getMap("$"));
		body.remove("instance");
		return body;
	}

	private long usedBytesFromLimits(TestClient teacher) {
		return teacher.get(IMPORTS + "/limits").jsonPath().getLong("usedBytes");
	}

	@Test
	@DisplayName("[content-import/R1-S1] A teacher uploads a JPEG and gets its id")
	void teacherUploadsJpeg() {
		// given a logged-in teacher A and a valid JPEG of 800 bytes that is 20 pixels wide and 10 high
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");
		byte[] jpeg = ImportFixtures.jpeg(20, 10, 800);

		// when teacher A uploads it as the part file
		Response response = upload(teacher, "page.jpg", "image/jpeg", jpeg);

		// then the response is 201 with exactly the documented properties
		assertEquals(201, response.statusCode());
		Map<String, Object> body = response.jsonPath().getMap("$");
		assertEquals(Set.of("id", "contentType", "sizeBytes", "status", "pageCount", "createdAt", "expiresAt",
				"fileName"), body.keySet());
		assertEquals("page.jpg", body.get("fileName"));
		assertEquals("image/jpeg", body.get("contentType"));
		assertEquals(800, response.jsonPath().getLong("sizeBytes"));
		assertEquals("ready", body.get("status"));
		assertEquals(1, response.jsonPath().getInt("pageCount"));
		assertNotNull(body.get("createdAt"));
		assertNotNull(body.get("expiresAt"));
		// and there is one import_files row and one import_pages row holding the bytes
		List<ImportRow> rows = importRows();
		assertEquals(1, rows.size());
		ImportRow row = rows.get(0);
		assertEquals(UUID.fromString(response.jsonPath().getString("id")), row.id());
		assertEquals(teacherA, row.teacherId());
		assertEquals("image/jpeg", row.contentType());
		assertEquals(800, row.sizeBytes());
		assertEquals(sha256Hex(jpeg), row.sha256());
		assertEquals("ready", row.status());
		assertEquals(List.of(row.storageKey()), storedKeys());
		assertArrayEquals(jpeg, storedBytes(row.storageKey()));
		assertEquals(List.of(new PageRow(row.id(), 1, 20, 10, row.storageKey(), 800)), pageRows());
	}

	@Test
	@DisplayName("[content-import/R1-S2] A PNG is accepted and the stored bytes are not changed")
	void pngIsStoredAsReceived() {
		// given a logged-in teacher A and a valid PNG of 600 bytes whose bytes carry an orientation marker in a chunk
		TestClient teacher = loggedInTeacher("a@example.com");
		byte[] png = ImportFixtures.pngWithOrientation(30, 20, 600);

		// when teacher A uploads it
		Response response = upload(teacher, "page.png", "image/png", png);

		// then the response is 201 with the PNG type and size, and the stored bytes are the uploaded ones
		assertEquals(201, response.statusCode());
		assertEquals("image/png", response.jsonPath().getString("contentType"));
		assertEquals(600, response.jsonPath().getLong("sizeBytes"));
		List<ImportRow> rows = importRows();
		assertEquals(1, rows.size());
		assertArrayEquals(png, storedBytes(rows.get(0).storageKey()));
		// and the page size is that of the stored pixels
		assertEquals(30, pageRows().get(0).width());
		assertEquals(20, pageRows().get(0).height());
	}

	@Test
	@DisplayName("[content-import/R1-S3] The type comes from the bytes, not from the name or the header")
	void typeComesFromBytes() {
		// given a logged-in teacher A, a valid PNG, and an HTML page
		TestClient teacher = loggedInTeacher("a@example.com");
		byte[] png = ImportFixtures.png(10, 10);

		// when teacher A uploads the PNG as scan.pdf of type application/pdf, and the HTML as page.png of type image/png
		Response asPdf = upload(teacher, "scan.pdf", "application/pdf", png);
		Response asPng = upload(teacher, "page.png", "image/png", ImportFixtures.html(200));

		// then the first is 201 as image/png, the second is 415 with no errors property, and only the PNG is stored
		assertEquals(201, asPdf.statusCode());
		assertEquals("image/png", asPdf.jsonPath().getString("contentType"));
		assertUnsupportedType(asPng);
		assertEquals(1, importRows().size());
		assertEquals(1, storedKeys().size());
		assertEquals(List.of(), tempFiles());
	}

	@Test
	@DisplayName("[content-import/R1-S4] WebP, GIF and other types are refused and nothing is stored")
	void otherTypesAreRefused() {
		// given a logged-in teacher A and non-empty files of other types, each declared as image/png
		TestClient teacher = loggedInTeacher("a@example.com");
		Map<String, byte[]> files = new LinkedHashMap<>();
		files.put("webp", MediaFixtures.webp());
		files.put("gif", MediaFixtures.gif());
		files.put("mp3", MediaFixtures.mp3WithId3());
		files.put("m4a", MediaFixtures.m4a());
		files.put("pdf marker after the first 1024 bytes", PdfFixtures.markerAt(1020));
		files.put("svg", MediaFixtures.svg());
		files.put("text named jpeg", ImportFixtures.html(100));
		files.put("three bytes of a PNG signature", new byte[] { (byte) 0x89, 'P', 'N' });
		files.put("ff ff", MediaFixtures.ffff());

		// when teacher A uploads each of them
		Map<String, Response> responses = new LinkedHashMap<>();
		files.forEach((name, bytes) -> responses.put(name,
				upload(teacher, "text named jpeg".equals(name) ? "photo.jpg" : "file.png", "image/png", bytes)));

		// then each response is 415 with no errors property, and nothing is stored
		responses.forEach((name, response) -> assertUnsupportedType(response));
		assertEquals(0, countRows("import_files"));
		assertEquals(0, countRows("import_pages"));
		assertEquals(List.of(), storedKeys());
		assertEquals(List.of(), tempFiles());
		assertEquals(0, usedBytesFromLimits(teacher));
	}

	@Test
	@DisplayName("[content-import/R1-S5] A missing or empty file part is a validation error")
	void missingOrEmptyFileIsValidationError() {
		// given a logged-in teacher A
		TestClient teacher = loggedInTeacher("a@example.com");

		// when teacher A sends an upload with no file part, and one with an empty file part
		Response missing = teacher.postMultipartWithoutFile(IMPORTS);
		Response empty = upload(teacher, "empty.png", "image/png", new byte[0]);

		// then both are 400 VALIDATION_FAILED with errors exactly file REQUIRED, and nothing is stored
		for (Response response : List.of(missing, empty)) {
			assertEquals(400, response.statusCode());
			assertEquals("VALIDATION_FAILED", response.jsonPath().getString("code"));
			assertEquals(List.of(Map.of("field", "file", "code", "REQUIRED")), response.jsonPath().getList("errors"));
		}
		assertEquals(0, countRows("import_files"));
		assertEquals(List.of(), storedKeys());
		assertEquals(List.of(), tempFiles());
	}

	@Test
	@DisplayName("[content-import/R1-S6] The key holds no upload name or teacher id, and the name is only in fileName and file_name")
	void nameAndTeacherAreNotInKeyRowsOrResponse() {
		// given a logged-in teacher A and a valid PNG
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A uploads it with a name that has text
		Response response = teacher.postMultipartUtf8(IMPORTS, "file", NAME_WITH_TEXT, "image/png",
				ImportFixtures.png(10, 10));

		// then the response is 201 with the name, and the column file_name holds it
		assertEquals(201, response.statusCode());
		assertEquals(NAME_WITH_TEXT, response.jsonPath().getString("fileName"));
		assertEquals(NAME_WITH_TEXT, jdbc.sql("select file_name from import_files")
				.query(String.class)
				.single());
		// and the key is of the form ab/cd/uuid, its directories are the first four characters of the uuid
		ImportRow row = importRows().get(0);
		assertTrue(row.storageKey().matches("^[0-9a-f]{2}/[0-9a-f]{2}/[0-9a-f-]{36}$"), row.storageKey());
		String[] parts = row.storageKey().split("/");
		String hex = parts[2].replace("-", "");
		assertEquals(hex.substring(0, 2), parts[0]);
		assertEquals(hex.substring(2, 4), parts[1]);
		// and the key holds neither the id of teacher A nor the returned id
		assertFalse(row.storageKey().contains(teacherA.toString()));
		assertFalse(row.storageKey().contains(response.jsonPath().getString("id")));
		// and no other text column of the rows holds the upload name
		List<String> texts = new ArrayList<>(List.of(row.contentType(), row.sha256(), row.storageKey(), row.status()));
		texts.add(pageRows().get(0).storageKey());
		// every other column of both rows, whatever its type
		texts.add(jdbc.sql("select (to_jsonb(f) - 'file_name')::text from import_files f")
				.query(String.class)
				.single());
		texts.add(jdbc.sql("select to_jsonb(p)::text from import_pages p").query(String.class).single());
		for (String text : texts) {
			assertFalse(text.contains("Страница"));
			assertFalse(text.contains("42.png"));
		}
	}

	@Test
	@DisplayName("[content-import/R1-S7] Only a teacher with the CSRF header can upload")
	void onlyTeacherWithCsrfCanUpload() {
		// given a valid PNG, a logged-in admin, a logged-in student, a logged-in teacher A, and a client with no session
		byte[] png = ImportFixtures.png(10, 10);
		TestClient admin = loggedInAdmin();
		createStudent("s@example.com", "student-pass-1");
		TestClient student = loggedInAs("s@example.com");
		TestClient teacherWithoutCsrf = loggedInTeacher("a@example.com").withoutCsrfHeader();
		TestClient anonymous = newClient();

		// when each uploads it, the teacher without the CSRF header
		Response noSession = upload(anonymous, "a.png", "image/png", png);
		Response asAdmin = upload(admin, "a.png", "image/png", png);
		Response asStudent = upload(student, "a.png", "image/png", png);
		Response noCsrf = upload(teacherWithoutCsrf, "a.png", "image/png", png);

		// then the responses are 401, 403, 403 and 403, and nothing is stored
		assertEquals(401, noSession.statusCode());
		assertEquals("UNAUTHENTICATED", noSession.jsonPath().getString("code"));
		assertEquals(403, asAdmin.statusCode());
		assertEquals("FORBIDDEN", asAdmin.jsonPath().getString("code"));
		assertEquals(403, asStudent.statusCode());
		assertEquals("FORBIDDEN", asStudent.jsonPath().getString("code"));
		assertEquals(403, noCsrf.statusCode());
		assertEquals("CSRF_INVALID", noCsrf.jsonPath().getString("code"));
		assertEquals(0, countRows("import_files"));
		assertEquals(List.of(), storedKeys());
		// and the same teacher with the CSRF header can upload, so the refusals above come from the rules
		createTeacher("b@example.com", "teacher-pass-1");
		assertEquals(201, upload(loggedInAs("b@example.com"), "a.png", "image/png", png).statusCode());
	}

	@Test
	@DisplayName("[content-import/R1-S8] A deactivated teacher can neither upload nor read imports")
	void deactivatedTeacherIsRejected() {
		// given teacher A with a stored import, logged in and then deactivated, and a valid PNG
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");
		ImportRow stored = createImport(teacherA, ImportFixtures.png(10, 10), "image/png", 10, 10);
		jdbc.sql("update users set active = false where id = :id").param("id", teacherA).update();
		List<String> keysBefore = storedKeys();

		// when teacher A uploads the PNG, lists the imports, requests the import, its page image and the limits
		List<Response> responses = List.of(
				upload(teacher, "a.png", "image/png", ImportFixtures.png(10, 10)),
				teacher.get(IMPORTS),
				teacher.get(IMPORTS + "/" + stored.id()),
				teacher.get(IMPORTS + "/" + stored.id() + "/pages/1/image"),
				teacher.get(IMPORTS + "/limits"));

		// then all five are 401 UNAUTHENTICATED, and nothing new is stored
		for (Response response : responses) {
			assertEquals(401, response.statusCode());
			assertEquals("UNAUTHENTICATED", response.jsonPath().getString("code"));
		}
		assertEquals(1, countRows("import_files"));
		assertEquals(keysBefore, storedKeys());
		// and an active teacher can upload, so the refusals above come from the deactivation
		createTeacher("b@example.com", "teacher-pass-1");
		assertEquals(201,
				upload(loggedInAs("b@example.com"), "a.png", "image/png", ImportFixtures.png(10, 10)).statusCode());
	}

	@Test
	@DisplayName("[content-import/R1-S9] The pixel count is capped from the header, and a larger image is refused")
	void pixelCountIsCapped() {
		// given the test profile cap of 10000 pixels, a logged-in teacher A, and four images
		TestClient teacher = loggedInTeacher("a@example.com");
		byte[] exactlyOnTheCapPng = ImportFixtures.png(100, 100);
		byte[] oneOverJpeg = ImportFixtures.jpeg(101, 100);
		byte[] hugeHeader = ImportFixtures.hugePng();
		byte[] exactlyOnTheCapJpeg = ImportFixtures.jpeg(200, 50);

		// when teacher A uploads each of them, with the image readers counting their calls
		Response onCapPng;
		Response overJpeg;
		Response huge;
		Response onCapJpeg;
		Response unknownType;
		int sizeCalls;
		int decodeCalls;
		try (RecordingImageReaders readers = RecordingImageReaders.install()) {
			onCapPng = upload(teacher, "a.png", "image/png", exactlyOnTheCapPng);
			overJpeg = upload(teacher, "b.jpg", "image/jpeg", oneOverJpeg);
			huge = upload(teacher, "c.png", "image/png", hugeHeader);
			onCapJpeg = upload(teacher, "d.jpg", "image/jpeg", exactlyOnTheCapJpeg);
			unknownType = upload(teacher, "e.png", "image/png", ImportFixtures.html(100));
			sizeCalls = readers.sizeCalls();
			decodeCalls = readers.decodeCalls();
		}

		// then exactly the cap is accepted
		assertEquals(201, onCapPng.statusCode());
		assertEquals(201, onCapJpeg.statusCode());
		// and the others are 415 with no errors property and the body of an unknown type, never 500
		assertUnsupportedType(overJpeg);
		assertUnsupportedType(huge);
		assertEquals(bodyWithoutInstance(unknownType), bodyWithoutInstance(overJpeg));
		assertEquals(bodyWithoutInstance(unknownType), bodyWithoutInstance(huge));
		// and nothing is stored for them
		assertEquals(2, importRows().size());
		assertEquals(2, storedKeys().size());
		assertEquals(List.of(), tempFiles());
		// and the cap is read from the header: the readers were asked for sizes and never decoded an image
		assertTrue(sizeCalls > 0);
		assertEquals(0, decodeCalls);
	}

	@Test
	@DisplayName("[content-import/R1-S10] An image with an unreadable header, or one the image reader cannot read, is refused like any unknown type")
	void unreadableImagesAreRefused() {
		// given a logged-in teacher A and files declared as image/jpeg that cannot be read, plus a valid JPEG and PNG
		TestClient teacher = loggedInTeacher("a@example.com");
		Map<String, byte[]> broken = new LinkedHashMap<>();
		broken.put("three bytes", new byte[] { (byte) 0xFF, (byte) 0xD8, (byte) 0xFF });
		broken.put("no SOF", ImageFixtures.jpeg(ImageFixtures.segment(ImageFixtures.APP0, 14), ImageFixtures.eoi()));
		broken.put("SOF width 0", ImageFixtures.jpegWithSof(ImageFixtures.SOF0, 0, 10));
		broken.put("PNG without a complete IHDR", ImportFixtures.pngWithoutCompleteHeader());
		broken.put("PNG height 0", ImageFixtures.png(10, 0));
		broken.put("PNG the reader throws on", ImportFixtures.pngTheReaderThrowsOn());

		// when teacher A uploads each of them, then the valid ones
		Map<String, Response> responses = new LinkedHashMap<>();
		broken.forEach((name, bytes) -> responses.put(name, upload(teacher, "a.jpg", "image/jpeg", bytes)));
		Response validJpeg = upload(teacher, "b.jpg", "image/jpeg", ImportFixtures.jpeg(20, 10));
		Response validPng = upload(teacher, "c.png", "image/png", ImportFixtures.png(20, 10));

		// then the first six are 415 with no errors property, none is 500, and nothing is stored for them
		responses.forEach((name, response) -> assertUnsupportedType(response));
		assertEquals(2, importRows().size());
		assertEquals(2, storedKeys().size());
		assertEquals(List.of(), tempFiles());
		// and the two valid files are 201
		assertEquals(201, validJpeg.statusCode());
		assertEquals(201, validPng.statusCode());
	}
}
