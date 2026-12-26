package com.teachdash.media.api;

import static com.teachdash.support.ImageFixtures.APP0;
import static com.teachdash.support.ImageFixtures.APP1;
import static com.teachdash.support.ImageFixtures.DAC;
import static com.teachdash.support.ImageFixtures.DHT;
import static com.teachdash.support.ImageFixtures.SOF0;
import static com.teachdash.support.ImageFixtures.SOF2;
import static com.teachdash.support.ImageFixtures.exifWithThumbnail;
import static com.teachdash.support.ImageFixtures.jpeg;
import static com.teachdash.support.ImageFixtures.segment;
import static com.teachdash.support.ImageFixtures.sof;
import static com.teachdash.support.ImageFixtures.soi;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.media.support.AnswerFiles;
import com.teachdash.media.support.AnswerFiles.Row;
import com.teachdash.media.support.MediaApiTest;
import com.teachdash.media.support.PhotoFixtures;
import com.teachdash.media.support.RecordingFixtures;
import com.teachdash.support.ImageFixtures;
import com.teachdash.support.MediaFixtures;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** media-files R4-S18 to R4-S20 and R4-S22: the image header is parsed on the student upload. */
class AnswerPhotoHeaderTest extends MediaApiTest {

	private UUID teacher() {
		return createTeacher("a@example.com", "teacher-pass-1");
	}

	private UUID studentOf(UUID teacher, String name, String email) {
		UUID student = createUser("STUDENT", name, email, "student-pass-1", true);
		assignStudent(teacher, student);
		return student;
	}

	private static Response upload(TestClient client, String contentType, byte[] content) {
		return AnswerFiles.uploadImage(client, content, "photo.img", contentType);
	}

	private static Map<String, Object> bodyWithoutInstance(Response response) {
		Map<String, Object> body = new LinkedHashMap<>(response.jsonPath().getMap("$"));
		body.remove("instance");
		return body;
	}

	private static void assertUnsupported(String name, Response response, Map<String, Object> expectedBody) {
		assertEquals(415, response.statusCode(), name);
		assertEquals("UNSUPPORTED_FILE_TYPE", response.jsonPath().getString("code"), name);
		assertFalse(response.jsonPath().getMap("$").containsKey("errors"), name);
		assertEquals(expectedBody, bodyWithoutInstance(response), name);
	}

	@Test
	@DisplayName("[media-files/R4-S18] A photo with an unreadable header is refused like any unknown type, and nothing is stored or counted")
	void aPhotoWithAnUnreadableHeaderIsRefusedLikeAnyUnknownType() {
		// given the test limits, a logged-in student Anna of teacher A whose answer files hold 100 bytes, and the files with unreadable headers
		UUID teacherA = teacher();
		UUID anna = studentOf(teacherA, "Anna", "anna@example.com");
		answerFiles().create(anna, teacherA, RecordingFixtures.webm(100));
		TestClient client = loggedInAs("anna@example.com");
		long rowsBefore = countRows("media_files");
		List<String> keysBefore = answerFiles().storedKeys();
		Map<String, Object> gifBody = bodyWithoutInstance(upload(client, "image/gif", ImageFixtures.gif(4, 4)));
		byte[] png = ImageFixtures.png(1, 1);
		Map<String, byte[]> refused = new LinkedHashMap<>();
		refused.put("3 bytes FF D8 FF", new byte[] { (byte) 0xFF, (byte) 0xD8, (byte) 0xFF });
		refused.put("JPEG with no SOFn", jpeg(segment(APP0, 14), segment(APP1, 30)));
		refused.put("JPEG with SOFn height 0", ImageFixtures.jpegWithSof(SOF0, 10, 0));
		refused.put("PNG with no complete IHDR", Arrays.copyOf(png, png.length - 2));
		refused.put("WebP VP8L with no header bytes", Arrays.copyOf(ImageFixtures.webpVp8l(1, 1), 20));
		// and a JPEG with an EXIF block before its SOFn, a PNG and a WebP whose headers parse
		byte[] jpegOk = PhotoFixtures.jpegWithExif(300);
		byte[] pngOk = PhotoFixtures.png(300);
		byte[] webpOk = PhotoFixtures.webp(300);

		// when Anna uploads each of them
		Map<String, Response> refusedResponses = new LinkedHashMap<>();
		refused.forEach((name, bytes) -> refusedResponses.put(name, upload(client, "image/jpeg", bytes)));
		long usedAfterRefused = answerFiles().usedBytes(anna);
		long rowsAfterRefused = countRows("media_files");
		List<String> keysAfterRefused = answerFiles().storedKeys();
		List<String> tempAfterRefused = answerFiles().tempFiles();
		Response jpegResponse = upload(client, "image/jpeg", jpegOk);
		Response pngResponse = upload(client, "image/png", pngOk);
		Response webpResponse = upload(client, "image/webp", webpOk);

		// then the first five responses are 415 with no errors property and bodies equal to the body for a GIF
		refusedResponses.forEach((name, response) -> assertUnsupported(name, response, gifBody));
		// and nothing is stored, no row exists and Anna's answer files still hold 100 bytes
		assertEquals(rowsBefore, rowsAfterRefused);
		assertEquals(100, usedAfterRefused);
		assertEquals(keysBefore, keysAfterRefused);
		assertEquals(List.of(), tempAfterRefused);
		// and the three valid files are 201 image, and Anna holds 100 bytes plus only those
		for (Response response : List.of(jpegResponse, pngResponse, webpResponse)) {
			response.then().statusCode(201);
			assertEquals("image", response.jsonPath().getString("kind"));
		}
		assertEquals(100 + 900, answerFiles().usedBytes(anna));
	}

	@Test
	@DisplayName("[media-files/R4-S19] A bad GIF and a bad JPEG on the student path get the same 415 as an unknown type")
	void aBadGifAndABadJpegOnTheStudentPathGetTheSame415AsAnUnknownType() {
		// given the test limits, a logged-in student Anna of teacher A, and the files
		UUID teacherA = teacher();
		UUID anna = studentOf(teacherA, "Anna", "anna@example.com");
		TestClient client = loggedInAs("anna@example.com");
		Map<String, Object> htmlBody = bodyWithoutInstance(upload(client, "image/jpeg", MediaFixtures.html()));
		Map<String, byte[]> files = new LinkedHashMap<>();
		files.put("GIF 0x0", ImageFixtures.gif(0, 0));
		files.put("GIF cut after GIF89a", Arrays.copyOf(ImageFixtures.gif(1, 1), 6));
		files.put("GIF with a valid header", ImageFixtures.gif(4, 4));
		files.put("JPEG SOFn width 0", ImageFixtures.jpegWithSof(SOF0, 0, 10));
		files.put("JPEG with a second SOI", jpeg(segment(APP0, 14), soi(), sof(SOF0, 8, 8)));
		files.put("HTML page", MediaFixtures.html());
		long rowsBefore = countRows("media_files");

		// when Anna uploads each of them
		Map<String, Response> responses = new LinkedHashMap<>();
		files.forEach((name, bytes) -> responses.put(name, upload(client, "image/jpeg", bytes)));

		// then every response is 415 with no errors property and the body of the HTML page, nothing stored
		responses.forEach((name, response) -> assertUnsupported(name, response, htmlBody));
		assertEquals(rowsBefore, countRows("media_files"));
		assertEquals(0, answerFiles().usedBytes(anna));
		assertEquals(List.of(), answerFiles().storedKeys());
	}

	@Test
	@DisplayName("[media-files/R4-S20] A student uploads progressive, arithmetic-coded and EXIF-thumbnail JPEGs and each kind of WebP")
	void aStudentUploadsProgressiveArithmeticAndExifThumbnailJpegsAndEachKindOfWebp() {
		// given the test limits and a logged-in student Anna of teacher A with the valid files
		UUID teacherA = teacher();
		UUID anna = studentOf(teacherA, "Anna", "anna@example.com");
		TestClient client = loggedInAs("anna@example.com");
		Map<String, byte[]> files = new LinkedHashMap<>();
		files.put("progressive JPEG", ImageFixtures.jpegWithSof(SOF2, 8, 8));
		files.put("DHT and DAC before the SOFn", jpeg(segment(DHT, 20), segment(DAC, 4), sof(SOF0, 8, 8)));
		files.put("EXIF thumbnail with its own SOFn", jpeg(exifWithThumbnail(), sof(SOF0, 8, 8)));
		files.put("WebP VP8", ImageFixtures.webpVp8(16, 16));
		files.put("WebP VP8L", ImageFixtures.webpVp8l(1, 1));
		files.put("WebP VP8X", ImageFixtures.webpVp8x(1, 1));

		// when Anna uploads each of them
		Map<String, Response> responses = new LinkedHashMap<>();
		files.forEach((name, bytes) -> responses.put(name,
				upload(client, name.contains("WebP") ? "image/webp" : "image/jpeg", bytes)));

		// then every response is 201 image with the content type, one row per file for Anna and the storage holds the uploaded bytes
		for (Map.Entry<String, Response> entry : responses.entrySet()) {
			String name = entry.getKey();
			Response response = entry.getValue();
			assertEquals(201, response.statusCode(), name);
			assertEquals("image", response.jsonPath().getString("kind"), name);
			assertEquals(name.contains("WebP") ? "image/webp" : "image/jpeg",
					response.jsonPath().getString("contentType"), name);
			Row row = answerFiles().find(UUID.fromString(response.jsonPath().getString("id"))).orElseThrow();
			assertEquals(anna, row.studentId(), name);
			assertArrayEquals(files.get(name), storedBytes(row.storageKey()), name);
		}
		assertEquals(files.size(), countRows("media_files"));
	}

	@Test
	@DisplayName("[media-files/R4-S22] A student uploads a JPEG with stray bytes between two segments")
	void aStudentUploadsAJpegWithStrayBytesBetweenTwoSegments() {
		// given the test limits, a logged-in student Anna of teacher A and a JPEG with 00 11 22 33 between APP0 and SOF0
		UUID teacherA = teacher();
		UUID anna = studentOf(teacherA, "Anna", "anna@example.com");
		TestClient client = loggedInAs("anna@example.com");
		byte[] photo = jpeg(segment(APP0, "JFIF\0".getBytes(StandardCharsets.US_ASCII)),
				new byte[] { 0x00, 0x11, 0x22, 0x33 }, sof(SOF0, 8, 8));

		// when Anna uploads it to POST /api/student/media
		Response response = upload(client, "image/jpeg", photo);

		// then the response is 201 image/jpeg, with one row for Anna and the uploaded bytes in the storage
		assertEquals(201, response.statusCode());
		assertEquals("image", response.jsonPath().getString("kind"));
		assertEquals("image/jpeg", response.jsonPath().getString("contentType"));
		assertEquals(1, countRows("media_files"));
		Row row = answerFiles().find(UUID.fromString(response.jsonPath().getString("id"))).orElseThrow();
		assertEquals(anna, row.studentId());
		assertArrayEquals(photo, storedBytes(row.storageKey()));
	}
}
