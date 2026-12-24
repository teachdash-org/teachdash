package com.teachdash.plans.persistence;

import java.sql.Timestamp;
import java.sql.Types;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class TeacherPlanRepository {

	/** The stored plan of a teacher; a null date means no expiry. */
	public record Stored(
			String planCode,
			LocalDate validUntil) {
	}

	private final JdbcClient jdbc;

	TeacherPlanRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	public Optional<String> findPlanCode(UUID teacherId) {
		return jdbc.sql("select plan_code from teacher_plans where teacher_id = :teacher")
				.param("teacher", teacherId)
				.query(String.class)
				.optional();
	}

	public Optional<Stored> find(UUID teacherId) {
		return jdbc.sql("select plan_code, valid_until from teacher_plans where teacher_id = :teacher")
				.param("teacher", teacherId)
				.query((rs, i) -> new Stored(rs.getString("plan_code"),
						rs.getObject("valid_until", LocalDate.class)))
				.optional();
	}

	/** Inserts or replaces the teacher's plan in one statement, so parallel first writes all succeed. */
	public void upsert(UUID teacherId, String planCode, LocalDate validUntil, Instant updatedAt) {
		jdbc.sql("""
				insert into teacher_plans (teacher_id, plan_code, valid_until, updated_at)
				values (:teacher, :code, :until, :updated)
				on conflict (teacher_id) do update
				set plan_code = excluded.plan_code, valid_until = excluded.valid_until, updated_at = excluded.updated_at
				""")
				.param("teacher", teacherId)
				.param("code", planCode)
				.param("until", validUntil, Types.DATE)
				.param("updated", Timestamp.from(updatedAt))
				.update();
	}
}
