package com.teachdash.support;

import static org.hamcrest.MatcherAssert.assertThat;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.lessThanOrEqualTo;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.session.FindByIndexNameSessionRepository;
import org.springframework.session.jdbc.JdbcIndexedSessionRepository;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.ActiveProfiles;
import org.testcontainers.postgresql.PostgreSQLContainer;

import io.restassured.response.Response;

/** Real app on a random port, shared Postgres container, tables emptied before each test. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "APP_BASE_URL="
		+ ApiTest.APP_BASE_URL)
@Import({ TestClockConfig.class, RecordingMailSender.class })
@ActiveProfiles("test")
public abstract class ApiTest {

	protected static final String APP_BASE_URL = "http://localhost:5173";

	private static final SecureRandom RANDOM = new SecureRandom();

	private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");

	/** One media directory per JVM; the media tests empty it before each test and touch nothing else. */
	private static final String MEDIA_DIR = createTempDir("teachdash-media-test-");

	/** One import directory per JVM, beside the media one; the import tests empty it before each test. */
	private static final String IMPORT_DIR = createTempDir("teachdash-import-test-");

	/** One render work directory per JVM, so a test never sees the run directories of another process. */
	private static final String RENDER_WORK_DIR = createTempDir("teachdash-render-test-");

	private static String createTempDir(String prefix) {
		try {
			Path dir = Files.createTempDirectory(prefix);
			Runtime.getRuntime().addShutdownHook(new Thread(() -> deleteRecursively(dir)));
			return dir.toString();
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	private static void deleteRecursively(Path dir) {
		try (var paths = Files.walk(dir)) {
			paths.sorted(java.util.Comparator.reverseOrder()).forEach(path -> path.toFile().delete());
		}
		catch (IOException e) {
			// best effort at JVM exit
		}
	}

	static {
		// every cached Spring context keeps its own pool; appended so the Testcontainers flags stay
		var command = new ArrayList<>(List.of(POSTGRES.getCommandParts()));
		command.addAll(List.of("-c", "max_connections=300"));
		POSTGRES.setCommand(command.toArray(String[]::new));
		POSTGRES.start(); // stopped by Testcontainers' Ryuk when the JVM exits
	}

	@DynamicPropertySource
	static void database(DynamicPropertyRegistry registry) {
		registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
		registry.add("spring.datasource.username", POSTGRES::getUsername);
		registry.add("spring.datasource.password", POSTGRES::getPassword);
		registry.add("teachdash.media.dir", () -> MEDIA_DIR);
		registry.add("teachdash.import.dir", () -> IMPORT_DIR);
		registry.add("teachdash.import.render.work-dir", () -> RENDER_WORK_DIR);
	}

	// low cost keeps tests fast; the app's delegating encoder verifies the {bcrypt} prefix
	private static final PasswordEncoder PASSWORD_ENCODER = new BCryptPasswordEncoder(4);

	@LocalServerPort
	protected int port;

	@Autowired
	protected JdbcClient jdbc;

	@Autowired
	protected Clock clock;

	@Autowired
	private JdbcIndexedSessionRepository sessions;

	/** 429 with code RATE_LIMITED and a Retry-After header between 1 and 600; returns the header value. */
	protected static long assertRateLimitedWithRetryAfter(Response response) {
		response.then().statusCode(429).body("code", equalTo("RATE_LIMITED"));
		long retryAfter = Long.parseLong(response.header("Retry-After"));
		assertThat(retryAfter, greaterThanOrEqualTo(1L));
		assertThat(retryAfter, lessThanOrEqualTo(600L));
		return retryAfter;
	}

	protected MutableClock testClock() {
		return (MutableClock) clock;
	}

	@BeforeEach
	void resetClock() {
		testClock().reset();
	}

	@BeforeEach
	void cleanDatabase() {
		List<String> tables = jdbc.sql("""
				select table_name from information_schema.tables
				where table_schema = 'public' and table_type = 'BASE TABLE'
				  and table_name not in ('flyway_schema_history', 'languages', 'plans')
				order by table_name
				""").query(String.class).list();
		if (!tables.isEmpty()) {
			jdbc.sql("truncate table " + String.join(", ", tables) + " restart identity cascade")
					.update();
		}
		// plans is not truncated: the test tiers go once no stored plan names them
		jdbc.sql("delete from plans where code like 'test-%'").update();
	}

	protected TestClient newClient() {
		return new TestClient(port);
	}

	/** A client for another running instance of the application, such as one started with other properties. */
	protected TestClient newClientOn(int serverPort) {
		return new TestClient(serverPort);
	}

	protected long countRows(String table) {
		return jdbc.sql("select count(*) from " + table).query(Long.class).single();
	}

	protected static String tokenFrom(String link) {
		return link.substring(link.indexOf("token=") + "token=".length());
	}

	/** Password null means "not set yet". */
	protected UUID createUser(
			String role,
			String name,
			String email,
			String password,
			boolean active) {
		return createUser(role, name, email, password, active, "en");
	}

	/** The language is stored for students and teachers; an admin must not have one. */
	protected UUID createUser(
			String role,
			String name,
			String email,
			String password,
			boolean active,
			String nativeLanguage) {
		return createUser(UUID.randomUUID(), role, name, email, password, active, nativeLanguage);
	}

	protected UUID createUser(
			UUID id,
			String role,
			String name,
			String email,
			String password,
			boolean active,
			String nativeLanguage) {
		jdbc.sql("""
				insert into users (id, email, name, role, password_hash, time_zone, active, created_at, native_language)
				values (:id, :email, :name, :role, :hash, 'UTC', :active, :now, :language)
				""")
				.param("language", "ADMIN".equals(role) ? null : nativeLanguage)
				.param("id", id)
				.param("email", email)
				.param("name", name)
				.param("role", role)
				.param("hash", password == null ? null : "{bcrypt}" + PASSWORD_ENCODER.encode(password))
				.param("active", active)
				.param("now", Timestamp.from(Instant.now(clock)))
				.update();
		// a teacher has a stored plan, as one created by the application has
		if ("TEACHER".equals(role)) {
			testPlans().set(id, newTeacherTier());
		}
		return id;
	}

	/** The tier that {@code createUser} puts a new teacher on. */
	protected String newTeacherTier() {
		return "pro";
	}

	protected TestPlans testPlans() {
		return new TestPlans(jdbc, clock);
	}

	protected UUID createAdmin(String email, String password) {
		return createUser("ADMIN", "Admin", email, password, true);
	}

	protected UUID createTeacher(String email, String password) {
		return createUser("TEACHER", "Teacher", email, password, true);
	}

	protected UUID createStudent(String email, String password) {
		return createUser("STUDENT", "Student", email, password, true);
	}

	protected UUID createStudent(String email, String password, String nativeLanguage) {
		return createUser("STUDENT", "Student", email, password, true, nativeLanguage);
	}

	protected UUID createTeacher(String email, String password, String nativeLanguage) {
		return createUser("TEACHER", "Teacher", email, password, true, nativeLanguage);
	}

	/** The stored native language of any user; null for an admin. */
	protected String userLanguage(UUID id) {
		return jdbc.sql("select native_language from users where id = :id")
				.param("id", id)
				.query(String.class)
				.optional()
				.orElse(null);
	}

	protected String studentLanguage(UUID id) {
		return jdbc.sql("select native_language from users where id = :id")
				.param("id", id)
				.query(String.class)
				.single();
	}

	protected void assignStudent(UUID teacherId, UUID studentId) {
		jdbc.sql("""
				insert into teacher_students (teacher_id, student_id, created_at)
				values (:teacher, :student, :now)
				""")
				.param("teacher", teacherId)
				.param("student", studentId)
				.param("now", Timestamp.from(Instant.now(clock)))
				.update();
	}

	/** Inserts the teacher's join link directly and returns its token. */
	protected String createJoinLink(UUID teacherId) {
		byte[] bytes = new byte[32];
		RANDOM.nextBytes(bytes);
		String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
		jdbc.sql("""
				insert into teacher_join_links (teacher_id, token, created_at)
				values (:teacher, :token, :now)
				""")
				.param("teacher", teacherId)
				.param("token", token)
				.param("now", Timestamp.from(Instant.now(clock)))
				.update();
		return token;
	}

	/** The teacher's current join link token, or empty when there is no link. */
	protected Optional<String> findJoinLinkToken(UUID teacherId) {
		return jdbc.sql("select token from teacher_join_links where teacher_id = :teacher")
				.param("teacher", teacherId)
				.query(String.class)
				.optional();
	}

	/** Inserts a course directly; created_at and updated_at are both the current clock time. */
	protected UUID createCourse(
			UUID teacherId,
			String title,
			String instructionLanguage,
			String targetLanguage) {
		UUID id = UUID.randomUUID();
		Timestamp now = Timestamp.from(Instant.now(clock));
		jdbc.sql("""
				insert into courses (id, teacher_id, title, instruction_language, target_language, created_at, updated_at)
				values (:id, :teacher, :title, :instruction, :target, :now, :now)
				""")
				.param("id", id)
				.param("teacher", teacherId)
				.param("title", title)
				.param("instruction", instructionLanguage)
				.param("target", targetLanguage)
				.param("now", now)
				.update();
		return id;
	}

	/** Inserts a course directly with the given id and creation time; updated_at equals created_at. */
	protected UUID createCourse(
			UUID id,
			UUID teacherId,
			String title,
			String instructionLanguage,
			String targetLanguage,
			Instant createdAt) {
		Timestamp created = Timestamp.from(createdAt);
		jdbc.sql("""
				insert into courses (id, teacher_id, title, instruction_language, target_language, created_at, updated_at)
				values (:id, :teacher, :title, :instruction, :target, :created, :created)
				""")
				.param("id", id)
				.param("teacher", teacherId)
				.param("title", title)
				.param("instruction", instructionLanguage)
				.param("target", targetLanguage)
				.param("created", created)
				.update();
		return id;
	}

	protected UUID createCourse(
			UUID teacherId,
			String title,
			String instructionLanguage,
			String targetLanguage,
			Instant createdAt) {
		return createCourse(UUID.randomUUID(), teacherId, title, instructionLanguage, targetLanguage, createdAt);
	}

	/** A course row as stored, read by direct SQL. */
	public record CourseRow(
			UUID teacherId,
			String title,
			String instructionLanguage,
			String targetLanguage,
			Instant createdAt,
			Instant updatedAt) {
	}

	protected CourseRow readCourse(UUID id) {
		return jdbc.sql("""
				select teacher_id, title, instruction_language, target_language, created_at, updated_at
				from courses where id = :id
				""")
				.param("id", id)
				.query((rs, i) -> new CourseRow(
						rs.getObject("teacher_id", UUID.class),
						rs.getString("title"),
						rs.getString("instruction_language"),
						rs.getString("target_language"),
						rs.getTimestamp("created_at").toInstant(),
						rs.getTimestamp("updated_at").toInstant()))
				.single();
	}

	protected long countCourses(UUID teacherId) {
		return jdbc.sql("select count(*) from courses where teacher_id = :teacher")
				.param("teacher", teacherId)
				.query(Long.class)
				.single();
	}

	/** Inserts a course assignment directly for the course's teacher, created at the current clock time. */
	protected void assignCourse(UUID courseId, UUID studentId) {
		assignCourse(courseId, studentId, Instant.now(clock));
	}

	protected void assignCourse(UUID courseId, UUID studentId, Instant createdAt) {
		jdbc.sql("""
				insert into course_assignments (course_id, student_id, teacher_id, created_at)
				select id, :student, teacher_id, :created from courses where id = :course
				""")
				.param("course", courseId)
				.param("student", studentId)
				.param("created", Timestamp.from(createdAt))
				.update();
	}

	/** A course assignment row as stored, read by direct SQL. */
	public record AssignmentRow(
			UUID courseId,
			UUID studentId,
			UUID teacherId,
			Instant createdAt) {
	}

	protected List<AssignmentRow> readAssignments() {
		return jdbc.sql("""
				select course_id, student_id, teacher_id, created_at
				from course_assignments order by created_at, course_id, student_id
				""")
				.query((rs, i) -> new AssignmentRow(
						rs.getObject("course_id", UUID.class),
						rs.getObject("student_id", UUID.class),
						rs.getObject("teacher_id", UUID.class),
						rs.getTimestamp("created_at").toInstant()))
				.list();
	}

	/** Inserts a lesson into a course directly; both times are the current clock time. */
	protected UUID createLesson(UUID teacherId, UUID courseId, String title, int position) {
		return createLesson(teacherId, courseId, title, position, Instant.now(clock));
	}

	protected UUID createLesson(
			UUID teacherId,
			UUID courseId,
			String title,
			int position,
			Instant createdAt) {
		UUID id = UUID.randomUUID();
		Timestamp created = Timestamp.from(createdAt);
		jdbc.sql("""
				insert into lessons (id, teacher_id, title, created_at, updated_at, course_id, position)
				values (:id, :teacher, :title, :created, :created, :course, :position)
				""")
				.param("id", id)
				.param("teacher", teacherId)
				.param("title", title)
				.param("created", created)
				.param("course", courseId)
				.param("position", position)
				.update();
		return id;
	}

	protected long countLessons(UUID courseId) {
		return jdbc.sql("select count(*) from lessons where course_id = :course")
				.param("course", courseId)
				.query(Long.class)
				.single();
	}

	/** The positions of the course's lessons, ascending. */
	protected List<Integer> lessonPositions(UUID courseId) {
		return jdbc.sql("select position from lessons where course_id = :course order by position")
				.param("course", courseId)
				.query(Integer.class)
				.list();
	}

	/** Inserts a part into a lesson directly; both times are the current clock time. */
	protected UUID createPart(UUID teacherId, UUID lessonId, String title, int position) {
		UUID id = UUID.randomUUID();
		Timestamp now = Timestamp.from(Instant.now(clock));
		jdbc.sql("""
				insert into parts (id, teacher_id, lesson_id, title, position, created_at, updated_at)
				values (:id, :teacher, :lesson, :title, :position, :now, :now)
				""")
				.param("id", id)
				.param("teacher", teacherId)
				.param("lesson", lessonId)
				.param("title", title)
				.param("position", position)
				.param("now", now)
				.update();
		return id;
	}

	/** Sets the hidden flag of the part directly, so that setup does not depend on the endpoint. */
	protected void hidePart(UUID partId) {
		jdbc.sql("update parts set hidden = true where id = :id").param("id", partId).update();
	}

	/** Clears the hidden flag of the part directly, for a later "the teacher shows the part". */
	protected void showPart(UUID partId) {
		jdbc.sql("update parts set hidden = false where id = :id").param("id", partId).update();
	}

	/** The stored hidden flag of the part. */
	protected boolean isPartHidden(UUID partId) {
		return jdbc.sql("select hidden from parts where id = :id")
				.param("id", partId)
				.query(Boolean.class)
				.single();
	}

	/** Every part row with everything a teacher write can change, for comparing before and after. */
	protected List<String> partSnapshot() {
		return jdbc.sql("""
				select concat_ws('|', id, lesson_id, title, position, hidden, updated_at)
				from parts order by id
				""")
				.query(String.class)
				.list();
	}

	protected long countParts(UUID lessonId) {
		return jdbc.sql("select count(*) from parts where lesson_id = :lesson")
				.param("lesson", lessonId)
				.query(Long.class)
				.single();
	}

	/** The positions of the lesson's parts, ascending. */
	protected List<Integer> partPositions(UUID lessonId) {
		return jdbc.sql("select position from parts where lesson_id = :lesson order by position")
				.param("lesson", lessonId)
				.query(Integer.class)
				.list();
	}

	/** Inserts an item into a part directly: version 1, both times the clock time. */
	protected UUID createItem(UUID teacherId, UUID partId, String type, String payloadJson, int position) {
		return createItem(teacherId, partId, type, payloadJson, position, 1);
	}

	/** Inserts an item into a part directly with the given title: version 1, both times the clock time. */
	protected UUID createItem(UUID teacherId, UUID partId, String type, String payloadJson, int position,
			String title) {
		return createItem(teacherId, partId, type, title, payloadJson, position, 1);
	}

	/** Inserts an item into a part directly with the given version; both times are the clock time. */
	protected UUID createItem(
			UUID teacherId,
			UUID partId,
			String type,
			String payloadJson,
			int position,
			long version) {
		return createItem(teacherId, partId, type, null, payloadJson, position, version);
	}

	/** Inserts an item into a part directly with the given title and version; both times are the clock time. */
	protected UUID createItem(
			UUID teacherId,
			UUID partId,
			String type,
			String title,
			String payloadJson,
			int position,
			long version) {
		UUID id = UUID.randomUUID();
		Timestamp now = Timestamp.from(Instant.now(clock));
		jdbc.sql("""
				insert into items (id, teacher_id, part_id, type, title, payload, version, position, created_at, updated_at)
				values (:id, :teacher, :part, :type, :title, cast(:payload as jsonb), :version, :position, :now, :now)
				""")
				.param("id", id)
				.param("teacher", teacherId)
				.param("part", partId)
				.param("type", type)
				.param("title", title)
				.param("payload", payloadJson)
				.param("version", version)
				.param("position", position)
				.param("now", now)
				.update();
		return id;
	}

	/** Sets the teacher-only flag of the item directly, so that setup does not depend on the endpoint. */
	protected void hideItem(UUID itemId) {
		jdbc.sql("update items set teacher_only = true where id = :id").param("id", itemId).update();
	}

	/** The stored teacher-only flag of the item. */
	protected boolean isHidden(UUID itemId) {
		return jdbc.sql("select teacher_only from items where id = :id")
				.param("id", itemId)
				.query(Boolean.class)
				.single();
	}

	/** Sets the hint of the item directly, so that setup does not depend on the endpoint. */
	protected void setHint(UUID itemId, String hint) {
		jdbc.sql("update items set hint = :hint where id = :id").param("hint", hint).param("id", itemId).update();
	}

	/** The stored hint of the item; null when it has none. */
	protected String storedHint(UUID itemId) {
		return jdbc.sql("select hint from items where id = :id")
				.param("id", itemId)
				.query((rs, i) -> Optional.ofNullable(rs.getString("hint")))
				.single()
				.orElse(null);
	}

	/** Sets or clears (null) the attempt limit of the item directly, so that setup does not depend on the endpoint. */
	protected void setMaxAttempts(UUID itemId, Integer maxAttempts) {
		jdbc.sql("update items set max_attempts = :max where id = :id")
				.param("max", maxAttempts, java.sql.Types.SMALLINT)
				.param("id", itemId)
				.update();
	}

	/** The stored attempt limit of the item; null when it has none. */
	protected Integer storedMaxAttempts(UUID itemId) {
		return jdbc.sql("select max_attempts from items where id = :id")
				.param("id", itemId)
				.query((rs, i) -> Optional.ofNullable(rs.getObject("max_attempts", Integer.class)))
				.single()
				.orElse(null);
	}

	/** Sets the attempt counter of the stored answer directly; the answer must exist. */
	protected void setAttempts(UUID studentId, UUID itemId, int attempts) {
		int rows = jdbc.sql("update answers set attempts = :attempts where student_id = :student and item_id = :item")
				.param("attempts", attempts)
				.param("student", studentId)
				.param("item", itemId)
				.update();
		if (rows != 1) {
			throw new IllegalStateException("no stored answer to set the counter of");
		}
	}

	/** The stored attempt counter of the answer; the answer must exist. */
	protected int storedAttempts(UUID studentId, UUID itemId) {
		return jdbc.sql("select attempts from answers where student_id = :student and item_id = :item")
				.param("student", studentId)
				.param("item", itemId)
				.query(Integer.class)
				.single();
	}

	/** Sets the proposed-answers flag directly, so that setup does not depend on the endpoint or the draft. */
	protected void setAnswersSuggested(UUID itemId, boolean suggested) {
		jdbc.sql("update items set answers_suggested = :suggested where id = :id")
				.param("suggested", suggested)
				.param("id", itemId)
				.update();
	}

	/** The stored proposed-answers flag of the item. */
	protected boolean storedAnswersSuggested(UUID itemId) {
		return jdbc.sql("select answers_suggested from items where id = :id")
				.param("id", itemId)
				.query(Boolean.class)
				.single();
	}

	/** The {@code answersSuggested} of an item of a response; "missing" when absent, never taken for false. */
	protected static Object answersSuggestedIn(java.util.Map<?, ?> item) {
		return item.containsKey("answersSuggested") ? item.get("answersSuggested") : "missing";
	}

	/** Every item row with everything a teacher write can change, for comparing before and after. */
	protected List<String> itemSnapshot() {
		return jdbc.sql("""
				select concat_ws('|', id, part_id, teacher_only, version, position, title, payload::text, updated_at,
				                 answers_suggested)
				from items order by id
				""")
				.query(String.class)
				.list();
	}

	protected long countItems(UUID partId) {
		return jdbc.sql("select count(*) from items where part_id = :part")
				.param("part", partId)
				.query(Long.class)
				.single();
	}

	/** The positions of the part's items, ascending. */
	protected List<Integer> itemPositions(UUID partId) {
		return jdbc.sql("select position from items where part_id = :part order by position")
				.param("part", partId)
				.query(Integer.class)
				.list();
	}

	/** An item row as stored; the payload is the jsonb text as Postgres prints it. */
	public record ItemRow(
			UUID teacherId,
			UUID partId,
			String type,
			String title,
			String payload,
			long version,
			int position,
			Instant createdAt,
			Instant updatedAt) {
	}

	protected ItemRow readItem(UUID id) {
		return jdbc.sql("""
				select teacher_id, part_id, type, title, payload::text as payload, version, position,
				       created_at, updated_at
				from items where id = :id
				""")
				.param("id", id)
				.query((rs, i) -> new ItemRow(
						rs.getObject("teacher_id", UUID.class),
						rs.getObject("part_id", UUID.class),
						rs.getString("type"),
						rs.getString("title"),
						rs.getString("payload"),
						rs.getLong("version"),
						rs.getInt("position"),
						rs.getTimestamp("created_at").toInstant(),
						rs.getTimestamp("updated_at").toInstant()))
				.single();
	}

	protected Instant readPartUpdatedAt(UUID partId) {
		return jdbc.sql("select updated_at from parts where id = :id")
				.param("id", partId)
				.query((rs, i) -> rs.getTimestamp("updated_at").toInstant())
				.single();
	}

	protected Instant readLessonUpdatedAt(UUID lessonId) {
		return jdbc.sql("select updated_at from lessons where id = :id")
				.param("id", lessonId)
				.query((rs, i) -> rs.getTimestamp("updated_at").toInstant())
				.single();
	}

	/** A student account with the given id that belongs to the teacher. */
	protected UUID insertOwnStudent(UUID id, UUID teacherId, String name, String email) {
		createUser(id, "STUDENT", name, email, null, true, "en");
		assignStudent(teacherId, id);
		return id;
	}

	protected UUID insertOwnStudent(UUID teacherId, String name, String email) {
		return insertOwnStudent(UUID.randomUUID(), teacherId, name, email);
	}

	/** Inserts a group directly, created at the current clock time. */
	protected UUID insertGroup(UUID teacherId, String name) {
		return insertGroup(teacherId, name, Instant.now(clock));
	}

	protected UUID insertGroup(UUID teacherId, String name, Instant createdAt) {
		UUID id = UUID.randomUUID();
		jdbc.sql("""
				insert into student_groups (id, teacher_id, name, created_at)
				values (:id, :teacher, :name, :created)
				""")
				.param("id", id)
				.param("teacher", teacherId)
				.param("name", name)
				.param("created", Timestamp.from(createdAt))
				.update();
		return id;
	}

	/** Inserts a membership directly for the group's teacher, who must have the student. */
	protected void insertGroupMember(UUID groupId, UUID studentId) {
		insertGroupMember(groupId, studentId, Instant.now(clock));
	}

	protected void insertGroupMember(UUID groupId, UUID studentId, Instant createdAt) {
		jdbc.sql("""
				insert into student_group_members (group_id, student_id, teacher_id, created_at)
				select id, :student, teacher_id, :created from student_groups where id = :group
				""")
				.param("group", groupId)
				.param("student", studentId)
				.param("created", Timestamp.from(createdAt))
				.update();
	}

	/** A group row as stored, read by direct SQL. */
	public record GroupRow(
			UUID id,
			UUID teacherId,
			String name,
			Instant createdAt) {
	}

	/** Every stored group, ordered by id. */
	protected List<GroupRow> readGroups() {
		return jdbc.sql("select id, teacher_id, name, created_at from student_groups order by id")
				.query((rs, i) -> new GroupRow(
						rs.getObject("id", UUID.class),
						rs.getObject("teacher_id", UUID.class),
						rs.getString("name"),
						rs.getTimestamp("created_at").toInstant()))
				.list();
	}

	protected List<GroupRow> readGroups(UUID teacherId) {
		return readGroups().stream().filter(group -> group.teacherId().equals(teacherId)).toList();
	}

	/** A membership row as stored, read by direct SQL. */
	public record GroupMemberRow(
			UUID groupId,
			UUID studentId,
			UUID teacherId,
			Instant createdAt) {
	}

	/** Every stored membership, ordered by group and student. */
	protected List<GroupMemberRow> readGroupMembers() {
		return jdbc.sql("""
				select group_id, student_id, teacher_id, created_at
				from student_group_members order by group_id, student_id
				""")
				.query((rs, i) -> new GroupMemberRow(
						rs.getObject("group_id", UUID.class),
						rs.getObject("student_id", UUID.class),
						rs.getObject("teacher_id", UUID.class),
						rs.getTimestamp("created_at").toInstant()))
				.list();
	}

	/** Records a course for a group directly, both of the same teacher, assigned at the current clock time. */
	protected void insertGroupCourse(UUID groupId, UUID courseId) {
		insertGroupCourse(groupId, courseId, Instant.now(clock));
	}

	protected void insertGroupCourse(UUID groupId, UUID courseId, Instant assignedAt) {
		jdbc.sql("""
				insert into group_courses (group_id, course_id, teacher_id, assigned_at)
				select id, :course, teacher_id, :assigned from student_groups where id = :group
				""")
				.param("group", groupId)
				.param("course", courseId)
				.param("assigned", Timestamp.from(assignedAt))
				.update();
	}

	/** Records a lesson as open for a group directly; the lesson's course must be recorded for the group. */
	protected void insertGroupLesson(UUID groupId, UUID lessonId) {
		jdbc.sql("""
				insert into group_lesson_access (group_id, course_id, lesson_id)
				select :group, course_id, id from lessons where id = :lesson
				""")
				.param("group", groupId)
				.param("lesson", lessonId)
				.update();
	}

	/** A group course record as stored, read by direct SQL. */
	public record GroupCourseRow(
			UUID groupId,
			UUID courseId,
			UUID teacherId,
			Instant assignedAt) {
	}

	/** Every stored group course record, ordered by group and course. */
	protected List<GroupCourseRow> readGroupCourses() {
		return jdbc.sql("""
				select group_id, course_id, teacher_id, assigned_at
				from group_courses order by group_id, course_id
				""")
				.query((rs, i) -> new GroupCourseRow(
						rs.getObject("group_id", UUID.class),
						rs.getObject("course_id", UUID.class),
						rs.getObject("teacher_id", UUID.class),
						rs.getTimestamp("assigned_at").toInstant()))
				.list();
	}

	/** A group lesson record as stored, read by direct SQL. */
	public record GroupLessonRow(
			UUID groupId,
			UUID courseId,
			UUID lessonId) {
	}

	/** Every stored group lesson record, ordered by group and lesson. */
	protected List<GroupLessonRow> readGroupLessons() {
		return jdbc.sql("""
				select group_id, course_id, lesson_id
				from group_lesson_access order by group_id, lesson_id
				""")
				.query((rs, i) -> new GroupLessonRow(
						rs.getObject("group_id", UUID.class),
						rs.getObject("course_id", UUID.class),
						rs.getObject("lesson_id", UUID.class)))
				.list();
	}

	protected TestClient loggedInAdmin() {
		createAdmin("admin@example.com", "admin-password-1");
		return loggedInAs("admin@example.com");
	}

	/** Session is created in the store, not via /auth/login, so tests do not depend on it. */
	protected TestClient loggedInAs(String email) {
		var user = jdbc.sql("select id, role from users where lower(email) = lower(:email)")
				.param("email", email)
				.query((rs, i) -> new String[] { rs.getString("id"), rs.getString("role") })
				.single();
		String principal = user[0];
		String role = user[1];
		var authorities = AuthorityUtils.createAuthorityList("ROLE_" + role);
		var authentication = UsernamePasswordAuthenticationToken.authenticated(
				new User(principal, "", authorities), null, authorities);
		org.springframework.session.Session session = sessions.createSession();
		session.setAttribute("SPRING_SECURITY_CONTEXT", new SecurityContextImpl(authentication));
		session.setAttribute(FindByIndexNameSessionRepository.PRINCIPAL_NAME_INDEX_NAME, principal);
		session.setMaxInactiveInterval(Duration.ofMinutes(30));
		saveSession(session);
		String cookie = Base64.getEncoder()
				.encodeToString(session.getId().getBytes(StandardCharsets.UTF_8));
		return newClient().withCookie("SESSION", cookie);
	}

	/** Inserts a token directly (SHA-256 hex hash stored); does not invalidate older tokens. */
	protected String createToken(UUID userId, String purpose, boolean used, UUID issuerId) {
		byte[] bytes = new byte[32];
		RANDOM.nextBytes(bytes);
		String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
		Instant now = Instant.now(clock);
		jdbc.sql("""
				insert into one_time_tokens (token_hash, user_id, purpose, expires_at, used_at, created_at, issued_by)
				values (:hash, :user, :purpose, :expires, :used, :now, :issuer)
				""")
				.param("hash", sha256Hex(token))
				.param("user", userId)
				.param("purpose", purpose)
				.param("expires", Timestamp.from(now.plus(Duration.ofDays(7))))
				.param("used", used ? Timestamp.from(now) : null)
				.param("now", Timestamp.from(now))
				.param("issuer", issuerId)
				.update();
		return token;
	}

	@SuppressWarnings({ "unchecked", "rawtypes" })
	private void saveSession(org.springframework.session.Session session) {
		((org.springframework.session.SessionRepository) sessions).save(session);
	}

	private static String sha256Hex(String value) {
		try {
			return HexFormat.of().formatHex(
					MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
		}
		catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException(e);
		}
	}
}
