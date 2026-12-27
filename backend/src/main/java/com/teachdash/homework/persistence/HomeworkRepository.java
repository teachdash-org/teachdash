package com.teachdash.homework.persistence;

import java.sql.Timestamp;
import java.sql.Types;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.teachdash.homework.domain.HomeworkItemView;
import com.teachdash.homework.domain.HomeworkSummary;
import com.teachdash.homework.domain.HomeworkView;
import com.teachdash.homework.domain.StudentHomeworkHead;
import com.teachdash.homework.domain.StudentHomeworkItemRow;
import com.teachdash.homework.domain.StudentHomeworkSummary;

@Repository
public class HomeworkRepository {

	private static final int LIST_LIMIT = 100;

	/** An item of the course with the lesson it sits in. */
	public record CourseItem(
			UUID id,
			UUID lessonId,
			String type,
			boolean teacherOnly) {
	}

	/** The course and the teacher of a homework. */
	public record CourseTeacher(
			UUID courseId,
			UUID teacherId) {
	}

	/** A homework row without its items. */
	public record Row(
			UUID id,
			String title,
			String instruction,
			LocalDate dueDate,
			String status,
			Instant createdAt,
			Instant sentAt,
			Instant completedAt,
			String reviewComment,
			Instant reviewCommentAt) {
	}

	/** The count of on-review homework of one student in one course. */
	public record WaitingRow(
			UUID studentId,
			UUID courseId,
			String courseTitle,
			int count) {
	}

	private final JdbcClient jdbc;

	HomeworkRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/**
	 * The items among the given ones whose current homework (newest by creation, then id) is on review or completed,
	 * or returned with the item done.
	 */
	public Set<UUID> findLockedItems(UUID studentId, Collection<UUID> itemIds) {
		if (itemIds.isEmpty()) {
			return Set.of();
		}
		return Set.copyOf(jdbc.sql("""
				select item_id
				from (
					select distinct on (i.item_id) i.item_id, h.status, i.state
					from homework_items i
					join homework h on h.id = i.homework_id
					where h.student_id = :studentId and i.item_id in (:itemIds)
					order by i.item_id, h.created_at desc, h.id asc
				) current
				where status in ('on review', 'completed') or (status = 'returned' and state = 'done')
				""")
				.param("studentId", studentId)
				.param("itemIds", itemIds)
				.query(UUID.class)
				.list());
	}

	/** The items among the given ones whose current homework (as in {@link #findLockedItems}) is returned, item redo. */
	public Set<UUID> findRedoItems(UUID studentId, Collection<UUID> itemIds) {
		if (itemIds.isEmpty()) {
			return Set.of();
		}
		return Set.copyOf(jdbc.sql("""
				select item_id
				from (
					select distinct on (i.item_id) i.item_id, h.status, i.state
					from homework_items i
					join homework h on h.id = i.homework_id
					where h.student_id = :studentId and i.item_id in (:itemIds)
					order by i.item_id, h.created_at desc, h.id asc
				) current
				where status = 'returned' and state = 'redo'
				""")
				.param("studentId", studentId)
				.param("itemIds", itemIds)
				.query(UUID.class)
				.list());
	}

	/** True when the student is assigned to the course; the assignment row stays locked FOR UPDATE until the commit. */
	public boolean lockAssignmentForUpdate(UUID courseId, UUID studentId) {
		return jdbc.sql("""
				select student_id
				from course_assignments
				where course_id = :courseId and student_id = :studentId
				for update
				""")
				.param("courseId", courseId)
				.param("studentId", studentId)
				.query(UUID.class)
				.optional()
				.isPresent();
	}

	/** True when the course is the teacher's and the student is assigned to it. */
	public boolean assignmentExists(UUID teacherId, UUID courseId, UUID studentId) {
		return jdbc.sql("""
				select 1
				from course_assignments a
				join courses c on c.id = a.course_id
				where a.course_id = :courseId and a.student_id = :studentId and c.teacher_id = :teacherId
				""")
				.param("courseId", courseId)
				.param("studentId", studentId)
				.param("teacherId", teacherId)
				.query(Integer.class)
				.optional()
				.isPresent();
	}

	public Optional<CourseItem> findCourseItem(UUID courseId, UUID itemId) {
		return jdbc.sql("""
				select i.id, l.id as lesson_id, i.type, i.teacher_only or p.hidden as teacher_only
				from items i
				join parts p on p.id = i.part_id
				join lessons l on l.id = p.lesson_id
				where i.id = :itemId and l.course_id = :courseId
				""")
				.param("itemId", itemId)
				.param("courseId", courseId)
				.query((rs, rowNum) -> new CourseItem(
						rs.getObject("id", UUID.class),
						rs.getObject("lesson_id", UUID.class),
						rs.getString("type"),
						rs.getBoolean("teacher_only")))
				.optional();
	}

	public boolean isLessonOpen(UUID courseId, UUID studentId, UUID lessonId) {
		return jdbc.sql("""
				select 1
				from lesson_access
				where course_id = :courseId and student_id = :studentId and lesson_id = :lessonId
				""")
				.param("courseId", courseId)
				.param("studentId", studentId)
				.param("lessonId", lessonId)
				.query(Integer.class)
				.optional()
				.isPresent();
	}

	/** True when the item is in a homework of the student in the course whose status is not completed. */
	public boolean isItemInOpenHomework(UUID courseId, UUID studentId, UUID itemId) {
		return jdbc.sql("""
				select 1
				from homework_items hi
				join homework h on h.id = hi.homework_id
				where h.course_id = :courseId and h.student_id = :studentId and hi.item_id = :itemId
				  and h.status <> 'completed'
				""")
				.param("courseId", courseId)
				.param("studentId", studentId)
				.param("itemId", itemId)
				.query(Integer.class)
				.optional()
				.isPresent();
	}

	/** True when the item is in a homework of any student whose status is not completed. */
	public boolean isItemInAnyOpenHomework(UUID itemId) {
		return jdbc.sql("""
				select exists (select 1
				               from homework_items hi
				               join homework h on h.id = hi.homework_id
				               where hi.item_id = :itemId and h.status <> 'completed')
				""")
				.param("itemId", itemId)
				.query(Boolean.class)
				.single();
	}

	/** True when an item of the part is in a homework of any student whose status is not completed. */
	public boolean isPartInAnyOpenHomework(UUID partId) {
		return jdbc.sql("""
				select exists (select 1
				               from homework_items hi
				               join homework h on h.id = hi.homework_id
				               join items i on i.id = hi.item_id
				               where i.part_id = :partId and h.status <> 'completed')
				""")
				.param("partId", partId)
				.query(Boolean.class)
				.single();
	}

	public int countHomework(UUID courseId, UUID studentId) {
		return jdbc.sql(
				"select count(*) from homework where course_id = :courseId and student_id = :studentId and status <> 'completed'")
				.param("courseId", courseId)
				.param("studentId", studentId)
				.query(Integer.class)
				.single();
	}

	public void insert(
			UUID id,
			UUID teacherId,
			UUID courseId,
			UUID studentId,
			String title,
			String instruction,
			LocalDate dueDate,
			Instant now) {
		jdbc.sql("""
				insert into homework (id, teacher_id, course_id, student_id, title, instruction, due_date, status,
				                      created_at, updated_at)
				values (:id, :teacherId, :courseId, :studentId, :title, :instruction, :dueDate, 'new', :now, :now)
				""")
				.param("id", id)
				.param("teacherId", teacherId)
				.param("courseId", courseId)
				.param("studentId", studentId)
				.param("title", title)
				.param("instruction", instruction)
				.param("dueDate", dueDate, Types.DATE)
				.param("now", Timestamp.from(now))
				.update();
	}

	public void insertItem(UUID homeworkId, UUID itemId, int position) {
		jdbc.sql("insert into homework_items (homework_id, item_id, position) values (:homeworkId, :itemId, :position)")
				.param("homeworkId", homeworkId)
				.param("itemId", itemId)
				.param("position", position)
				.update();
	}

	/** The status of the homework of the student in the course, its row locked FOR UPDATE until the commit. */
	public Optional<String> lockHomework(UUID courseId, UUID studentId, UUID homeworkId) {
		return jdbc.sql("""
				select status
				from homework
				where id = :homeworkId and course_id = :courseId and student_id = :studentId
				for update
				""")
				.param("homeworkId", homeworkId)
				.param("courseId", courseId)
				.param("studentId", studentId)
				.query(String.class)
				.optional();
	}

	public boolean hasItem(UUID homeworkId, UUID itemId) {
		return jdbc.sql("select 1 from homework_items where homework_id = :homeworkId and item_id = :itemId")
				.param("homeworkId", homeworkId)
				.param("itemId", itemId)
				.query(Integer.class)
				.optional()
				.isPresent();
	}

	public int countItems(UUID homeworkId) {
		return jdbc.sql("select count(*) from homework_items where homework_id = :homeworkId")
				.param("homeworkId", homeworkId)
				.query(Integer.class)
				.single();
	}

	public int nextPosition(UUID homeworkId) {
		return jdbc.sql("select coalesce(max(position), 0) + 1 from homework_items where homework_id = :homeworkId")
				.param("homeworkId", homeworkId)
				.query(Integer.class)
				.single();
	}

	/** Deleting the last item row deletes the homework through the trigger. */
	public void deleteItem(UUID homeworkId, UUID itemId) {
		jdbc.sql("delete from homework_items where homework_id = :homeworkId and item_id = :itemId")
				.param("homeworkId", homeworkId)
				.param("itemId", itemId)
				.update();
	}

	public void delete(UUID homeworkId) {
		jdbc.sql("delete from homework where id = :homeworkId")
				.param("homeworkId", homeworkId)
				.update();
	}

	public void updateFields(UUID homeworkId, String title, String instruction, LocalDate dueDate, Instant now) {
		jdbc.sql("""
				update homework
				set title = :title, instruction = :instruction, due_date = :dueDate, updated_at = :now
				where id = :homeworkId
				""")
				.param("homeworkId", homeworkId)
				.param("title", title)
				.param("instruction", instruction)
				.param("dueDate", dueDate, Types.DATE)
				.param("now", Timestamp.from(now))
				.update();
	}

	/** The course and teacher of the student's homework, read without a lock. */
	public Optional<CourseTeacher> findStudentHomeworkCourse(UUID studentId, UUID homeworkId) {
		return jdbc.sql("select course_id, teacher_id from homework where id = :homeworkId and student_id = :studentId")
				.param("homeworkId", homeworkId)
				.param("studentId", studentId)
				.query((rs, rowNum) -> new CourseTeacher(
						rs.getObject("course_id", UUID.class),
						rs.getObject("teacher_id", UUID.class)))
				.optional();
	}

	public void markSent(UUID homeworkId, Instant now) {
		jdbc.sql("update homework set status = 'on review', sent_at = :now, updated_at = :now where id = :homeworkId")
				.param("homeworkId", homeworkId)
				.param("now", Timestamp.from(now))
				.update();
	}

	public int setItemState(UUID homeworkId, UUID itemId, String state) {
		return jdbc.sql(
				"update homework_items set state = :state where homework_id = :homeworkId and item_id = :itemId and state <> :state")
				.param("homeworkId", homeworkId)
				.param("itemId", itemId)
				.param("state", state)
				.update();
	}

	public int countItemsNotDone(UUID homeworkId) {
		return jdbc.sql("select count(*) from homework_items where homework_id = :homeworkId and state <> 'done'")
				.param("homeworkId", homeworkId)
				.query(Integer.class)
				.single();
	}

	/** Sets the items not done to redo and the homework to returned, with the overall comment or none. */
	public void markReturned(UUID homeworkId, String comment, Instant now) {
		jdbc.sql("update homework_items set state = 'redo' where homework_id = :homeworkId and state <> 'done'")
				.param("homeworkId", homeworkId)
				.update();
		jdbc.sql("""
				update homework
				set status = 'returned', review_comment = :comment, review_comment_at = :commentAt, updated_at = :now
				where id = :homeworkId
				""")
				.param("homeworkId", homeworkId)
				.param("comment", comment)
				.param("commentAt", comment == null ? null : Timestamp.from(now), Types.TIMESTAMP)
				.param("now", Timestamp.from(now))
				.update();
	}

	public void markCompleted(UUID homeworkId, String comment, Instant now) {
		jdbc.sql("""
				update homework
				set status = 'completed', completed_at = :now, review_comment = :comment,
				    review_comment_at = :commentAt, updated_at = :now
				where id = :homeworkId
				""")
				.param("homeworkId", homeworkId)
				.param("comment", comment)
				.param("commentAt", comment == null ? null : Timestamp.from(now), Types.TIMESTAMP)
				.param("now", Timestamp.from(now))
				.update();
	}

	public void touch(UUID homeworkId, Instant now) {
		jdbc.sql("update homework set updated_at = :now where id = :homeworkId")
				.param("homeworkId", homeworkId)
				.param("now", Timestamp.from(now))
				.update();
	}

	/** The homework of the student in the course, only when the course is the teacher's. */
	public Optional<HomeworkView> find(UUID teacherId, UUID courseId, UUID studentId, UUID homeworkId) {
		return jdbc.sql("""
				select h.id, h.title, h.instruction, h.due_date, h.status, h.created_at, h.sent_at, h.completed_at,
				       h.review_comment, h.review_comment_at
				from homework h
				join courses c on c.id = h.course_id
				where h.id = :homeworkId and h.course_id = :courseId and h.student_id = :studentId
				  and c.teacher_id = :teacherId
				""")
				.param("homeworkId", homeworkId)
				.param("courseId", courseId)
				.param("studentId", studentId)
				.param("teacherId", teacherId)
				.query((rs, rowNum) -> new Row(
						rs.getObject("id", UUID.class),
						rs.getString("title"),
						rs.getString("instruction"),
						rs.getObject("due_date", LocalDate.class),
						rs.getString("status"),
						instant(rs.getTimestamp("created_at")),
						instant(rs.getTimestamp("sent_at")),
						instant(rs.getTimestamp("completed_at")),
						rs.getString("review_comment"),
						instant(rs.getTimestamp("review_comment_at"))))
				.optional()
				.map(row -> new HomeworkView(
						row.id(),
						row.title(),
						row.instruction(),
						row.dueDate(),
						row.status(),
						row.createdAt(),
						row.sentAt(),
						row.completedAt(),
						row.reviewComment(),
						row.reviewCommentAt(),
						findItems(row.id())));
	}

	private List<HomeworkItemView> findItems(UUID homeworkId) {
		return jdbc.sql("""
				select i.id, l.id as lesson_id, l.title as lesson_title, i.type, i.title, hi.state
				from homework_items hi
				join items i on i.id = hi.item_id
				join parts p on p.id = i.part_id
				join lessons l on l.id = p.lesson_id
				where hi.homework_id = :homeworkId
				order by hi.position, i.id
				""")
				.param("homeworkId", homeworkId)
				.query((rs, rowNum) -> new HomeworkItemView(
						rs.getObject("id", UUID.class),
						rs.getObject("lesson_id", UUID.class),
						rs.getString("lesson_title"),
						rs.getString("type"),
						rs.getString("title"),
						rs.getString("state"),
						null,
						null))
				.list();
	}

	public List<HomeworkSummary> list(UUID courseId, UUID studentId) {
		return jdbc.sql("""
				select h.id, h.title, h.due_date, h.status, h.created_at,
				       (select count(*) from homework_items hi where hi.homework_id = h.id) as item_count
				from homework h
				where h.course_id = :courseId and h.student_id = :studentId
				order by h.created_at desc, h.id
				limit :limit
				""")
				.param("courseId", courseId)
				.param("studentId", studentId)
				.param("limit", LIST_LIMIT)
				.query((rs, rowNum) -> new HomeworkSummary(
						rs.getObject("id", UUID.class),
						rs.getString("title"),
						rs.getObject("due_date", LocalDate.class),
						rs.getString("status"),
						rs.getInt("item_count"),
						instant(rs.getTimestamp("created_at"))))
				.list();
	}

	public List<WaitingRow> findWaiting(UUID teacherId) {
		return jdbc.sql("""
				select h.student_id, h.course_id, c.title as course_title, count(*) as waiting
				from homework h
				join users u on u.id = h.student_id
				join courses c on c.id = h.course_id
				where h.teacher_id = :teacherId and h.status = 'on review'
				group by h.student_id, u.name, h.course_id, c.title
				order by u.name collate "und-x-icu", h.student_id, c.title collate "und-x-icu", h.course_id
				""")
				.param("teacherId", teacherId)
				.query((rs, rowNum) -> new WaitingRow(
						rs.getObject("student_id", UUID.class),
						rs.getObject("course_id", UUID.class),
						rs.getString("course_title"),
						rs.getInt("waiting")))
				.list();
	}

	public List<StudentHomeworkSummary> findStudentList(UUID studentId) {
		return jdbc.sql("""
				select h.id, h.course_id, c.title as course_title, h.title, h.due_date, h.status, h.created_at,
				       (select count(*) from homework_items hi
				         join items i on i.id = hi.item_id and not i.teacher_only
				         join parts p on p.id = i.part_id and not p.hidden
				         where hi.homework_id = h.id) as item_count,
				       (select count(*) from homework_items hi
				         join items i on i.id = hi.item_id and not i.teacher_only
				         join parts p on p.id = i.part_id and not p.hidden
				         join answers an on an.item_id = hi.item_id and an.student_id = h.student_id and an.complete
				         where hi.homework_id = h.id) as answered_count
				from homework h
				join courses c on c.id = h.course_id
				where h.student_id = :studentId
				order by h.created_at desc, h.id asc
				""")
				.param("studentId", studentId)
				.query((rs, rowNum) -> new StudentHomeworkSummary(
						rs.getObject("id", UUID.class),
						rs.getObject("course_id", UUID.class),
						rs.getString("course_title"),
						rs.getString("title"),
						rs.getObject("due_date", LocalDate.class),
						rs.getString("status"),
						instant(rs.getTimestamp("created_at")),
						rs.getInt("item_count"),
						rs.getInt("answered_count")))
				.list();
	}

	public Optional<StudentHomeworkHead> findStudentHomework(UUID studentId, UUID homeworkId) {
		return jdbc.sql("""
				select h.id, h.course_id, c.title as course_title, t.name as teacher_name, h.title, h.instruction,
				       h.due_date, h.status, h.created_at, h.sent_at, h.completed_at, h.review_comment,
				       h.review_comment_at
				from homework h
				join courses c on c.id = h.course_id
				join users t on t.id = h.teacher_id
				where h.id = :homeworkId and h.student_id = :studentId
				""")
				.param("homeworkId", homeworkId)
				.param("studentId", studentId)
				.query((rs, rowNum) -> new StudentHomeworkHead(
						rs.getObject("id", UUID.class),
						rs.getObject("course_id", UUID.class),
						rs.getString("course_title"),
						rs.getString("teacher_name"),
						rs.getString("title"),
						rs.getString("instruction"),
						rs.getObject("due_date", LocalDate.class),
						rs.getString("status"),
						instant(rs.getTimestamp("created_at")),
						instant(rs.getTimestamp("sent_at")),
						instant(rs.getTimestamp("completed_at")),
						rs.getString("review_comment"),
						instant(rs.getTimestamp("review_comment_at"))))
				.optional();
	}

	/**
	 * The items of a homework in position order, without teacher-only ones and those of hidden parts; available when the lesson is open for the
	 * homework's student.
	 */
	public List<StudentHomeworkItemRow> findStudentItems(UUID homeworkId) {
		return jdbc.sql("""
				select i.id, l.id as lesson_id, l.title as lesson_title, i.type, i.title, hi.state,
				       exists (select 1 from lesson_access la
				                where la.lesson_id = l.id and la.course_id = h.course_id
				                  and la.student_id = h.student_id) as available
				from homework h
				join homework_items hi on hi.homework_id = h.id
				join items i on i.id = hi.item_id
				join parts p on p.id = i.part_id
				join lessons l on l.id = p.lesson_id
				where h.id = :homeworkId and not i.teacher_only and not p.hidden
				order by hi.position, i.id
				""")
				.param("homeworkId", homeworkId)
				.query((rs, rowNum) -> new StudentHomeworkItemRow(
						new HomeworkItemView(
								rs.getObject("id", UUID.class),
								rs.getObject("lesson_id", UUID.class),
								rs.getString("lesson_title"),
								rs.getString("type"),
								rs.getString("title"),
								rs.getString("state"),
								null,
								null),
						rs.getBoolean("available")))
				.list();
	}

	private static Instant instant(Timestamp timestamp) {
		return timestamp == null ? null : timestamp.toInstant();
	}

	public int deleteItemRows(UUID itemId) {
		return jdbc.sql("delete from homework_items where item_id = :itemId")
				.param("itemId", itemId)
				.update();
	}
}
