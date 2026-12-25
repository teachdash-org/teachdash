package com.teachdash.media.api;

import static org.hamcrest.Matchers.hasKey;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;

import com.teachdash.media.support.AnswerFiles;
import com.teachdash.media.support.AnswerFiles.Row;
import com.teachdash.media.support.MediaApiTest;
import com.teachdash.media.support.PhotoFixtures;
import com.teachdash.media.support.RecordingFileStorage;
import com.teachdash.media.support.RecordingFixtures;
import com.teachdash.media.support.RecordingStorageConfig;
import com.teachdash.support.MediaFixtures;
import com.teachdash.support.Parallel;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** media-files R4: a student uploads an answer file (R4-S1 to R4-S8, R4-S10, R4-S16, R4-S17). */
@Import(RecordingStorageConfig.class)
class AnswerFileUploadTest extends MediaApiTest {

	private static final String PASSWORD = "student-pass-1";

	private static final String STUDENT_UPLOAD = AnswerFiles.UPLOAD;

	private static final String TEACHER_UPLOAD = "/api/teacher/media";

	@Autowired
	private RecordingFileStorage storage;

	private UUID teacher(String email) {
		return createTeacher(email, "teacher-pass-1");
	}

	private UUID studentOf(UUID teacher, String name, String email) {
		UUID student = createUser("STUDENT", name, email, PASSWORD, true);
		assignStudent(teacher, student);
		return student;
	}

	private static Response upload(TestClient client, String fileName, String partType, byte[] content) {
		return client.postMultipart(STUDENT_UPLOAD, "file", fileName, partType, content);
	}

	private void assertNothingStored() {
		assertEquals(0, countRows("media_files"));
		assertEquals(List.of(), answerFiles().storedKeys());
		assertEquals(List.of(), answerFiles().tempFiles());
	}

	private static void assertError(Response response, int status, String code) {
		response.then().statusCode(status).body("code", org.hamcrest.Matchers.equalTo(code)).body("$",
				not(hasKey("errors")));
	}

	@Test
	@DisplayName("[media-files/R4-S1] A student uploads a WebM and an MP4 recording and gets their ids")
	void aStudentUploadsAWebmAndAnMp4Recording() {
		// given a logged-in student Anna of teacher A, a valid WebM of 800 bytes and small valid MP4 files with the major brands M4A, isom, mp42 and dash
		UUID teacherA = teacher("a@example.com");
		UUID anna = studentOf(teacherA, "Anna", "anna@example.com");
		TestClient client = loggedInAs("anna@example.com");
		List<String> brands = List.of("M4A ", "isom", "mp42", "dash");
		List<byte[]> uploaded = new ArrayList<>();
		uploaded.add(RecordingFixtures.webm(800));
		for (String brand : brands) {
			uploaded.add(RecordingFixtures.mp4(brand, 200));
		}

		// when Anna uploads each of them as the part file
		List<Response> responses = new ArrayList<>();
		for (int i = 0; i < uploaded.size(); i++) {
			responses.add(upload(client, i == 0 ? "recording.webm" : "recording.m4a",
					i == 0 ? "audio/webm" : "audio/mp4", uploaded.get(i)));
		}

		// then every response is 201 with exactly the properties id, kind "audio", contentType and sizeBytes
		for (int i = 0; i < responses.size(); i++) {
			Response response = responses.get(i);
			response.then().statusCode(201);
			assertEquals(Set.of("id", "kind", "contentType", "sizeBytes"), response.jsonPath().getMap("$").keySet());
			assertEquals("audio", response.jsonPath().getString("kind"));
			// and the content type is "audio/webm" for the WebM and "audio/mp4" for the MP4 files
			assertEquals(i == 0 ? "audio/webm" : "audio/mp4", response.jsonPath().getString("contentType"));
			// and there is one media_files row per upload with the student, the teacher, the kind, the content type, the size, the sha256 and a storage key holding exactly the uploaded bytes
			Row row = answerFiles().find(UUID.fromString(response.jsonPath().getString("id"))).orElseThrow();
			assertEquals(anna, row.studentId());
			assertEquals(teacherA, row.teacherId());
			assertEquals("audio", row.kind());
			assertEquals(response.jsonPath().getString("contentType"), row.contentType());
			assertEquals(uploaded.get(i).length, row.sizeBytes());
			assertEquals(uploaded.get(i).length, response.jsonPath().getLong("sizeBytes"));
			assertEquals(sha256Hex(uploaded.get(i)), row.sha256());
			assertArrayEquals(uploaded.get(i), storedBytes(row.storageKey()));
		}
		assertEquals(5, countRows("media_files"));
		// and no item_media or answer_media row
		assertEquals(0, countRows("item_media"));
		assertEquals(0, countRows("answer_media"));
	}

	@Test
	@DisplayName("[media-files/R4-S10] The WebM header is parsed element by element, not at a fixed offset")
	void theWebmHeaderIsParsedElementByElement() {
		// given a logged-in student Anna of teacher A and four WebM files: with extra elements before the DocType, with the elements in another order, with the DocType after the first 64 bytes, and with a header length that claims more bytes than the file holds
		UUID teacherA = teacher("a@example.com");
		studentOf(teacherA, "Anna", "anna@example.com");
		TestClient client = loggedInAs("anna@example.com");

		// when Anna uploads each of them
		Response longElements = upload(client, "a.webm", "audio/webm",
				RecordingFixtures.webmWithLongElementsBeforeDocType());
		Response reordered = upload(client, "b.webm", "audio/webm", RecordingFixtures.webmWithReorderedElements());
		Response late = upload(client, "c.webm", "audio/webm", RecordingFixtures.webmWithDocTypeAfter64Bytes());
		Response claims = upload(client, "d.webm", "audio/webm",
				RecordingFixtures.webmWhoseHeaderClaimsMoreThanTheFile());

		// then the first two are 201 with contentType "audio/webm"
		longElements.then().statusCode(201);
		reordered.then().statusCode(201);
		assertEquals("audio/webm", longElements.jsonPath().getString("contentType"));
		assertEquals("audio/webm", reordered.jsonPath().getString("contentType"));
		// and the third and the fourth are 415 UNSUPPORTED_FILE_TYPE and nothing is stored for them
		assertError(late, 415, "UNSUPPORTED_FILE_TYPE");
		assertError(claims, 415, "UNSUPPORTED_FILE_TYPE");
		assertEquals(2, countRows("media_files"));
		assertEquals(2, answerFiles().storedKeys().size());
		assertEquals(List.of(), answerFiles().tempFiles());
	}

	@Test
	@DisplayName("[media-files/R4-S2] Other types are refused, and the teacher upload rules stay as they are")
	void otherTypesAreRefusedAndTheTeacherUploadRulesStay() {
		// given a logged-in student Anna of teacher A, a logged-in teacher A, and the files of the scenario
		UUID teacherA = teacher("a@example.com");
		studentOf(teacherA, "Anna", "anna@example.com");
		TestClient anna = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");
		Map<String, byte[]> refused = new LinkedHashMap<>();
		refused.put("gif", MediaFixtures.gif());
		refused.put("svg", MediaFixtures.svg());
		refused.put("mp3", MediaFixtures.mp3WithId3());
		refused.put("wav", MediaFixtures.wave());
		refused.put("ogg", RecordingFixtures.ogg());
		refused.put("html declared as audio/webm", MediaFixtures.html());
		refused.put("matroska", RecordingFixtures.matroska(300));
		refused.put("webm cut inside the header", RecordingFixtures.webmCutInsideTheHeader());
		refused.put("truncated ftyp", MediaFixtures.truncatedFtyp());
		refused.put("text named voice.webm", RecordingFixtures.text());
		refused.put("qt", RecordingFixtures.mp4("qt  ", 200));
		refused.put("heic", RecordingFixtures.mp4("heic", 200));
		refused.put("avif", RecordingFixtures.mp4("avif", 200));
		refused.put("mif1", RecordingFixtures.mp4("mif1", 200));

		// when Anna uploads the first fourteen of them to POST /api/student/media
		Map<String, Response> studentResponses = new LinkedHashMap<>();
		refused.forEach((name, bytes) -> studentResponses.put(name,
				upload(anna, name.startsWith("text") ? "voice.webm" : "file.bin", "audio/webm", bytes)));
		// and teacher A uploads the valid WebM and the mp42 MP4 to POST /api/teacher/media
		Response teacherWebm = teacher.postMultipart(TEACHER_UPLOAD, "file", "a.webm", "audio/webm",
				RecordingFixtures.webm(300));
		Response teacherMp4 = teacher.postMultipart(TEACHER_UPLOAD, "file", "a.mp4", "audio/mp4",
				RecordingFixtures.mp4("mp42", 300));

		// then each of Anna's responses is 415 UNSUPPORTED_FILE_TYPE with no errors property and nothing is stored
		assertEquals(14, studentResponses.size());
		studentResponses.forEach((name, response) -> {
			assertEquals(415, response.statusCode(), name);
			assertEquals("UNSUPPORTED_FILE_TYPE", response.jsonPath().getString("code"), name);
			assertTrue(!response.jsonPath().getMap("$").containsKey("errors"), name);
		});
		assertNothingStored();
		// and each of teacher A's responses is 415 too
		assertError(teacherWebm, 415, "UNSUPPORTED_FILE_TYPE");
		assertError(teacherMp4, 415, "UNSUPPORTED_FILE_TYPE");
	}

	@Test
	@DisplayName("[media-files/R4-S16] A student uploads a JPEG, a PNG and a WebP photo and gets their ids, the bytes are kept as uploaded")
	void aStudentUploadsAJpegAPngAndAWebpPhoto() {
		// given a logged-in student Anna of teacher A, a JPEG of 900 bytes with an EXIF block (a GPS tag) in its first bytes, a PNG of 700 bytes and a WebP of 600 bytes, and the test limits
		UUID teacherA = teacher("a@example.com");
		UUID anna = studentOf(teacherA, "Anna", "anna@example.com");
		TestClient client = loggedInAs("anna@example.com");
		List<byte[]> photos = List.of(PhotoFixtures.jpegWithExif(900), PhotoFixtures.png(700), PhotoFixtures.webp(600));
		List<String> types = List.of("image/jpeg", "image/png", "image/webp");
		List<String> names = List.of("photo.jpg", "photo.png", "photo.webp");

		// when Anna uploads each of them as the part file to POST /api/student/media
		List<Response> responses = new ArrayList<>();
		for (int i = 0; i < photos.size(); i++) {
			responses.add(AnswerFiles.uploadImage(client, photos.get(i), names.get(i), types.get(i)));
		}

		// then every response is 201 with exactly the properties id, kind "image", contentType and sizeBytes
		for (int i = 0; i < responses.size(); i++) {
			Response response = responses.get(i);
			response.then().statusCode(201);
			assertEquals(Set.of("id", "kind", "contentType", "sizeBytes"), response.jsonPath().getMap("$").keySet());
			assertEquals("image", response.jsonPath().getString("kind"));
			assertEquals(types.get(i), response.jsonPath().getString("contentType"));
			assertEquals(photos.get(i).length, response.jsonPath().getLong("sizeBytes"));
			// and there is one media_files row per upload with the student, the teacher, the sha256 and a storage key holding exactly the uploaded bytes
			Row row = answerFiles().find(UUID.fromString(response.jsonPath().getString("id"))).orElseThrow();
			assertEquals(anna, row.studentId());
			assertEquals(teacherA, row.teacherId());
			assertEquals("image", row.kind());
			assertEquals(types.get(i), row.contentType());
			assertEquals(sha256Hex(photos.get(i)), row.sha256());
			assertArrayEquals(photos.get(i), storedBytes(row.storageKey()));
		}
		assertEquals(3, countRows("media_files"));
		// and the EXIF block is still in the JPEG
		Row jpeg = answerFiles().find(UUID.fromString(responses.get(0).jsonPath().getString("id"))).orElseThrow();
		assertTrue(new String(storedBytes(jpeg.storageKey()), java.nio.charset.StandardCharsets.ISO_8859_1)
				.contains(PhotoFixtures.GPS_MARKER));
		// and no item_media or answer_media row, and Anna's answer files hold 2200 bytes
		assertEquals(0, countRows("item_media"));
		assertEquals(0, countRows("answer_media"));
		assertEquals(2200, answerFiles().usedBytes(anna));
	}

	@Test
	@DisplayName("[media-files/R4-S17] A photo follows the answer limit and the quota, a near miss is refused, and the library keeps its own limits")
	void aPhotoFollowsTheAnswerLimitAndTheQuotaAndALibraryKeepsItsOwnLimits() {
		// given the test limits (answer file 1000, student quota 3000), a logged-in student Anna whose answer files hold 1900 bytes, a logged-in teacher A
		UUID teacherA = teacher("a@example.com");
		UUID anna = studentOf(teacherA, "Anna", "anna@example.com");
		AnswerFiles files = answerFiles();
		files.create(anna, teacherA, RecordingFixtures.webm(1000));
		files.create(anna, teacherA, RecordingFixtures.webm(900));
		TestClient annaClient = loggedInAs("anna@example.com");
		TestClient teacherClient = loggedInAs("a@example.com");
		long rowsBefore = countRows("media_files");

		// when Anna uploads the PNG of 1000 bytes, the PNG of 1001 bytes, the JPEG of 600 bytes, the JPEG of 100 bytes
		Response png = AnswerFiles.uploadImage(annaClient, PhotoFixtures.png(1000), "a.png", "image/png");
		long usedAfterPng = files.usedBytes(anna);
		Response pngOver = AnswerFiles.uploadImage(annaClient, PhotoFixtures.png(1001), "b.png", "image/png");
		Response jpegOverQuota = AnswerFiles.uploadImage(annaClient, PhotoFixtures.jpeg(600), "c.jpg", "image/jpeg");
		Response jpegExact = AnswerFiles.uploadImage(annaClient, PhotoFixtures.jpeg(100), "d.jpg", "image/jpeg");
		long usedAfterExact = files.usedBytes(anna);
		// and the GIF, the HTML page, the text file and the cut JPEG
		Response gif = AnswerFiles.uploadImage(annaClient, MediaFixtures.gif(), "e.gif", "image/gif");
		Response html = AnswerFiles.uploadImage(annaClient, MediaFixtures.html(), "f.jpg", "image/jpeg");
		Response text = AnswerFiles.uploadImage(annaClient, RecordingFixtures.text(), "photo.jpg", "image/jpeg");
		Response cut = AnswerFiles.uploadImage(annaClient, PhotoFixtures.jpegCutAfterTwoBytes(), "g.jpg", "image/jpeg");
		// and teacher A uploads the library PNG of 1000 bytes to POST /api/teacher/media
		Response library = teacherClient.postMultipart(TEACHER_UPLOAD, "file", "lib.png", "image/png",
				PhotoFixtures.png(1000));

		// then the responses for Anna are 201 image (the PNG of 1000 bytes, Anna now holds 2900)
		png.then().statusCode(201);
		assertEquals("image", png.jsonPath().getString("kind"));
		assertEquals(2900, usedAfterPng);
		// and 413 FILE_TOO_LARGE with limitBytes 1000 and no errors property
		assertError(pngOver, 413, "FILE_TOO_LARGE");
		assertEquals(1000, pngOver.jsonPath().getInt("limitBytes"));
		// and 409 MEDIA_QUOTA_EXCEEDED with limitBytes 3000
		assertError(jpegOverQuota, 409, "MEDIA_QUOTA_EXCEEDED");
		assertEquals(3000, jpegOverQuota.jsonPath().getInt("limitBytes"));
		// and 201 image (Anna now holds exactly 3000)
		jpegExact.then().statusCode(201);
		assertEquals("image", jpegExact.jsonPath().getString("kind"));
		assertEquals(3000, usedAfterExact);
		// and 415 UNSUPPORTED_FILE_TYPE for the GIF, the HTML page, the text file and the cut JPEG
		for (Response refused : List.of(gif, html, text, cut)) {
			assertError(refused, 415, "UNSUPPORTED_FILE_TYPE");
		}
		// and only the two accepted files are stored for Anna
		assertEquals(rowsBefore + 2 + 1, countRows("media_files"));
		assertEquals(4, answerFiles().rows().stream().filter(row -> anna.equals(row.studentId())).count());
		assertEquals(List.of(), answerFiles().tempFiles());
		// and teacher A's response is 201, its row has no student_id, the limits show usedBytes 1000 for the library
		library.then().statusCode(201);
		Row libraryRow = answerFiles().find(UUID.fromString(library.jsonPath().getString("id"))).orElseThrow();
		assertEquals(null, libraryRow.studentId());
		teacherClient.get("/api/teacher/media/limits").then().statusCode(200)
				.body("usedBytes", org.hamcrest.Matchers.equalTo(1000));
		// and Anna's answer files still hold 3000 bytes
		assertEquals(3000, answerFiles().usedBytes(anna));
	}

	@Test
	@DisplayName("[media-files/R4-S3] A missing file, a malformed request, a wrong role, a deactivated student and a missing CSRF header are refused")
	void aMissingFileAMalformedRequestAWrongRoleADeactivatedStudentAndAMissingCsrfHeaderAreRefused() {
		// given a valid WebM, a logged-in student Anna of teacher A, a logged-in teacher A, a logged-in admin, a student who logged in and is then deactivated, and a client with no session
		byte[] webm = RecordingFixtures.webm(300);
		UUID teacherA = teacher("a@example.com");
		studentOf(teacherA, "Anna", "anna@example.com");
		UUID gone = studentOf(teacherA, "Борис", "boris@example.com");
		TestClient anna = loggedInAs("anna@example.com");
		TestClient annaWithoutCsrf = loggedInAs("anna@example.com").withoutCsrfHeader();
		TestClient teacher = loggedInAs("a@example.com");
		TestClient admin = loggedInAdmin();
		TestClient deactivated = loggedInAs("boris@example.com");
		jdbc.sql("update users set active = false where id = :id").param("id", gone).update();
		TestClient anonymous = newClient();

		// when Anna sends a multipart upload with no part file, one with the part file of zero bytes, one with no boundary, and one without the CSRF header
		Response noPart = anna.postMultipartWithoutFile(STUDENT_UPLOAD);
		Response empty = upload(anna, "empty.webm", "audio/webm", new byte[0]);
		Response noBoundary = anna.postMultipartWithoutBoundary(STUDENT_UPLOAD);
		Response noCsrf = upload(annaWithoutCsrf, "a.webm", "audio/webm", webm);
		// and the client with no session, teacher A, the admin and the deactivated student upload the WebM to POST /api/student/media
		Response noSession = upload(anonymous, "a.webm", "audio/webm", webm);
		Response asTeacher = upload(teacher, "a.webm", "audio/webm", webm);
		Response asAdmin = upload(admin, "a.webm", "audio/webm", webm);
		Response asDeactivated = upload(deactivated, "a.webm", "audio/webm", webm);
		// and Anna uploads the WebM to POST /api/teacher/media
		Response onTeacherEndpoint = anna.postMultipart(TEACHER_UPLOAD, "file", "a.webm", "audio/webm", webm);

		// then the responses are 400 VALIDATION_FAILED with errors exactly file REQUIRED (twice)
		for (Response response : List.of(noPart, empty)) {
			response.then().statusCode(400)
					.body("code", org.hamcrest.Matchers.equalTo("VALIDATION_FAILED"))
					.body("errors",
							org.hamcrest.Matchers.equalTo(List.of(Map.of("field", "file", "code", "REQUIRED"))));
		}
		// and 400 MALFORMED_REQUEST with no errors property
		assertError(noBoundary, 400, "MALFORMED_REQUEST");
		// and 403 CSRF_INVALID, 401 UNAUTHENTICATED, 403 FORBIDDEN, 403 FORBIDDEN and 401 UNAUTHENTICATED
		assertEquals(403, noCsrf.statusCode());
		assertEquals("CSRF_INVALID", noCsrf.jsonPath().getString("code"));
		assertEquals(401, noSession.statusCode());
		assertEquals("UNAUTHENTICATED", noSession.jsonPath().getString("code"));
		assertEquals(403, asTeacher.statusCode());
		assertEquals("FORBIDDEN", asTeacher.jsonPath().getString("code"));
		assertEquals(403, asAdmin.statusCode());
		assertEquals("FORBIDDEN", asAdmin.jsonPath().getString("code"));
		assertEquals(401, asDeactivated.statusCode());
		assertEquals("UNAUTHENTICATED", asDeactivated.jsonPath().getString("code"));
		// and, for Anna on the teacher endpoint, 403 FORBIDDEN
		assertEquals(403, onTeacherEndpoint.statusCode());
		assertEquals("FORBIDDEN", onTeacherEndpoint.jsonPath().getString("code"));
		// and nothing is stored
		assertNothingStored();
	}

	@Test
	@DisplayName("[media-files/R4-S3] A request that is not multipart is refused as a missing file")
	void aRequestThatIsNotMultipartIsRefusedAsAMissingFile() {
		// given a logged-in student Anna of teacher A
		UUID teacherA = teacher("a@example.com");
		studentOf(teacherA, "Anna", "anna@example.com");
		TestClient anna = loggedInAs("anna@example.com");

		// when Anna sends a JSON body and an empty body to POST /api/student/media
		Response json = anna.post(STUDENT_UPLOAD, Map.of("note", "no file here"));
		Response empty = anna.post(STUDENT_UPLOAD);

		// then both are 400 VALIDATION_FAILED with errors exactly file REQUIRED
		for (Response response : List.of(json, empty)) {
			response.then().statusCode(400)
					.body("code", org.hamcrest.Matchers.equalTo("VALIDATION_FAILED"))
					.body("errors",
							org.hamcrest.Matchers.equalTo(List.of(Map.of("field", "file", "code", "REQUIRED"))));
		}
		// and nothing is stored
		assertNothingStored();
	}

	@Test
	@DisplayName("[media-files/R4-S4] A student with no teacher gets 404 before anything is read or stored")
	void aStudentWithNoTeacherGets404BeforeAnythingIsReadOrStored() {
		// given the test limits, a logged-in student Вера with no teacher_students row (removed by her teacher)
		UUID teacherA = teacher("a@example.com");
		UUID vera = studentOf(teacherA, "Вера", "vera@example.com");
		jdbc.sql("delete from teacher_students where student_id = :student").param("student", vera).update();
		TestClient client = loggedInAs("vera@example.com");
		// and a valid WebM, an HTML page, a valid WebM of 1500 bytes (above the answer limit of 1000, below the multipart limit of 2500) and a valid WebM of 2600 bytes (above the multipart limit)
		List<byte[]> bodies = List.of(
				RecordingFixtures.webm(300),
				MediaFixtures.html(),
				RecordingFixtures.webm(1500),
				RecordingFixtures.webm(2600));

		// when Вера uploads each of them
		List<Response> responses = bodies.stream().map(body -> upload(client, "a.webm", "audio/webm", body)).toList();

		// then every response is 404 NOT_FOUND with no errors property (not 415 and not 413)
		for (Response response : responses) {
			assertError(response, 404, "NOT_FOUND");
		}
		// and no row, stored file or temp file exists
		assertNothingStored();
	}

	@Test
	@DisplayName("[media-files/R4-S5] An answer file at the limit is accepted, one byte over is rejected with the limit, also over the multipart limit, where the path decides the limit reported")
	void anAnswerFileAtTheLimitIsAcceptedAndOneByteOverIsRejected() {
		// given the test profile limits (answer file 1000 bytes, student quota 3000, multipart 2500, library audio limit 2000) and the test tier's teacher quota of 5000, a logged-in student Anna of teacher A, a logged-in teacher A
		UUID teacherA = teacher("a@example.com");
		studentOf(teacherA, "Anna", "anna@example.com");
		TestClient anna = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");

		// when Anna uploads valid WebM files of 1000, 1001 and 2600 bytes to the running server
		Response atLimit = upload(anna, "a.webm", "audio/webm", RecordingFixtures.webm(1000));
		Response overByOne = upload(anna, "b.webm", "audio/webm", RecordingFixtures.webm(1001));
		Response overMultipart = upload(anna, "c.webm", "audio/webm", RecordingFixtures.webm(2600));
		// and teacher A uploads a valid PNG padded to 2600 bytes to POST /api/teacher/media
		Response teacherOver = teacher.postMultipart(TEACHER_UPLOAD, "file", "a.png", "image/png",
				MediaFixtures.padded(MediaFixtures.png(), 2600));

		// then the first response is 201 with sizeBytes 1000
		atLimit.then().statusCode(201);
		assertEquals(1000, atLimit.jsonPath().getInt("sizeBytes"));
		// and the second and the third are 413 FILE_TOO_LARGE with limitBytes 1000 and no errors property
		for (Response response : List.of(overByOne, overMultipart)) {
			assertError(response, 413, "FILE_TOO_LARGE");
			assertEquals(1000, response.jsonPath().getInt("limitBytes"));
		}
		// and only the first file is stored
		assertEquals(1, countRows("media_files"));
		assertEquals(1, answerFiles().storedKeys().size());
		// and the teacher's response is 413 with limitBytes 2000
		assertError(teacherOver, 413, "FILE_TOO_LARGE");
		assertEquals(2000, teacherOver.jsonPath().getInt("limitBytes"));
	}

	@Test
	@DisplayName("[media-files/R4-S6] The quota counts the student's own answer files only, and reaching it exactly is accepted")
	void theQuotaCountsTheStudentsOwnAnswerFilesOnly() {
		// given the test limits, a logged-in student Anna whose answer files hold 2900 bytes (one of 500 bytes uploaded and never submitted among them)
		UUID teacherA = teacher("a@example.com");
		UUID anna = studentOf(teacherA, "Anna", "anna@example.com");
		UUID teacherB = teacher("b@example.com");
		UUID boris = studentOf(teacherB, "Борис", "boris@example.com");
		AnswerFiles files = answerFiles();
		for (int size : List.of(1000, 1000, 400, 500)) {
			files.create(anna, teacherA, RecordingFixtures.webm(size));
		}
		// and a student Борис of teacher B with 3000 bytes, and teacher A whose library holds 4900 bytes
		for (int size : List.of(1000, 1000, 1000)) {
			files.create(boris, teacherB, RecordingFixtures.webm(size));
		}
		files.createLibrary(teacherA, new byte[4900], Instant.now(clock));
		TestClient annaClient = loggedInAs("anna@example.com");
		TestClient borisClient = loggedInAs("boris@example.com");
		TestClient teacherClient = loggedInAs("a@example.com");
		long rowsBefore = countRows("media_files");
		int keysBefore = files.storedKeys().size();

		// when Anna uploads a valid WebM of 101 bytes and then one of 100 bytes, and then Борис uploads a valid WebM of 100 bytes
		Response over = upload(annaClient, "a.webm", "audio/webm", RecordingFixtures.webm(101));
		long rowsAfterOver = countRows("media_files");
		int keysAfterOver = files.storedKeys().size();
		Response exact = upload(annaClient, "b.webm", "audio/webm", RecordingFixtures.webm(100));
		long annaUsed = files.usedBytes(anna);
		Response borisOver = upload(borisClient, "c.webm", "audio/webm", RecordingFixtures.webm(100));

		// then the first response is 409 MEDIA_QUOTA_EXCEEDED with limitBytes 3000 and no errors property, with no row and nothing stored
		assertError(over, 409, "MEDIA_QUOTA_EXCEEDED");
		assertEquals(3000, over.jsonPath().getInt("limitBytes"));
		assertEquals(rowsBefore, rowsAfterOver);
		assertEquals(keysBefore, keysAfterOver);
		assertEquals(List.of(), files.tempFiles());
		// and the second is 201 and Anna's answer files then hold exactly 3000 bytes
		exact.then().statusCode(201);
		assertEquals(3000, annaUsed);
		// and the third is 409
		assertError(borisOver, 409, "MEDIA_QUOTA_EXCEEDED");
		// and teacher A's library usage stays 4900 (limits usedBytes 4900)
		teacherClient.get("/api/teacher/media/limits").then().statusCode(200)
				.body("usedBytes", org.hamcrest.Matchers.equalTo(4900));
		// and a later library upload of a valid PNG of 100 bytes by teacher A is 201
		teacherClient.postMultipart(TEACHER_UPLOAD, "file", "a.png", "image/png",
				MediaFixtures.padded(MediaFixtures.png(), 100)).then().statusCode(201);
	}

	@Test
	@DisplayName("[media-files/R4-S7] Parallel uploads of one student cannot exceed the quota")
	void parallelUploadsOfOneStudentCannotExceedTheQuota() throws Exception {
		// given the test limits, a logged-in student Anna whose answer files hold 2750 bytes, and 6 valid WebM files of 100 bytes
		UUID teacherA = teacher("a@example.com");
		UUID anna = studentOf(teacherA, "Anna", "anna@example.com");
		for (int size : List.of(1000, 1000, 750)) {
			answerFiles().create(anna, teacherA, RecordingFixtures.webm(size));
		}
		TestClient client = loggedInAs("anna@example.com");
		int keysBefore = answerFiles().storedKeys().size();
		storage.clear();

		// when Anna uploads the 6 files in parallel
		List<Response> responses = Parallel.run(java.util.Collections.nCopies(6,
				() -> upload(client, "a.webm", "audio/webm", RecordingFixtures.webm(100))));

		// then exactly 2 responses are 201, the other 4 are 409 MEDIA_QUOTA_EXCEEDED, none is 500
		assertEquals(2, responses.stream().filter(response -> response.statusCode() == 201).count());
		for (Response response : responses) {
			if (response.statusCode() != 201) {
				assertError(response, 409, "MEDIA_QUOTA_EXCEEDED");
			}
		}
		// and Anna's answer files hold 2950 bytes
		assertEquals(2950, answerFiles().usedBytes(anna));
		// and nothing is written to storage or media_files for a rejected upload, and the storage holds exactly 2 new files
		assertEquals(2, storage.puts().size());
		assertEquals(List.of(), storage.deletes());
		assertEquals(3 + 2, countRows("media_files"));
		assertEquals(keysBefore + 2, answerFiles().storedKeys().size());
		assertEquals(List.of(), answerFiles().tempFiles());
	}

	@Test
	@DisplayName("[media-files/R4-S8] An answer file belongs to the student's teacher and is invisible to the teacher's library and to items")
	void anAnswerFileIsInvisibleToTheTeachersLibraryAndToItems() {
		// given a student Anna of teacher A and a student Вера of teacher B, each with an uploaded answer file (F and H)
		UUID teacherA = teacher("a@example.com");
		UUID teacherB = teacher("b@example.com");
		UUID anna = studentOf(teacherA, "Anna", "anna@example.com");
		UUID vera = studentOf(teacherB, "Вера", "vera@example.com");
		Row f = answerFiles().create(anna, teacherA, RecordingFixtures.webm(300));
		Row h = answerFiles().create(vera, teacherB, RecordingFixtures.webm(300));
		// and teacher A with a library audio file L and a part for the item-audio and item-image types
		Row l = answerFiles().createLibrary(teacherA, new byte[400], Instant.now(clock));
		UUID course = createCourse(teacherA, "English B1", "en", "en");
		UUID lesson = createLesson(teacherA, course, "Present Simple", 1);
		UUID part = createPart(teacherA, lesson, "Warm-up", 1);
		TestClient teacher = loggedInAs("a@example.com");
		String items = "/api/teacher/courses/" + course + "/lessons/" + lesson + "/parts/" + part + "/items";

		// when teacher A adds an audio item with the mediaId F, an audio item with H, and an image item with F
		Response audioF = teacher.post(items, Map.of("type", "audio", "payload", Map.of("mediaId", f.id().toString())));
		Response audioH = teacher.post(items, Map.of("type", "audio", "payload", Map.of("mediaId", h.id().toString())));
		Response imageF = teacher.post(items, Map.of("type", "image", "payload", Map.of("mediaId", f.id().toString())));
		// and requests GET /api/teacher/media/limits
		Response limits = teacher.get("/api/teacher/media/limits");

		// then the item responses are 400 VALIDATION_FAILED with errors exactly payload.mediaId INVALID_FORMAT
		for (Response response : List.of(audioF, audioH, imageF)) {
			response.then().statusCode(400)
					.body("code", org.hamcrest.Matchers.equalTo("VALIDATION_FAILED"))
					.body("errors", org.hamcrest.Matchers
							.equalTo(List.of(Map.of("field", "payload.mediaId", "code", "INVALID_FORMAT"))));
		}
		// and no item_media row exists, F has teacher_id of teacher A and H of teacher B
		assertEquals(0, countRows("item_media"));
		assertEquals(teacherA, answerFiles().find(f.id()).orElseThrow().teacherId());
		assertEquals(teacherB, answerFiles().find(h.id()).orElseThrow().teacherId());
		// and the limits show usedBytes of the library only (L)
		limits.then().statusCode(200).body("usedBytes", org.hamcrest.Matchers.equalTo((int) l.sizeBytes()));
	}
}
