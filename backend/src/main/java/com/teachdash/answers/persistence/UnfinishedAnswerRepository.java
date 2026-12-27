package com.teachdash.answers.persistence;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.teachdash.answers.persistence.AnswerRepository.AnswerableItem;

@Repository
public class UnfinishedAnswerRepository {

	private final JdbcClient jdbc;

	UnfinishedAnswerRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/** Stores the value with the version and the payload of the item as it is now. */
	public void upsert(UUID studentId, UUID courseId, AnswerableItem item, String answerJson, Instant savedAt) {
		jdbc.sql("""
				insert into unfinished_answers (student_id, item_id, course_id, item_version, item_payload, answer,
				                                saved_at)
				values (:studentId, :itemId, :courseId, :version, cast(:payload as jsonb), cast(:answer as jsonb),
				        :savedAt)
				on conflict (student_id, item_id) do update
				set course_id = excluded.course_id,
				    item_version = excluded.item_version,
				    item_payload = excluded.item_payload,
				    answer = excluded.answer,
				    saved_at = excluded.saved_at
				""")
				.param("studentId", studentId)
				.param("itemId", item.id())
				.param("courseId", courseId)
				.param("version", item.version())
				.param("payload", item.payload())
				.param("answer", answerJson)
				.param("savedAt", Timestamp.from(savedAt))
				.update();
	}

	/** True when there was a row. */
	public boolean delete(UUID studentId, UUID itemId) {
		return jdbc.sql("delete from unfinished_answers where student_id = :studentId and item_id = :itemId")
				.param("studentId", studentId)
				.param("itemId", itemId)
				.update() == 1;
	}
}
