package com.teachdash.answers.persistence;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class AnswerReadRepository {

	/** A row of the lesson tree; the answer columns are null when the item has no answer of the student. */
	public record AnswerRow(
			UUID itemId,
			String itemType,
			String result,
			String answer,
			Instant submittedAt,
			boolean itemChanged,
			boolean teacherOnly,
			String snapshot,
			Instant checkedAt,
			String comment,
			Instant commentedAt,
			String previousResult,
			Instant previousCheckedAt,
			String previousComment,
			Instant previousCommentedAt,
			Instant previousSubmittedAt,
			int attempts,
			Integer maxAttempts,
			String unitAttempts,
			boolean complete) {
	}

	private static final String SELECT = """
			select an.item_id, an.item_type, an.result, an.answer::text as answer, an.submitted_at,
			       coalesce(i.version <> an.item_version, false) as item_changed,
			       coalesce(i.teacher_only or p.hidden, false) as teacher_only,
			       an.item_snapshot::text as snapshot, an.checked_at,
			       an.comment_text, an.commented_at,
			       an.previous_result, an.previous_checked_at, an.previous_comment,
			       an.previous_commented_at, an.previous_submitted_at,
			       an.attempts, i.max_attempts, an.unit_attempts::text as unit_attempts, an.complete
			""";

	private static final String ANSWERS = """
			left join answers an on an.item_id = i.id and an.student_id = :studentId and an.course_id = :courseId
			""";

	private static final String TEACHER_TREE = """
			left join parts p on p.lesson_id = l.id
			left join items i on i.part_id = p.id
			""" + ANSWERS;

	/** The student's tree leaves hidden parts and teacher-only items out; a lesson holding only those still gives rows. */
	private static final String STUDENT_TREE = """
			left join parts p on p.lesson_id = l.id and not p.hidden
			left join items i on i.part_id = p.id and not i.teacher_only
			""" + ANSWERS;

	private static final String ORDER = "order by p.position, i.position";

	private final JdbcClient jdbc;

	AnswerReadRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/** Rows of an open lesson of the student. No rows: the lesson is not open to the student. */
	public List<AnswerRow> findForStudent(UUID studentId, UUID courseId, UUID lessonId) {
		return jdbc.sql(SELECT + """
				from lesson_access a
				join lessons l on l.id = a.lesson_id and l.course_id = a.course_id
				""" + STUDENT_TREE + """
				where a.course_id = :courseId and a.student_id = :studentId and a.lesson_id = :lessonId
				""" + ORDER)
				.param("studentId", studentId)
				.param("courseId", courseId)
				.param("lessonId", lessonId)
				.query(AnswerReadRepository::map)
				.list();
	}

	public List<AnswerRow> findForItems(UUID studentId, UUID courseId, Collection<UUID> itemIds) {
		if (itemIds.isEmpty()) {
			return List.of();
		}
		return jdbc.sql(SELECT + """
				from answers an
				join items i on i.id = an.item_id
				join parts p on p.id = i.part_id
				where an.student_id = :studentId and an.course_id = :courseId and an.item_id in (:itemIds)
				""")
				.param("studentId", studentId)
				.param("courseId", courseId)
				.param("itemIds", itemIds)
				.query(AnswerReadRepository::map)
				.list();
	}

	/** Rows of a lesson of the teacher's course for a student assigned to it, open or closed. */
	public List<AnswerRow> findForTeacher(UUID teacherId, UUID courseId, UUID studentId, UUID lessonId) {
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
				.query(AnswerReadRepository::map)
				.list();
	}

	/** A row of the unchecked list; the type and title are read from the answer's snapshot. */
	public record UncheckedRow(
			UUID lessonId,
			String lessonTitle,
			UUID itemId,
			String snapshot,
			Instant submittedAt) {
	}

	/** True when the course is the teacher's and the student is assigned to it. */
	public boolean teacherSeesStudent(UUID teacherId, UUID courseId, UUID studentId) {
		return jdbc.sql("""
				select exists (
				    select 1 from courses c
				    join course_assignments ca on ca.course_id = c.id
				    where c.id = :courseId and c.teacher_id = :teacherId and ca.student_id = :studentId)
				""")
				.param("teacherId", teacherId)
				.param("courseId", courseId)
				.param("studentId", studentId)
				.query(Boolean.class)
				.single();
	}

	/** True when the student is assigned to the course. */
	public boolean studentAssigned(UUID studentId, UUID courseId) {
		return jdbc.sql(
				"select exists (select 1 from course_assignments where course_id = :courseId and student_id = :studentId)")
				.param("studentId", studentId)
				.param("courseId", courseId)
				.query(Boolean.class)
				.single();
	}

	/** The counts of one lesson for a student; unanswered is not stored, it is answerable minus the three results. */
	public record LessonCountsRow(
			UUID lessonId,
			String title,
			int position,
			boolean open,
			int answerable,
			int correct,
			int wrong,
			int unchecked) {
	}

	/** One row per lesson of the course in position order, counting only items of the given types. */
	public List<LessonCountsRow> countByLesson(UUID studentId, UUID courseId, Collection<String> answerableCodes) {
		return jdbc.sql("""
				select l.id, l.title, l.position, (la.lesson_id is not null) as open,
				       count(i.id) as answerable,
				       count(i.id) filter (where an.result = 'correct') as correct,
				       count(i.id) filter (where an.result = 'wrong') as wrong,
				       count(i.id) filter (where an.result = 'unchecked') as unchecked
				from lessons l
				left join lesson_access la
				       on la.lesson_id = l.id and la.course_id = l.course_id and la.student_id = :studentId
				left join parts p on p.lesson_id = l.id and not p.hidden
				left join items i on i.part_id = p.id and i.type in (:codes) and not i.teacher_only
				left join answers an on an.item_id = i.id and an.student_id = :studentId and an.course_id = :courseId
				       and an.complete
				where l.course_id = :courseId
				group by l.id, l.title, l.position, la.lesson_id
				order by l.position
				""")
				.param("studentId", studentId)
				.param("courseId", courseId)
				.param("codes", answerableCodes)
				.query((rs, n) -> new LessonCountsRow(
						rs.getObject("id", UUID.class),
						rs.getString("title"),
						rs.getInt("position"),
						rs.getBoolean("open"),
						rs.getInt("answerable"),
						rs.getInt("correct"),
						rs.getInt("wrong"),
						rs.getInt("unchecked")))
				.list();
	}

	/** The unchecked answers of the student in the course, oldest first, at most 200; open and closed lessons. */
	public List<UncheckedRow> findUnchecked(UUID courseId, UUID studentId) {
		return jdbc.sql("""
				select l.id as lesson_id, l.title as lesson_title, i.id as item_id,
				       a.item_snapshot::text as snapshot, a.submitted_at
				from answers a
				join items i on i.id = a.item_id
				join parts p on p.id = i.part_id
				join lessons l on l.id = p.lesson_id and l.course_id = a.course_id
				where a.course_id = :courseId and a.student_id = :studentId and a.result = 'unchecked'
				order by a.submitted_at, l.id, i.id
				limit 200
				""")
				.param("courseId", courseId)
				.param("studentId", studentId)
				.query((rs, n) -> new UncheckedRow(
						rs.getObject("lesson_id", UUID.class),
						rs.getString("lesson_title"),
						rs.getObject("item_id", UUID.class),
						rs.getString("snapshot"),
						rs.getTimestamp("submitted_at").toInstant()))
				.list();
	}

	private static AnswerRow map(ResultSet rs, int rowNum) throws SQLException {
		Timestamp submittedAt = rs.getTimestamp("submitted_at");
		Timestamp checkedAt = rs.getTimestamp("checked_at");
		Timestamp commentedAt = rs.getTimestamp("commented_at");
		return new AnswerRow(
				rs.getObject("item_id", UUID.class),
				rs.getString("item_type"),
				rs.getString("result"),
				rs.getString("answer"),
				submittedAt == null ? null : submittedAt.toInstant(),
				rs.getBoolean("item_changed"),
				rs.getBoolean("teacher_only"),
				rs.getString("snapshot"),
				checkedAt == null ? null : checkedAt.toInstant(),
				rs.getString("comment_text"),
				commentedAt == null ? null : commentedAt.toInstant(),
				rs.getString("previous_result"),
				instant(rs.getTimestamp("previous_checked_at")),
				rs.getString("previous_comment"),
				instant(rs.getTimestamp("previous_commented_at")),
				instant(rs.getTimestamp("previous_submitted_at")),
				rs.getInt("attempts"),
				rs.getObject("max_attempts", Integer.class),
				rs.getString("unit_attempts"),
				rs.getBoolean("complete"));
	}

	private static Instant instant(Timestamp timestamp) {
		return timestamp == null ? null : timestamp.toInstant();
	}
}
