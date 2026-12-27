package com.teachdash.answers.persistence;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.teachdash.answers.persistence.AnswerRepository.AnswerableItem;

@Repository
public class UnfinishedAnswerRepository {

	/** An unfinished answer with its item as it is now. */
	public record UnfinishedRow(
			UUID itemId,
			String answer,
			Instant savedAt,
			boolean itemChanged,
			String type,
			String title,
			String payload) {
	}

	/** What a submit reads of a row; the payload is null when its content is unknown. */
	public record Saved(
			String answer,
			String itemPayload) {
	}

	private static final String SELECT = """
			select u.item_id, u.answer::text as answer, u.saved_at, i.version <> u.item_version as item_changed,
			       i.type, i.title, i.payload::text as payload
			""";

	private static final String UNFINISHED = """
			left join unfinished_answers u
			       on u.item_id = i.id and u.student_id = :studentId and u.course_id = :courseId
			""";

	/** Hidden parts and teacher-only items stay out; a lesson holding only those still gives rows. */
	private static final String STUDENT_TREE = """
			left join parts p on p.lesson_id = l.id and not p.hidden
			left join items i on i.part_id = p.id and not i.teacher_only
			""" + UNFINISHED;

	private static final String TEACHER_TREE = """
			left join parts p on p.lesson_id = l.id
			left join items i on i.part_id = p.id
			""" + UNFINISHED;

	private static final String ORDER = "order by p.position, i.position";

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

	/**
	 * Rows of an open lesson of the student, one without an item id for an item with no unfinished answer. No rows: the
	 * lesson is not open to the student.
	 */
	public List<UnfinishedRow> findForStudent(UUID studentId, UUID courseId, UUID lessonId) {
		return jdbc.sql(SELECT + """
				from lesson_access a
				join lessons l on l.id = a.lesson_id and l.course_id = a.course_id
				""" + STUDENT_TREE + """
				where a.course_id = :courseId and a.student_id = :studentId and a.lesson_id = :lessonId
				""" + ORDER)
				.param("studentId", studentId)
				.param("courseId", courseId)
				.param("lessonId", lessonId)
				.query(UnfinishedAnswerRepository::map)
				.list();
	}

	/** As above for a lesson of the teacher's course and a student assigned to it, open or closed. */
	public List<UnfinishedRow> findForTeacher(UUID teacherId, UUID courseId, UUID studentId, UUID lessonId) {
		return jdbc.sql(SELECT + """
				from courses c
				join course_assignments ca on ca.course_id = c.id and ca.student_id = :studentId
				join lessons l on l.course_id = c.id
				""" + TEACHER_TREE + """
				where c.id = :courseId and c.teacher_id = :teacherId and l.id = :lessonId
				""" + ORDER)
				.param("teacherId", teacherId)
				.param("studentId", studentId)
				.param("courseId", courseId)
				.param("lessonId", lessonId)
				.query(UnfinishedAnswerRepository::map)
				.list();
	}

	public List<UnfinishedRow> findForItems(UUID studentId, UUID courseId, Collection<UUID> itemIds) {
		if (itemIds.isEmpty()) {
			return List.of();
		}
		return jdbc.sql(SELECT + """
				from unfinished_answers u
				join items i on i.id = u.item_id
				where u.student_id = :studentId and u.course_id = :courseId and u.item_id in (:itemIds)
				""")
				.param("studentId", studentId)
				.param("courseId", courseId)
				.param("itemIds", itemIds)
				.query(UnfinishedAnswerRepository::map)
				.list();
	}

	public Optional<Saved> lock(UUID studentId, UUID itemId) {
		return jdbc.sql("""
				select answer::text as answer, item_payload::text as item_payload
				from unfinished_answers
				where student_id = :studentId and item_id = :itemId
				for update
				""")
				.param("studentId", studentId)
				.param("itemId", itemId)
				.query((rs, rowNum) -> new Saved(rs.getString("answer"), rs.getString("item_payload")))
				.optional();
	}

	/** Changes the value only: the row is still the one of its save. */
	public void updateAnswer(UUID studentId, UUID itemId, String answerJson) {
		jdbc.sql("""
				update unfinished_answers set answer = cast(:answer as jsonb)
				where student_id = :studentId and item_id = :itemId
				""")
				.param("studentId", studentId)
				.param("itemId", itemId)
				.param("answer", answerJson)
				.update();
	}

	/** Marks the content as unknown, which equals no content. */
	public void forgetPayload(UUID studentId, UUID itemId) {
		jdbc.sql(
				"update unfinished_answers set item_payload = null where student_id = :studentId and item_id = :itemId")
				.param("studentId", studentId)
				.param("itemId", itemId)
				.update();
	}

	/** True when there was a row. */
	public boolean delete(UUID studentId, UUID itemId) {
		return jdbc.sql("delete from unfinished_answers where student_id = :studentId and item_id = :itemId")
				.param("studentId", studentId)
				.param("itemId", itemId)
				.update() == 1;
	}

	/**
	 * The items of the lesson whose row a lesson restart may delete: visible ones, but for a limited item with a stored
	 * answer. Homework locks are for the caller.
	 */
	public List<UUID> findRestartableItemIds(UUID studentId, UUID lessonId) {
		return jdbc.sql("""
				select u.item_id
				from unfinished_answers u
				join items i on i.id = u.item_id
				join parts p on p.id = i.part_id
				where u.student_id = :studentId and p.lesson_id = :lessonId and not i.teacher_only and not p.hidden
				    and (i.max_attempts is null or not exists (
				        select 1 from answers a where a.student_id = u.student_id and a.item_id = u.item_id))
				""")
				.param("studentId", studentId)
				.param("lessonId", lessonId)
				.query(UUID.class)
				.list();
	}

	public List<UUID> findStudentIds(UUID itemId) {
		return jdbc.sql("select student_id from unfinished_answers where item_id = :itemId")
				.param("itemId", itemId)
				.query(UUID.class)
				.list();
	}

	public void deleteByItem(UUID itemId) {
		jdbc.sql("delete from unfinished_answers where item_id = :itemId")
				.param("itemId", itemId)
				.update();
	}

	private static UnfinishedRow map(ResultSet rs, int rowNum) throws SQLException {
		Timestamp savedAt = rs.getTimestamp("saved_at");
		return new UnfinishedRow(
				rs.getObject("item_id", UUID.class),
				rs.getString("answer"),
				savedAt == null ? null : savedAt.toInstant(),
				rs.getBoolean("item_changed"),
				rs.getString("type"),
				rs.getString("title"),
				rs.getString("payload"));
	}
}
