package com.teachdash.answers.persistence;

import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class AnswerCheckRepository {

	public record CheckableItem(
			String type,
			String payload,
			Integer maxAttempts) {
	}

	private final JdbcClient jdbc;

	AnswerCheckRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/**
	 * The item of an own lesson of the course, teacher-only and hidden ones included. It takes no lock, so it can run in
	 * a read-only transaction.
	 */
	public Optional<CheckableItem> findOwnItem(UUID teacherId, UUID courseId, UUID lessonId, UUID itemId) {
		return jdbc.sql("""
				select i.type, i.payload::text as payload, i.max_attempts
				from items i
				join parts p on p.id = i.part_id
				join lessons l on l.id = p.lesson_id
				where i.id = :itemId
				  and p.lesson_id = :lessonId
				  and l.course_id = :courseId
				  and l.teacher_id = :teacherId
				""")
				.param("itemId", itemId)
				.param("lessonId", lessonId)
				.param("courseId", courseId)
				.param("teacherId", teacherId)
				.query((rs, rowNum) -> new CheckableItem(
						rs.getString("type"),
						rs.getString("payload"),
						rs.getObject("max_attempts", Integer.class)))
				.optional();
	}
}
