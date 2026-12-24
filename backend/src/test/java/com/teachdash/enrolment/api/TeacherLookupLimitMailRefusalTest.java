package com.teachdash.enrolment.api;

import static org.hamcrest.Matchers.equalTo;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

import com.teachdash.accounts.support.SmtpModeTest;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** student-enrolment R19: a mail 429 is not a refusal and spends no lookup slot. */
@TestPropertySource(properties = {
		"teachdash.rate-limit.teacher-lookup.max=2",
		"teachdash.rate-limit.teacher-lookup.window=1h",
		"teachdash.rate-limit.teacher-mail.max=1",
		"teachdash.rate-limit.teacher-mail.window=1h"
})
class TeacherLookupLimitMailRefusalTest extends SmtpModeTest {

	private Response register(TestClient client, String email) {
		return client.post("/api/teacher/students", teacherBody(email, "en"));
	}

	@Test
	@DisplayName("[student-enrolment/R19-S9] A mail 429 spends no lookup slot")
	void aMailRateLimitSpendsNoLookupSlot() {
		// given smtp mode, a lookup budget of 2 and a mail budget of 1, and a teacher who used the mail budget
		String teacherEmail = address("a.r19mail");
		createTeacher(teacherEmail, "teacher-pass-1");
		String takenEmail = address("b.r19mail");
		createTeacher(takenEmail, "teacher-pass-1");
		TestClient teacher = loggedInAs(teacherEmail);
		register(teacher, address("first.r19mail")).then().statusCode(201);

		// when the teacher registers another new email, then a taken email twice
		var mailLimited = register(teacher, address("second.r19mail"));
		var firstTaken = register(teacher, takenEmail);
		var secondTaken = register(teacher, takenEmail);

		// then the new email is 429 from the mail budget
		mailLimited.then().statusCode(429).body("code", equalTo("RATE_LIMITED"));
		// and both taken adds are 409, so the mail 429 spent no lookup slot
		firstTaken.then().statusCode(409).body("code", equalTo("EMAIL_TAKEN"));
		secondTaken.then().statusCode(409).body("code", equalTo("EMAIL_TAKEN"));
		// and the two refusals used the lookup budget, so a third taken add is 429
		register(teacher, takenEmail).then().statusCode(429).body("code", equalTo("RATE_LIMITED"));
	}
}
