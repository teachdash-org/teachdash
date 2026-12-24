package com.teachdash.teacherplans.api;

import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasKey;
import static org.hamcrest.Matchers.nullValue;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.accounts.support.SmtpModeTest;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** plans R4 in smtp delivery mode: the mailed creation assigns the initial tier too. */
class TeacherPlanInitialTierSmtpTest extends SmtpModeTest {

	@Test
	@DisplayName("[plans/R4-S2] A new teacher whose link is mailed is on the top tier")
	void aNewTeacherWhoseLinkIsMailedIsOnTheTopTier() {
		// given an admin, the initial tier of the main configuration and link delivery smtp
		TestClient admin = loggedInAdmin();

		// when the admin creates a teacher and reads the teacher's plan
		Response created = admin.post("/api/admin/teachers", teacherBody(address("anna"), "en"));
		Response read = admin.get("/api/admin/teachers/" + created.<String>path("id") + "/plan");

		// then the creation answers 201 and the read 200 with pro and no date
		created.then().statusCode(201).body("setPasswordLink", nullValue());
		read.then().statusCode(200)
				.body("plan.code", equalTo("pro"))
				.body("$", hasKey("validUntil"))
				.body("validUntil", nullValue());
	}
}
