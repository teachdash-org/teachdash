package com.teachdash.enrolment.persistence;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.teachdash.enrolment.domain.PendingRegistration;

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

	public Optional<UUID> findTeacherId(String tokenHash) {
		return jdbc.sql("select teacher_id from pending_registrations where token_hash = :tokenHash")
				.param("tokenHash", tokenHash)
				.query(UUID.class)
				.optional();
	}

	/** Takes the registration of the token if it has not expired; of parallel callers only one gets it. */
	public Optional<PendingRegistration> deleteUnexpired(String tokenHash, Instant now) {
		return jdbc.sql("""
				delete from pending_registrations where token_hash = :tokenHash and expires_at > :now
				returning email, name, time_zone, native_language, password_hash, teacher_id
				""")
				.param("tokenHash", tokenHash)
				.param("now", Timestamp.from(now))
				.query((rs, rowNum) -> new PendingRegistration(
						rs.getString("email"),
						rs.getString("name"),
						rs.getString("time_zone"),
						rs.getString("native_language"),
						rs.getString("password_hash"),
						rs.getObject("teacher_id", UUID.class)))
				.optional();
	}

	public void deleteExpired(Instant now) {
		jdbc.sql("delete from pending_registrations where expires_at <= :now")
				.param("now", Timestamp.from(now))
				.update();
	}
}
