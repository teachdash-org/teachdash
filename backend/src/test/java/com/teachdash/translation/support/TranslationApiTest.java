package com.teachdash.translation.support;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;

import io.restassured.response.Response;

import tools.jackson.databind.json.JsonMapper;

import com.teachdash.studentcontent.support.StudentContentApiTest;
import com.teachdash.support.FakeLlmClient;
import com.teachdash.support.TestClient;

/**
 * Base of the translation tests: the scripted provider, items with their courses and lessons created directly, and
 * the two translate requests.
 */
@Import({ FakeLlmClient.class, RestartedApplication.class })
public abstract class TranslationApiTest extends StudentContentApiTest {

	private static final JsonMapper JSON = JsonMapper.builder().build();

	@Autowired
	protected FakeLlmClient llm;

	@BeforeEach
	void resetProvider() {
		llm.reset();
	}

	/** An item with everything above it. */
	public record Item(
			UUID teacherId,
			UUID courseId,
			UUID lessonId,
			UUID partId,
			UUID itemId) {

		public String studentPath() {
			return TranslationApiTest.studentPath(courseId, lessonId, itemId);
		}

		public String teacherPath() {
			return TranslationApiTest.teacherPath(courseId, lessonId, partId, itemId);
		}
	}

	protected static String studentPath(Object courseId, Object lessonId, Object itemId) {
		return "/api/student/courses/" + courseId + "/lessons/" + lessonId + "/items/" + itemId + "/translate";
	}

	protected static String teacherPath(Object courseId, Object lessonId, Object partId, Object itemId) {
		return "/api/teacher/courses/" + courseId + "/lessons/" + lessonId + "/parts/" + partId + "/items/" + itemId
				+ "/translate";
	}

	/** The request body; a null value is sent as JSON null. */
	protected static Map<String, Object> body(String selection, String context) {
		Map<String, Object> body = new HashMap<>();
		body.put("selection", selection);
		body.put("context", context);
		return body;
	}

	protected static Response translate(TestClient client, String path, String selection, String context) {
		return client.post(path, body(selection, context));
	}

	protected static String theory(String text) {
		return JSON.writeValueAsString(Map.of("text", text));
	}

	/** A teacher with the given native language who can sign in with {@code loggedInAs(email)}. */
	protected UUID teacher(String email, String nativeLanguage) {
		return createTeacher(email, TEACHER_PASSWORD, nativeLanguage);
	}

	/** A student of the teacher with the given name and native language. */
	protected UUID student(UUID teacherId, String name, String email, String nativeLanguage) {
		UUID id = createUser("STUDENT", name, email, "student-pass-1", true, nativeLanguage);
		assignStudent(teacherId, id);
		return id;
	}

	/** A new lesson at the end of the course, with one part holding the one item; open to nobody. */
	protected Item item(UUID teacherId, UUID courseId, String type, String title, String payload) {
		int position = (int) countLessons(courseId) + 1;
		UUID lessonId = createLesson(teacherId, courseId, "Lesson " + position, position);
		UUID partId = createPart(teacherId, lessonId, "Part", 1);
		UUID itemId = createItem(teacherId, partId, type, payload, 1, title);
		return new Item(teacherId, courseId, lessonId, partId, itemId);
	}

	/** Another item at the end of the same part. */
	protected Item sibling(Item first, String type, String title, String payload) {
		int position = (int) countItems(first.partId()) + 1;
		UUID itemId = createItem(first.teacherId(), first.partId(), type, payload, position, title);
		return new Item(first.teacherId(), first.courseId(), first.lessonId(), first.partId(), itemId);
	}

	/** Assigns the course to the student, if it is not yet, and opens the item's lesson. */
	protected void open(Item item, UUID studentId) {
		boolean assigned = readAssignments().stream()
				.anyMatch(row -> row.courseId().equals(item.courseId()) && row.studentId().equals(studentId));
		if (!assigned) {
			assignCourse(item.courseId(), studentId);
		}
		createAccess(item.courseId(), studentId, item.lessonId());
	}

	/** Moves the test clock to the given instant; sessions created before may have expired. */
	protected void setClock(Instant target) {
		testClock().advance(Duration.between(clock.instant(), target));
	}

	/**
	 * The cache key as documented, independent of production code: SHA-256 over the prompt version, source, target,
	 * model, selection and context, each as its UTF-8 byte length (4 bytes) followed by its bytes.
	 */
	protected static byte[] expectedKey(String source, String target, String model, String selection,
			String context) {
		return hashed("2", source, target, model, selection, context);
	}

	/** The key of the prompt before it had a version: the same fields without one. */
	protected static byte[] previousKey(String source, String target, String model, String selection,
			String context) {
		return hashed(source, target, model, selection, context);
	}

	private static byte[] hashed(String... fields) {
		try {
			MessageDigest digest = MessageDigest.getInstance("SHA-256");
			for (String field : fields) {
				byte[] bytes = field.getBytes(StandardCharsets.UTF_8);
				digest.update(ByteBuffer.allocate(4).putInt(bytes.length).array());
				digest.update(bytes);
			}
			return digest.digest();
		}
		catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException(e);
		}
	}

	protected void insertCached(byte[] key, String translation, Instant createdAt) {
		jdbc.sql("insert into translation_cache (key_hash, translation, created_at) values (:key, :text, :created)")
				.param("key", key)
				.param("text", translation)
				.param("created", Timestamp.from(createdAt))
				.update();
	}

	/** A translation_cache row as stored; the key as lower-case hex. */
	public record CacheRow(
			String keyHash,
			String translation,
			Instant createdAt) {
	}

	protected List<CacheRow> cacheRows() {
		return jdbc.sql("""
				select encode(key_hash, 'hex') as key_hash, translation, created_at
				from translation_cache order by created_at, translation
				""")
				.query((rs, i) -> new CacheRow(
						rs.getString("key_hash"),
						rs.getString("translation"),
						rs.getTimestamp("created_at").toInstant()))
				.list();
	}

	/** The UTC day of the test clock. */
	protected LocalDate today() {
		return LocalDate.ofInstant(clock.instant(), ZoneOffset.UTC);
	}

	/** Sets the counted calls of the user on the day. */
	protected void setCalls(UUID userId, LocalDate day, int calls) {
		jdbc.sql("""
				insert into translation_usage (user_id, day, calls) values (:user, :day, :calls)
				on conflict (user_id, day) do update set calls = excluded.calls
				""")
				.param("user", userId)
				.param("day", day)
				.param("calls", calls)
				.update();
	}

	/** The counted calls of the user on the day, 0 without a row. */
	protected int calls(UUID userId, LocalDate day) {
		return jdbc.sql("""
				select coalesce(sum(calls), 0)::int from translation_usage where user_id = :user and day = :day
				""")
				.param("user", userId)
				.param("day", day)
				.query(Integer.class)
				.single();
	}
}
