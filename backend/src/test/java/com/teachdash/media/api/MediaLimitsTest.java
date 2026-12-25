package com.teachdash.media.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.io.Reader;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Properties;
import java.util.UUID;
import java.util.concurrent.Callable;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.media.support.MediaApiTest;
import com.teachdash.support.MediaFixtures;
import com.teachdash.support.Parallel;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** media-files R2: size per kind, quota, limits endpoint (R2-S1 to R2-S9). The size limits are those of application-test.properties, the quota that of the test tier. */
class MediaLimitsTest extends MediaApiTest {

	private static final String UPLOAD = "/api/teacher/media";
	private static final String LIMITS = "/api/teacher/media/limits";

	private TestClient loggedInTeacher(String email) {
		createTeacher(email, "teacher-pass-1");
		return loggedInAs(email);
	}

	private static Response upload(TestClient client, byte[] content) {
		return client.postMultipart(UPLOAD, "file", "file.bin", "application/octet-stream", content);
	}

	private static byte[] png(int size) {
		return MediaFixtures.padded(MediaFixtures.png(), size);
	}

	private static byte[] mp3(int size) {
		return MediaFixtures.padded(MediaFixtures.mp3WithId3(), size);
	}

	private void assertNothingStored() {
		assertEquals(0, countRows("media_files"));
		assertEquals(List.of(), storedKeys());
		assertEquals(List.of(), tempFiles());
	}

	private static void assertLimitError(Response response, int status, String code, int limitBytes) {
		assertEquals(status, response.statusCode());
		assertEquals(code, response.jsonPath().getString("code"));
		assertEquals(limitBytes, response.jsonPath().getInt("limitBytes"));
		assertFalse(response.jsonPath().getMap("$").containsKey("errors"));
	}

	@Test
	@DisplayName("[media-files/R2-S1] A file exactly at the limit of its kind is accepted")
	void fileAtLimitIsAccepted() {
		// given the test profile limits, a logged-in teacher A, a valid PNG of exactly 1000 bytes and a valid MP3 of exactly 2000 bytes
		TestClient teacher = loggedInTeacher("a@example.com");

		// when teacher A uploads each of them
		Response image = upload(teacher, png(1000));
		Response audio = upload(teacher, mp3(2000));

		// then both are 201 with sizeBytes 1000 and 2000, and both files are stored
		assertEquals(201, image.statusCode());
		assertEquals(1000, image.jsonPath().getInt("sizeBytes"));
		assertEquals(201, audio.statusCode());
		assertEquals(2000, audio.jsonPath().getInt("sizeBytes"));
		assertEquals(2, storedKeys().size());
	}

	@Test
	@DisplayName("[media-files/R2-S2] A file one byte over the limit of its kind is rejected with that limit")
	void fileOverLimitIsRejected() {
		// given a logged-in teacher A, a valid PNG of 1001 bytes and a valid MP3 of 2001 bytes
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A uploads each of them
		Response image = upload(teacher, png(1001));
		Response audio = upload(teacher, mp3(2001));

		// then they are 413 FILE_TOO_LARGE with limitBytes 1000 and 2000 and no errors, and nothing is stored
		assertLimitError(image, 413, "FILE_TOO_LARGE", 1000);
		assertLimitError(audio, 413, "FILE_TOO_LARGE", 2000);
		assertNothingStored();
		assertEquals(0, usedBytes(teacherA));
	}

	@Test
	@DisplayName("[media-files/R2-S3] A request over the multipart limit is 413 with the largest limit, on the real server")
	void requestOverMultipartLimitIsRejected() {
		// given a logged-in teacher A and a valid PNG padded to 2600 bytes
		TestClient teacher = loggedInTeacher("a@example.com");

		// when teacher A uploads the file to the running server
		Response response = upload(teacher, png(2600));

		// then the response is 413 FILE_TOO_LARGE with limitBytes 2000 and no errors, and nothing is stored
		assertLimitError(response, 413, "FILE_TOO_LARGE", 2000);
		assertNothingStored();
	}

	@Test
	@DisplayName("[media-files/R2-S4] An upload over the quota is a conflict, reaching it exactly is accepted")
	void uploadOverQuotaIsConflict() {
		// given a logged-in teacher A whose library holds 4900 bytes
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");
		createAudioFile(teacherA, new byte[4900], "audio/mpeg");
		long rowsBefore = countRows("media_files");
		int filesBefore = storedKeys().size();

		// when teacher A uploads a valid PNG of 101 bytes, and then one of 100 bytes
		Response over = upload(teacher, png(101));
		long rowsAfterOver = countRows("media_files");
		int filesAfterOver = storedKeys().size();
		long usedAfterOver = usedBytes(teacherA);
		Response exact = upload(teacher, png(100));

		// then the first is 409 MEDIA_QUOTA_EXCEEDED with limitBytes 5000 and nothing new, the second is 201 and usedBytes is 5000
		assertLimitError(over, 409, "MEDIA_QUOTA_EXCEEDED", 5000);
		assertEquals(rowsBefore, rowsAfterOver);
		assertEquals(filesBefore, filesAfterOver);
		assertEquals(4900, usedAfterOver);
		assertEquals(201, exact.statusCode());
		assertEquals(5000, usedBytes(teacherA));
	}

	@Test
	@DisplayName("[media-files/R2-S5] The quota counts only the caller's own files")
	void quotaCountsOnlyOwnFiles() {
		// given teacher B whose library holds 5000 bytes, and a logged-in teacher A with an empty library
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		createAudioFile(teacherB, new byte[5000], "audio/mpeg");
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A uploads a valid PNG of 100 bytes
		Response response = upload(teacher, png(100));

		// then the response is 201, teacher B's usage is still 5000 and teacher A's is 100
		assertEquals(201, response.statusCode());
		assertEquals(5000, usedBytes(teacherB));
		assertEquals(100, usedBytes(teacherA));
	}

	@Test
	@DisplayName("[media-files/R2-S6] Parallel uploads cannot exceed the quota")
	void parallelUploadsCannotExceedQuota() throws Exception {
		// given a logged-in teacher A whose library holds 4750 bytes, and 6 valid PNG files of 100 bytes
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient client = loggedInAs("a@example.com");
		createAudioFile(teacherA, new byte[4750], "audio/mpeg");

		// when teacher A uploads the 6 files in parallel
		List<Callable<Response>> calls = new ArrayList<>();
		for (int i = 0; i < 6; i++) {
			TestClient copy = client.snapshot();
			calls.add(() -> upload(copy, png(100)));
		}
		List<Response> responses = Parallel.run(calls);

		// then exactly 2 are 201, 4 are 409 MEDIA_QUOTA_EXCEEDED, none is 500, usedBytes is 4950 and the storage holds 2 new files
		assertEquals(2, responses.stream().filter(r -> r.statusCode() == 201).count());
		assertEquals(4, responses.stream()
				.filter(r -> r.statusCode() == 409 && "MEDIA_QUOTA_EXCEEDED".equals(r.path("code")))
				.count());
		assertTrue(responses.stream().noneMatch(r -> r.statusCode() == 500));
		assertEquals(4950, usedBytes(teacherA));
		assertEquals(3, storedKeys().size());
		assertEquals(List.of(), tempFiles());
	}

	@Test
	@DisplayName("[media-files/R2-S7] A teacher reads the limits and the usage")
	void teacherReadsLimitsAndUsage() {
		// given a logged-in teacher A with one PNG of 1000 bytes and one MP3 of 2000 bytes, and teacher B with one PNG of 500 bytes
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");
		createImageFile(teacherA, png(1000), "image/png");
		createAudioFile(teacherA, mp3(2000), "audio/mpeg");
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		createImageFile(teacherB, png(500), "image/png");

		// when teacher A requests the limits
		Response response = teacher.get(LIMITS);

		// then the response is 200 with exactly the limits, types, usedBytes 3000 and quotaBytes 5000
		assertEquals(200, response.statusCode());
		assertEquals(Map.of(
				"image", Map.of(
						"maxBytes", 1000,
						"types", List.of("image/jpeg", "image/png", "image/webp", "image/gif")),
				"audio", Map.of(
						"maxBytes", 2000,
						"types", List.of("audio/mpeg", "audio/mp4")),
				"usedBytes", 3000,
				"quotaBytes", 5000),
				response.jsonPath().getMap("$"));
		Properties production = productionProperties();
		assertEquals("10485760", production.getProperty("teachdash.media.image-max-bytes"));
		assertEquals("31457280", production.getProperty("teachdash.media.audio-max-bytes"));
		assertEquals(1073741824L, jdbc.sql("select media_quota_bytes from plans where code = 'free'")
				.query(Long.class)
				.single());
	}

	/** The main application.properties, not the test profile's. */
	private static Properties productionProperties() {
		Properties properties = new Properties();
		try (Reader reader = Files.newBufferedReader(Path.of("src/main/resources/application.properties"))) {
			properties.load(reader);
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
		return properties;
	}

	@Test
	@DisplayName("[media-files/R2-S8] Only a teacher can read the limits")
	void onlyTeacherReadsLimits() {
		// given a client with no session, a logged-in admin and a logged-in student
		TestClient anonymous = newClient();
		TestClient admin = loggedInAdmin();
		createStudent("s@example.com", "student-pass-1");
		TestClient student = loggedInAs("s@example.com");

		// when each of them requests the limits
		Response noSession = anonymous.get(LIMITS);
		Response asAdmin = admin.get(LIMITS);
		Response asStudent = student.get(LIMITS);

		// then the responses are 401 UNAUTHENTICATED, 403 FORBIDDEN and 403 FORBIDDEN
		assertEquals(401, noSession.statusCode());
		assertEquals("UNAUTHENTICATED", noSession.jsonPath().getString("code"));
		assertEquals(403, asAdmin.statusCode());
		assertEquals("FORBIDDEN", asAdmin.jsonPath().getString("code"));
		assertEquals(403, asStudent.statusCode());
		assertEquals("FORBIDDEN", asStudent.jsonPath().getString("code"));
	}

	@Test
	@DisplayName("[media-files/R2-S9] The checks run in the order type, size, quota")
	void checksRunInOrder() {
		// given a logged-in teacher A whose library holds 4950 bytes
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");
		createAudioFile(teacherA, new byte[4950], "audio/mpeg");
		int filesBefore = storedKeys().size();

		// when teacher A uploads an HTML page of 1500 bytes, and then a valid PNG of 1001 bytes
		Response html = upload(teacher, MediaFixtures.padded(MediaFixtures.html(), 1500));
		Response big = upload(teacher, png(1001));

		// then the first is 415 UNSUPPORTED_FILE_TYPE, the second is 413 FILE_TOO_LARGE, and nothing new is stored
		assertEquals(415, html.statusCode());
		assertEquals("UNSUPPORTED_FILE_TYPE", html.jsonPath().getString("code"));
		assertLimitError(big, 413, "FILE_TOO_LARGE", 1000);
		assertEquals(1, countRows("media_files"));
		assertEquals(filesBefore, storedKeys().size());
		assertEquals(List.of(), tempFiles());
	}
}
