package com.teachdash.enrolment.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.reset;

import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

import com.teachdash.enrolment.persistence.TeacherStudentRepository;
import com.teachdash.enrolment.support.PendingRegistrations;
import com.teachdash.support.ApiTest;
import com.teachdash.support.TestClient;

/** accounts R21-S9. The spy is reset by Spring after each test, so it does not reach other test classes. */
class EmailVerificationFailureTest extends ApiTest {

	@MockitoSpyBean
	private TeacherStudentRepository assignments;

	@Test
	@DisplayName("[accounts/R21-S9] A failed verification leaves nothing behind")
	void aFailedVerificationLeavesNothingBehind() {
		// given a pending registration through teacher A's link and a failure while the assignment is stored
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		createJoinLink(teacherA);
		String token = new PendingRegistrations(jdbc, clock).insert(teacherA, "nina@example.com");
		doThrow(new IllegalStateException("assignment failure")).when(assignments).insert(any(), any(), any());
		long usersBefore = countRows("users");
		long sessionsBefore = countRows("spring_session");
		TestClient client = newClient();

		// when the token is sent, and sent again after the failure is removed
		var first = client.post(PendingRegistrations.VERIFY, Map.of("token", token));
		long usersAfterFirst = countRows("users");
		long sessionsAfterFirst = countRows("spring_session");
		String sessionAfterFirst = client.cookie("SESSION");
		reset(assignments);
		var second = client.post(PendingRegistrations.VERIFY, Map.of("token", token));

		// then the first response is 500
		first.then().statusCode(500);
		// and after it no account exists and no session was started
		assertEquals(usersBefore, usersAfterFirst);
		assertEquals(sessionsBefore, sessionsAfterFirst);
		assertNull(sessionAfterFirst);
		// and the second response is 201
		second.then().statusCode(201);
	}
}
