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

	/** A test tier with a library quota of 5000 bytes; {@code ApiTest.cleanDatabase} removes it. */
	public static final String QUOTA_5000 = "test-5000";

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
		if (QUOTA_5000.equals(code)) {
			insertQuota5000();
		}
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

	/** Ranked above every other tier, not the default, with the other limits of pro. */
	private void insertQuota5000() {
		jdbc.sql("""
				insert into plans (code, rank, is_default, max_students, media_quota_bytes, llm_daily_tokens)
				select :code, 1000, false, max_students, 5000, llm_daily_tokens from plans where code = 'pro'
				on conflict (code) do nothing
				""")
				.param("code", QUOTA_5000)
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
