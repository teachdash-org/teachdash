package com.teachdash.imports.support;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.awt.image.BufferedImage;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Stream;

import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Value;

import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/**
 * Base of the crop tests: the import base plus an emptied media root, the media_files rows and stored media files,
 * and the crop request. The media image limit is that of the test profile (1000 bytes); {@link ImportCropLargeApiTest}
 * raises it. The library quota is that of the teacher's tier, {@code pro} unless a subclass overrides it. Pages are
 * written directly, so they may be of any size.
 */
public abstract class ImportCropApiTest extends ImportApiTest {

	@Value("${teachdash.media.dir}")
	private String mediaDir;

	@BeforeEach
	void emptyMediaRoot() throws IOException {
		Path root = Files.createDirectories(mediaRoot());
		try (Stream<Path> paths = Files.walk(root)) {
			for (Path path : paths.sorted(Comparator.reverseOrder()).toList()) {
				if (!path.equals(root)) {
					Files.delete(path);
				}
			}
		}
	}

	protected Path mediaRoot() {
		return Path.of(mediaDir);
	}

	/** A media_files row as stored, read by direct SQL. */
	public record MediaRow(
			UUID id,
			UUID teacherId,
			String kind,
			String contentType,
			long sizeBytes,
			String storageKey) {
	}

	protected List<MediaRow> mediaRows() {
		return jdbc.sql("""
				select id, teacher_id, kind, content_type, size_bytes, storage_key from media_files
				order by created_at, id
				""")
				.query((rs, i) -> new MediaRow(
						rs.getObject("id", UUID.class),
						rs.getObject("teacher_id", UUID.class),
						rs.getString("kind"),
						rs.getString("content_type"),
						rs.getLong("size_bytes"),
						rs.getString("storage_key")))
				.list();
	}

	/** Every file under the media root, temp files too, as paths relative to it, sorted. */
	protected List<String> mediaFiles() {
		try (Stream<Path> paths = Files.walk(mediaRoot())) {
			return paths.filter(Files::isRegularFile)
					.map(path -> mediaRoot().relativize(path).toString())
					.sorted()
					.toList();
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	protected byte[] mediaBytes(String key) {
		try {
			return Files.readAllBytes(mediaRoot().resolve(key));
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	/** A library image of the given size for the teacher, written directly: fills the quota. */
	protected MediaRow createLibraryFile(UUID teacherId, int size) {
		UUID id = UUID.randomUUID();
		UUID name = UUID.randomUUID();
		String hex = name.toString().replace("-", "");
		String key = hex.substring(0, 2) + "/" + hex.substring(2, 4) + "/" + name;
		byte[] content = new byte[size];
		Path target = mediaRoot().resolve(key);
		try {
			Files.createDirectories(target.getParent());
			Files.write(target, content);
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
		jdbc.sql("""
				insert into media_files (id, teacher_id, kind, content_type, size_bytes, sha256, storage_key, created_at)
				values (:id, :teacher, 'image', 'image/png', :size, :sha256, :key, :createdAt)
				""")
				.param("id", id)
				.param("teacher", teacherId)
				.param("size", (long) size)
				.param("sha256", sha256Hex(content))
				.param("key", key)
				.param("createdAt", Timestamp.from(Instant.now(clock)))
				.update();
		return new MediaRow(id, teacherId, "image", "image/png", size, key);
	}

	protected static String cropPath(Object importId, Object n) {
		return IMPORTS + "/" + importId + "/pages/" + n + "/crop";
	}

	/** The request body, with the numbers written into the JSON exactly as given. */
	protected static String rect(String x, String y, String width, String height) {
		return "{\"rect\":{\"x\":" + x + ",\"y\":" + y + ",\"width\":" + width + ",\"height\":" + height + "}}";
	}

	/** Crops page 1 of the import. */
	protected static Response crop(TestClient client, UUID importId, String body) {
		return client.post(cropPath(importId, 1), body);
	}

	/** The stored file of a 201 crop answer, found through its media_files row. */
	protected byte[] cropped(Response response) {
		assertEquals(201, response.statusCode(), response.asString());
		UUID id = UUID.fromString(response.jsonPath().getString("id"));
		MediaRow row = mediaRows().stream().filter(candidate -> candidate.id().equals(id)).findFirst().orElseThrow();
		assertEquals("image/jpeg", row.contentType());
		byte[] bytes = mediaBytes(row.storageKey());
		assertArrayEquals(new byte[] { (byte) 0xFF, (byte) 0xD8, (byte) 0xFF }, Arrays.copyOf(bytes, 3));
		assertEquals(row.sizeBytes(), bytes.length);
		return bytes;
	}

	protected void assertCroppedSize(int width, int height, Response response) {
		BufferedImage image = CropFixtures.decode(cropped(response));
		assertEquals(width + "x" + height, image.getWidth() + "x" + image.getHeight());
	}

	/** A 400 with exactly these errors, given as field, code pairs in order. */
	protected static void assertInvalid(Response response, String... fieldsAndCodes) {
		assertProblem(response, 400, "VALIDATION_FAILED");
		List<Map<String, String>> expected = new ArrayList<>();
		for (int i = 0; i < fieldsAndCodes.length; i += 2) {
			expected.add(Map.of("field", fieldsAndCodes[i], "code", fieldsAndCodes[i + 1]));
		}
		assertEquals(expected, response.jsonPath().getList("errors"), response.asString());
	}

	protected static void assertProblem(Response response, int status, String code) {
		assertEquals(status, response.statusCode(), response.asString());
		assertEquals(code, response.jsonPath().getString("code"), response.asString());
	}

	/** A problem with the status and code and no errors list. */
	protected static void assertProblemWithoutErrors(Response response, int status, String code) {
		assertProblem(response, status, code);
		assertNull(response.jsonPath().get("errors"), response.asString());
	}

	protected void assertNothingStored() {
		assertEquals(List.of(), mediaRows());
		assertEquals(List.of(), mediaFiles());
	}
}
