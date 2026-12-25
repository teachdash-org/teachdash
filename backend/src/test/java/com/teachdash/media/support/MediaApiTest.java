package com.teachdash.media.support;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Value;

import com.teachdash.support.ApiTest;
import com.teachdash.support.TestPlans;

/**
 * Base of the media tests: a temp storage root, the test-profile limits (application-test.properties: image 1000, audio 2000,
 * multipart 2500 bytes), teachers on a tier with a library quota of 5000 bytes ({@link #newTeacherTier()}) and direct
 * creation of stored files, because the upload endpoint is not available to setup.
 */
public abstract class MediaApiTest extends ApiTest {

	/** A stored file under a key of the form ab/cd/uuid, as the storage writes it. */
	private static final Pattern STORED_KEY = Pattern
			.compile("[0-9a-f]{2}/[0-9a-f]{2}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}");

	@Value("${teachdash.media.dir}")
	private String mediaDir;

	@Override
	protected String newTeacherTier() {
		return TestPlans.QUOTA_5000;
	}

	@BeforeEach
	void emptyStorageRoot() throws IOException {
		Path root = Files.createDirectories(storageRoot());
		try (Stream<Path> paths = Files.walk(root)) {
			for (Path path : paths.sorted(Comparator.reverseOrder()).toList()) {
				if (!path.equals(root)) {
					Files.delete(path);
				}
			}
		}
	}

	protected Path storageRoot() {
		return Path.of(mediaDir);
	}

	/** Direct writes and reads of answer files and their links, on this test's storage root. */
	protected AnswerFiles answerFiles() {
		return new AnswerFiles(jdbc, clock, storageRoot());
	}

	/** The keys of the stored files (ab/cd/uuid), sorted. */
	protected List<String> storedKeys() {
		return regularFiles().filter(key -> STORED_KEY.matcher(key).matches()).toList();
	}

	/** Every other file under the root: the temp files of writes in progress or left behind, sorted. */
	protected List<String> tempFiles() {
		return regularFiles().filter(key -> !STORED_KEY.matcher(key).matches()).toList();
	}

	/** The bytes stored under the key. */
	protected byte[] storedBytes(String key) {
		try {
			return Files.readAllBytes(storageRoot().resolve(key));
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	/** A media_files row as stored, read by direct SQL. */
	public record MediaRow(
			UUID id,
			UUID teacherId,
			String kind,
			String contentType,
			long sizeBytes,
			String sha256,
			String storageKey,
			Instant createdAt) {
	}

	protected List<MediaRow> mediaRows() {
		return jdbc.sql("""
				select id, teacher_id, kind, content_type, size_bytes, sha256, storage_key, created_at
				from media_files order by created_at, id
				""")
				.query((rs, i) -> new MediaRow(
						rs.getObject("id", UUID.class),
						rs.getObject("teacher_id", UUID.class),
						rs.getString("kind"),
						rs.getString("content_type"),
						rs.getLong("size_bytes"),
						rs.getString("sha256"),
						rs.getString("storage_key"),
						rs.getTimestamp("created_at").toInstant()))
				.list();
	}

	/** The sum of size_bytes of the teacher's rows. */
	protected long usedBytes(UUID teacherId) {
		return jdbc.sql("select coalesce(sum(size_bytes), 0) from media_files where teacher_id = :teacher")
				.param("teacher", teacherId)
				.query(Long.class)
				.single();
	}

	/**
	 * Creates an image file for the teacher: the bytes are written under a new key in the storage layout and the
	 * row is inserted, both directly, without the upload endpoint and without the FileStorage bean.
	 */
	protected MediaRow createImageFile(UUID teacherId, byte[] content, String contentType) {
		return createStoredFile(teacherId, "image", contentType, content);
	}

	protected MediaRow createAudioFile(UUID teacherId, byte[] content, String contentType) {
		return createStoredFile(teacherId, "audio", contentType, content);
	}

	protected MediaRow createStoredFile(UUID teacherId, String kind, String contentType, byte[] content) {
		UUID id = UUID.randomUUID();
		UUID name = UUID.randomUUID();
		String hex = name.toString().replace("-", "");
		String key = hex.substring(0, 2) + "/" + hex.substring(2, 4) + "/" + name;
		Path target = storageRoot().resolve(key);
		try {
			Files.createDirectories(target.getParent());
			Files.write(target, content);
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
		Instant createdAt = Instant.now(clock);
		String sha256 = sha256Hex(content);
		jdbc.sql("""
				insert into media_files (id, teacher_id, kind, content_type, size_bytes, sha256, storage_key, created_at)
				values (:id, :teacher, :kind, :contentType, :size, :sha256, :key, :createdAt)
				""")
				.param("id", id)
				.param("teacher", teacherId)
				.param("kind", kind)
				.param("contentType", contentType)
				.param("size", (long) content.length)
				.param("sha256", sha256)
				.param("key", key)
				.param("createdAt", Timestamp.from(createdAt))
				.update();
		return new MediaRow(id, teacherId, kind, contentType, content.length, sha256, key, createdAt);
	}

	public static String sha256Hex(byte[] content) {
		try {
			return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(content));
		}
		catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException(e);
		}
	}

	private Stream<String> regularFiles() {
		try (Stream<Path> paths = Files.walk(storageRoot())) {
			return paths.filter(Files::isRegularFile)
					.map(path -> storageRoot().relativize(path).toString())
					.sorted()
					.toList()
					.stream();
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}
}
