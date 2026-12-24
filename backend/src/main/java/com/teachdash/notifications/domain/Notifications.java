package com.teachdash.notifications.domain;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.teachdash.common.ApiException;
import com.teachdash.common.search.PagedResponse;
import com.teachdash.notifications.persistence.NotificationRepository;

@Service
public class Notifications {

	private final NotificationRepository repository;

	private final Clock clock;

	Notifications(NotificationRepository repository, Clock clock) {
		this.repository = repository;
		this.clock = clock;
	}

	/**
	 * The only way to add a notification: it is part of the producer's transaction, so it fails
	 * without one, and a failure here undoes the producer's event.
	 *
	 * <p>With a pair, the caller must hold the teacher's {@code users} row in that transaction
	 * ({@code select ... for update}); this method does not lock. Without it a parallel end of the
	 * assignment can make the insert fail on the foreign key.
	 *
	 * @param pair the teacher-student assignment the notification is about, or null for none
	 */
	@Transactional(propagation = Propagation.MANDATORY)
	public void add(UUID recipientId, NotificationType type, Map<String, Object> params, NotificationPair pair) {
		repository.insert(
				UUID.randomUUID(),
				recipientId,
				type.name(),
				params,
				pair == null ? null : pair.teacherId(),
				pair == null ? null : pair.studentId(),
				now());
	}

	/** The recipient's notifications, newest first. */
	public PagedResponse<Notification> list(UUID recipientId, int page, int size) {
		return new PagedResponse<>(
				repository.findPage(recipientId, size, (long) page * size),
				repository.count(recipientId));
	}

	public long unreadCount(UUID recipientId) {
		return repository.countUnread(recipientId);
	}

	/** Marks one read and keeps the first read time; 404 when the id is not the recipient's. */
	public void markRead(UUID recipientId, UUID id) {
		if (!repository.markRead(id, recipientId, now())) {
			throw ApiException.notFound();
		}
	}

	public void readAll(UUID recipientId) {
		repository.markAllRead(recipientId, now());
	}

	/**
	 * Deletes the notifications about one assignment, in the transaction that ends it and before the
	 * assignment row is deleted, so that the rows are locked in ascending id and not by the cascade.
	 */
	public void deleteOfAssignment(UUID teacherId, UUID studentId) {
		repository.deleteOfAssignment(teacherId, studentId);
	}

	/** Like {@link #deleteOfAssignment}, for all assignments of the teacher at once. */
	public void deleteOfTeacher(UUID teacherId) {
		repository.deleteOfTeacher(teacherId);
	}

	private Instant now() {
		return clock.instant().truncatedTo(ChronoUnit.MILLIS);
	}
}
