package com.teachdash.live.persistence;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.teachdash.live.domain.LiveParticipantResponse;
import com.teachdash.live.domain.StudentLiveSessionResponse;

@Repository
public class LiveSessionRepository {

	/** A session as stored; the end time of an expired session is computed by the service. */
	public record SessionRow(
			UUID id,
			UUID courseId,
			UUID lessonId,
			Instant startedAt,
			Instant endedAt) {
	}

	/** A session with its participants. */
	public record SessionParticipants(
			SessionRow session,
			Set<UUID> participantIds) {
	}

	/** The shared follow state of a session as stored. */
	public record StateRow(
			UUID partId,
			UUID itemId,
			Instant updatedAt) {
	}

	private static final String SELECT_SESSION = "select id, course_id, lesson_id, started_at, ended_at from live_sessions";

	private final JdbcClient jdbc;

	LiveSessionRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/** True when the course is the teacher's, the lesson is in it and every student is the teacher's and assigned. */
	public boolean ownsCourseLessonAndStudents(UUID teacherId, UUID courseId, UUID lessonId, List<UUID> studentIds) {
		return jdbc.sql("""
				select (select count(*) from courses where id = :courseId and teacher_id = :teacherId) = 1
				   and (select count(*) from lessons where id = :lessonId and course_id = :courseId) = 1
				   and (select count(*) from course_assignments
				        where course_id = :courseId and teacher_id = :teacherId and student_id in (:studentIds))
				       = :studentCount
				""")
				.param("courseId", courseId)
				.param("teacherId", teacherId)
				.param("lessonId", lessonId)
				.param("studentIds", studentIds)
				.param("studentCount", (long) studentIds.size())
				.query(Boolean.class)
				.single();
	}

	/** Frees the unique index of a session that is older than the maximum duration. */
	public void endExpired(UUID teacherId, Instant now, Duration maxDuration) {
		jdbc.sql("""
				update live_sessions
				set ended_at = started_at + make_interval(secs => :seconds)
				where teacher_id = :teacherId and ended_at is null
				  and started_at <= :cutoff
				""")
				.param("seconds", maxDuration.toMillis() / 1000.0)
				.param("teacherId", teacherId)
				.param("cutoff", Timestamp.from(now.minus(maxDuration)))
				.update();
	}

	public boolean hasActive(UUID teacherId) {
		return jdbc.sql("select 1 from live_sessions where teacher_id = :teacherId and ended_at is null")
				.param("teacherId", teacherId)
				.query(Integer.class)
				.optional()
				.isPresent();
	}

	/** Locks the access rows FOR SHARE in student order; returns how many of the students have the lesson open. */
	public int lockOpenAccess(UUID courseId, UUID lessonId, List<UUID> studentIds) {
		return jdbc.sql("""
				select student_id from lesson_access
				where course_id = :courseId and lesson_id = :lessonId and student_id in (:studentIds)
				order by student_id
				for share
				""")
				.param("courseId", courseId)
				.param("lessonId", lessonId)
				.param("studentIds", studentIds)
				.query(UUID.class)
				.list()
				.size();
	}

	public void insertSession(UUID id, UUID teacherId, UUID courseId, UUID lessonId, Instant startedAt) {
		jdbc.sql("""
				insert into live_sessions (id, teacher_id, course_id, lesson_id, started_at)
				values (:id, :teacherId, :courseId, :lessonId, :startedAt)
				""")
				.param("id", id)
				.param("teacherId", teacherId)
				.param("courseId", courseId)
				.param("lessonId", lessonId)
				.param("startedAt", Timestamp.from(startedAt))
				.update();
	}

	public void insertParticipants(UUID sessionId, UUID courseId, UUID lessonId, List<UUID> studentIds) {
		for (UUID studentId : studentIds) {
			jdbc.sql("""
					insert into live_session_participants (session_id, course_id, student_id, lesson_id)
					values (:sessionId, :courseId, :studentId, :lessonId)
					""")
					.param("sessionId", sessionId)
					.param("courseId", courseId)
					.param("studentId", studentId)
					.param("lessonId", lessonId)
					.update();
		}
	}

	public Optional<SessionRow> findByIdAndTeacher(UUID id, UUID teacherId) {
		return jdbc.sql(SELECT_SESSION + " where id = :id and teacher_id = :teacherId")
				.param("id", id)
				.param("teacherId", teacherId)
				.query(LiveSessionRepository::mapSession)
				.optional();
	}

	public Optional<SessionRow> findById(UUID id) {
		return jdbc.sql(SELECT_SESSION + " where id = :id")
				.param("id", id)
				.query(LiveSessionRepository::mapSession)
				.optional();
	}

	/** The stored follow state of the session; empty when the session does not exist. */
	public Optional<StateRow> findState(UUID sessionId) {
		return jdbc.sql("select follow_part_id, focus_item_id, state_updated_at from live_sessions where id = :id")
				.param("id", sessionId)
				.query((rs, rowNum) -> {
					Timestamp updatedAt = rs.getTimestamp("state_updated_at");
					return new StateRow(
							rs.getObject("follow_part_id", UUID.class),
							rs.getObject("focus_item_id", UUID.class),
							updatedAt == null ? null : updatedAt.toInstant());
				})
				.optional();
	}

	/** Reads the teacher's session and locks its row until the transaction ends; the lock is shared with the end. */
	public Optional<SessionRow> lockByIdAndTeacher(UUID id, UUID teacherId) {
		return jdbc.sql(SELECT_SESSION + " where id = :id and teacher_id = :teacherId for update")
				.param("id", id)
				.param("teacherId", teacherId)
				.query(LiveSessionRepository::mapSession)
				.optional();
	}

	/**
	 * True when the teacher's lesson exists; the row is locked FOR KEY SHARE, which a part or item delete or a part
	 * hide (FOR UPDATE) waits for.
	 */
	public boolean lockLesson(UUID lessonId, UUID teacherId) {
		return jdbc.sql("select 1 from lessons where id = :lessonId and teacher_id = :teacherId for key share")
				.param("lessonId", lessonId)
				.param("teacherId", teacherId)
				.query(Integer.class)
				.optional()
				.isPresent();
	}

	/** True when the part belongs to the lesson and to the teacher; the row is locked FOR KEY SHARE until the transaction ends. */
	public boolean lockPartInLesson(UUID partId, UUID lessonId, UUID teacherId) {
		return jdbc.sql("""
				select 1 from parts
				where id = :partId and lesson_id = :lessonId and teacher_id = :teacherId
				for key share
				""")
				.param("partId", partId)
				.param("lessonId", lessonId)
				.param("teacherId", teacherId)
				.query(Integer.class)
				.optional()
				.isPresent();
	}

	/** Read after {@link #lockLesson}: a hide holds the lesson FOR UPDATE, so the flag cannot change underneath. */
	public boolean isPartHidden(UUID partId) {
		return jdbc.sql("select exists (select 1 from parts where id = :partId and hidden)")
				.param("partId", partId)
				.query(Boolean.class)
				.single();
	}

	/** The part and the teacher-only flag of an item; the flag is true also for an item of a hidden part. */
	public record ItemPart(
			UUID partId,
			boolean teacherOnly) {
	}

	/**
	 * The part and the flag of an item of the lesson and of the teacher, the item row locked FOR KEY SHARE; empty when
	 * the item is not one.
	 */
	public Optional<ItemPart> lockItemPartInLesson(UUID itemId, UUID lessonId, UUID teacherId) {
		return jdbc.sql("""
				select p.id, i.teacher_only or p.hidden as teacher_only
				from items i
				join parts p on p.id = i.part_id
				where i.id = :itemId and p.lesson_id = :lessonId and p.teacher_id = :teacherId
				for key share of i
				""")
				.param("itemId", itemId)
				.param("lessonId", lessonId)
				.param("teacherId", teacherId)
				.query((rs, rowNum) -> new ItemPart(rs.getObject("id", UUID.class), rs.getBoolean("teacher_only")))
				.optional();
	}

	public void updateState(UUID sessionId, UUID partId, UUID itemId, Instant updatedAt) {
		jdbc.sql("""
				update live_sessions
				set follow_part_id = :partId, focus_item_id = :itemId, state_updated_at = :updatedAt
				where id = :id
				""")
				.param("id", sessionId)
				.param("partId", partId)
				.param("itemId", itemId)
				.param("updatedAt", Timestamp.from(updatedAt))
				.update();
	}

	public void clearFocus(UUID itemId) {
		jdbc.sql("update live_sessions set focus_item_id = null where focus_item_id = :itemId")
				.param("itemId", itemId)
				.update();
	}

	/** A focused item is always in the followed part, so both go. */
	public void clearFollow(UUID partId) {
		jdbc.sql("update live_sessions set follow_part_id = null, focus_item_id = null where follow_part_id = :partId")
				.param("partId", partId)
				.update();
	}

	public boolean isParticipant(UUID sessionId, UUID studentId) {
		return jdbc.sql(
				"select 1 from live_session_participants where session_id = :sessionId and student_id = :studentId")
				.param("sessionId", sessionId)
				.param("studentId", studentId)
				.query(Integer.class)
				.optional()
				.isPresent();
	}

	public Set<UUID> findParticipantIds(UUID sessionId) {
		return new HashSet<>(jdbc.sql("select student_id from live_session_participants where session_id = :sessionId")
				.param("sessionId", sessionId)
				.query(UUID.class)
				.list());
	}

	/** The teacher's session that is not ended and started after the cutoff. */
	public Optional<SessionRow> findActiveByTeacher(UUID teacherId, Instant cutoff) {
		return jdbc.sql(SELECT_SESSION
				+ " where teacher_id = :teacherId and ended_at is null and started_at > :cutoff")
				.param("teacherId", teacherId)
				.param("cutoff", Timestamp.from(cutoff))
				.query(LiveSessionRepository::mapSession)
				.optional();
	}

	/** Sets the end time of a running session, an end after the maximum duration being the expiry time; empty when it was already ended. */
	public Optional<Instant> endIfRunning(UUID id, UUID teacherId, Instant now, Duration maxDuration) {
		return jdbc.sql("""
				update live_sessions
				set ended_at = least(:now, started_at + make_interval(secs => :seconds))
				where id = :id and teacher_id = :teacherId and ended_at is null
				returning ended_at
				""")
				.param("now", Timestamp.from(now))
				.param("seconds", maxDuration.toMillis() / 1000.0)
				.param("id", id)
				.param("teacherId", teacherId)
				.query((rs, rowNum) -> rs.getTimestamp("ended_at").toInstant())
				.optional();
	}

	/** The active session in which the student is a participant on the lesson; same cutoff as the student's own session. */
	public Optional<UUID> findActiveSessionIdForParticipant(UUID studentId, UUID lessonId, Instant cutoff) {
		return jdbc.sql("""
				select s.id
				from live_session_participants p
				join live_sessions s on s.id = p.session_id
				where p.student_id = :studentId and p.lesson_id = :lessonId
				  and s.ended_at is null and s.started_at > :cutoff
				""")
				.param("studentId", studentId)
				.param("lessonId", lessonId)
				.param("cutoff", Timestamp.from(cutoff))
				.query(UUID.class)
				.optional();
	}

	/** The ids of the sessions on the lesson that are not ended and started after the cutoff. */
	public List<UUID> findActiveSessionIdsForLesson(UUID lessonId, Instant cutoff) {
		return jdbc.sql(
				"select id from live_sessions where lesson_id = :lessonId and ended_at is null and started_at > :cutoff")
				.param("lessonId", lessonId)
				.param("cutoff", Timestamp.from(cutoff))
				.query(UUID.class)
				.list();
	}

	/** True also for an item of a hidden part; false when the item no longer exists. */
	public boolean isTeacherOnlyItem(UUID itemId) {
		return jdbc.sql("""
				select exists (
				    select 1 from items i join parts p on p.id = i.part_id
				    where i.id = :itemId and (i.teacher_only or p.hidden))
				""")
				.param("itemId", itemId)
				.query(Boolean.class)
				.single();
	}

	/** The ids of the items of the lesson that its students see now. */
	public List<UUID> findItemIdsOfLesson(UUID lessonId) {
		return jdbc.sql(
				"select i.id from items i join parts p on p.id = i.part_id where p.lesson_id = :lessonId and not i.teacher_only and not p.hidden")
				.param("lessonId", lessonId)
				.query(UUID.class)
				.list();
	}

	/** The active session the student takes part in, with the lesson title and the teacher's name. */
	public Optional<StudentLiveSessionResponse> findActiveForStudent(UUID studentId, Instant cutoff) {
		return jdbc.sql("""
				select s.id, s.course_id, s.lesson_id, l.title, t.name as teacher_name, s.started_at
				from live_session_participants p
				join live_sessions s on s.id = p.session_id
				join lessons l on l.id = s.lesson_id
				join users t on t.id = s.teacher_id
				where p.student_id = :studentId and s.ended_at is null and s.started_at > :cutoff
				""")
				.param("studentId", studentId)
				.param("cutoff", Timestamp.from(cutoff))
				.query((rs, rowNum) -> new StudentLiveSessionResponse(
						rs.getObject("id", UUID.class),
						rs.getObject("course_id", UUID.class),
						rs.getObject("lesson_id", UUID.class),
						rs.getString("title"),
						rs.getString("teacher_name"),
						rs.getTimestamp("started_at").toInstant()))
				.optional();
	}

	private static SessionRow mapSession(java.sql.ResultSet rs, int rowNum) throws java.sql.SQLException {
		Timestamp endedAt = rs.getTimestamp("ended_at");
		return new SessionRow(
				rs.getObject("id", UUID.class),
				rs.getObject("course_id", UUID.class),
				rs.getObject("lesson_id", UUID.class),
				rs.getTimestamp("started_at").toInstant(),
				endedAt == null ? null : endedAt.toInstant());
	}

	/** The sessions with their participants, in one query; an unknown id gives no entry. */
	public List<SessionParticipants> findWithParticipants(Collection<UUID> ids) {
		Map<UUID, SessionRow> sessions = new HashMap<>();
		Map<UUID, Set<UUID>> participants = new HashMap<>();
		jdbc.sql("""
				select s.id, s.course_id, s.lesson_id, s.started_at, s.ended_at, p.student_id
				from live_sessions s
				left join live_session_participants p on p.session_id = s.id
				where s.id in (:ids)
				""")
				.param("ids", ids)
				.query((rs, rowNum) -> {
					SessionRow row = mapSession(rs, rowNum);
					sessions.put(row.id(), row);
					Set<UUID> students = participants.computeIfAbsent(row.id(), id -> new HashSet<>());
					UUID student = rs.getObject("student_id", UUID.class);
					if (student != null) {
						students.add(student);
					}
					return row;
				})
				.list();
		return sessions.values().stream()
				.map(row -> new SessionParticipants(row, participants.get(row.id())))
				.toList();
	}

	public List<LiveParticipantResponse> findParticipants(UUID sessionId) {
		return jdbc.sql("""
				select p.student_id, u.name
				from live_session_participants p
				join users u on u.id = p.student_id
				where p.session_id = :sessionId
				order by u.name collate "und-x-icu", p.student_id
				""")
				.param("sessionId", sessionId)
				.query((rs, rowNum) -> new LiveParticipantResponse(
						rs.getObject("student_id", UUID.class),
						rs.getString("name")))
				.list();
	}
}
