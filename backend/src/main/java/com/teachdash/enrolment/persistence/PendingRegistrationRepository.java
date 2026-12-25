package com.teachdash.enrolment.persistence;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Join-link registrations waiting for the mailed link (accounts R21); only hashes of the secrets are stored. */
@Repository
public class PendingRegistrationRepository {

	public static final Duration VALIDITY = Duration.ofDays(7);

	private final JdbcClient jdbc;

	PendingRegistrationRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/** One per email ignoring case: a newer registration replaces every column, so the older token dies. */
	public void upsert(
			String tokenHash,
			String email,
			String name,
			String timeZone,
			String nativeLanguage,
			String passwordHash,
			UUID teacherId,
			Instant expiresAt) {
		jdbc.sql("""
				insert into pending_registrations
				    (token_hash, email, name, time_zone, native_language, password_hash, teacher_id, expires_at)
				values (:tokenHash, :email, :name, :timeZone, :nativeLanguage, :passwordHash, :teacherId, :expiresAt)
				on conflict ((lower(email))) do update
				set token_hash = excluded.token_hash, email = excluded.email, name = excluded.name,
				    time_zone = excluded.time_zone, native_language = excluded.native_language,
				    password_hash = excluded.password_hash, teacher_id = excluded.teacher_id,
				    expires_at = excluded.expires_at
				""")
				.param("tokenHash", tokenHash)
				.param("email", email)
				.param("name", name)
				.param("timeZone", timeZone)
				.param("nativeLanguage", nativeLanguage)
				.param("passwordHash", passwordHash)
				.param("teacherId", teacherId)
				.param("expiresAt", Timestamp.from(expiresAt))
				.update();
	}
}
