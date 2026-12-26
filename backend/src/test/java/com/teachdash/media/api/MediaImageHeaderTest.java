package com.teachdash.media.api;

import static com.teachdash.support.ImageFixtures.APP0;
import static com.teachdash.support.ImageFixtures.APP1;
import static com.teachdash.support.ImageFixtures.DAC;
import static com.teachdash.support.ImageFixtures.DHT;
import static com.teachdash.support.ImageFixtures.SOF0;
import static com.teachdash.support.ImageFixtures.SOF2;
import static com.teachdash.support.ImageFixtures.SOF9;
import static com.teachdash.support.ImageFixtures.concat;
import static com.teachdash.support.ImageFixtures.eoi;
import static com.teachdash.support.ImageFixtures.exifWithThumbnail;
import static com.teachdash.support.ImageFixtures.jpeg;
import static com.teachdash.support.ImageFixtures.marker;
import static com.teachdash.support.ImageFixtures.segment;
import static com.teachdash.support.ImageFixtures.segmentWithLength;
import static com.teachdash.support.ImageFixtures.sof;
import static com.teachdash.support.ImageFixtures.soi;
import static com.teachdash.support.ImageFixtures.sos;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.media.support.MediaApiTest;
import com.teachdash.media.support.MediaApiTest.MediaRow;
import com.teachdash.support.ImageFixtures;
import com.teachdash.support.MediaFixtures;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** media-files R1-S14 to R1-S17: the image header is parsed on the library upload. */
class MediaImageHeaderTest extends MediaApiTest {

	private static final String UPLOAD = "/api/teacher/media";

	private TestClient loggedInTeacher(String email) {
		createTeacher(email, "teacher-pass-1");
		return loggedInAs(email);
	}

	private static Response upload(TestClient client, String contentType, byte[] content) {
		return client.postMultipart(UPLOAD, "file", "a.img", contentType, content);
	}

	private static Map<String, Object> bodyWithoutInstance(Response response) {
		Map<String, Object> body = new LinkedHashMap<>(response.jsonPath().getMap("$"));
		body.remove("instance");
		return body;
	}

	private static void assertUnsupported(String name, Response response, Map<String, Object> unknownTypeBody) {
		assertEquals(415, response.statusCode(), name);
		assertEquals("UNSUPPORTED_FILE_TYPE", response.jsonPath().getString("code"), name);
		assertFalse(response.jsonPath().getMap("$").containsKey("errors"), name);
		assertEquals(unknownTypeBody, bodyWithoutInstance(response), name);
	}

	private static byte[] padTo(byte[] head, int size) {
		return MediaFixtures.padded(head, size);
	}

	private Map<String, Object> unknownTypeBody(TestClient teacher) {
		Response response = upload(teacher, "image/jpeg", MediaFixtures.html());
		assertEquals(415, response.statusCode());
		return bodyWithoutInstance(response);
	}

	@Test
	@DisplayName("[media-files/R1-S14] An image with an unreadable header is refused like any unknown type, and nothing is stored or counted")
	void anImageWithAnUnreadableHeaderIsRefusedLikeAnyUnknownType() {
		// given a logged-in teacher A and files declared as image/jpeg with unreadable headers, plus a valid JPEG, PNG, WebP and GIF
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");
		Map<String, Object> unknownBody = unknownTypeBody(teacher);
		byte[] pngNoCrc = ImageFixtures.png(1, 1);
		byte[] vp8lNoHeader = Arrays.copyOf(ImageFixtures.webpVp8l(1, 1), 20);
		byte[] gifNoScreen = Arrays.copyOf(ImageFixtures.gif(1, 1), 8);
		Map<String, byte[]> refused = new LinkedHashMap<>();
		refused.put("3 bytes FF D8 FF", new byte[] { (byte) 0xFF, (byte) 0xD8, (byte) 0xFF });
		refused.put("JPEG with no SOFn", jpeg(segment(APP0, 14), segment(APP1, 30)));
		refused.put("JPEG with SOFn width 0", ImageFixtures.jpegWithSof(SOF0, 0, 10));
		refused.put("PNG cut after the IHDR data", Arrays.copyOf(pngNoCrc, pngNoCrc.length - 4));
		refused.put("PNG cut inside the CRC", Arrays.copyOf(pngNoCrc, pngNoCrc.length - 2));
		refused.put("PNG height 0", ImageFixtures.png(10, 0));
		refused.put("PNG width 2147483648", ImageFixtures.png(2147483648L, 10));
		refused.put("WebP VP8L with no header bytes", vp8lNoHeader);
		refused.put("WebP VP8 width 0", ImageFixtures.webpVp8(0, 16));
		refused.put("GIF with no logical screen", gifNoScreen);
		refused.put("GIF width 0", ImageFixtures.gif(0, 5));
		refused.put("WebP cut in the RIFF header", Arrays.copyOf(ImageFixtures.webpVp8(16, 16), 16));
		refused.put("WebP cut in the VP8X chunk", Arrays.copyOf(ImageFixtures.webpVp8x(1, 1), 25));
		long rowsBefore = countRows("media_files");

		// when teacher A uploads each of them to POST /api/teacher/media
		Map<String, Response> responses = new LinkedHashMap<>();
		refused.forEach((name, bytes) -> responses.put(name, upload(teacher, "image/jpeg", bytes)));

		// then each is 415 UNSUPPORTED_FILE_TYPE with no errors property and the same body as for an unknown type
		responses.forEach((name, response) -> assertUnsupported(name, response, unknownBody));
		// and nothing is stored and usedBytes stays 0
		assertEquals(rowsBefore, countRows("media_files"));
		assertEquals(List.of(), storedKeys());
		assertEquals(List.of(), tempFiles());
		assertEquals(0, usedBytes(teacherA));
		// and the four valid files are 201 with their kind and content type
		Response jpeg = upload(teacher, "image/jpeg", ImageFixtures.jpegWithSof(SOF0, 4, 4));
		Response png = upload(teacher, "image/png", ImageFixtures.png(4, 4));
		Response webp = upload(teacher, "image/webp", ImageFixtures.webpVp8(16, 16));
		Response gif = upload(teacher, "image/gif", ImageFixtures.gif(4, 4));
		for (Response response : List.of(jpeg, png, webp, gif)) {
			response.then().statusCode(201);
			assertEquals("image", response.jsonPath().getString("kind"));
		}
		assertEquals("image/jpeg", jpeg.jsonPath().getString("contentType"));
		assertEquals("image/png", png.jsonPath().getString("contentType"));
		assertEquals("image/webp", webp.jsonPath().getString("contentType"));
		assertEquals("image/gif", gif.jsonPath().getString("contentType"));
	}

	@Test
	@DisplayName("[media-files/R1-S15] A JPEG is read segment by segment up to its real SOFn, wherever it lies")
	void aJpegIsReadSegmentBySegmentUpToItsRealSofn() {
		// given a logged-in teacher A and JPEG files that parse
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");
		Map<String, Object> unknownBody = unknownTypeBody(teacher);
		Map<String, byte[]> accepted = new LinkedHashMap<>();
		accepted.put("progressive SOF2", ImageFixtures.jpegWithSof(SOF2, 8, 8));
		accepted.put("arithmetic SOF9", ImageFixtures.jpegWithSof(SOF9, 8, 8));
		accepted.put("DHT and DAC before the SOFn", jpeg(segment(DHT, 20), segment(DAC, 4), sof(SOF0, 8, 8)));
		accepted.put("fill bytes, RST0 and TEM", jpeg(
				new byte[] { (byte) 0xFF, (byte) 0xFF, (byte) 0xFF }, segment(APP0, 14),
				marker(0xD0), marker(0x01), new byte[] { (byte) 0xFF, (byte) 0xFF }, segment(APP1, 10),
				sof(SOF0, 8, 8)));
		accepted.put("EXIF thumbnail with its own SOFn", jpeg(exifWithThumbnail(), sof(SOF0, 8, 8)));
		accepted.put("SOFn after 800 bytes of APP segments",
				padTo(jpeg(segment(APP1, 398), segment(APP1, 398), sof(SOF0, 8, 8)), 900));
		// and JPEG files that are refused, each with the SOI first
		Map<String, byte[]> refused = new LinkedHashMap<>();
		refused.put("second SOI", jpeg(segment(APP0, 14), soi(), sof(SOF0, 8, 8)));
		refused.put("SOS before SOFn", jpeg(segment(APP0, 14), sos(), sof(SOF0, 8, 8)));
		refused.put("EOI before SOFn", jpeg(segment(APP0, 14), eoi(), sof(SOF0, 8, 8)));
		refused.put("segment length 1", jpeg(segmentWithLength(APP0, 1, new byte[0]), sof(SOF0, 8, 8)));
		refused.put("segment length past the end", jpeg(segmentWithLength(APP0, 600, new byte[20]), sof(SOF0, 8, 8)));
		byte[] sofSizeBytes = { 8, 0, 8, 0, 8 };
		refused.put("SOF0 length 17 cut after its 5 size bytes", jpeg(segmentWithLength(SOF0, 17, sofSizeBytes)));
		refused.put("SOF0 length 7", jpeg(segmentWithLength(SOF0, 7, sofSizeBytes)));

		// when teacher A uploads each of them
		Map<String, Response> refusedResponses = new LinkedHashMap<>();
		refused.forEach((name, bytes) -> refusedResponses.put(name, upload(teacher, "image/jpeg", bytes)));
		Map<String, Response> acceptedResponses = new LinkedHashMap<>();
		accepted.forEach((name, bytes) -> acceptedResponses.put(name, upload(teacher, "image/jpeg", bytes)));

		// then the refused ones are 415 with the body of an unknown type, nothing stored for them
		refusedResponses.forEach((name, response) -> assertUnsupported(name, response, unknownBody));
		// and the accepted ones are 201 image/jpeg stored as uploaded
		List<byte[]> uploaded = new ArrayList<>();
		long total = 0;
		for (Map.Entry<String, Response> entry : acceptedResponses.entrySet()) {
			String name = entry.getKey();
			Response response = entry.getValue();
			assertEquals(201, response.statusCode(), name);
			assertEquals("image", response.jsonPath().getString("kind"), name);
			assertEquals("image/jpeg", response.jsonPath().getString("contentType"), name);
			uploaded.add(accepted.get(name));
			total += accepted.get(name).length;
		}
		assertEquals(accepted.size(), countRows("media_files"));
		for (MediaRow row : mediaRows()) {
			assertEquals(true,
					uploaded.stream().anyMatch(bytes -> Arrays.equals(bytes, storedBytes(row.storageKey()))));
		}
		assertEquals(total, usedBytes(teacherA));
	}

	@Test
	@DisplayName("[media-files/R1-S16] A WebP of each kind of chunk header is accepted, and the RIFF size is not checked")
	void aWebpOfEachKindOfChunkHeaderIsAcceptedAndTheRiffSizeIsNotChecked() {
		// given a logged-in teacher A and WebP files with a VP8, a VP8L and a VP8X header, and a VP8L file whose RIFF size is 0
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");
		List<byte[]> files = List.of(
				ImageFixtures.webpVp8(16, 16),
				ImageFixtures.webpVp8l(1, 1),
				ImageFixtures.webpVp8x(1, 1),
				ImageFixtures.webpVp8l(1, 1, 0));

		// and WebP files that are refused: a VP8 chunk with a wrong start code, a VP8L chunk with a wrong signature byte
		byte[] wrongStartCode = ImageFixtures.webpVp8(16, 16);
		wrongStartCode[23] = 0x00;
		byte[] wrongSignature = ImageFixtures.webpVp8l(1, 1);
		wrongSignature[20] = 0x2E;
		Map<String, byte[]> refused = new LinkedHashMap<>();
		refused.put("VP8 wrong start code", wrongStartCode);
		refused.put("VP8L wrong signature byte", wrongSignature);
		Map<String, Object> unknownBody = unknownTypeBody(teacher);

		// when teacher A uploads each of them
		Map<String, Response> refusedResponses = new LinkedHashMap<>();
		refused.forEach((name, bytes) -> refusedResponses.put(name, upload(teacher, "image/webp", bytes)));
		long usedAfterRefused = usedBytes(teacherA);
		List<Response> responses = files.stream().map(bytes -> upload(teacher, "image/webp", bytes)).toList();

		// then the refused ones are 415 with the body of an unknown type, nothing stored for them
		refusedResponses.forEach((name, response) -> assertUnsupported(name, response, unknownBody));
		assertEquals(0, usedAfterRefused);
		assertEquals(files.size(), countRows("media_files"));
		// and every response is 201 image/webp and the bytes are stored as uploaded
		for (int i = 0; i < responses.size(); i++) {
			Response response = responses.get(i);
			assertEquals(201, response.statusCode(), "file " + i);
			assertEquals("image", response.jsonPath().getString("kind"));
			assertEquals("image/webp", response.jsonPath().getString("contentType"));
			MediaRow row = mediaRows().stream()
					.filter(r -> r.id().toString().equals(response.jsonPath().getString("id")))
					.findFirst().orElseThrow();
			assertArrayEquals(files.get(i), storedBytes(row.storageKey()));
		}
	}

	@Test
	@DisplayName("[media-files/R1-S17] Stray bytes between JPEG markers are skipped, up to the end of the file")
	void strayBytesBetweenJpegMarkersAreSkippedUpToTheEndOfTheFile() {
		// given a logged-in teacher A and JPEG files with stray bytes between or before their markers
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		TestClient teacher = loggedInAs("a@example.com");
		Map<String, Object> unknownBody = unknownTypeBody(teacher);
		byte[] app0 = segment(APP0, "JFIF\0".getBytes(StandardCharsets.US_ASCII));
		byte[] frame = sof(SOF0, 8, 8);
		byte[] markerZero = { (byte) 0xFF, 0x00 };
		Map<String, byte[]> accepted = new LinkedHashMap<>();
		accepted.put("stray bytes 00 11 22 33", jpeg(app0, new byte[] { 0x00, 0x11, 0x22, 0x33 }, frame));
		accepted.put("FF 00 between the segments", jpeg(app0, markerZero, frame));
		accepted.put("500 zero bytes", jpeg(app0, new byte[500], frame));
		accepted.put("FF 00 right after the SOI", jpeg(markerZero, app0, frame));
		// and a JPEG with no SOFn whose APP0 segment is followed only by non-FF bytes
		byte[] strayToTheEnd = new byte[200];
		Arrays.fill(strayToTheEnd, (byte) 0x11);
		byte[] refused = jpeg(app0, strayToTheEnd);

		// when teacher A uploads each of them to POST /api/teacher/media
		Response refusedResponse = upload(teacher, "image/jpeg", refused);
		long rowsAfterRefused = countRows("media_files");
		List<String> keysAfterRefused = storedKeys();
		List<String> tempAfterRefused = tempFiles();
		long usedAfterRefused = usedBytes(teacherA);
		Map<String, Response> responses = new LinkedHashMap<>();
		accepted.forEach((name, bytes) -> responses.put(name, upload(teacher, "image/jpeg", bytes)));

		// then the first four are 201 image/jpeg and are stored as uploaded
		for (Map.Entry<String, Response> entry : responses.entrySet()) {
			String name = entry.getKey();
			Response response = entry.getValue();
			assertEquals(201, response.statusCode(), name);
			assertEquals("image", response.jsonPath().getString("kind"), name);
			assertEquals("image/jpeg", response.jsonPath().getString("contentType"), name);
			MediaRow row = mediaRows().stream()
					.filter(r -> r.id().toString().equals(response.jsonPath().getString("id")))
					.findFirst().orElseThrow();
			assertArrayEquals(accepted.get(name), storedBytes(row.storageKey()), name);
		}
		// and the fifth is 415 with the body of an unknown type, nothing stored and usedBytes unchanged by it
		assertUnsupported("stray bytes to the end of the file", refusedResponse, unknownBody);
		assertEquals(0, rowsAfterRefused);
		assertEquals(List.of(), keysAfterRefused);
		assertEquals(List.of(), tempAfterRefused);
		assertEquals(0, usedAfterRefused);
	}
}
