package com.teachdash.answers.persistence;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.core.simple.JdbcClient.StatementSpec;
import org.springframework.stereotype.Repository;

@Repository
public class AnswerRepository {

	public record AnswerableItem(
			UUID id,
			String type,
			String title,
			long version,
			String payload,
			Integer maxAttempts) {
	}

	private static final String OLD_ROW_HAS_REVIEW = "(answers.checked_at is not null or answers.comment_text is not null)";

	/** Assignments of an overwrite: the review of the overwritten answer becomes the previous one. */
	private static final String MOVE_REVIEW_TO_PREVIOUS = """
			previous_result = case when %1$s then
			    case when answers.checked_at is not null then answers.result end
			    else answers.previous_result end,
			previous_checked_at = case when %1$s then answers.checked_at else answers.previous_checked_at end,
			previous_comment = case when %1$s then answers.comment_text else answers.previous_comment end,
			previous_commented_at = case when %1$s then answers.commented_at else answers.previous_commented_at end,
			previous_submitted_at = case when %1$s then answers.submitted_at else answers.previous_submitted_at end,
			checked_at = null,
			comment_text = null,
			commented_at = null
			""".formatted(OLD_ROW_HAS_REVIEW);

	/** What a submit reads and writes of an answer; the JSON columns are text. */
	public record StoredRow(
			String result,
			String answer,
			String snapshot,
			// null on an item not checked automatically and on a row from before unit state
			String unitAttempts,
			boolean complete,
			int attempts,
			Instant submittedAt) {
	}

	private final JdbcClient jdbc;

	AnswerRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	public record CourseLanguages(
			String instructionLanguage,
			String targetLanguage) {
	}

	public CourseLanguages findCourseLanguages(UUID courseId) {
		return jdbc.sql("select instruction_language, target_language from courses where id = :courseId")
				.param("courseId", courseId)
				.query((rs, rowNum) -> new CourseLanguages(
						rs.getString("instruction_language"),
						rs.getString("target_language")))
				.single();
	}

	/** True when the student is assigned to the course; the assignment row stays locked FOR KEY SHARE until the commit. */
	public boolean lockAssignment(UUID studentId, UUID courseId) {
		return jdbc.sql("""
				select student_id
				from course_assignments
				where course_id = :courseId and student_id = :studentId
				for key share
				""")
				.param("courseId", courseId)
				.param("studentId", studentId)
				.query(UUID.class)
				.optional()
				.isPresent();
	}

	/** True when the lesson is open for the student; the access row stays locked FOR SHARE until the commit. */
	public boolean lockOpenLesson(UUID studentId, UUID courseId, UUID lessonId) {
		return jdbc.sql("""
				select a.lesson_id
				from lesson_access a
				join lessons l on l.id = a.lesson_id and l.course_id = a.course_id
				where a.course_id = :courseId and a.student_id = :studentId and a.lesson_id = :lessonId
				for share of a
				""")
				.param("courseId", courseId)
				.param("studentId", studentId)
				.param("lessonId", lessonId)
				.query(UUID.class)
				.optional()
				.isPresent();
	}

	public boolean lessonInCourse(UUID courseId, UUID lessonId) {
		return jdbc.sql("select 1 from lessons where id = :lessonId and course_id = :courseId")
				.param("lessonId", lessonId)
				.param("courseId", courseId)
				.query(Integer.class)
				.optional()
				.isPresent();
	}

	/** The type of the item as the student sees it: a teacher-only or hidden one is not found. No lock: a live draft asks it. */
	public Optional<String> findVisibleItemTypeUnlocked(UUID lessonId, UUID itemId) {
		return jdbc.sql("""
				select i.type
				from items i
				join parts p on p.id = i.part_id
				where i.id = :itemId and p.lesson_id = :lessonId and not i.teacher_only and not p.hidden
				""")
				.param("itemId", itemId)
				.param("lessonId", lessonId)
				.query(String.class)
				.optional();
	}

	/** Teacher-only items included: the teacher's reset works on them. */
	public Optional<AnswerableItem> findItemInLesson(UUID lessonId, UUID itemId) {
		return lockItemInLesson(lessonId, itemId, false);
	}

	/**
	 * The item as the student sees it: a teacher-only one or one of a hidden part is not found. The item flag is tested
	 * by the locking select, so a concurrent change of it is seen once the lock is granted.
	 */
	public Optional<AnswerableItem> findVisibleItemInLesson(UUID lessonId, UUID itemId) {
		return lockItemInLesson(lessonId, itemId, true);
	}

	private Optional<AnswerableItem> lockItemInLesson(UUID lessonId, UUID itemId, boolean visibleOnly) {
		return jdbc.sql("""
				select i.id, i.type, i.title, i.version, i.payload::text as payload, i.max_attempts
				from items i
				join parts p on p.id = i.part_id
				where i.id = :itemId and p.lesson_id = :lessonId and not (:visibleOnly and (i.teacher_only or p.hidden))
				for key share of i
				""")
				.param("visibleOnly", visibleOnly)
				.param("itemId", itemId)
				.param("lessonId", lessonId)
				.query((rs, rowNum) -> new AnswerableItem(
						rs.getObject("id", UUID.class),
						rs.getString("type"),
						rs.getString("title"),
						rs.getLong("version"),
						rs.getString("payload"),
						rs.getObject("max_attempts", Integer.class)))
				.optional();
	}

	/** Stores the answer of an item not checked automatically; every stored submit is counted. */
	public void upsert(
			UUID studentId,
			UUID courseId,
			AnswerableItem item,
			String result,
			String answerJson,
			String snapshotJson,
			Instant submittedAt) {
		jdbc.sql("""
				insert into answers (student_id, item_id, course_id, item_type, result, answer, item_version,
				                     item_snapshot, submitted_at)
				values (:studentId, :itemId, :courseId, :type, :result, cast(:answer as jsonb), :version,
				        cast(:snapshot as jsonb), :submittedAt)
				on conflict (student_id, item_id) do update
				set course_id = excluded.course_id,
				    item_type = excluded.item_type,
				    result = excluded.result,
				    answer = excluded.answer,
				    item_version = excluded.item_version,
				    item_snapshot = excluded.item_snapshot,
				    unit_attempts = null,
				    complete = true,
				    submitted_at = excluded.submitted_at,
				    attempts = least(answers.attempts, 2147483646) + 1,
				    """ + MOVE_REVIEW_TO_PREVIOUS)
				.param("studentId", studentId)
				.param("itemId", item.id())
				.param("courseId", courseId)
				.param("type", item.type())
				.param("result", result)
				.param("answer", answerJson)
				.param("version", item.version())
				.param("snapshot", snapshotJson)
				.param("submittedAt", Timestamp.from(submittedAt))
				.update();
	}

	/**
	 * Inserts the row unless the student already has one for the item. An existing row is not written but stays locked
	 * until the commit, so {@link #lockRow} then reads its latest state. Returns whether the row was inserted.
	 */
	public boolean insertOrLock(UUID studentId, UUID courseId, AnswerableItem item, StoredRow row) {
		return write(jdbc.sql("""
				insert into answers (student_id, item_id, course_id, item_type, result, answer, item_version,
				                     item_snapshot, unit_attempts, complete, attempts, submitted_at)
				values (:studentId, :itemId, :courseId, :type, :result, cast(:answer as jsonb), :version,
				        cast(:snapshot as jsonb), cast(:unitAttempts as jsonb), :complete, :attempts, :submittedAt)
				on conflict (student_id, item_id) do update
				set attempts = answers.attempts
				where false
				"""), studentId, courseId, item, row) == 1;
	}

	/** The row of the answer, locked until the commit. */
	public Optional<StoredRow> lockRow(UUID studentId, UUID itemId) {
		return jdbc.sql("""
				select result, answer::text as answer, item_snapshot::text as snapshot,
				       unit_attempts::text as unit_attempts, complete, attempts, submitted_at
				from answers
				where student_id = :studentId and item_id = :itemId
				for update
				""")
				.param("studentId", studentId)
				.param("itemId", itemId)
				.query((rs, rowNum) -> new StoredRow(
						rs.getString("result"),
						rs.getString("answer"),
						rs.getString("snapshot"),
						rs.getString("unit_attempts"),
						rs.getBoolean("complete"),
						rs.getInt("attempts"),
						rs.getTimestamp("submitted_at").toInstant()))
				.optional();
	}

	/** Overwrites a row locked by {@link #lockRow}. */
	public void update(UUID studentId, UUID courseId, AnswerableItem item, StoredRow row) {
		write(jdbc.sql("""
				update answers
				set course_id = :courseId,
				    item_type = :type,
				    result = :result,
				    answer = cast(:answer as jsonb),
				    item_version = :version,
				    item_snapshot = cast(:snapshot as jsonb),
				    unit_attempts = cast(:unitAttempts as jsonb),
				    complete = :complete,
				    attempts = :attempts,
				    submitted_at = :submittedAt,
				    """ + MOVE_REVIEW_TO_PREVIOUS + """
				where student_id = :studentId and item_id = :itemId
				"""), studentId, courseId, item, row);
	}

	/** A submit of an item to redo that changes no answer: a new submit time, and the review is kept as previous. */
	public void markSubmitted(UUID studentId, UUID itemId, Instant submittedAt) {
		jdbc.sql("""
				update answers
				set submitted_at = :submittedAt,
				    """ + MOVE_REVIEW_TO_PREVIOUS + """
				where student_id = :studentId and item_id = :itemId
				""")
				.param("studentId", studentId)
				.param("itemId", itemId)
				.param("submittedAt", Timestamp.from(submittedAt))
				.update();
	}

	private int write(StatementSpec statement, UUID studentId, UUID courseId, AnswerableItem item, StoredRow row) {
		return statement
				.param("studentId", studentId)
				.param("itemId", item.id())
				.param("courseId", courseId)
				.param("type", item.type())
				.param("result", row.result())
				.param("answer", row.answer())
				.param("version", item.version())
				.param("snapshot", row.snapshot())
				.param("unitAttempts", row.unitAttempts())
				.param("complete", row.complete())
				.param("attempts", row.attempts())
				.param("submittedAt", Timestamp.from(row.submittedAt()))
				.update();
	}

	/** Teacher-only items included: the teacher's lesson reset deletes their answers too. */
	public List<UUID> findAnsweredItemIdsOfLesson(UUID studentId, UUID lessonId) {
		return answeredItemIds(studentId, lessonId, false);
	}

	/** The answered items a student's lesson restart removes: teacher-only, hidden and limited ones are left out. */
	public List<UUID> findAnsweredVisibleItemIdsOfLesson(UUID studentId, UUID lessonId) {
		return answeredItemIds(studentId, lessonId, true);
	}

	private List<UUID> answeredItemIds(UUID studentId, UUID lessonId, boolean studentRestart) {
		return jdbc.sql("""
				select a.item_id
				from answers a
				join items i on i.id = a.item_id
				join parts p on p.id = i.part_id
				where a.student_id = :studentId and p.lesson_id = :lessonId
				    and not (:studentRestart and (i.teacher_only or p.hidden or i.max_attempts is not null))
				""")
				.param("studentRestart", studentRestart)
				.param("studentId", studentId)
				.param("lessonId", lessonId)
				.query(UUID.class)
				.list();
	}

	public boolean hasAnswer(UUID studentId, UUID itemId) {
		return jdbc.sql("select 1 from answers where student_id = :studentId and item_id = :itemId")
				.param("studentId", studentId)
				.param("itemId", itemId)
				.query(Integer.class)
				.optional()
				.isPresent();
	}

	public List<UUID> findStudentIdsWithAnswer(UUID itemId) {
		return jdbc.sql("select student_id from answers where item_id = :itemId order by student_id")
				.param("itemId", itemId)
				.query(UUID.class)
				.list();
	}

	public void lockAssignments(UUID courseId, List<UUID> studentIds) {
		jdbc.sql("""
				select student_id
				from course_assignments
				where course_id = :courseId and student_id = any(:studentIds)
				order by student_id
				for key share
				""")
				.param("courseId", courseId)
				.param("studentIds", studentIds.toArray(UUID[]::new))
				.query(UUID.class)
				.list();
	}

	public void lockAccess(UUID lessonId, List<UUID> studentIds) {
		jdbc.sql("""
				select student_id
				from lesson_access
				where lesson_id = :lessonId and student_id = any(:studentIds)
				order by student_id
				for share
				""")
				.param("lessonId", lessonId)
				.param("studentIds", studentIds.toArray(UUID[]::new))
				.query(UUID.class)
				.list();
	}

	public void lockItem(UUID itemId) {
		jdbc.sql("select id from items where id = :itemId for update")
				.param("itemId", itemId)
				.query(UUID.class)
				.list();
	}

	public int deleteByItem(UUID itemId) {
		return jdbc.sql("delete from answers where item_id = :itemId")
				.param("itemId", itemId)
				.update();
	}

	public int deleteByStudentAndItem(UUID studentId, UUID itemId) {
		return jdbc.sql("delete from answers where student_id = :studentId and item_id = :itemId")
				.param("studentId", studentId)
				.param("itemId", itemId)
				.update();
	}

	public int deleteByStudentAndLesson(UUID studentId, UUID lessonId) {
		return jdbc.sql("""
				delete from answers a
				using items i, parts p
				where a.student_id = :studentId and a.item_id = i.id and p.id = i.part_id and p.lesson_id = :lessonId
				""")
				.param("studentId", studentId)
				.param("lessonId", lessonId)
				.update();
	}

	/** True when there was a row. */
	public boolean deleteUnfinishedByStudentAndItem(UUID studentId, UUID itemId) {
		return jdbc.sql("delete from unfinished_answers where student_id = :studentId and item_id = :itemId")
				.param("studentId", studentId)
				.param("itemId", itemId)
				.update() == 1;
	}

	/** The items whose row was deleted. */
	public List<UUID> deleteUnfinishedByStudentAndLesson(UUID studentId, UUID lessonId) {
		return jdbc.sql("""
				delete from unfinished_answers u
				using items i, parts p
				where u.student_id = :studentId and u.item_id = i.id and p.id = i.part_id and p.lesson_id = :lessonId
				returning u.item_id
				""")
				.param("studentId", studentId)
				.param("lessonId", lessonId)
				.query(UUID.class)
				.list();
	}
}
