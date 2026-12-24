package com.teachdash.teacherplans.api;

import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.support.TestClient;
import com.teachdash.teacherplans.support.TeacherPlanApiTestBase;

import io.restassured.response.Response;

/** plans R4: a created teacher starts on the initial tier, in the transaction of the creation. */
class TeacherPlanInitialTierTest extends TeacherPlanApiTestBase {

	private static final String TEACHERS = "/api/admin/teachers";

	private static Map<String, Object> teacherBody(String email) {
		return Map.of("name", "Anna", "email", email, "timeZone", "UTC", "nativeLanguage", "en");
	}

	@Test
	@DisplayName("[plans/R4-S1] A new teacher is on the top tier")
	void aNewTeacherIsOnTheTopTier() {
		// given an admin, the initial tier of the main configuration and link delivery response
		TestClient admin = loggedInAdmin();
		createBystander();

		// when the admin creates a teacher and reads the teacher's plan
		Response created = admin.post(TEACHERS, teacherBody("anna@example.com"));
		Response read = admin.get(planPath(created.<String>path("id")));

		// then the creation answers 201 and the read 200 with pro, no date and no usage
		created.then().statusCode(201);
		read.then().statusCode(200).body("$", equalTo(view("pro", null, 0, 0)));
	}

	@Test
	@DisplayName("[plans/R4-S3] No teacher is left when the plan cannot be stored")
	void noTeacherIsLeftWhenThePlanCannotBeStored() {
		// given an admin, and a store that refuses every new teacher plan
		TestClient admin = loggedInAdmin();
		jdbc.sql("alter table teacher_plans add constraint teacher_plans_refuse_new check (false) not valid")
				.update();
		try {
			// when the admin creates a teacher with the email anna@example.com
			Response created = admin.post(TEACHERS, teacherBody("anna@example.com"));

			// then the answer is 500 INTERNAL_ERROR
			assertEquals(new Answer(500, "INTERNAL_ERROR", null), answerOf(created));
			// and no user with that email and no set-password link exists
			assertEquals(List.of(), jdbc.sql("select email from users where lower(email) = 'anna@example.com'")
					.query(String.class)
					.list());
			assertEquals(0, countRows("one_time_tokens"));
		}
		finally {
			// truncation between tests keeps the constraint
			jdbc.sql("alter table teacher_plans drop constraint teacher_plans_refuse_new").update();
		}
	}
}
