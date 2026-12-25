package com.teachdash.enrolment.api;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.accounts.support.SmtpModeTest;
import com.teachdash.enrolment.support.PendingRegistrations;
import com.teachdash.jobs.support.JobRows;
import com.teachdash.mail.domain.MailMessage;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** student-enrolment R9-S13 to R9-S15 and R9-S17: the visitor's join in smtp mode. */
class JoinLinkVerificationMailTest extends SmtpModeTest {

	private static final String JOIN = "/api/join-links/join";
	private static final String STUDENTS = "/api/teacher/students";
	private static final String VERIFY_PREFIX = APP_BASE_URL + "/verify-email#token=";

	private static final Pattern VERIFY_LINK = Pattern.compile("\\S*/verify-email#token=\\S+");

	private static Map<String, Object> joinBody(String token, String name, String email, String nativeLanguage) {
		return Map.of(
				"token", token,
				"name", name,
				"email", email,
				"timeZone", "UTC",
				"nativeLanguage", nativeLanguage,
				"password", "new-password-1");
	}

	private static Response verify(TestClient client, String token) {
		return client.post(PendingRegistrations.VERIFY, Map.of("token", token));
	}

	/** The verification link in a mail text, or a marker that is no link when the text has none. */
	private static String verifyLinkIn(String text) {
		Matcher matcher = VERIFY_LINK.matcher(text);
		return matcher.find() ? matcher.group() : "no-link";
	}

	private PendingRegistrations pending() {
		return new PendingRegistrations(jdbc, clock);
	}

	private long usersWithEmail(String email) {
		return jdbc.sql("select count(*) from users where lower(email) = lower(:email)")
				.param("email", email)
				.query(Long.class)
				.single();
	}

	@Test
	@DisplayName("[student-enrolment/R9-S13] A throttled address keeps its older registration")
	void aThrottledAddressKeepsItsOlderRegistration() {
		// given smtp mode and teachers A and B with join links
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		String linkA = createJoinLink(teacherA);
		String linkB = createJoinLink(teacherB);
		String email = address("nina.r9s13");
		TestClient visitor = newClient();

		// when an email joins through teacher A's link 5 times, then through teacher B's link with another name, the
		// worker runs due jobs, and the newest mailed token is used
		List<Response> firstFive = new ArrayList<>();
		for (int i = 0; i < 5; i++) {
			firstFive.add(visitor.post(JOIN, joinBody(linkA, "Nina First", email, "en")));
			// jobs are read and run by their run time, so each mail gets its own
			testClock().advance(Duration.ofSeconds(1));
		}
		int queuedBeforeSixth = jobsFor(email).size();
		var sixth = visitor.post(JOIN, joinBody(linkB, "Other Name", email, "en"));
		List<JobRows.Row> queued = jobsFor(email);
		String newest = queued.isEmpty()
				? "no-link"
				: verifyLinkIn(queued.get(queued.size() - 1).payload().path("body").asString());
		worker.runDue();
		var verification = verify(newClient(), tokenFrom(newest));

		// then the first five joins are 202
		firstFive.forEach(response -> response.then().statusCode(202));
		// and the sixth is 429 with code RATE_LIMITED and a Retry-After header and queues no mail
		assertMailThrottled(sixth);
		assertEquals(5, queuedBeforeSixth);
		assertEquals(5, queued.size());
		assertEquals(5, sender.sentTo(email).size());
		// and the verification is 201
		verification.then().statusCode(201);
		String id = verification.path("id");
		// and the student has the name of the first five joins
		assertEquals("Nina First", jdbc.sql("select name from users where lower(email) = lower(:email)")
				.param("email", email)
				.query(String.class)
				.single());
		// and is in teacher A's list, not teacher B's
		loggedInAs("a@example.com").get(STUDENTS).then().statusCode(200).body("items.id", contains(id));
		loggedInAs("b@example.com").get(STUDENTS).then().statusCode(200).body("items", empty());
	}

	@Test
	@DisplayName("[student-enrolment/R9-S14] An address the mail queue cannot take stores nothing")
	void anAddressTheMailQueueCannotTakeStoresNothing() {
		// given smtp mode, teacher A with a join link, and a student account with the email "c,d"@example.com
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		String link = createJoinLink(teacherA);
		createStudent("\"c,d\"@example.com", "student-pass-1");

		// when a client with no session joins with "a,b"@example.com, and then with "c,d"@example.com
		TestClient visitor = newClient();
		var first = visitor.post(JOIN, joinBody(link, "Nina", "\"a,b\"@example.com", "en"));
		var second = visitor.post(JOIN, joinBody(link, "Nina", "\"c,d\"@example.com", "en"));

		// then the first response is 422 with code EMAIL_NOT_DELIVERABLE
		first.then().statusCode(422).body("code", equalTo("EMAIL_NOT_DELIVERABLE"));
		// and the second is 409 with code EMAIL_TAKEN
		second.then().statusCode(409).body("code", equalTo("EMAIL_TAKEN"));
		// and no pending registration and no mail.send job exists
		assertEquals(List.of(), pending().readAll());
		assertEquals(List.of(), mailJobs());
		assertEquals(0, usersWithEmail("\"a,b\"@example.com"));
	}

	@Test
	@DisplayName("[student-enrolment/R9-S15] In smtp mode the verification link is mailed, in the chosen language")
	void theVerificationLinkIsMailedInTheChosenLanguage() {
		// given smtp mode and teacher A with a join link
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		String link = createJoinLink(teacherA);
		String english = address("anna.r9s15");
		String russian = address("olga.r9s15");
		String name = "Visit http://evil.example";

		// when a client with no session joins with the native language "en", a new email and the name, another joins
		// with "ru", another new email and the same name, the worker runs due jobs, and the first mailed link's token
		// is used
		var first = newClient().post(JOIN, joinBody(link, name, english, "en"));
		var second = newClient().post(JOIN, joinBody(link, name, russian, "ru"));
		worker.runDue();
		List<MailMessage> enMails = sender.sentTo(english);
		List<MailMessage> ruMails = sender.sentTo(russian);
		String enLink = enMails.isEmpty() ? "no-link" : verifyLinkIn(enMails.get(0).body());
		var verification = verify(newClient(), tokenFrom(enLink));

		// then both join responses are 202 with exactly the property mailedTo
		first.then().statusCode(202);
		assertProperties(first, "mailedTo");
		second.then().statusCode(202);
		assertProperties(second, "mailedTo");
		// and the first mail's subject and body are in English
		assertEquals(1, enMails.size());
		MailMessage en = enMails.get(0);
		assertFalse(hasCyrillic(en.subject() + en.body()), en.subject() + en.body());
		// and the second's in Russian
		assertEquals(1, ruMails.size());
		MailMessage ru = ruMails.get(0);
		assertTrue(hasCyrillic(ru.subject()), ru.subject());
		assertTrue(hasCyrillic(ru.body()), ru.body());
		// and each carries a link that starts with APP_BASE_URL followed by /verify-email#token=
		assertTrue(enLink.startsWith(VERIFY_PREFIX), en.body());
		assertTrue(verifyLinkIn(ru.body()).startsWith(VERIFY_PREFIX), ru.body());
		// and the verification response is 201
		verification.then().statusCode(201);
		// and each mail says that opening the link creates the account and to ignore the mail if the reader did not
		// ask for it
		String enText = (en.subject() + "\n" + en.body()).toLowerCase(Locale.ROOT);
		assertContains(enText, "open");
		assertContains(enText, "creat");
		assertContains(enText, "account");
		assertContains(enText, "ignore");
		assertContains(enText, "(did not|didn't|didn’t|have not|haven't|haven’t) (ask|request)");
		String ruText = (ru.subject() + "\n" + ru.body()).toLowerCase(Locale.ROOT);
		assertContains(ruText, "(откр|откро|перейд|переход|перейти)");
		assertContains(ruText, "созда");
		assertContains(ruText, "(уч[её]тн|аккаунт)");
		assertContains(ruText, "(игнорир|не обращайте внимания)");
		assertContains(ruText, "не (запрашивали|просили)");
		// and neither its subject nor its body contains the submitted name or "evil.example"
		for (String text : List.of(enText, ruText)) {
			assertFalse(text.contains(name.toLowerCase(Locale.ROOT)), text);
			assertFalse(text.contains("evil.example"), text);
		}
	}

	private static void assertContains(String text, String regex) {
		assertTrue(Pattern.compile(regex).matcher(text).find(), "no match of " + regex + " in: " + text);
	}

	@Test
	@DisplayName("[student-enrolment/R9-S17] In smtp mode a refused join stores and queues nothing")
	void aRefusedJoinStoresAndQueuesNothing() {
		// given smtp mode, teacher A with a join link, a logged-in teacher B, a student account whose address has
		// already used its 5 mails of the hour, and a client with no session
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		String link = createJoinLink(teacherA);
		createTeacher("b@example.com", "teacher-pass-1");
		TestClient teacherB = loggedInAs("b@example.com");
		String taken = address("anna.r9s17");
		createStudent(taken, "student-pass-1");
		useUpTheThrottle(taken);
		String fresh = address("nina.r9s17");
		List<JobRows.Row> jobsBefore = mailJobs();
		TestClient visitor = newClient();

		// when teacher B joins through the link with a new email, and the client joins without a CSRF token, then with
		// an invalid email, then through an unknown link token, and then with the student's email
		var asTeacher = teacherB.post(JOIN, joinBody(link, "Nina", fresh, "en"));
		var noCsrf = newClient().withoutCsrfHeader().post(JOIN, joinBody(link, "Nina", fresh, "en"));
		var invalid = visitor.post(JOIN, joinBody(link, "Nina", "not-an-email", "en"));
		var unknown = visitor.post(JOIN, joinBody("unknown-token-value", "Nina", fresh, "en"));
		var existing = visitor.post(JOIN, joinBody(link, "Nina", taken, "en"));

		// then the responses are 403, 403 CSRF_INVALID, 400 VALIDATION_FAILED, 410 LINK_INVALID and 409 EMAIL_TAKEN
		asTeacher.then().statusCode(403);
		noCsrf.then().statusCode(403).body("code", equalTo("CSRF_INVALID"));
		invalid.then().statusCode(400).body("code", equalTo("VALIDATION_FAILED"));
		unknown.then().statusCode(410).body("code", equalTo("LINK_INVALID"));
		existing.then().statusCode(409).body("code", equalTo("EMAIL_TAKEN"));
		// and no pending registration exists
		assertEquals(List.of(), pending().readAll());
		// and these requests queue no mail.send job
		assertEquals(5, jobsBefore.size());
		assertEquals(jobsBefore, mailJobs());
	}
}
