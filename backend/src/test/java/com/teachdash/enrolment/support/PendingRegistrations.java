package com.teachdash.enrolment.support;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import com.teachdash.common.TokenGenerator;
import com.teachdash.common.TokenHash;

import io.restassured.response.Response;

/**
 * Direct insert and read of pending registrations (accounts R21), so that setup does not depend on the join: the row
 * holds the SHA-256 of the token and the bcrypt hash of the password, and is valid for 7 days from when it was made.
 */
public final class PendingRegistrations {

	public static final String VERIFY = "/api/email-verifications";

	public static final String NAME = "Nina";

	public static final String PASSWORD = "new-password-1";

	public static final Duration VALIDITY = Duration.ofDays(7);

	// low cost keeps tests fast; the app's delegating encoder verifies the {bcrypt} prefix
	private static final PasswordEncoder PASSWORD_ENCODER = new BCryptPasswordEncoder(4);

	/** A pending registration as stored. */
	public record Row(
			String tokenHash,
			String email,
			String name,
			String timeZone,
			String nativeLanguage,
			String passwordHash,
			UUID teacherId,
			Instant expiresAt) {
	}

	private final JdbcClient jdbc;
	private final Clock clock;

	public PendingRegistrations(JdbcClient jdbc, Clock clock) {
		this.jdbc = jdbc;
		this.clock = clock;
	}

	/** A registration through the teacher's link made now; returns its token. */
	public String insert(UUID teacherId, String email) {
		return insert(teacherId, email, clock.instant());
	}

	/** As above, made at the given time. */
	public String insert(UUID teacherId, String email, Instant madeAt) {
		String token = TokenGenerator.generate();
		jdbc.sql("""
				insert into pending_registrations
				    (token_hash, email, name, time_zone, native_language, password_hash, teacher_id, expires_at)
				values (:hash, :email, :name, 'UTC', 'en', :password, :teacher, :expires)
				""")
				.param("hash", TokenHash.sha256Hex(token))
				.param("email", email)
				.param("name", NAME)
				.param("password", "{bcrypt}" + PASSWORD_ENCODER.encode(PASSWORD))
				.param("teacher", teacherId)
				.param("expires", Timestamp.from(madeAt.plus(VALIDITY)))
				.update();
		return token;
	}

	public List<Row> readAll() {
		return jdbc.sql("""
				select token_hash, email, name, time_zone, native_language, password_hash, teacher_id, expires_at
				from pending_registrations order by lower(email)
				""")
				.query((rs, i) -> new Row(
						rs.getString("token_hash"),
						rs.getString("email"),
						rs.getString("name"),
						rs.getString("time_zone"),
						rs.getString("native_language"),
						rs.getString("password_hash"),
						rs.getObject("teacher_id", UUID.class),
						rs.getTimestamp("expires_at").toInstant()))
				.list();
	}

	/** The rows for the email, ignoring case. */
	public List<Row> forEmail(String email) {
		return readAll().stream().filter(row -> row.email().equalsIgnoreCase(email)).toList();
	}

	/** The token of the response's verifyLink, or a marker that is no token when the response has no such link. */
	public static String verifyToken(Response response) {
		String link = response.path("verifyLink");
		return link == null || !link.contains("token=")
				? "missing-token"
				: link.substring(link.indexOf("token=") + "token=".length());
	}
}
