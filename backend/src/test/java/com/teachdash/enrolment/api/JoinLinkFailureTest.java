package com.teachdash.enrolment.api;

import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.stubbing.Answer;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.util.AopTestUtils;

import com.teachdash.accounts.support.SmtpModeTest;
import com.teachdash.enrolment.support.PendingRegistrations;
import com.teachdash.mail.domain.MailOrigin;
import com.teachdash.mail.domain.MailService;
import com.teachdash.support.TestClient;

/**
 * R9-S9: a failure after the verification mail is queued. The spy runs the real enqueue and then throws; Spring resets
 * it after each test, so it does not reach other test classes.
 */
class JoinLinkFailureTest extends SmtpModeTest {

	@MockitoSpyBean
	private MailService failingMail;

	/**
	 * Every enqueue overload for the address fails after it queued. The spy sits behind the transaction proxy, whose
	 * MANDATORY check would reject the stubbing calls.
	 */
	private AtomicBoolean failAfterQueueing(String email) {
		MailService target = AopTestUtils.<MailService>getUltimateTargetObject(failingMail);
		AtomicBoolean queued = new AtomicBoolean();
		Answer<Void> queueThenFail = invocation -> {
			invocation.callRealMethod();
			queued.set(true);
			throw new IllegalStateException("failure after the mail is queued");
		};
		doAnswer(queueThenFail).when(target).enqueue(eq(email), any(), any(), any());
		doAnswer(queueThenFail).when(target).enqueue(eq(email), any(), any(), any(), any(MailOrigin.class));
		doAnswer(queueThenFail).when(target).enqueue(eq(email), any(), any(), any(), anyBoolean());
		return queued;
	}

	@Test
	@DisplayName("[student-enrolment/R9-S9] Failed join leaves nothing behind")
	void failedJoinLeavesNothingBehind() {
		// given smtp mode, teacher A with a join link and a failure after the verification mail is queued
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		String token = createJoinLink(teacherA);
		TestClient teacher = loggedInAs("a@example.com");
		String email = address("nina.r9s9");
		AtomicBoolean queued = failAfterQueueing(email);
		long usersBefore = countRows("users");
		long sessionsBefore = countRows("spring_session");
		TestClient visitor = newClient();

		// when a client with no session joins through the link with a new email, and the worker runs due jobs
		var response = visitor.post("/api/join-links/join", Map.of(
				"token", token,
				"name", "Nina",
				"email", email,
				"timeZone", "UTC",
				"nativeLanguage", "en",
				"password", "new-password-1"));
		worker.runDue();

		// then the response is 500
		response.then().statusCode(500);
		// (the failure was the one after the mail was queued)
		assertTrue(queued.get());
		// and no pending registration, account or mail.send job exists for the email
		assertEquals(List.of(), new PendingRegistrations(jdbc, clock).forEmail(email));
		assertEquals(usersBefore, countRows("users"));
		assertTrue(jobsFor(email).isEmpty());
		// and no session is started
		assertNull(visitor.cookie("SESSION"));
		assertEquals(sessionsBefore, countRows("spring_session"));
		// and no mail is sent
		assertEquals(0, sender.calls());
		// and teacher A's list is empty
		teacher.get("/api/teacher/students").then().statusCode(200).body("items", empty()).body("total", equalTo(0));
	}
}
