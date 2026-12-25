package com.teachdash.teacherplans.support;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.teachdash.support.ApiTest;

import io.restassured.response.Response;

/** Fixtures and expected bodies of the teacher plan endpoints. */
public abstract class TeacherPlanApiTestBase extends ApiTest {

	protected static final String OWN_PLAN = "/api/teacher/plan";

	/** A status and, when the answer has a body, its problem code and field errors. */
	public record Answer(
			int status,
			String code,
			List<Object> errors) {
	}

	protected static String planPath(Object teacherId) {
		return "/api/admin/teachers/" + teacherId + "/plan";
	}

	protected static Answer answerOf(Response response) {
		if (response.asString().isEmpty()) {
			return new Answer(response.statusCode(), null, null);
		}
		return new Answer(response.statusCode(), response.jsonPath().getString("code"),
				response.jsonPath().getList("errors"));
	}

	/** A validation refusal; the errors are given as field, code pairs in order. */
	protected static Answer invalid(String... fieldsAndCodes) {
		List<Object> errors = new java.util.ArrayList<>();
		for (int i = 0; i < fieldsAndCodes.length; i += 2) {
			errors.add(Map.of("field", fieldsAndCodes[i], "code", fieldsAndCodes[i + 1]));
		}
		return new Answer(400, "VALIDATION_FAILED", errors);
	}

	/** The view of a tier as JSON reads it: a small number is an Integer and a large one a Long. */
	protected static Map<String, Object> view(String tier, String validUntil, int students, long mediaBytes) {
		return view(tier, validUntil, students, mediaBytes, 0);
	}

	protected static Map<String, Object> view(String tier, String validUntil, int students, long mediaBytes,
			long llmTokensToday) {
		Map<String, Object> plan = switch (tier) {
			case "free" -> plan("free", 5, 1073741824, 200000);
			case "standard" -> plan("standard", 30, 5368709120L, 500000);
			case "pro" -> plan("pro", 200, 21474836480L, 2000000);
			default -> throw new IllegalArgumentException(tier);
		};
		Map<String, Object> view = new LinkedHashMap<>();
		view.put("plan", plan);
		view.put("validUntil", validUntil);
		view.put("usage", Map.of("students", students, "mediaBytes", jsonNumber(mediaBytes),
				"llmTokensToday", jsonNumber(llmTokensToday)));
		return view;
	}

	private static Number jsonNumber(long value) {
		return value <= Integer.MAX_VALUE ? (Number) (int) value : (Number) value;
	}

	private static Map<String, Object> plan(String code, int maxStudents, Number mediaQuotaBytes,
			int llmDailyTokens) {
		return Map.of("code", code, "maxStudents", maxStudents, "mediaQuotaBytes", mediaQuotaBytes,
				"llmDailyTokens", llmDailyTokens);
	}

	/** Moves the clock to 12:00 UTC of today, so that rows of today stay of today; returns the start of the day. */
	protected Instant noonToday() {
		Instant startOfDay = LocalDate.ofInstant(clock.instant(), ZoneOffset.UTC)
				.atStartOfDay(ZoneOffset.UTC)
				.toInstant();
		setClock(startOfDay.plus(12, ChronoUnit.HOURS));
		return startOfDay;
	}

	protected void setClock(Instant target) {
		testClock().advance(Duration.between(clock.instant(), target));
	}

	/** Inserts an LLM usage row of the user, created now. */
	protected void recordTokens(UUID userId, long inputTokens, long outputTokens) {
		recordTokens(userId, "import", inputTokens, outputTokens, clock.instant());
	}

	protected void recordTokens(UUID userId, String feature, long inputTokens, long outputTokens, Instant createdAt) {
		jdbc.sql("""
				insert into llm_usage (id, user_id, feature, model, input_tokens, output_tokens, created_at)
				values (:id, :user, :feature, 'test-model', :input, :output, :created)
				""")
				.param("id", UUID.randomUUID())
				.param("user", userId)
				.param("feature", feature)
				.param("input", inputTokens)
				.param("output", outputTokens)
				.param("created", Timestamp.from(createdAt))
				.update();
	}

	/** Inserts a library file row of the given size; the usage sum needs no stored bytes. */
	protected UUID createLibraryFile(UUID teacherId, long sizeBytes) {
		UUID id = UUID.randomUUID();
		jdbc.sql("""
				insert into media_files (id, teacher_id, kind, content_type, size_bytes, sha256, storage_key, created_at)
				values (:id, :teacher, 'audio', 'audio/mpeg', :size, :sha256, :key, :now)
				""")
				.param("id", id)
				.param("teacher", teacherId)
				.param("size", sizeBytes)
				.param("sha256", "0".repeat(64))
				.param("key", "test/" + id)
				.param("now", Timestamp.from(Instant.now(clock)))
				.update();
		return id;
	}

	/** Creates students with their own emails and gives them to the teacher. */
	protected void createStudentsOf(UUID teacherId, String emailPrefix, int count) {
		for (int i = 0; i < count; i++) {
			assignStudent(teacherId, createStudent(emailPrefix + i + "@example.com", "student-pass-1"));
		}
	}

	/** Inserts an answer file row of the student; a row with a student is what makes it an answer file. */
	protected void createAnswerFile(UUID teacherId, UUID studentId, long sizeBytes) {
		UUID id = createLibraryFile(teacherId, sizeBytes);
		jdbc.sql("update media_files set student_id = :student where id = :id")
				.param("student", studentId)
				.param("id", id)
				.update();
	}

	/**
	 * A second teacher whose plan, date, students, library file, answer file and tokens of today all differ from the
	 * scenario's, so a read without the teacher filter shows.
	 */
	protected void createBystander() {
		UUID teacher = createTeacher("bystander@example.com", "teacher-pass-1");
		testPlans().set(teacher, "standard", LocalDate.of(2040, 12, 31));
		createStudentsOf(teacher, "bystander", 4);
		createLibraryFile(teacher, 77);
		createAnswerFile(teacher, createStudent("bystander-answer@example.com", "student-pass-1"), 99);
		recordTokens(teacher, 888, 111);
	}
}
