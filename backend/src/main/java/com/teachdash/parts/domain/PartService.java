package com.teachdash.parts.domain;

import java.math.BigInteger;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.common.ApiException;
import com.teachdash.common.LessonContentChanged;
import com.teachdash.common.LessonContentDeleted;
import com.teachdash.parts.persistence.PartRepository;

@Service
public class PartService {

	private static final Logger log = LoggerFactory.getLogger(PartService.class);

	private final UserRepository users;

	private final PartRepository parts;

	private final Clock clock;

	private final ApplicationEventPublisher events;

	private final PartHomeworkUse homeworkUse;

	private final PartLiveFocus liveFocus;

	private final int maxPerLesson;

	PartService(
			UserRepository users,
			PartRepository parts,
			Clock clock,
			ApplicationEventPublisher events,
			PartHomeworkUse homeworkUse,
			PartLiveFocus liveFocus,
			@Value("${teachdash.parts.max-per-lesson}") int maxPerLesson) {
		this.users = users;
		this.parts = parts;
		this.clock = clock;
		this.events = events;
		this.homeworkUse = homeworkUse;
		this.liveFocus = liveFocus;
		this.maxPerLesson = maxPerLesson;
	}

	@Transactional
	public Part create(UUID teacherId, UUID courseId, UUID lessonId, String title) {
		return append(teacherId, courseId, lessonId, title, false);
	}

	/** A part that students do not see until the teacher shows it. */
	@Transactional
	public Part createHidden(UUID teacherId, UUID courseId, UUID lessonId, String title) {
		return append(teacherId, courseId, lessonId, title, true);
	}

	private Part append(UUID teacherId, UUID courseId, UUID lessonId, String title, boolean hidden) {
		lockForWrite(teacherId, courseId, lessonId);
		if (parts.countInLesson(lessonId) >= maxPerLesson) {
			throw new ApiException(HttpStatus.CONFLICT, "PART_LIMIT_REACHED");
		}
		Instant now = clock.instant().truncatedTo(ChronoUnit.MILLIS);
		UUID id = UUID.randomUUID();
		int position = parts.insertAtEnd(id, teacherId, lessonId, title, hidden, now);
		events.publishEvent(new LessonContentChanged(lessonId));
		return new Part(id, teacherId, title, position, hidden, now, now);
	}

	/** Whether {@link #create} takes one more part, for a caller that must not meet its refusal. */
	public boolean hasRoom(UUID teacherId, UUID courseId, UUID lessonId) {
		return list(teacherId, courseId, lessonId).size() < maxPerLesson;
	}

	@Transactional
	public Part rename(UUID teacherId, UUID courseId, UUID lessonId, UUID partId, String title) {
		lockForWrite(teacherId, courseId, lessonId);
		Instant now = clock.instant().truncatedTo(ChronoUnit.MILLIS);
		if (parts.updateTitle(partId, lessonId, teacherId, title, now) == 0) {
			throw ApiException.notFound();
		}
		events.publishEvent(new LessonContentChanged(lessonId));
		return parts.findInLesson(partId, lessonId, teacherId).orElseThrow(ApiException::notFound);
	}

	@Transactional
	public Part move(UUID teacherId, UUID courseId, UUID lessonId, UUID partId, BigInteger requested) {
		lockForWrite(teacherId, courseId, lessonId);
		int old = parts.findInLesson(partId, lessonId, teacherId)
				.orElseThrow(ApiException::notFound)
				.position();
		int count = parts.countInLesson(lessonId);
		int target = requested.max(BigInteger.ONE).min(BigInteger.valueOf(count)).intValueExact();
		if (target > old) {
			parts.shiftRange(lessonId, teacherId, old + 1, target, -1);
		}
		else if (target < old) {
			parts.shiftRange(lessonId, teacherId, target, old - 1, 1);
		}
		Instant now = clock.instant().truncatedTo(ChronoUnit.MILLIS);
		parts.setPosition(partId, lessonId, teacherId, target, now);
		events.publishEvent(new LessonContentChanged(lessonId));
		return parts.findInLesson(partId, lessonId, teacherId).orElseThrow(ApiException::notFound);
	}

	@Transactional
	public void delete(UUID teacherId, UUID courseId, UUID lessonId, UUID partId) {
		lockForWrite(teacherId, courseId, lessonId);
		int old = parts.deleteReturningPosition(partId, lessonId, teacherId).orElseThrow(ApiException::notFound);
		parts.closeGap(lessonId, teacherId, old);
		events.publishEvent(new LessonContentDeleted(lessonId));
	}

	/** Refused while an open homework holds an item of the part; a repeat sets the time again. */
	@Transactional
	public Part hide(UUID teacherId, UUID courseId, UUID lessonId, UUID partId) {
		lockForWrite(teacherId, courseId, lessonId);
		if (!parts.lockPart(partId, lessonId, teacherId)) {
			throw ApiException.notFound();
		}
		if (homeworkUse.isInOpenHomework(partId)) {
			throw ApiException.conflict("ITEM_IN_HOMEWORK");
		}
		Instant now = clock.instant().truncatedTo(ChronoUnit.MILLIS);
		parts.updateHidden(partId, lessonId, teacherId, true, now);
		liveFocus.clear(partId);
		events.publishEvent(new LessonContentDeleted(lessonId));
		log.info("Part hidden set: teacher={} part={} value={}", teacherId, partId, true);
		return parts.findInLesson(partId, lessonId, teacherId).orElseThrow(ApiException::notFound);
	}

	@Transactional
	public Part show(UUID teacherId, UUID courseId, UUID lessonId, UUID partId) {
		lockForWrite(teacherId, courseId, lessonId);
		Instant now = clock.instant().truncatedTo(ChronoUnit.MILLIS);
		if (parts.updateHidden(partId, lessonId, teacherId, false, now) == 0) {
			throw ApiException.notFound();
		}
		events.publishEvent(new LessonContentChanged(lessonId));
		log.info("Part hidden set: teacher={} part={} value={}", teacherId, partId, false);
		return parts.findInLesson(partId, lessonId, teacherId).orElseThrow(ApiException::notFound);
	}

	@Transactional
	public List<Part> showAll(UUID teacherId, UUID courseId, UUID lessonId) {
		lockForWrite(teacherId, courseId, lessonId);
		Instant now = clock.instant().truncatedTo(ChronoUnit.MILLIS);
		int shown = parts.showAllInLesson(lessonId, teacherId, now);
		if (shown > 0) {
			events.publishEvent(new LessonContentChanged(lessonId));
		}
		log.info("Parts shown: teacher={} lesson={} count={}", teacherId, lessonId, shown);
		return parts.findByLesson(lessonId, teacherId);
	}

	private void lockForWrite(UUID teacherId, UUID courseId, UUID lessonId) {
		// The user row is locked first, as in CourseService.rename, to avoid a deadlock.
		users.findActiveByIdForUpdate(teacherId)
				.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED"));
		if (!parts.lockCourse(courseId, teacherId)) {
			throw ApiException.notFound();
		}
		if (!parts.lockLesson(lessonId, courseId, teacherId)) {
			throw ApiException.notFound();
		}
	}

	@Transactional(readOnly = true)
	public List<Part> list(UUID teacherId, UUID courseId, UUID lessonId) {
		if (!parts.lessonExists(lessonId, courseId, teacherId)) {
			throw ApiException.notFound();
		}
		return parts.findByLesson(lessonId, teacherId);
	}
}
