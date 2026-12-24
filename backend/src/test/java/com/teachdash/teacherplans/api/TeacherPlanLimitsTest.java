package com.teachdash.teacherplans.api;

import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.teachdash.plans.domain.Plan;
import com.teachdash.plans.domain.PlanService;
import com.teachdash.support.TestClient;
import com.teachdash.teacherplans.support.TeacherPlanApiTestBase;

import io.restassured.response.Response;

/** plans R4: which limits a teacher has. */
class TeacherPlanLimitsTest extends TeacherPlanApiTestBase {

	private record Limits(
			String code,
			int maxStudents,
			long mediaQuotaBytes,
			long llmDailyTokens) {
	}

	private static final Limits FREE = new Limits("free", 5, 1073741824L, 200000);
	private static final Limits STANDARD = new Limits("standard", 30, 5368709120L, 500000);
	private static final Limits PRO = new Limits("pro", 200, 21474836480L, 2000000);

	@Autowired
	private PlanService plans;

	/** The limits the service answers for the id; null when it answers none. */
	private Limits limitsOf(UUID id) {
		Plan plan = plans.limitsOf(id);
		return plan == null ? null
				: new Limits(plan.code(), plan.maxStudents(), plan.mediaQuotaBytes(), plan.llmDailyTokens());
	}

	@Test
	@DisplayName("[plans/R4-S5] Without a stored plan the default tier applies")
	void withoutAStoredPlanTheDefaultTierApplies() {
		// given a teacher without a stored plan, a student, an admin and an unused UUID
		TestClient admin = loggedInAdmin();
		UUID adminId = jdbc.sql("select id from users where role = 'ADMIN'").query(UUID.class).single();
		UUID teacher = createTeacher("teacher@example.com", "teacher-pass-1");
		testPlans().remove(teacher);
		UUID student = createStudent("student@example.com", "student-pass-1");
		createBystander();

		// when the limits of each of the four ids are asked for, and the admin reads the teacher's plan
		List<Limits> limits = new ArrayList<>();
		for (UUID id : List.of(teacher, student, adminId, UUID.randomUUID())) {
			limits.add(limitsOf(id));
		}
		Response read = admin.get(planPath(teacher));
		Response ownRead = loggedInAs("teacher@example.com").get(OWN_PLAN);
		Limits moved = limitsWithStandardAsDefault(teacher);

		// then each of the four gets free
		assertEquals(List.of(FREE, FREE, FREE, FREE), limits);
		// and the read answers 200 with those free values, validUntil null
		read.then().statusCode(200).body("$", equalTo(view("free", null, 0, 0)));
		// and so does the teacher's own read
		ownRead.then().statusCode(200).body("$", equalTo(view("free", null, 0, 0)));
		// and it is the tier marked default that applies, not the one named free
		assertEquals(STANDARD, moved);
	}

	/** The limits while standard is marked default. Truncation keeps plans, so the seed is restored here. */
	private Limits limitsWithStandardAsDefault(UUID id) {
		try {
			// only the tier of rank 1 may be the default, and ranks are unique
			rank("free", 4);
			rank("standard", 1);
			return limitsOf(id);
		}
		finally {
			rank("standard", 2);
			rank("free", 1);
		}
	}

	private void rank(String code, int rank) {
		jdbc.sql("update plans set rank = :rank, is_default = :first where code = :code")
				.param("rank", rank)
				.param("first", rank == 1)
				.param("code", code)
				.update();
	}

	@Test
	@DisplayName("[plans/R4-S6] A changed plan applies to the next call")
	void aChangedPlanAppliesToTheNextCall() {
		// given a teacher on pro whose limits have just been asked for
		TestClient admin = loggedInAdmin();
		UUID teacher = createTeacher("teacher@example.com", "teacher-pass-1");
		createBystander();
		TestClient own = loggedInAs("teacher@example.com");
		Limits before = limitsOf(teacher);

		// when the admin sets the teacher to standard
		admin.put(planPath(teacher), "{\"planCode\":\"standard\"}");
		Limits after = limitsOf(teacher);
		Response read = own.get(OWN_PLAN);

		// then the next call for the teacher's limits gives the standard ones
		assertEquals(STANDARD, after);
		assertEquals(PRO, before);
		// and the teacher's next read of the own plan shows standard
		read.then().statusCode(200).body("$", equalTo(view("standard", null, 0, 0)));
	}

	@Test
	@DisplayName("[plans/R4-S7] A past date changes no limit")
	void aPastDateChangesNoLimit() {
		// given a teacher, stored on free so that only the request can give pro
		TestClient admin = loggedInAdmin();
		UUID teacher = createTeacher("teacher@example.com", "teacher-pass-1");
		testPlans().set(teacher, "free");

		// when the admin sets pro with validUntil 2020-06-15
		Response put = admin.put(planPath(teacher), "{\"planCode\":\"pro\",\"validUntil\":\"2020-06-15\"}");
		Limits limits = limitsOf(teacher);

		// then the teacher's limits are those of pro
		assertEquals(PRO, limits);
		put.then().statusCode(200);
		assertEquals(LocalDate.of(2020, 6, 15), testPlans().find(teacher).orElseThrow().validUntil());
	}
}
