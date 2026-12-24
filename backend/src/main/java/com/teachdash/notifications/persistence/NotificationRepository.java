package com.teachdash.notifications.persistence;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.teachdash.notifications.domain.Notification;

import tools.jackson.databind.json.JsonMapper;

@Repository
public class NotificationRepository {

	private final JdbcClient jdbc;

	private final JsonMapper mapper;

	NotificationRepository(JdbcClient jdbc, JsonMapper mapper) {
		this.jdbc = jdbc;
		this.mapper = mapper;
	}

	/** Stores one unread notification; both pair ids are null for one without a pair. */
	public void insert(UUID id, UUID recipientId, String type, Map<String, Object> params, UUID teacherId,
			UUID studentId, Instant createdAt) {
		jdbc.sql("""
				insert into notifications (id, recipient_id, type, params, teacher_id, student_id, created_at)
				values (:id, :recipientId, :type, cast(:params as jsonb), :teacherId, :studentId, :createdAt)
				""")
				.param("id", id)
				.param("recipientId", recipientId)
				.param("type", type)
				.param("params", mapper.writeValueAsString(params))
				.param("teacherId", teacherId)
				.param("studentId", studentId)
				.param("createdAt", Timestamp.from(createdAt))
				.update();
	}

	/** One page of the recipient's notifications, newest first and for equal times by id descending. */
	public List<Notification> findPage(UUID recipientId, int limit, long offset) {
		return jdbc.sql("""
				select id, type, params::text as params, created_at, read_at
				from notifications
				where recipient_id = :recipientId
				order by created_at desc, id desc
				limit :limit offset :offset
				""")
				.param("recipientId", recipientId)
				.param("limit", limit)
				.param("offset", offset)
				.query((rs, rowNum) -> new Notification(
						rs.getObject("id", UUID.class),
						rs.getString("type"),
						mapper.readTree(rs.getString("params")),
						rs.getTimestamp("created_at").toInstant(),
						rs.getTimestamp("read_at") != null))
				.list();
	}

	public long count(UUID recipientId) {
		return jdbc.sql("select count(*) from notifications where recipient_id = :recipientId")
				.param("recipientId", recipientId)
				.query(Long.class)
				.single();
	}

	public long countUnread(UUID recipientId) {
		return jdbc.sql("select count(*) from notifications where recipient_id = :recipientId and read_at is null")
				.param("recipientId", recipientId)
				.query(Long.class)
				.single();
	}

	/**
	 * Keeps an earlier read time. Waits behind an uncommitted delete of the row and then finds none.
	 *
	 * @return whether the recipient has a notification with this id
	 */
	public boolean markRead(UUID id, UUID recipientId, Instant readAt) {
		return jdbc.sql("""
				update notifications set read_at = coalesce(read_at, :readAt)
				where id = :id and recipient_id = :recipientId
				""")
				.param("readAt", Timestamp.from(readAt))
				.param("id", id)
				.param("recipientId", recipientId)
				.update() > 0;
	}

	/**
	 * Locks the unread rows in ascending id, the order of the two deletes, so they cannot deadlock. A
	 * row committed after the statement started stays unread.
	 */
	public void markAllRead(UUID recipientId, Instant readAt) {
		jdbc.sql("""
				update notifications set read_at = :readAt
				where id in (
				    select id from notifications
				    where recipient_id = :recipientId and read_at is null
				    order by id for update)
				""")
				.param("readAt", Timestamp.from(readAt))
				.param("recipientId", recipientId)
				.update();
	}

	public void deleteOfAssignment(UUID teacherId, UUID studentId) {
		jdbc.sql("""
				delete from notifications
				where id in (
				    select id from notifications
				    where teacher_id = :teacherId and student_id = :studentId
				    order by id for update)
				""")
				.param("teacherId", teacherId)
				.param("studentId", studentId)
				.update();
	}

	public void deleteOfTeacher(UUID teacherId) {
		jdbc.sql("""
				delete from notifications
				where id in (
				    select id from notifications
				    where teacher_id = :teacherId
				    order by id for update)
				""")
				.param("teacherId", teacherId)
				.update();
	}
}
