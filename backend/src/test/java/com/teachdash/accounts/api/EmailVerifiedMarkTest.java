package com.teachdash.accounts.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.core.env.Environment;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.context.TestPropertySource;

import com.teachdash.accounts.domain.AdminBootstrap;
import com.teachdash.support.ApiTest;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** accounts R20: when an address was proven. */
@TestPropertySource(properties = { "ADMIN_EMAIL=boss@example.com", "ADMIN_NAME=The Boss",
		"ADMIN_PASSWORD=different-password" })
class EmailVerifiedMarkTest extends ApiTest {

	@Autowired
	private AdminBootstrap bootstrap;

	@Autowired
	private Environment environment;

	private Instant verifiedAt(UUID userId) {
		return jdbc.sql("select email_verified_at from users where id = :id")
				.param("id", userId)
				.query((rs, i) -> java.util.Optional.ofNullable(rs.getTimestamp("email_verified_at"))
						.map(Timestamp::toInstant))
				.single()
				.orElse(null);
	}

	private void markVerified(UUID userId, Instant at) {
		jdbc.sql("update users set email_verified_at = :at where id = :id")
				.param("at", Timestamp.from(at))
				.param("id", userId)
				.update();
	}

	private Response useLink(String token, String password) {
		return newClient().post("/api/password-links", Map.of("token", token, "password", password));
	}

	@Test
	@DisplayName("[accounts/R20-S1] The migration marks every existing account")
	void theMigrationMarksEveryExistingAccount() {
		// given a database at the schema before this change, with an admin, a teacher, a student with a password, a
		// student without a password and a deactivated account, each with its own created_at
		String url = environment.getProperty("spring.datasource.url");
		String username = environment.getProperty("spring.datasource.username");
		String password = environment.getProperty("spring.datasource.password");
		String database = "backfill_" + UUID.randomUUID().toString().replace("-", "");
		jdbc.sql("create database " + database).update();
		try {
			int query = url.indexOf('?');
			String base = query < 0 ? url : url.substring(0, query);
			String otherUrl = base.substring(0, base.lastIndexOf('/') + 1) + database
					+ (query < 0 ? "" : url.substring(query));
			Flyway.configure().dataSource(otherUrl, username, password).target("49").load().migrate();
			JdbcClient old = JdbcClient.create(new DriverManagerDataSource(otherUrl, username, password));
			Map<UUID, Instant> created = new LinkedHashMap<>();
			Instant start = Instant.parse("2025-03-01T10:15:30.123456Z");
			Object[][] accounts = {
					{ "ADMIN", "admin@example.com", "{noop}x", true, null },
					{ "TEACHER", "teacher@example.com", "{noop}x", true, "en" },
					{ "STUDENT", "with@example.com", "{noop}x", true, "ru" },
					{ "STUDENT", "without@example.com", null, true, "en" },
					{ "STUDENT", "off@example.com", "{noop}x", false, "en" } };
			for (int i = 0; i < accounts.length; i++) {
				UUID id = UUID.randomUUID();
				Instant at = start.plus(Duration.ofDays(i)).truncatedTo(ChronoUnit.MICROS);
				old.sql("""
						insert into users (id, email, name, role, password_hash, time_zone, active, created_at,
						                   native_language)
						values (:id, :email, 'Old', :role, :hash, 'UTC', :active, :created, :language)
						""")
						.param("id", id)
						.param("role", accounts[i][0])
						.param("email", accounts[i][1])
						.param("hash", accounts[i][2])
						.param("active", accounts[i][3])
						.param("language", accounts[i][4])
						.param("created", Timestamp.from(at))
						.update();
				created.put(id, at);
			}

			// when the newer migrations are applied
			Flyway.configure().dataSource(otherUrl, username, password).load().migrate();

			// then the email_verified_at of each account, read from the database, equals its created_at
			Map<UUID, Instant> verified = new LinkedHashMap<>();
			old.sql("select id, email_verified_at from users order by created_at")
					.query((rs, i) -> {
						Timestamp at = rs.getTimestamp("email_verified_at");
						verified.put(rs.getObject("id", UUID.class), at == null ? null : at.toInstant());
						return 0;
					})
					.list();
			assertEquals(created, verified);
		}
		finally {
			jdbc.sql("drop database " + database + " with (force)").update();
		}
	}

	@Test
	@DisplayName("[accounts/R20-S2] The first admin is marked")
	void theFirstAdminIsMarked() throws Exception {
		// given an empty database and the admin variables are set
		assertEquals(0, countRows("users"));

		// when the application starts
		bootstrap.run(new DefaultApplicationArguments());

		// then the admin account's email_verified_at is set
		UUID admin = jdbc.sql("select id from users where role = 'ADMIN' and email = 'boss@example.com'")
				.query(UUID.class)
				.single();
		assertNotNull(verifiedAt(admin));
	}

	@Test
	@DisplayName("[accounts/R20-S3] A set-password or reset link use marks an unmarked account")
	void aLinkUseMarksAnUnmarkedAccount() {
		// given a student registered by a teacher, with a set-password link, and a second account with a password, an
		// empty email_verified_at and a reset link
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		UUID student = createUser("STUDENT", "Mia", "mia@example.com", null, true);
		assignStudent(teacher, student);
		String setPassword = createToken(student, "SET_PASSWORD", false, teacher);
		UUID second = createStudent("second@example.com", "old-password-1");
		String reset = createToken(second, "RESET_PASSWORD", false, teacher);
		assertNull(verifiedAt(second));

		// when both links are used to set a password
		Instant studentBefore = verifiedAt(student);
		var first = useLink(setPassword, "new-password-1");
		var other = useLink(reset, "new-password-2");

		// then the student's email_verified_at is empty before the use and set after it, the second account's is set,
		// and both responses are 200
		assertNull(studentBefore);
		first.then().statusCode(200);
		other.then().statusCode(200);
		assertNotNull(verifiedAt(student), "the student's mark after the set-password link use");
		assertNotNull(verifiedAt(second), "the second account's mark after the reset link use");
	}

	@Test
	@DisplayName("[accounts/R20-S4] A later link use keeps the first time")
	void aLaterLinkUseKeepsTheFirstTime() {
		// given an account whose email_verified_at is an earlier time, with a reset link
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		UUID student = createStudent("mia@example.com", "old-password-1");
		Instant earlier = Instant.parse("2025-01-02T03:04:05Z");
		markVerified(student, earlier);
		String reset = createToken(student, "RESET_PASSWORD", false, teacher);

		// when the link is used to set a new password
		var response = useLink(reset, "new-password-1");

		// then the response is 200 and email_verified_at is still the earlier time
		response.then().statusCode(200);
		assertEquals(earlier, verifiedAt(student));
	}

	@Test
	@DisplayName("[accounts/R20-S5] Correcting an address clears the mark")
	void correctingAnAddressClearsTheMark() {
		// given a teacher and a student assigned to another teacher, both without a password and with
		// email_verified_at set
		TestClient admin = loggedInAdmin();
		UUID teacher = createUser("TEACHER", "Anna", "old.teacher@example.com", null, true);
		UUID otherTeacher = createTeacher("b@example.com", "teacher-pass-1");
		UUID student = createUser("STUDENT", "Mia", "old.student@example.com", null, true);
		assignStudent(otherTeacher, student);
		Instant earlier = Instant.parse("2025-01-02T03:04:05Z");
		markVerified(teacher, earlier);
		markVerified(student, earlier);
		TestClient studentsTeacher = loggedInAs("b@example.com");

		// when an admin corrects the teacher's email (R22) and the student's teacher corrects the student's email
		// (R23), and then each new set-password link is used
		var teacherCorrection = admin.post("/api/admin/teachers/" + teacher + "/email",
				Map.of("email", "new.teacher@example.com"));
		Instant teacherAfterCorrection = verifiedAt(teacher);
		var studentCorrection = studentsTeacher.post("/api/teacher/students/" + student + "/email",
				Map.of("email", "new.student@example.com"));
		Instant studentAfterCorrection = verifiedAt(student);
		var teacherUse = useLink(tokenFrom(teacherCorrection.path("setPasswordLink")), "new-password-1");
		var studentUse = useLink(tokenFrom(studentCorrection.path("setPasswordLink")), "new-password-2");

		// then after each correction that account's email_verified_at is empty, and after its link is used it is set
		// again
		teacherCorrection.then().statusCode(200);
		studentCorrection.then().statusCode(200);
		assertNull(teacherAfterCorrection, "the teacher's mark after the correction");
		assertNull(studentAfterCorrection, "the student's mark after the correction");
		teacherUse.then().statusCode(200);
		studentUse.then().statusCode(200);
		assertNotNull(verifiedAt(teacher), "the teacher's mark after the link use");
		assertNotNull(verifiedAt(student), "the student's mark after the link use");
	}
}
