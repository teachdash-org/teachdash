package com.teachdash.teacherplans.api;

import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.support.TestClient;
import com.teachdash.teacherplans.support.TeacherPlanApiTestBase;

import io.restassured.response.Response;

/** plans R11: the plan view shows today's LLM use. */
class TeacherPlanTokensTest extends TeacherPlanApiTestBase {

	private static final String LLM_USAGE = "/api/llm/usage";

	private static final String TOKENS = "usage.llmTokensToday";

	/** The tokens of today in a plan view that answered 200; null when the view has none. */
	private static Object tokensOf(Response view) {
		view.then().statusCode(200);
		return view.path(TOKENS);
	}

	private static void assertJsonInteger(Response view, long tokens) {
		String body = view.asString();
		assertTrue(Pattern.compile("\"llmTokensToday\"\\s*:\\s*" + tokens + "\\s*[,}]").matcher(body).find(), body);
	}

	@Test
	@DisplayName("[plans/R11-S1] A teacher sees only the own tokens of today")
	void aTeacherSeesOnlyTheOwnTokensOfToday() {
		// given A on standard with rows of today and of the day before, B on free with 1000 tokens and a student of A with 10
		Instant startOfDay = noonToday();
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		testPlans().set(teacherA, "standard");
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		testPlans().set(teacherB, "free");
		UUID student = createStudent("s@example.com", "student-pass-1");
		assignStudent(teacherA, student);
		recordTokens(teacherA, "translation", 100, 20, clock.instant());
		recordTokens(teacherA, "import", 30, 5, clock.instant());
		recordTokens(teacherA, "import", 1000, 1000, startOfDay.minusMillis(1));
		recordTokens(teacherB, 500, 500);
		recordTokens(student, 7, 3);
		TestClient asA = loggedInAs("a@example.com");
		TestClient asB = loggedInAs("b@example.com");

		// when A reads the own plan and usage, and B reads the own plan with A's id in the query
		Response planOfA = asA.get(OWN_PLAN);
		Response usageOfA = asA.get(LLM_USAGE);
		Response planOfB = asB.get(OWN_PLAN + "?id=" + teacherA + "&teacherId=" + teacherA);

		// then A's llmTokensToday is 155, equal to A's usedTokens, and B's is 1000
		usageOfA.then().statusCode(200).body("usedTokens", equalTo(155));
		planOfA.then().statusCode(200).body(TOKENS, equalTo(155));
		planOfB.then().statusCode(200).body(TOKENS, equalTo(1000));
	}

	@Test
	@DisplayName("[plans/R11-S2] The admin sees each teacher's own tokens")
	void theAdminSeesEachTeachersOwnTokens() {
		// given teacher A with 155 tokens today, teacher B with 1000 and an admin with 40
		noonToday();
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		UUID adminId = createAdmin("admin@example.com", "admin-password-1");
		recordTokens(teacherA, 130, 25);
		recordTokens(teacherB, 500, 500);
		recordTokens(adminId, 30, 10);
		TestClient admin = loggedInAs("admin@example.com");

		// when the admin reads the plans of A and of B
		Response planOfA = admin.get(planPath(teacherA));
		Response planOfB = admin.get(planPath(teacherB));

		// then llmTokensToday is 155 for A and 1000 for B
		planOfA.then().statusCode(200).body(TOKENS, equalTo(155));
		planOfB.then().statusCode(200).body(TOKENS, equalTo(1000));
	}

	@Test
	@DisplayName("[plans/R11-S3] The number is whole and not capped at the limit")
	void theNumberIsWholeAndNotCappedAtTheLimit() {
		// given A on free with rows of today summing to 5000000000 tokens and B on pro with 600000
		noonToday();
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		testPlans().set(teacherA, "free");
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		testPlans().set(teacherB, "pro");
		recordTokens(teacherA, 3_000_000_000L, 0);
		recordTokens(teacherA, 0, 2_000_000_000L);
		recordTokens(teacherB, 600_000, 0);
		TestClient admin = loggedInAdmin();
		TestClient asA = loggedInAs("a@example.com");

		// when A reads the own plan, the admin reads A's plan and sets B to free
		Response ownRead = asA.get(OWN_PLAN);
		Response adminRead = admin.get(planPath(teacherA));
		Response put = admin.put(planPath(teacherB), "{\"planCode\":\"free\"}");

		// then both reads of A give llmTokensToday 5000000000, written as a JSON integer
		for (Response read : List.of(ownRead, adminRead)) {
			read.then().statusCode(200).body("$", equalTo(view("free", null, 0, 0, 5_000_000_000L)));
			assertJsonInteger(read, 5_000_000_000L);
		}
		// and the PUT answers 200 with the free limits and B's llmTokensToday 600000
		put.then().statusCode(200).body("$", equalTo(view("free", null, 0, 0, 600_000)));
	}

	@Test
	@DisplayName("[plans/R11-S4] The day is the UTC day")
	void theDayIsTheUtcDay() {
		// given a teacher in Pacific/Kiritimati with one row of 50 tokens at exactly 00:00 UTC of day D
		Instant startOfDay = noonToday();
		UUID teacher = createTeacher("teacher@example.com", "teacher-pass-1");
		jdbc.sql("update users set time_zone = 'Pacific/Kiritimati' where id = :id").param("id", teacher).update();
		recordTokens(teacher, "import", 30, 20, startOfDay);

		// when the teacher reads the own plan at 23:59:59 UTC of D-1, at 23:59:59 UTC of D and at 00:00:00 UTC of D+1
		List<Object> tokens = new ArrayList<>();
		for (Instant moment : List.of(startOfDay.minusSeconds(1),
				startOfDay.plus(Duration.ofDays(1)).minusSeconds(1),
				startOfDay.plus(Duration.ofDays(1)))) {
			setClock(moment);
			tokens.add(tokensOf(loggedInAs("teacher@example.com").get(OWN_PLAN)));
		}

		// then llmTokensToday is 0, 50 and 0 in that order
		assertEquals(List.of(0, 50, 0), tokens);
	}

	@Test
	@DisplayName("[plans/R11-S5] Teachers without a stored plan or deactivated")
	void teachersWithoutAStoredPlanOrDeactivated() {
		// given A without a stored plan with 120 tokens today, B deactivated with 70 and C with 45
		noonToday();
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		testPlans().remove(teacherA);
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		UUID teacherC = createTeacher("c@example.com", "teacher-pass-1");
		recordTokens(teacherA, 100, 20);
		recordTokens(teacherB, 60, 10);
		recordTokens(teacherC, 40, 5);
		TestClient admin = loggedInAdmin();
		admin.post("/api/admin/teachers/" + teacherB + "/deactivate").then().statusCode(204);

		// when the admin reads the plans of A and of B, reactivates B and reads B's plan again
		Response planOfA = admin.get(planPath(teacherA));
		Response first = admin.get(planPath(teacherB));
		Response reactivated = admin.post("/api/admin/teachers/" + teacherB + "/reactivate");
		Response last = admin.get(planPath(teacherB));

		// then A's read gives the free limits, validUntil null and llmTokensToday 120
		reactivated.then().statusCode(204);
		planOfA.then().statusCode(200).body("$", equalTo(view("free", null, 0, 0, 120)));
		// and both reads of B give llmTokensToday 70
		assertEquals(List.of(70, 70), Arrays.asList(tokensOf(first), tokensOf(last)));
	}
}
