package com.teachdash.enrolment.api;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.teachdash.enrolment.domain.PendingRegistrationService;
import com.teachdash.enrolment.support.PendingRegistrations;
import com.teachdash.support.ApiTest;
import com.teachdash.support.Parallel;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** accounts R21 (S1 to S8, S11): pending registration and verification in response mode. */
class EmailVerificationTest extends ApiTest {

	private static final String JOIN = "/api/join-links/join";
	private static final String VERIFY = PendingRegistrations.VERIFY;
	private static final String STUDENTS = "/api/teacher/students";

	@Autowired
	private PendingRegistrationService pendingService;

	private PendingRegistrations pending;

	@BeforeEach
	void setUpPending() {
		pending = new PendingRegistrations(jdbc, clock);
	}

	private static Map<String, Object> joinBody(String token, String name, String email, String password) {
		return Map.of(
				"token", token,
				"name", name,
				"email", email,
				"timeZone", "UTC",
				"nativeLanguage", "en",
				"password", password);
	}

	private static Map<String, Object> joinBody(String token, String name, String email, String password,
			String timeZone, String nativeLanguage) {
		Map<String, Object> body = new HashMap<>(joinBody(token, name, email, password));
		body.put("timeZone", timeZone);
		body.put("nativeLanguage", nativeLanguage);
		return body;
	}

	private static Response verify(TestClient client, String token) {
		return client.post(VERIFY, Map.of("token", token));
	}

	private long usersWithEmail(String email) {
		return jdbc.sql("select count(*) from users where lower(email) = lower(:email)")
				.param("email", email)
				.query(Long.class)
				.single();
	}

	private List<UUID> teachersOf(Object studentId) {
		return jdbc.sql("select teacher_id from teacher_students where student_id = cast(:id as uuid)")
				.param("id", String.valueOf(studentId))
				.query(UUID.class)
				.list();
	}

	@Test
	@DisplayName("[accounts/R21-S1] Using the link creates the verified student and signs them in")
	void usingTheLinkCreatesTheVerifiedStudentAndSignsThemIn() {
		// given teacher A with a join link, and a client with a CSRF cookie and no session
		UUID teacherA = createUser("TEACHER", "Anna Petrova", "a@example.com", "teacher-pass-1", true);
		String link = createJoinLink(teacherA);
		TestClient teacher = loggedInAs("a@example.com");
		TestClient visitor = newClient();

		// when the client joins through the link with a new email and the password "new-password-1", sends the token of
		// the returned verifyLink to POST /api/email-verifications, and then sends a state-changing request with the
		// CSRF token from that response
		var join = visitor.post(JOIN, joinBody(link, "Nina", "nina@example.com", "new-password-1"));
		String oldCsrf = visitor.cookie("XSRF-TOKEN");
		var verification = verify(visitor, PendingRegistrations.verifyToken(join));
		var nextRequest = visitor.patch("/api/me", Map.of("name", "Changed Name", "timeZone", "UTC"));

		// then the verification response is 201 with exactly the properties id and teacherName (teacher A's name)
		verification.then().statusCode(201).body("teacherName", equalTo("Anna Petrova"));
		assertEquals(Set.of("id", "teacherName"), verification.jsonPath().getMap("$").keySet());
		String id = verification.path("id");
		assertNotNull(id);
		// and a session is started for the student
		assertNotNull(verification.cookie("SESSION"));
		visitor.get("/api/me").then().statusCode(200).body("email", equalTo("nina@example.com"));
		// and the response sets a new XSRF-TOKEN cookie different from the old one
		assertNotNull(verification.cookie("XSRF-TOKEN"));
		assertNotEquals(oldCsrf, verification.cookie("XSRF-TOKEN"));
		// and the next request is not rejected for CSRF
		nextRequest.then().statusCode(200);
		// and the student is in teacher A's list, teacher A is the student's only teacher
		teacher.get(STUDENTS).then().statusCode(200).body("items.id", contains(id));
		assertEquals(List.of(teacherA), teachersOf(id));
		// and the student logs in with "new-password-1" and has the role student
		TestClient loggedIn = newClient();
		loggedIn.login("nina@example.com", "new-password-1").then().statusCode(200);
		loggedIn.get("/api/me").then().statusCode(200).body("role", equalTo("STUDENT"));
		// and the student has no unused set-password link
		assertEquals(0, jdbc.sql("select count(*) from one_time_tokens where user_id = cast(:id as uuid) "
				+ "and used_at is null").param("id", id).query(Long.class).single());
		// and email_verified_at is set
		assertEquals(1, jdbc.sql("select count(*) from users where id = cast(:id as uuid) "
				+ "and email_verified_at is not null").param("id", id).query(Long.class).single());
		// and no pending registration is left for the email
		assertEquals(List.of(), pending.forEmail("nina@example.com"));
	}

	@Test
	@DisplayName("[accounts/R21-S2] Only the stored teacher is assigned, also when another person is signed in")
	void onlyTheStoredTeacherIsAssigned() {
		// given a pending registration through teacher A's link, teacher B with a join link and a student of their own,
		// and teacher B logged in
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		createJoinLink(teacherA);
		String token = pending.insert(teacherA, "nina@example.com");
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		createJoinLink(teacherB);
		UUID own = insertOwnStudent(teacherB, "Own", "own@example.com");
		TestClient clientB = loggedInAs("b@example.com");

		// when teacher B's client sends the token of that registration
		var response = verify(clientB, token);

		// then the response is 201
		response.then().statusCode(201);
		String id = response.path("id");
		// and the client's session is now the new student's
		clientB.get("/api/me").then().statusCode(200)
				.body("role", equalTo("STUDENT"))
				.body("email", equalTo("nina@example.com"));
		// and the student is in teacher A's list and not in teacher B's, and teacher B's list is unchanged
		loggedInAs("a@example.com").get(STUDENTS).then().statusCode(200).body("items.id", contains(id));
		loggedInAs("b@example.com").get(STUDENTS).then().statusCode(200)
				.body("items.id", not(hasItem(id)))
				.body("items.id", contains(own.toString()));
		// and teacher A is the student's only teacher
		assertEquals(List.of(teacherA), teachersOf(id));
	}

	@Test
	@DisplayName("[accounts/R21-S3] Parallel uses of one token create one account")
	void parallelUsesOfOneTokenCreateOneAccount() throws Exception {
		// given a pending registration through teacher A's link
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		createJoinLink(teacherA);
		String token = pending.insert(teacherA, "nina@example.com");

		// when several clients send its token in parallel
		List<Callable<Response>> calls = new ArrayList<>();
		for (int i = 0; i < 6; i++) {
			TestClient client = newClient();
			calls.add(() -> verify(client, token));
		}
		List<Response> responses = Parallel.run(calls);

		// then exactly one response is 201, all others are 410 with code LINK_INVALID
		List<Integer> statuses = responses.stream().map(Response::statusCode).toList();
		assertEquals(1, statuses.stream().filter(status -> status == 201).count(), statuses.toString());
		for (Response response : responses) {
			if (response.statusCode() != 201) {
				response.then().statusCode(410).body("code", equalTo("LINK_INVALID"));
			}
		}
		// and there is exactly one account with that email and one assignment
		assertEquals(1, usersWithEmail("nina@example.com"));
		assertEquals(1, countRows("teacher_students"));
	}

	@Test
	@DisplayName("[accounts/R21-S4] Dead links get one answer")
	void deadLinksGetOneAnswer() {
		// given an unknown token, a used token, a token of a registration made 7 days ago, a token of a registration of
		// a deactivated teacher, a token of a registration of a deactivated teacher whose email has since got an
		// account, and a token of a registration made 7 days less one minute ago
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		createJoinLink(teacherA);
		UUID gone = createUser("TEACHER", "Gone", "gone@example.com", "teacher-pass-1", false);
		String used = pending.insert(teacherA, "used@example.com");
		Instant now = clock.instant();
		String expired = pending.insert(teacherA, "expired@example.com", now.minus(Duration.ofDays(7)));
		String deactivated = pending.insert(gone, "deactivated@example.com");
		String taken = pending.insert(gone, "taken@example.com");
		createStudent("taken@example.com", "student-pass-1");
		String lastMinute = pending.insert(teacherA, "last@example.com",
				now.minus(Duration.ofDays(7)).plus(Duration.ofMinutes(1)));

		// when clients with no session send each token (the used one is used by a first client before)
		var firstUse = verify(newClient(), used);
		long usersBefore = countRows("users");
		long sessionsBefore = countRows("spring_session");
		List<TestClient> clients = new ArrayList<>();
		List<Response> dead = new ArrayList<>();
		for (String token : List.of("unknown-token-value", used, expired, deactivated, taken)) {
			TestClient client = newClient();
			clients.add(client);
			dead.add(verify(client, token));
		}
		long usersAfter = countRows("users");
		long sessionsAfter = countRows("spring_session");
		var last = verify(newClient(), lastMinute);

		// then the first five responses are 410 with code LINK_INVALID and the same body
		for (Response response : dead) {
			response.then().statusCode(410).body("code", equalTo("LINK_INVALID"));
			assertEquals(dead.get(0).asString(), response.asString());
		}
		firstUse.then().statusCode(201);
		// and no account is created by them and no session is started
		assertEquals(usersBefore, usersAfter);
		assertEquals(sessionsBefore, sessionsAfter);
		clients.forEach(client -> assertNull(client.cookie("SESSION")));
		// and the last response is 201
		last.then().statusCode(201);
	}

	@Test
	@DisplayName("[accounts/R21-S5] A changed join link or a reactivated teacher does not end a registration")
	void aChangedJoinLinkOrAReactivatedTeacherDoesNotEndARegistration() {
		// given pending registrations of three teachers, where the first teacher then generated a new join link, the
		// second disabled theirs, and the third was deactivated
		UUID first = createTeacher("t1@example.com", "teacher-pass-1");
		UUID second = createTeacher("t2@example.com", "teacher-pass-1");
		UUID third = createTeacher("t3@example.com", "teacher-pass-1");
		createJoinLink(first);
		createJoinLink(second);
		createJoinLink(third);
		String tokenOne = pending.insert(first, "one@example.com");
		String tokenTwo = pending.insert(second, "two@example.com");
		String tokenThree = pending.insert(third, "three@example.com");
		loggedInAs("t1@example.com").post("/api/teacher/join-link").then().statusCode(200);
		loggedInAs("t2@example.com").delete("/api/teacher/join-link").then().statusCode(204);
		TestClient admin = loggedInAdmin();
		admin.post("/api/admin/teachers/" + third + "/deactivate").then().statusCode(204);

		// when clients send the three tokens, and after the third teacher is reactivated the third token is sent again
		var responseOne = verify(newClient(), tokenOne);
		var responseTwo = verify(newClient(), tokenTwo);
		var responseThree = verify(newClient(), tokenThree);
		admin.post("/api/admin/teachers/" + third + "/reactivate").then().statusCode(204);
		var again = verify(newClient(), tokenThree);

		// then the first two responses are 201, the third is 410 with code LINK_INVALID and then 201
		responseOne.then().statusCode(201);
		responseTwo.then().statusCode(201);
		responseThree.then().statusCode(410).body("code", equalTo("LINK_INVALID"));
		again.then().statusCode(201);
		// and each student is in the list of the teacher whose link they joined through
		loggedInAs("t1@example.com").get(STUDENTS).then().statusCode(200)
				.body("items.id", contains(responseOne.<String>path("id")));
		loggedInAs("t2@example.com").get(STUDENTS).then().statusCode(200)
				.body("items.id", contains(responseTwo.<String>path("id")));
		TestClient teacherThree = newClient();
		teacherThree.login("t3@example.com", "teacher-pass-1").then().statusCode(200);
		teacherThree.get(STUDENTS).then().statusCode(200)
				.body("items.id", contains(again.<String>path("id")));
	}

	@Test
	@DisplayName("[accounts/R21-S6] Invalid requests are rejected and keep the registration")
	void invalidRequestsAreRejectedAndKeepTheRegistration() {
		// given a pending registration and its token
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		createJoinLink(teacherA);
		String token = pending.insert(teacherA, "nina@example.com");

		// when a client sends no token, a blank token and a token of 65 characters, then the real token without a CSRF
		// token, and then the real token with it
		var missing = newClient().post(VERIFY, Map.of());
		var blank = verify(newClient(), "   ");
		var tooLong = verify(newClient(), "a".repeat(65));
		var noCsrf = verify(newClient().withoutCsrfHeader(), token);
		long accountsAfterFour = usersWithEmail("nina@example.com");
		var valid = verify(newClient(), token);

		// then the first three responses are 400 with code VALIDATION_FAILED
		missing.then().statusCode(400).body("code", equalTo("VALIDATION_FAILED"));
		blank.then().statusCode(400).body("code", equalTo("VALIDATION_FAILED"));
		tooLong.then().statusCode(400).body("code", equalTo("VALIDATION_FAILED"));
		// and the fourth is 403 with code CSRF_INVALID
		noCsrf.then().statusCode(403).body("code", equalTo("CSRF_INVALID"));
		// and no account exists after them
		assertEquals(0, accountsAfterFour);
		// and the last is 201
		valid.then().statusCode(201);
	}

	@Test
	@DisplayName("[accounts/R21-S7] A newer registration replaces the older one for the same email")
	void aNewerRegistrationReplacesTheOlderOne() {
		// given teachers A and B, each with a join link, and a client with no session
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		String linkA = createJoinLink(teacherA);
		String linkB = createJoinLink(teacherB);
		TestClient client = newClient();

		// when the client joins through teacher A's link with the email " Anna@Example.com " and one name and password,
		// then a day later through teacher B's link with "anna@example.com" and another name, password, time zone and
		// language, and then sends the token of the first join, and then the token of the second
		var joinA = client.post(JOIN, joinBody(linkA, "Anna One", " Anna@Example.com ", "first-password-1",
				"Europe/Berlin", "en"));
		testClock().advance(Duration.ofDays(1));
		Instant secondJoin = clock.instant();
		var joinB = client.post(JOIN, joinBody(linkB, "Anna Two", "anna@example.com", "second-password-2",
				"Asia/Tokyo", "ru"));
		List<PendingRegistrations.Row> stored = pending.forEmail("anna@example.com");
		var verifyFirst = verify(client, PendingRegistrations.verifyToken(joinA));
		var verifySecond = verify(client, PendingRegistrations.verifyToken(joinB));

		// then both joins are 202
		joinA.then().statusCode(202);
		joinB.then().statusCode(202);
		// and one registration is stored, with the values of the second join and valid for 7 days from it
		assertEquals(1, stored.size());
		PendingRegistrations.Row row = stored.get(0);
		assertEquals("anna@example.com", row.email());
		assertEquals("Anna Two", row.name());
		assertEquals("Asia/Tokyo", row.timeZone());
		assertEquals("ru", row.nativeLanguage());
		assertEquals(teacherB, row.teacherId());
		assertEquals(secondJoin.plus(PendingRegistrations.VALIDITY), row.expiresAt());
		// and the first verification is 410 with code LINK_INVALID, and the second is 201
		verifyFirst.then().statusCode(410).body("code", equalTo("LINK_INVALID"));
		verifySecond.then().statusCode(201);
		String id = verifySecond.path("id");
		// and the account has the name and password of the second join
		assertEquals(1, usersWithEmail("anna@example.com"));
		assertEquals("Anna Two", jdbc.sql("select name from users where id = cast(:id as uuid)")
				.param("id", id).query(String.class).single());
		newClient().login("anna@example.com", "second-password-2").then().statusCode(200);
		newClient().login("anna@example.com", "first-password-1").then().statusCode(401);
		// and it is in teacher B's list only, and teacher A's list is empty
		assertEquals(List.of(teacherB), teachersOf(id));
		loggedInAs("b@example.com").get(STUDENTS).then().statusCode(200).body("items.id", contains(id));
		loggedInAs("a@example.com").get(STUDENTS).then().statusCode(200).body("items", empty());
	}

	@Test
	@DisplayName("[accounts/R21-S8] An account that appeared meanwhile is not touched")
	void anAccountThatAppearedMeanwhileIsNotTouched() {
		// given a pending registration through teacher A's link, and teacher B who then registered a student with the
		// same email
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		createJoinLink(teacherA);
		String token = pending.insert(teacherA, "nina@example.com");
		UUID teacherB = createTeacher("b@example.com", "teacher-pass-1");
		UUID student = createUser("STUDENT", "Bella", "nina@example.com", "bella-password-1", true);
		assignStudent(teacherB, student);
		String hash = jdbc.sql("select password_hash from users where id = :id").param("id", student)
				.query(String.class).single();
		long sessionsBefore = countRows("spring_session");
		TestClient client = newClient();

		// when the token is sent twice
		var first = verify(client, token);
		var second = verify(client, token);

		// then both responses are 409 with code EMAIL_TAKEN
		first.then().statusCode(409).body("code", equalTo("EMAIL_TAKEN"));
		second.then().statusCode(409).body("code", equalTo("EMAIL_TAKEN"));
		// and no session is started
		assertNull(client.cookie("SESSION"));
		assertEquals(sessionsBefore, countRows("spring_session"));
		// and that account keeps its name, password and teacher B
		assertEquals("Bella", jdbc.sql("select name from users where id = :id").param("id", student)
				.query(String.class).single());
		assertEquals(hash, jdbc.sql("select password_hash from users where id = :id").param("id", student)
				.query(String.class).single());
		assertEquals(List.of(teacherB), teachersOf(student));
		// and teacher A's list is empty
		loggedInAs("a@example.com").get(STUDENTS).then().statusCode(200).body("items", empty());
	}

	@Test
	@DisplayName("[accounts/R21-S11] The purge deletes expired registrations only")
	void thePurgeDeletesExpiredRegistrationsOnly() {
		// given one pending registration made more than 7 days ago and one made 1 day ago
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		createJoinLink(teacherA);
		Instant now = clock.instant();
		pending.insert(teacherA, "old@example.com", now.minus(Duration.ofDays(7)).minus(Duration.ofMinutes(1)));
		String newer = pending.insert(teacherA, "newer@example.com", now.minus(Duration.ofDays(1)));

		// when the purge runs
		pendingService.purgeExpired();
		List<String> left = pending.readAll().stream().map(PendingRegistrations.Row::email).toList();
		var response = verify(newClient(), newer);

		// then only the newer one is left in the database
		assertEquals(List.of("newer@example.com"), left);
		// and its token still gets 201
		response.then().statusCode(201);
	}
}
