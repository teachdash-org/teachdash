package com.teachdash.enrolment.api;

import static com.teachdash.enrolment.api.StudentBulk.PATH;
import static com.teachdash.enrolment.api.StudentBulk.assertCounts;
import static com.teachdash.enrolment.api.StudentBulk.assertCreated;
import static com.teachdash.enrolment.api.StudentBulk.assertFailed;
import static com.teachdash.enrolment.api.StudentBulk.assignmentsOfStudent;
import static com.teachdash.enrolment.api.StudentBulk.assignmentsOfTeacher;
import static com.teachdash.enrolment.api.StudentBulk.codeOf;
import static com.teachdash.enrolment.api.StudentBulk.line;
import static com.teachdash.enrolment.api.StudentBulk.lines;
import static com.teachdash.enrolment.api.StudentBulk.request;
import static com.teachdash.enrolment.api.StudentBulk.usersWithEmail;
import static org.hamcrest.MatcherAssert.assertThat;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.lessThanOrEqualTo;
import static org.hamcrest.Matchers.notNullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.mockito.Mockito.doReturn;

import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

import com.teachdash.accounts.domain.MailDelivery;
import com.teachdash.accounts.domain.MailDeliveryProperties;
import com.teachdash.accounts.support.SmtpModeTest;
import com.teachdash.mail.support.MailLogCapture;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/**
 * student-enrolment R19-S1 to R19-S8 and R19-S10 to R19-S12: the per-teacher budget of refused email lookups.
 * Smtp mode is the default here; the spy lets the scenarios that need response mode switch to it, as R17-S15 does.
 */
@TestPropertySource(properties = {
		"teachdash.rate-limit.teacher-lookup.max=2",
		"teachdash.rate-limit.teacher-lookup.window=10m"
})
class TeacherLookupLimitTest extends SmtpModeTest {

	private static final String STUDENTS = "/api/teacher/students";
	private static final long WINDOW_SECONDS = 600;

	@MockitoSpyBean
	private MailDeliveryProperties delivery;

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

	/** Spends the given number of slots with refusals: the teacher's own address registered again. */
	private void spend(TestClient teacher, String takenEmail, int slots) {
		for (int i = 0; i < slots; i++) {
			register(teacher, takenEmail).then().statusCode(409).body("code", equalTo("EMAIL_TAKEN"));
		}
	}

	private static void assertLimited(Response response) {
		response.then().statusCode(429).body("code", equalTo("RATE_LIMITED"));
		long retryAfter = Long.parseLong(response.header("Retry-After"));
		assertThat(retryAfter, greaterThanOrEqualTo(1L));
		assertThat(retryAfter, lessThanOrEqualTo(WINDOW_SECONDS));
	}

	private static void assertLineLimited(Response response, int index) {
		assertFailed(response, index, "RATE_LIMITED");
		response.then().body("results[" + index + "].retryAfterSeconds", notNullValue());
		int seconds = response.path("results[" + index + "].retryAfterSeconds");
		assertThat((long) seconds, greaterThanOrEqualTo(1L));
		assertThat((long) seconds, lessThanOrEqualTo(WINDOW_SECONDS));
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

	@Test
	@DisplayName("[student-enrolment/R19-S2] An add after the limit is 429 for an existing and for a new email")
	void anAddAfterTheLimitIsLimitedForAnExistingAndForANewEmail() {
		// given a lookup budget of 2 per hour, a logged-in teacher who has used it with two refusals, a student
		// assigned to another teacher, and a new email
		UUID teacherA = newTeacher("a.r19s2");
		UUID teacherB = newTeacher("b.r19s2");
		TestClient teacher = asTeacher(teacherA);
		spend(teacher, emailOf(teacherB), 2);
		UUID foreign = studentOf(teacherB, "foreign.r19s2");
		String newEmail = address("new.r19s2");
		long users = countRows("users");
		long tokens = countRows("one_time_tokens");

		// when the teacher registers the student's email and then the new email
		var existing = register(teacher, emailOf(foreign));
		var fresh = register(teacher, newEmail);

		// then both responses are 429 with code RATE_LIMITED and a Retry-After between 1 and the window in seconds
		assertLimited(existing);
		assertLimited(fresh);
		// and the two answers do not differ in code or shape
		assertEquals(existing.<String>path("code"), fresh.<String>path("code"));
		assertEquals(propertiesOf(existing), propertiesOf(fresh));
		// and no account or assignment is created or changed, and no link is stored
		assertEquals(0, usersWithEmail(jdbc, newEmail));
		assertEquals(users, countRows("users"));
		assertEquals(0, assignmentsOfTeacher(jdbc, teacherA));
		assertEquals(1, assignmentsOfStudent(jdbc, foreign));
		assertEquals(tokens, countRows("one_time_tokens"));
	}

	@Test
	@DisplayName("[student-enrolment/R19-S3] A bulk line that hits the limit fails per line")
	void aBulkLineThatHitsTheLimitFailsPerLine() {
		// given a lookup budget of 2 per hour, a logged-in teacher with one refusal already counted, a student
		// assigned to the teacher, and a student assigned to another teacher
		UUID teacherA = newTeacher("a.r19s3");
		UUID teacherB = newTeacher("b.r19s3");
		TestClient teacher = asTeacher(teacherA);
		spend(teacher, emailOf(teacherB), 1);
		UUID own = studentOf(teacherA, "own.r19s3");
		UUID foreign = studentOf(teacherB, "foreign.r19s3");
		String firstNew = address("first.r19s3");
		String secondNew = address("second.r19s3");

		// when the teacher adds lines with a new email, the assigned student's email, the other teacher's
		// student's email, and a second new email
		var response = teacher.post(PATH, request(lines(firstNew, emailOf(own), emailOf(foreign), secondNew)));

		// then the response is 200, line 0 is created, line 1 fails with ALREADY_ENROLLED
		assertCounts(response, 1, 3);
		assertCreated(response, 0, firstNew);
		assertFailed(response, 1, "ALREADY_ENROLLED");
		// and lines 2 and 3 fail with RATE_LIMITED and retryAfterSeconds between 1 and the window in seconds
		assertLineLimited(response, 2);
		assertLineLimited(response, 3);
		// and nothing is stored for lines 2 and 3
		assertEquals(0, usersWithEmail(jdbc, secondNew));
		assertEquals(1, assignmentsOfStudent(jdbc, foreign));
		assertEquals(0, jdbc.sql("select count(*) from teacher_students where teacher_id = :t and student_id = :s")
				.param("t", teacherA).param("s", foreign).query(Long.class).single());
	}

	@Test
	@DisplayName("[student-enrolment/R19-S4] Single and bulk adds share one counter")
	void singleAndBulkAddsShareOneCounter() {
		// given a lookup budget of 2 per hour and a logged-in teacher who has registered one email of a teacher
		// with the single endpoint
		UUID teacherA = newTeacher("a.r19s4");
		String takenEmail = emailOf(newTeacher("b.r19s4"));
		String otherTaken = emailOf(newTeacher("c.r19s4"));
		TestClient teacher = asTeacher(teacherA);
		spend(teacher, takenEmail, 1);

		// when the teacher adds a bulk line with the same email, and then registers another email of a teacher
		// with the single endpoint
		var bulk = teacher.post(PATH, request(lines(takenEmail)));
		var single = register(teacher, otherTaken);

		// then the bulk line fails with EMAIL_TAKEN
		assertCounts(bulk, 0, 1);
		assertFailed(bulk, 0, "EMAIL_TAKEN");
		// and the single response is 429 with code RATE_LIMITED
		single.then().statusCode(429).body("code", equalTo("RATE_LIMITED"));
	}

	@Test
	@DisplayName("[student-enrolment/R19-S5] A success and a validation failure spend no slot")
	void aSuccessAndAValidationFailureSpendNoSlot() {
		// given a lookup budget of 2 per hour and a logged-in teacher
		UUID teacherA = newTeacher("a.r19s5");
		String takenEmail = emailOf(newTeacher("b.r19s5"));
		TestClient teacher = asTeacher(teacherA);

		// when the teacher registers a student with an invalid email, adds a bulk line with a blank name,
		// registers two students with new emails, and then registers a teacher's email twice
		var invalid = register(teacher, "not-an-email");
		var blank = teacher.post(PATH, request(List.of(line("", address("blank.r19s5")))));
		var firstNew = register(teacher, address("first.r19s5"));
		var secondNew = register(teacher, address("second.r19s5"));
		var firstTaken = register(teacher, takenEmail);
		var secondTaken = register(teacher, takenEmail);
		// and then a third refusal, as the two taken answers used the budget
		var thirdTaken = register(teacher, takenEmail);

		// then the first response is 400 with code VALIDATION_FAILED
		invalid.then().statusCode(400).body("code", equalTo("VALIDATION_FAILED"));
		// and the bulk line fails with VALIDATION_FAILED
		assertFailed(blank, 0, "VALIDATION_FAILED");
		// and the two registrations are 201
		firstNew.then().statusCode(201);
		secondNew.then().statusCode(201);
		// and the two last responses are 409 with code EMAIL_TAKEN
		firstTaken.then().statusCode(409).body("code", equalTo("EMAIL_TAKEN"));
		secondTaken.then().statusCode(409).body("code", equalTo("EMAIL_TAKEN"));
		// and the budget of 2 is real: the next refusal is limited
		thirdTaken.then().statusCode(429).body("code", equalTo("RATE_LIMITED"));
	}

	@Test
	@DisplayName("[student-enrolment/R19-S6] Another teacher has its own counter")
	void anotherTeacherHasItsOwnCounter() {
		// given a lookup budget of 2 per hour, teacher A who has used it, teacher B, and a student assigned to A
		UUID teacherA = newTeacher("a.r19s6");
		UUID teacherB = newTeacher("b.r19s6");
		TestClient clientA = asTeacher(teacherA);
		TestClient clientB = asTeacher(teacherB);
		spend(clientA, emailOf(teacherB), 2);
		UUID student = studentOf(teacherA, "student.r19s6");

		// when teacher B registers the student's email, and teacher A registers it too
		var byB = register(clientB, emailOf(student));
		var byA = register(clientA, emailOf(student));

		// then B's response is 409 with code STUDENT_EXISTS
		byB.then().statusCode(409).body("code", equalTo("STUDENT_EXISTS"));
		// and A's response is 429 with code RATE_LIMITED
		byA.then().statusCode(429).body("code", equalTo("RATE_LIMITED"));
	}

	@Test
	@DisplayName("[student-enrolment/R19-S7] The adds are answered again after the window")
	void theAddsAreAnsweredAgainAfterTheWindow() {
		// given a lookup budget of 2 per hour and a logged-in teacher who has used it
		UUID teacherA = newTeacher("a.r19s7");
		String takenEmail = emailOf(newTeacher("b.r19s7"));
		TestClient teacher = asTeacher(teacherA);
		spend(teacher, takenEmail, 2);

		// when the teacher registers a teacher's email before the window ends, then the window passes and the
		// teacher registers a teacher's email, and then a new email
		var beforeWindow = register(teacher, takenEmail);
		testClock().advance(Duration.ofSeconds(WINDOW_SECONDS + 1));
		var taken = register(teacher, takenEmail);
		var fresh = register(teacher, address("new.r19s7"));

		// then the add before the window ends was limited
		beforeWindow.then().statusCode(429).body("code", equalTo("RATE_LIMITED"));
		// and the first response after the window is 409 with code EMAIL_TAKEN
		taken.then().statusCode(409).body("code", equalTo("EMAIL_TAKEN"));
		// and the second is 201
		fresh.then().statusCode(201);
	}

	@Test
	@DisplayName("[student-enrolment/R19-S8] The limit applies in both mail modes")
	void theLimitAppliesInBothMailModes() {
		// given a lookup budget of 2 per hour and a logged-in teacher, in response mode and in smtp mode
		String takenEmail = emailOf(newTeacher("taken.r19s8"));
		TestClient inSmtp = asTeacher(newTeacher("smtp.r19s8"));
		TestClient inResponse = asTeacher(newTeacher("response.r19s8"));

		// when the teacher registers a teacher's email three times in each mode
		var smtp = List.of(register(inSmtp, takenEmail), register(inSmtp, takenEmail), register(inSmtp, takenEmail));
		doReturn(MailDelivery.RESPONSE).when(delivery).delivery();
		var response = List.of(register(inResponse, takenEmail), register(inResponse, takenEmail),
				register(inResponse, takenEmail));

		// then in each mode the first two responses are 409 with code EMAIL_TAKEN and the third is 429 with code
		// RATE_LIMITED
		for (var calls : List.of(smtp, response)) {
			calls.get(0).then().statusCode(409).body("code", equalTo("EMAIL_TAKEN"));
			calls.get(1).then().statusCode(409).body("code", equalTo("EMAIL_TAKEN"));
			calls.get(2).then().statusCode(429).body("code", equalTo("RATE_LIMITED"));
		}
	}

	@Test
	@DisplayName("[student-enrolment/R19-S10] A deactivated teacher still gets 401 first")
	void aDeactivatedTeacherStillGets401First() {
		// given a lookup budget of 2 per hour, a teacher who has used it and is then deactivated
		UUID teacherA = newTeacher("a.r19s10");
		String takenEmail = emailOf(newTeacher("b.r19s10"));
		TestClient teacher = asTeacher(teacherA);
		spend(teacher, takenEmail, 2);
		loggedInAdmin().post("/api/admin/teachers/" + teacherA + "/deactivate").then().statusCode(204);

		// when the teacher registers a teacher's email with the old session
		var response = register(teacher, takenEmail);

		// then the response is 401, not 429
		response.then().statusCode(401);
	}

	@Test
	@DisplayName("[student-enrolment/R19-S11] A limited add logs nothing")
	void aLimitedAddLogsNothing() {
		// given a lookup budget of 2 per hour and a logged-in teacher who has used it, in response mode and in
		// smtp mode
		UUID otherTeacher = newTeacher("other.r19s11");
		String takenEmail = emailOf(otherTeacher);
		TestClient inSmtp = asTeacher(newTeacher("smtp.r19s11"));
		TestClient inResponse = asTeacher(newTeacher("response.r19s11"));
		spend(inSmtp, takenEmail, 2);
		spend(inResponse, takenEmail, 2);
		UUID student = studentOf(otherTeacher, "student.r19s11");
		String studentEmail = emailOf(student);

		// when the teacher registers an existing student's email with the single endpoint and adds it as a bulk
		// line, in each mode
		List<String> lines;
		Response smtpSingle;
		Response smtpBulk;
		Response responseSingle;
		Response responseBulk;
		try (MailLogCapture logs = new MailLogCapture()) {
			smtpSingle = register(inSmtp, studentEmail);
			smtpBulk = inSmtp.post(PATH, request(lines(studentEmail)));
			doReturn(MailDelivery.RESPONSE).when(delivery).delivery();
			responseSingle = register(inResponse, studentEmail);
			responseBulk = inResponse.post(PATH, request(lines(studentEmail)));
			lines = logs.allMessages();
		}

		// then the single response is 429 and the bulk line fails with RATE_LIMITED, in each mode
		smtpSingle.then().statusCode(429);
		responseSingle.then().statusCode(429);
		assertLineLimited(smtpBulk, 0);
		assertLineLimited(responseBulk, 0);
		// and the log output has no email, link or student id from these calls
		String local = studentEmail.substring(0, studentEmail.indexOf('@')).toLowerCase(Locale.ROOT);
		for (String line : lines) {
			String lower = line.toLowerCase(Locale.ROOT);
			assertFalse(lower.contains(local), line);
			assertFalse(lower.contains("token="), line);
			assertFalse(lower.contains("/set-password"), line);
			assertFalse(lower.contains(student.toString().toLowerCase(Locale.ROOT)), line);
		}
	}

	@Test
	@DisplayName("[student-enrolment/R19-S12] A 403 caller spends nothing")
	void aForbiddenCallerSpendsNothing() {
		// given a lookup budget of 2 per hour, a logged-in student and a teacher's email
		UUID teacherA = newTeacher("a.r19s12");
		String takenEmail = emailOf(newTeacher("b.r19s12"));
		UUID student = createStudent(address("caller.r19s12"), "student-pass-1", "en");
		TestClient studentClient = loggedInAs(emailOf(student));

		// when the student registers the teacher's email three times with the single endpoint
		var calls = List.of(register(studentClient, takenEmail), register(studentClient, takenEmail),
				register(studentClient, takenEmail));

		// then every response is 403, none is 429 (a counter keyed by the student's id would limit the third)
		for (var call : calls) {
			call.then().statusCode(403);
		}
		// and a teacher who then registers the same email twice gets 409 with code EMAIL_TAKEN both times
		TestClient teacher = asTeacher(teacherA);
		var first = register(teacher, takenEmail);
		var second = register(teacher, takenEmail);
		first.then().statusCode(409).body("code", equalTo("EMAIL_TAKEN"));
		second.then().statusCode(409).body("code", equalTo("EMAIL_TAKEN"));
		// and the teacher's own budget of 2 is real and is the only one: the third refusal is limited
		register(teacher, takenEmail).then().statusCode(429).body("code", equalTo("RATE_LIMITED"));
		// and the student's calls count nothing: the student is still answered 403 after the teacher is limited
		register(studentClient, takenEmail).then().statusCode(403);
	}
}
