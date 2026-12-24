package com.teachdash.groups.persistence;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.teachdash.groups.domain.GroupCourse;
import com.teachdash.groups.domain.GroupLesson;

@Repository
public class GroupCourseRepository {

	private final JdbcClient jdbc;

	GroupCourseRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	public void insertIfAbsent(UUID groupId, UUID courseId, UUID teacherId, Instant assignedAt) {
		jdbc.sql("""
				insert into group_courses (group_id, course_id, teacher_id, assigned_at)
				values (:groupId, :courseId, :teacherId, :assignedAt)
				on conflict (group_id, course_id) do nothing
				""")
				.param("groupId", groupId)
				.param("courseId", courseId)
				.param("teacherId", teacherId)
				.param("assignedAt", Timestamp.from(assignedAt))
				.update();
	}

	public int delete(UUID groupId, UUID courseId, UUID teacherId) {
		return jdbc.sql("""
				delete from group_courses
				where group_id = :groupId and course_id = :courseId and teacher_id = :teacherId
				""")
				.param("groupId", groupId)
				.param("courseId", courseId)
				.param("teacherId", teacherId)
				.update();
	}

	public List<GroupCourse> findByGroup(UUID groupId, UUID teacherId) {
		return jdbc.sql("""
				select c.id, c.title, gc.assigned_at
				from group_courses gc
				join courses c on c.id = gc.course_id and c.teacher_id = gc.teacher_id
				where gc.group_id = :groupId and gc.teacher_id = :teacherId
				order by c.title collate "und-x-icu", c.id
				""")
				.param("groupId", groupId)
				.param("teacherId", teacherId)
				.query((rs, rowNum) -> new GroupCourse(
						rs.getObject("id", UUID.class),
						rs.getString("title"),
						rs.getTimestamp("assigned_at").toInstant()))
				.list();
	}

	/** In SQL order, the order in which a join takes the course rows. */
	public List<UUID> findCourseIds(UUID groupId, UUID teacherId) {
		return jdbc.sql("""
				select course_id from group_courses
				where group_id = :groupId and teacher_id = :teacherId
				order by course_id
				""")
				.param("groupId", groupId)
				.param("teacherId", teacherId)
				.query(UUID.class)
				.list();
	}

	public List<UUID> findOpenLessonIds(UUID groupId, UUID courseId, UUID teacherId) {
		return jdbc.sql("""
				select a.lesson_id
				from group_courses gc
				join group_lesson_access a on a.group_id = gc.group_id and a.course_id = gc.course_id
				where gc.group_id = :groupId and gc.course_id = :courseId and gc.teacher_id = :teacherId
				order by a.lesson_id
				""")
				.param("groupId", groupId)
				.param("courseId", courseId)
				.param("teacherId", teacherId)
				.query(UUID.class)
				.list();
	}

	public boolean exists(UUID groupId, UUID courseId, UUID teacherId) {
		return jdbc.sql("""
				select 1 from group_courses
				where group_id = :groupId and course_id = :courseId and teacher_id = :teacherId
				""")
				.param("groupId", groupId)
				.param("courseId", courseId)
				.param("teacherId", teacherId)
				.query(Integer.class)
				.optional()
				.isPresent();
	}

	/** The caller has checked that the group is the teacher's and has the course. */
	public void openLessonIfAbsent(UUID groupId, UUID courseId, UUID lessonId) {
		jdbc.sql("""
				insert into group_lesson_access (group_id, course_id, lesson_id)
				values (:groupId, :courseId, :lessonId)
				on conflict (group_id, lesson_id) do nothing
				""")
				.param("groupId", groupId)
				.param("courseId", courseId)
				.param("lessonId", lessonId)
				.update();
	}

	/** The caller has checked that the group is the teacher's and has the course. */
	public void closeLesson(UUID groupId, UUID courseId, UUID lessonId) {
		jdbc.sql("""
				delete from group_lesson_access
				where group_id = :groupId and course_id = :courseId and lesson_id = :lessonId
				""")
				.param("groupId", groupId)
				.param("courseId", courseId)
				.param("lessonId", lessonId)
				.update();
	}

	public List<GroupLesson> findLessons(UUID groupId, UUID courseId, UUID teacherId) {
		return jdbc.sql("""
				select l.id, l.title, l.position, a.lesson_id is not null as open
				from group_courses gc
				join lessons l on l.course_id = gc.course_id
				left join group_lesson_access a on a.group_id = gc.group_id and a.lesson_id = l.id
				where gc.group_id = :groupId and gc.course_id = :courseId and gc.teacher_id = :teacherId
				order by l.position
				""")
				.param("groupId", groupId)
				.param("courseId", courseId)
				.param("teacherId", teacherId)
				.query((rs, rowNum) -> new GroupLesson(
						rs.getObject("id", UUID.class),
						rs.getString("title"),
						rs.getInt("position"),
						rs.getBoolean("open")))
				.list();
	}
}
