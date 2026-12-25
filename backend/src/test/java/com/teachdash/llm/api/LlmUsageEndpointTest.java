package com.teachdash.llm.api;

import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.llm.support.LlmUsageTestBase;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** llm R6-S1 to S4: GET /api/llm/usage; the clock is at 12:00 UTC of the current day. */
class LlmUsageEndpointTest extends LlmUsageTestBase {

	private static final String PATH = "/api/llm/usage";

	/** Moves the clock to 12:00 UTC of today and returns the day. */
	private LocalDate noonToday() {
		LocalDate day = LocalDate.ofInstant(clock.instant(), ZoneOffset.UTC);
		setClock(day.atStartOfDay(ZoneOffset.UTC).plus(12, ChronoUnit.HOURS).toInstant());
		return day;
	}

	private static void assertJsonInteger(Response response, String field, long value) {
		String body = response.asString();
		assertTrue(Pattern.compile("\"" + field + "\"\\s*:\\s*" + value + "\\s*[,}]").matcher(body).find(), body);
	}

	@Test
	@DisplayName("[llm/R6-S1] A teacher and a student see only their own usage of today")
	void aTeacherAndAStudentSeeTheirOwnUsage() {
		// given
		LocalDate day = noonToday();
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		testPlans().set(teacherA, "free");
		testPlans().set(teacherB, "standard");
		UUID student = createStudent("s@example.com", "student-pass-1");
		insertUsage(teacherA, 100, 20);
		insertUsage(teacherA, 30, 5);
		Instant startOfDay = day.atStartOfDay(ZoneOffset.UTC).toInstant();
		insertUsage(teacherA, 1000, 1000, startOfDay.minusMillis(1));
		insertUsage(teacherB, 500, 500);
		insertUsage(student, 7, 3);
		TestClient asTeacher = loggedInAs("a@example.com");
		TestClient asOtherTeacher = loggedInAs("b@example.com");
		TestClient asStudent = loggedInAs("s@example.com");

		// when
		Response ofTeacher = asTeacher.get(PATH);
		Response ofOtherTeacher = asOtherTeacher.get(PATH);
		Response ofStudent = asStudent.get(PATH);

		// then
		ofTeacher.then()
				.statusCode(200)
				.body("day", equalTo(day.toString()))
				.body("usedTokens", equalTo(155))
				.body("limitTokens", equalTo(200_000));
		ofOtherTeacher.then()
				.statusCode(200)
				.body("usedTokens", equalTo(1000))
				.body("limitTokens", equalTo(500_000));
		ofStudent.then()
				.statusCode(200)
				.body("usedTokens", equalTo(10))
				.body("limitTokens", equalTo(100_000));
	}

	@Test
	@DisplayName("[llm/R6-S2] The admin sees their own usage and no limit")
	void theAdminSeesNoLimit() {
		// given
		noonToday();
		UUID admin = createAdmin("admin@example.com", "admin-password-1");
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		insertUsage(admin, 30, 10);
		insertUsage(teacherA, 500, 500);
		TestClient asAdmin = loggedInAs("admin@example.com");

		// when
		Response response = asAdmin.get(PATH);

		// then
		response.then().statusCode(200).body("usedTokens", equalTo(40));
		Map<String, Object> body = response.jsonPath().getMap("$");
		assertTrue(body.containsKey("limitTokens"), response.asString());
		assertNull(body.get("limitTokens"));
	}

	@Test
	@DisplayName("[llm/R6-S3] No usage is 0, and no session is 401")
	void noUsageIsZeroAndNoSessionIs401() {
		// given
		noonToday();
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		testPlans().set(teacherA, "free");
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		insertUsage(teacherB, 500, 500);
		TestClient asTeacher = loggedInAs("a@example.com");

		// when
		Response ofTeacher = asTeacher.get(PATH);
		Response anonymous = newClient().get(PATH);

		// then
		ofTeacher.then()
				.statusCode(200)
				.body("usedTokens", equalTo(0))
				.body("limitTokens", equalTo(200_000));
		assertEquals(401, anonymous.statusCode());
	}

	@Test
	@DisplayName("[llm/R6-S4] Usage over the limit is still reported in full")
	void usageOverTheLimitIsReportedInFull() {
		// given
		noonToday();
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		testPlans().set(teacherA, "free");
		insertUsage(teacherA, 3_000_000_000L, 0);
		insertUsage(teacherA, 0, 2_000_000_000L);
		TestClient asTeacher = loggedInAs("a@example.com");

		// when
		Response response = asTeacher.get(PATH);

		// then
		response.then().statusCode(200);
		assertJsonInteger(response, "usedTokens", 5_000_000_000L);
		assertJsonInteger(response, "limitTokens", 200_000);
	}
}
