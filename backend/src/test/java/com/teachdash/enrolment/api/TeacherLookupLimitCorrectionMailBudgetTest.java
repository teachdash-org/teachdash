package com.teachdash.enrolment.api;

import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Duration;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

import com.teachdash.accounts.support.EmailCorrectionTest;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** student-enrolment R19-S15: a limited correction spends no mail slot (the lookup window is the shorter one). */
@TestPropertySource(properties = {
		"teachdash.rate-limit.teacher-lookup.max=2",
		"teachdash.rate-limit.teacher-lookup.window=10m",
		"teachdash.rate-limit.teacher-mail.max=2",
		"teachdash.rate-limit.teacher-mail.window=1h"
})
class TeacherLookupLimitCorrectionMailBudgetTest extends EmailCorrectionTest {

	private Response correctStudent(TestClient client, UUID student, String email) {
		return correct(client, "/api/teacher/students/" + student + "/email", email);
	}

	@Test
	@DisplayName("[student-enrolment/R19-S15] A limited correction spends no mail slot")
	void aLimitedCorrectionSpendsNoMailSlot() {
		// given smtp mode, a lookup budget of 2 per hour with a window shorter than the mail window, a mail budget
		// of 2 per hour, a logged-in teacher who has used the lookup budget with two refused adds, and an assigned
		// student with no password
		String teacherEmail = address("a.r19s15");
		UUID teacherId = createTeacher(teacherEmail, "teacher-pass-1");
		String takenEmail = address("b.r19s15");
		createTeacher(takenEmail, "teacher-pass-1");
		UUID student = accountWithoutPassword("STUDENT", address("student.r19s15"), "en");
		assignStudent(teacherId, student);
		TestClient teacher = loggedInAs(teacherEmail);
		for (int i = 0; i < 2; i++) {
			teacher.post("/api/teacher/students", teacherBody(takenEmail, "en")).then().statusCode(409)
					.body("code", equalTo("EMAIL_TAKEN"));
		}
		String limitedEmail = address("limited.r19s15");
		String firstEmail = address("first.r19s15");
		String secondEmail = address("second.r19s15");
		String lastEmail = address("last.r19s15");

		// when the teacher corrects the email to a new address, then after the lookup window passes (the mail
		// window has not) corrects it to two more new addresses, and then to one more
		var limited = correctStudent(teacher, student, limitedEmail);
		int queuedForLimited = jobsFor(limitedEmail).size();
		worker.runDue();
		testClock().advance(Duration.ofMinutes(11));
		var first = correctStudent(teacher, student, firstEmail);
		var second = correctStudent(teacher, student, secondEmail);
		var last = correctStudent(teacher, student, lastEmail);
		worker.runDue();

		// then the first response is 429 with code RATE_LIMITED and no mail is queued
		limited.then().statusCode(429).body("code", equalTo("RATE_LIMITED"));
		assertEquals(0, queuedForLimited);
		assertEquals(0, sender.callsTo(limitedEmail));
		// and the next two are 200 with mailedTo
		first.then().statusCode(200).body("mailedTo", equalTo(firstEmail));
		second.then().statusCode(200).body("mailedTo", equalTo(secondEmail));
		// and the last is 429 with code RATE_LIMITED, so the first call spent no mail slot
		last.then().statusCode(429).body("code", equalTo("RATE_LIMITED"));
		assertEquals(0, jobsFor(lastEmail).size());
	}
}
