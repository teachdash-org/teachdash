package com.teachdash.enrolment.api;

import static com.teachdash.enrolment.api.StudentBulk.assignmentsOfTeacher;
import static org.hamcrest.MatcherAssert.assertThat;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.lessThanOrEqualTo;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

import com.teachdash.accounts.support.SmtpModeTest;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/**
 * student-enrolment R19-S1: the one scenario with a budget of 3; the other lookup-limit scenarios use 2 and are in
 * TeacherLookupLimitTest.
 */
@TestPropertySource(properties = {
		"teachdash.rate-limit.teacher-lookup.max=3",
		"teachdash.rate-limit.teacher-lookup.window=10m"
})
class TeacherLookupLimitBudgetThreeTest extends SmtpModeTest {

	private static final String STUDENTS = "/api/teacher/students";
	private static final long WINDOW_SECONDS = 600;

	private Response register(TestClient client, String email) {
		return client.post(STUDENTS, teacherBody(email, "en"));
	}

	private UUID newTeacher(String name) {
		return createTeacher(address(name), "teacher-pass-1");
	}

	private String emailOf(UUID userId) {
		return jdbc.sql("select email from users where id = :id").param("id", userId).query(String.class).single();
	}

	private TestClient asTeacher(UUID teacherId) {
		return loggedInAs(emailOf(teacherId));
	}

	private UUID studentOf(UUID teacherId, String name) {
		UUID student = createStudent(address(name), "student-pass-1", "en");
		assignStudent(teacherId, student);
		return student;
	}

	private static void assertLimited(Response response) {
		response.then().statusCode(429).body("code", equalTo("RATE_LIMITED"));
		long retryAfter = Long.parseLong(response.header("Retry-After"));
		assertThat(retryAfter, greaterThanOrEqualTo(1L));
		assertThat(retryAfter, lessThanOrEqualTo(WINDOW_SECONDS));
	}

	@Test
	@DisplayName("[student-enrolment/R19-S1] Refusals below the limit keep their codes")
	void refusalsBelowTheLimitKeepTheirCodes() {
		// given a lookup budget of 3 per hour, a logged-in teacher A, a teacher's email, a student assigned to
		// teacher B and a student assigned to A
		UUID teacherA = newTeacher("a.r19s1");
		UUID teacherB = newTeacher("b.r19s1");
		TestClient teacher = asTeacher(teacherA);
		String teacherEmail = emailOf(teacherB);
		UUID foreign = studentOf(teacherB, "foreign.r19s1");
		UUID own = studentOf(teacherA, "own.r19s1");
		long assignmentsA = assignmentsOfTeacher(jdbc, teacherA);
		long assignmentsB = assignmentsOfTeacher(jdbc, teacherB);
		long users = countRows("users");

		// when teacher A registers the teacher's email, B's student's email and the assigned student's email
		var first = register(teacher, teacherEmail);
		var second = register(teacher, emailOf(foreign));
		var third = register(teacher, emailOf(own));
		long usersAfter = countRows("users");
		long assignmentsAAfter = assignmentsOfTeacher(jdbc, teacherA);
		long assignmentsBAfter = assignmentsOfTeacher(jdbc, teacherB);
		// and then, as the budget of 3 is used, a new email
		var fourth = register(teacher, address("new.r19s1"));

		// then the responses are 409 with codes EMAIL_TAKEN, STUDENT_EXISTS and ALREADY_ENROLLED
		first.then().statusCode(409).body("code", equalTo("EMAIL_TAKEN"));
		second.then().statusCode(409).body("code", equalTo("STUDENT_EXISTS"));
		third.then().statusCode(409).body("code", equalTo("ALREADY_ENROLLED"));
		// and nothing is stored or changed
		assertEquals(assignmentsA, assignmentsAAfter);
		assertEquals(assignmentsB, assignmentsBAfter);
		assertEquals(users, usersAfter);
		// and the budget of 3 is real: the add after the three refusals is limited
		assertLimited(fourth);
	}
}
