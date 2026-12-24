package com.teachdash.support;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;

/** Direct writes and reads of the stored teacher plans, so that setup does not depend on the endpoints. */
public class TestPlans {

	/** A teacher_plans row as stored. */
	public record Row(
			UUID teacherId,
			String planCode,
			LocalDate validUntil,
			Instant updatedAt) {
	}

	private static final String SELECT = "select teacher_id, plan_code, valid_until, updated_at from teacher_plans";

	private static final RowMapper<Row> ROW = (rs, i) -> new Row(
			rs.getObject("teacher_id", UUID.class),
			rs.getString("plan_code"),
			rs.getObject("valid_until", LocalDate.class),
			rs.getTimestamp("updated_at").toInstant());

	private final JdbcClient jdbc;
	private final Clock clock;

	public TestPlans(JdbcClient jdbc, Clock clock) {
		this.jdbc = jdbc;
		this.clock = clock;
	}

	/** Puts the teacher on the tier with no date, replacing a stored plan. */
	public void set(UUID teacherId, String code) {
		set(teacherId, code, null);
	}

	public void set(UUID teacherId, String code, LocalDate validUntil) {
		jdbc.sql("""
				insert into teacher_plans (teacher_id, plan_code, valid_until, updated_at)
				values (:teacher, :code, :until, :now)
				on conflict (teacher_id) do update
				set plan_code = excluded.plan_code, valid_until = excluded.valid_until, updated_at = excluded.updated_at
				""")
				.param("teacher", teacherId)
				.param("code", code)
				.param("until", validUntil, java.sql.Types.DATE)
				.param("now", Timestamp.from(Instant.now(clock)))
				.update();
	}

	public void remove(UUID teacherId) {
		jdbc.sql("delete from teacher_plans where teacher_id = :teacher").param("teacher", teacherId).update();
	}

	public Optional<Row> find(UUID teacherId) {
		return jdbc.sql(SELECT + " where teacher_id = :teacher").param("teacher", teacherId).query(ROW).optional();
	}

	/** Every stored plan, ordered by teacher. */
	public List<Row> all() {
		return jdbc.sql(SELECT + " order by teacher_id").query(ROW).list();
	}
}
