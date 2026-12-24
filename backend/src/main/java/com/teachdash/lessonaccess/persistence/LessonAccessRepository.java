package com.teachdash.lessonaccess.persistence;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.teachdash.lessonaccess.domain.LessonAccessItem;
import com.teachdash.lessonaccess.domain.LessonAccessStudent;

@Repository
public class LessonAccessRepository {

	private final JdbcClient jdbc;

	LessonAccessRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	public boolean assignedToCourse(UUID courseId, UUID studentId) {
		return jdbc.sql("select 1 from course_assignments where course_id = :courseId and student_id = :studentId")
				.param("courseId", courseId)
				.param("studentId", studentId)
				.query(Integer.class)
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

	public String lessonTitle(UUID lessonId) {
		return jdbc.sql("select title from lessons where id = :lessonId")
				.param("lessonId", lessonId)
				.query(String.class)
				.single();
	}

	/** Returns whether the lesson was newly opened. */
	public boolean insertIfAbsent(UUID courseId, UUID studentId, UUID lessonId, Instant openedAt) {
		return jdbc.sql("""
				insert into lesson_access (course_id, student_id, lesson_id, opened_at)
				values (:courseId, :studentId, :lessonId, :openedAt)
				on conflict do nothing
				""")
				.param("courseId", courseId)
				.param("studentId", studentId)
				.param("lessonId", lessonId)
				.param("openedAt", Timestamp.from(openedAt))
				.update() == 1;
	}

	public void delete(UUID courseId, UUID studentId, UUID lessonId) {
		jdbc.sql("""
				delete from lesson_access
				where course_id = :courseId and student_id = :studentId and lesson_id = :lessonId
				""")
				.param("courseId", courseId)
				.param("studentId", studentId)
				.param("lessonId", lessonId)
				.update();
	}

	/** Returns the number of newly opened lessons. */
	public int insertAllLessonsIfAbsent(UUID teacherId, UUID courseId, UUID studentId, Instant openedAt) {
		return jdbc.sql("""
				insert into lesson_access (course_id, student_id, lesson_id, opened_at)
				select l.course_id, ca.student_id, l.id, :openedAt
				from courses c
				join lessons l on l.course_id = c.id
				join course_assignments ca on ca.course_id = c.id and ca.student_id = :studentId
				where c.id = :courseId and c.teacher_id = :teacherId
				on conflict do nothing
				""")
				.param("teacherId", teacherId)
				.param("courseId", courseId)
				.param("studentId", studentId)
				.param("openedAt", Timestamp.from(openedAt))
				.update();
	}

	public void deleteAllLessons(UUID teacherId, UUID courseId, UUID studentId) {
		jdbc.sql("""
				delete from lesson_access a
				using courses c
				where a.course_id = c.id and c.teacher_id = :teacherId
				  and a.course_id = :courseId and a.student_id = :studentId
				""")
				.param("teacherId", teacherId)
				.param("courseId", courseId)
				.param("studentId", studentId)
				.update();
	}

	/** Returns the students for whom the lesson was newly opened, in ascending id. */
	public List<UUID> insertForAllStudentsIfAbsent(UUID teacherId, UUID courseId, UUID lessonId, Instant openedAt) {
		return jdbc.sql("""
				with opened as (
				    insert into lesson_access (course_id, student_id, lesson_id, opened_at)
				    select l.course_id, ca.student_id, l.id, :openedAt
				    from courses c
				    join lessons l on l.course_id = c.id and l.id = :lessonId
				    join course_assignments ca on ca.course_id = c.id
				    where c.id = :courseId and c.teacher_id = :teacherId
				    on conflict do nothing
				    returning student_id
				)
				select student_id from opened order by student_id
				""")
				.param("teacherId", teacherId)
				.param("courseId", courseId)
				.param("lessonId", lessonId)
				.param("openedAt", Timestamp.from(openedAt))
				.query(UUID.class)
				.list();
	}

	public void deleteForAllStudents(UUID teacherId, UUID courseId, UUID lessonId) {
		jdbc.sql("""
				delete from lesson_access a
				using courses c
				where a.course_id = c.id and c.teacher_id = :teacherId
				  and a.course_id = :courseId and a.lesson_id = :lessonId
				""")
				.param("teacherId", teacherId)
				.param("courseId", courseId)
				.param("lessonId", lessonId)
				.update();
	}

	public List<LessonAccessItem> findLessonsWithAccess(UUID courseId, UUID studentId) {
		return jdbc.sql("""
				select l.id, l.title, l.position, a.opened_at
				from lessons l
				left join lesson_access a
				  on a.course_id = l.course_id and a.student_id = :studentId and a.lesson_id = l.id
				where l.course_id = :courseId
				order by l.position
				""")
				.param("courseId", courseId)
				.param("studentId", studentId)
				.query((rs, rowNum) -> {
					Timestamp openedAt = rs.getTimestamp("opened_at");
					return new LessonAccessItem(
							rs.getObject("id", UUID.class),
							rs.getString("title"),
							rs.getInt("position"),
							openedAt == null ? null : openedAt.toInstant());
				})
				.list();
	}

	public List<LessonAccessStudent> findStudentsWithAccess(UUID courseId, UUID lessonId) {
		return jdbc.sql("""
				select u.id, u.name, a.opened_at
				from course_assignments ca
				join users u on u.id = ca.student_id
				left join lesson_access a
				  on a.course_id = ca.course_id and a.student_id = ca.student_id and a.lesson_id = :lessonId
				where ca.course_id = :courseId
				order by u.name collate "und-x-icu", u.id
				""")
				.param("courseId", courseId)
				.param("lessonId", lessonId)
				.query((rs, rowNum) -> {
					Timestamp openedAt = rs.getTimestamp("opened_at");
					return new LessonAccessStudent(
							rs.getObject("id", UUID.class),
							rs.getString("name"),
							openedAt == null ? null : openedAt.toInstant());
				})
				.list();
	}
}
