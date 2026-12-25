package com.teachdash.enrolment.api;

import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Duration;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

import com.teachdash.accounts.support.SmtpModeTest;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** student-enrolment R19-S9: a limited add spends no mail slot (the lookup window is shorter than the mail window). */
@TestPropertySource(properties = {
		"teachdash.rate-limit.teacher-lookup.max=2",
		"teachdash.rate-limit.teacher-lookup.window=10m",
		"teachdash.rate-limit.teacher-mail.max=2",
		"teachdash.rate-limit.teacher-mail.window=1h"
})
class TeacherLookupLimitMailBudgetTest extends SmtpModeTest {

	private Response register(TestClient client, String email) {
		return client.post("/api/teacher/students", teacherBody(email, "en"));
	}

	@Test
	@DisplayName("[student-enrolment/R19-S9] A limited add spends no mail slot")
	void aLimitedAddSpendsNoMailSlot() {
		// given smtp mode, a lookup budget of 2 per hour with a window shorter than the mail window, a mail budget
		// of 2 per hour, and a logged-in teacher who has used the lookup budget with two refusals
		String teacherEmail = address("a.r19s9");
		createTeacher(teacherEmail, "teacher-pass-1");
		String takenEmail = address("b.r19s9");
		createTeacher(takenEmail, "teacher-pass-1");
		TestClient teacher = loggedInAs(teacherEmail);
		for (int i = 0; i < 2; i++) {
			register(teacher, takenEmail).then().statusCode(409).body("code", equalTo("EMAIL_TAKEN"));
		}
		String limitedEmail = address("limited.r19s9");
		String firstEmail = address("first.r19s9");
		String secondEmail = address("second.r19s9");
		String lastEmail = address("last.r19s9");

		// when the teacher registers a student with a new email, then after the lookup window passes (the mail
		// window has not) registers two more students with new emails, and then one more
		var limited = register(teacher, limitedEmail);
		int queuedForLimited = jobsFor(limitedEmail).size();
		worker.runDue();
		testClock().advance(Duration.ofMinutes(11));
		var first = register(teacher, firstEmail);
		var second = register(teacher, secondEmail);
		var last = register(teacher, lastEmail);
		worker.runDue();

		// then the first response is 429 with code RATE_LIMITED and no mail is queued
		limited.then().statusCode(429).body("code", equalTo("RATE_LIMITED"));
		assertEquals(0, queuedForLimited);
		assertEquals(0, sender.callsTo(limitedEmail));
		// and the next two are 201 with mailedTo
		first.then().statusCode(201).body("mailedTo", equalTo(firstEmail));
		second.then().statusCode(201).body("mailedTo", equalTo(secondEmail));
		// and the last is 429 with code RATE_LIMITED, so the first call spent no mail slot
		last.then().statusCode(429).body("code", equalTo("RATE_LIMITED"));
		assertEquals(0, jobsFor(lastEmail).size());
	}
}
