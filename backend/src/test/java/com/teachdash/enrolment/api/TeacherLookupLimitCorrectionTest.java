package com.teachdash.enrolment.api;

import static org.hamcrest.MatcherAssert.assertThat;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.lessThanOrEqualTo;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

import com.teachdash.accounts.domain.MailDelivery;
import com.teachdash.accounts.domain.MailDeliveryProperties;
import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.accounts.support.EmailCorrectionTest;
import com.teachdash.mail.support.MailLogCapture;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/**
 * student-enrolment R19-S13, S14 and S16 to S18: a refused email correction shares the lookup budget of the adds.
 * Smtp mode is the default here; the spy switches to response mode, and each mode uses a teacher of its own.
 * Each iteration first witnesses its mode by a successful correction of another teacher.
 */
@TestPropertySource(properties = {
		"teachdash.rate-limit.teacher-lookup.max=2",
		"teachdash.rate-limit.teacher-lookup.window=10m"
})
class TeacherLookupLimitCorrectionTest extends EmailCorrectionTest {

	private static final String STUDENTS = "/api/teacher/students";
	private static final long WINDOW_SECONDS = 600;
	private static final List<MailDelivery> MODES = List.of(MailDelivery.RESPONSE, MailDelivery.SMTP);

	@MockitoSpyBean
	private MailDeliveryProperties delivery;

	@MockitoSpyBean
	private UserRepository users;

	private Response register(TestClient client, String email) {
		return client.post(STUDENTS, teacherBody(email, "en"));
	}

	private Response correctStudent(TestClient client, UUID student, String email) {
		return correct(client, STUDENTS + "/" + student + "/email", email);
	}

	private void useMode(MailDelivery mode) {
		doReturn(mode).when(delivery).delivery();
	}

	/** A successful correction answers with the property of the mode in force, so a spy with no effect fails. */
	private void assertModeInForce(MailDelivery mode) {
		String teacherEmail = address("witness.teacher");
		UUID teacherId = createTeacher(teacherEmail, "teacher-pass-1");
		UUID student = studentWithoutPassword(teacherId, "witness.student").id();

		var response = correctStudent(loggedInAs(teacherEmail), student, address("witness.new"));

		response.then().statusCode(200);
		String property = mode == MailDelivery.SMTP ? "mailedTo" : "setPasswordLink";
		assertEquals(Set.of(property), propertiesOf(response));
	}

	/** An assigned student with no password and an unused set-password link. */
	private record Student(
			UUID id,
			String email,
			String link) {
	}

	private Student studentWithoutPassword(UUID teacherId, String name) {
		String email = address(name);
		UUID id = accountWithoutPassword("STUDENT", email, "en");
		assignStudent(teacherId, id);
		return new Student(id, email, createToken(id, "SET_PASSWORD", false, teacherId));
	}

	private String otherAccount(String name) {
		String email = address(name);
		createTeacher(email, "teacher-pass-2");
		return email;
	}

	private static void assertCode(Response response, int status, String code) {
		response.then().statusCode(status).body("code", equalTo(code));
	}

	private static void assertLimited(Response response) {
		assertCode(response, 429, "RATE_LIMITED");
		long retryAfter = Long.parseLong(response.header("Retry-After"));
		assertThat(retryAfter, greaterThanOrEqualTo(1L));
		assertThat(retryAfter, lessThanOrEqualTo(WINDOW_SECONDS));
	}

	@Test
	@DisplayName("[student-enrolment/R19-S13] A taken correction and a refused add share one counter")
	void aTakenCorrectionAndARefusedAddShareOneCounter() {
		for (MailDelivery mode : MODES) {
			// given a lookup budget of 2 per hour, a logged-in teacher with an assigned student with no password
			// and an unused set-password link, and another account with its own address
			useMode(mode);
			assertModeInForce(mode);
			String teacherEmail = address("a.r19s13");
			UUID teacherId = createTeacher(teacherEmail, "teacher-pass-1");
			Student student = studentWithoutPassword(teacherId, "student.r19s13");
			String teacherTaken = otherAccount("taken.r19s13");
			String otherTaken = otherAccount("other.r19s13");
			String newEmail = address("new.r19s13");
			TestClient teacher = loggedInAs(teacherEmail);
			long accounts = countRows("users");

			// when the teacher registers a teacher's email, corrects the student's email to the other account's
			// address, and then registers a new email
			var add = register(teacher, teacherTaken);
			var correction = correctStudent(teacher, student.id(), otherTaken);
			var fresh = register(teacher, newEmail);

			// then the responses are 409 EMAIL_TAKEN, 409 EMAIL_TAKEN and 429 RATE_LIMITED
			assertCode(add, 409, "EMAIL_TAKEN");
			assertCode(correction, 409, "EMAIL_TAKEN");
			assertCode(fresh, 429, "RATE_LIMITED");
			// and no account is created
			assertEquals(accounts, countRows("users"));
			// and the student's email and link are unchanged
			assertNothingChanged(student.id(), student.email(), student.link());
		}
	}

	@Test
	@DisplayName("[student-enrolment/R19-S14] A correction after the limit is 429 for a taken and for a new address")
	void aCorrectionAfterTheLimitIsLimitedForATakenAndForANewAddress() {
		for (MailDelivery mode : MODES) {
			// given a lookup budget of 2 per hour, a logged-in teacher who has used it with two refused adds, an
			// assigned student with no password and an unused set-password link, and another account
			useMode(mode);
			assertModeInForce(mode);
			String teacherEmail = address("a.r19s14");
			UUID teacherId = createTeacher(teacherEmail, "teacher-pass-1");
			Student student = studentWithoutPassword(teacherId, "student.r19s14");
			String otherTaken = otherAccount("other.r19s14");
			String newEmail = address("new.r19s14");
			TestClient teacher = loggedInAs(teacherEmail);
			for (int i = 0; i < 2; i++) {
				assertCode(register(teacher, otherTaken), 409, "EMAIL_TAKEN");
			}
			worker.runDue();
			int jobsBefore = mailJobs().size();
			long callsBefore = sender.calls();

			// when the teacher corrects the student's email to the other account's address and then to a new one
			Response taken;
			Response fresh;
			List<String> lines;
			try (MailLogCapture logs = new MailLogCapture()) {
				taken = correctStudent(teacher, student.id(), otherTaken);
				fresh = correctStudent(teacher, student.id(), newEmail);
				lines = logs.allMessages();
			}
			worker.runDue();

			// then both responses are 429 RATE_LIMITED with a Retry-After inside the window
			assertLimited(taken);
			assertLimited(fresh);
			// and they do not differ in code or shape
			assertEquals(taken.<String>path("code"), fresh.<String>path("code"));
			assertEquals(propertiesOf(taken), propertiesOf(fresh));
			// and no mail is queued
			assertEquals(jobsBefore, mailJobs().size());
			assertTrue(jobsFor(newEmail).isEmpty());
			assertEquals(callsBefore, sender.calls());
			// and the log output of the two calls has no email, link or student id
			assertNoAddressIn(lines, teacherEmail, student.email(), otherTaken, newEmail);
			for (String line : lines) {
				String lower = line.toLowerCase(Locale.ROOT);
				assertFalse(lower.contains("token="), line);
				assertFalse(lower.contains("/set-password"), line);
				assertFalse(lower.contains(student.id().toString()), line);
			}
			// and the email is unchanged, no new link is stored and the older link still sets the password
			assertNothingChanged(student.id(), student.email(), student.link());
		}
	}

	@Test
	@DisplayName("[student-enrolment/R19-S16] The 404 and state checks come before the limit and count nothing")
	void theNotFoundAndStateChecksComeBeforeTheLimitAndCountNothing() {
		for (MailDelivery mode : MODES) {
			// given a lookup budget of 2 per hour, a logged-in teacher A, a student assigned to teacher B, a
			// deactivated student and a student with a password assigned to A, a student with no password assigned
			// to A, and another account with its own address
			useMode(mode);
			assertModeInForce(mode);
			String teacherEmail = address("a.r19s16");
			UUID teacherA = createTeacher(teacherEmail, "teacher-pass-1");
			UUID teacherB = createTeacher(address("b.r19s16"), "teacher-pass-1");
			UUID ofB = studentWithoutPassword(teacherB, "of-b.r19s16").id();
			UUID deactivated = studentWithoutPassword(teacherA, "off.r19s16").id();
			deactivate(deactivated);
			UUID locked = createStudent(address("locked.r19s16"), "student-pass-1");
			assignStudent(teacherA, locked);
			UUID free = studentWithoutPassword(teacherA, "free.r19s16").id();
			String otherTaken = otherAccount("other.r19s16");
			TestClient teacher = loggedInAs(teacherEmail);

			// when teacher A corrects the email of B's student, of the deactivated student and of the student with
			// a password, then of the student with no password to the other account's address three times, and then
			// repeats the first three calls
			var foreign = correctStudent(teacher, ofB, otherTaken);
			var off = correctStudent(teacher, deactivated, otherTaken);
			var withPassword = correctStudent(teacher, locked, otherTaken);
			var first = correctStudent(teacher, free, otherTaken);
			var second = correctStudent(teacher, free, otherTaken);
			var third = correctStudent(teacher, free, otherTaken);
			var foreignAgain = correctStudent(teacher, ofB, otherTaken);
			var offAgain = correctStudent(teacher, deactivated, otherTaken);
			var withPasswordAgain = correctStudent(teacher, locked, otherTaken);

			// then the first three are 404 NOT_FOUND, 409 TARGET_ACCOUNT_DEACTIVATED and 409 EMAIL_LOCKED
			assertCode(foreign, 404, "NOT_FOUND");
			assertCode(off, 409, "TARGET_ACCOUNT_DEACTIVATED");
			assertCode(withPassword, 409, "EMAIL_LOCKED");
			// and the next two are 409 EMAIL_TAKEN and the third is 429 RATE_LIMITED
			assertCode(first, 409, "EMAIL_TAKEN");
			assertCode(second, 409, "EMAIL_TAKEN");
			assertCode(third, 429, "RATE_LIMITED");
			// and the last three are the same as the first three, none 429
			assertCode(foreignAgain, 404, "NOT_FOUND");
			assertCode(offAgain, 409, "TARGET_ACCOUNT_DEACTIVATED");
			assertCode(withPasswordAgain, 409, "EMAIL_LOCKED");
		}
	}

	@Test
	@DisplayName("[student-enrolment/R19-S17] A correction that is not refused for a taken address counts nothing")
	void aCorrectionThatIsNotRefusedForATakenAddressCountsNothing() {
		// given smtp mode, a lookup budget of 2 per hour, a logged-in teacher, an assigned student with no
		// password, and another account with its own address
		String teacherEmail = address("a.r19s17");
		UUID teacherId = createTeacher(teacherEmail, "teacher-pass-1");
		UUID student = studentWithoutPassword(teacherId, "student.r19s17").id();
		String otherTaken = otherAccount("other.r19s17");
		String newEmail = address("new.r19s17");
		TestClient teacher = loggedInAs(teacherEmail);

		// when the teacher corrects the email to a new address, to the same address in upper case and to
		// "c,d"@example.com, and then to the other account's address three times
		var changed = correctStudent(teacher, student, newEmail);
		var upper = correctStudent(teacher, student, newEmail.toUpperCase());
		var undeliverable = correctStudent(teacher, student, "\"c,d\"@example.com");
		var first = correctStudent(teacher, student, otherTaken);
		var second = correctStudent(teacher, student, otherTaken);
		var third = correctStudent(teacher, student, otherTaken);

		// then the responses are 200, 200 and 422 EMAIL_NOT_DELIVERABLE
		changed.then().statusCode(200);
		upper.then().statusCode(200);
		assertCode(undeliverable, 422, "EMAIL_NOT_DELIVERABLE");
		// and then 409 EMAIL_TAKEN twice, and the last is 429 RATE_LIMITED
		assertCode(first, 409, "EMAIL_TAKEN");
		assertCode(second, 409, "EMAIL_TAKEN");
		assertCode(third, 429, "RATE_LIMITED");
	}

	@Test
	@DisplayName("[student-enrolment/R19-S18] An address taken between the lookup and the store counts too")
	void anAddressTakenBetweenTheLookupAndTheStoreCountsToo() {
		for (MailDelivery mode : MODES) {
			// given a lookup budget of 2 per hour, a logged-in teacher, an assigned student with no password, and
			// an address that another account takes after the lookup, so only the store finds it taken
			useMode(mode);
			assertModeInForce(mode);
			String teacherEmail = address("a.r19s18");
			UUID teacherId = createTeacher(teacherEmail, "teacher-pass-1");
			Student student = studentWithoutPassword(teacherId, "student.r19s18");
			String otherTaken = otherAccount("other.r19s18");
			TestClient teacher = loggedInAs(teacherEmail);
			doReturn(Optional.empty()).when(users).findByEmailIgnoreCase(otherTaken);

			// when the teacher corrects the student's email to that address three times
			var first = correctStudent(teacher, student.id(), otherTaken);
			var second = correctStudent(teacher, student.id(), otherTaken);
			var third = correctStudent(teacher, student.id(), otherTaken);

			// then the first two responses are 409 EMAIL_TAKEN and the third is 429 RATE_LIMITED
			assertCode(first, 409, "EMAIL_TAKEN");
			assertCode(second, 409, "EMAIL_TAKEN");
			assertCode(third, 429, "RATE_LIMITED");
			// and the two refusals came from the store, and the limited call did not reach it
			verify(users, times(2)).updateEmail(student.id(), otherTaken);
			// and the student's email is unchanged
			assertEquals(student.email(), emailOf(student.id()));
		}
	}
}
