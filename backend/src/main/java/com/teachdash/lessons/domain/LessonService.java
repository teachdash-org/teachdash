package com.teachdash.lessons.domain;

import java.math.BigInteger;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.common.ApiException;
import com.teachdash.common.LessonContentChanged;
import com.teachdash.lessons.persistence.LessonRepository;

@Service
public class LessonService {

	private final UserRepository users;

	private final LessonRepository lessons;

	private final LessonCopier copier;

	private final Clock clock;

	private final ApplicationEventPublisher events;

	private final int maxPerCourse;

	LessonService(
			UserRepository users,
			LessonRepository lessons,
			LessonCopier copier,
			Clock clock,
			ApplicationEventPublisher events,
			@Value("${teachdash.lessons.max-per-course}") int maxPerCourse) {
		this.users = users;
		this.lessons = lessons;
		this.copier = copier;
		this.clock = clock;
		this.events = events;
		this.maxPerCourse = maxPerCourse;
	}

	@Transactional
	public Lesson create(UUID teacherId, UUID courseId, String title) {
		// User row first so the order matches course writes (users, then course); the course lock serialises the limit and position.
		users.findActiveByIdForUpdate(teacherId)
				.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED"));
		if (!lessons.lockCourse(courseId, teacherId)) {
			throw ApiException.notFound();
		}
		if (lessons.countInCourse(courseId) >= maxPerCourse) {
			throw new ApiException(HttpStatus.CONFLICT, "LESSON_LIMIT_REACHED");
		}
		Instant now = clock.instant().truncatedTo(ChronoUnit.MILLIS);
		UUID id = UUID.randomUUID();
		int position = lessons.insertAtEnd(id, teacherId, courseId, title, now);
		return new Lesson(id, teacherId, title, position, now, now);
	}

	@Transactional
	public Lesson copyOwn(UUID teacherId, UUID targetCourseId, UUID sourceLessonId) {
		users.findActiveByIdForUpdate(teacherId)
				.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED"));
		if (!lessons.courseExists(targetCourseId, teacherId)) {
			throw ApiException.notFound();
		}
		UUID sourceCourseId = lessons.findCourseId(sourceLessonId, teacherId).orElseThrow(ApiException::notFound);
		// Courses are locked in id order to avoid a deadlock between two copies in opposite directions.
		List<UUID> courseIds = sourceCourseId.equals(targetCourseId)
				? List.of(targetCourseId)
				: Stream.of(sourceCourseId, targetCourseId).sorted().toList();
		for (UUID courseId : courseIds) {
			if (!lessons.lockCourse(courseId, teacherId)) {
				throw ApiException.notFound();
			}
		}
		// The source lesson may have been deleted between the first read and the locks.
		if (!lessons.lockLesson(sourceLessonId, teacherId)) {
			throw ApiException.notFound();
		}
		boolean samePair = lessons.sameLanguagePair(targetCourseId, teacherId, sourceCourseId, teacherId)
				.orElseThrow(ApiException::notFound);
		if (!samePair) {
			throw new ApiException(HttpStatus.CONFLICT, "LANGUAGE_PAIR_MISMATCH");
		}
		if (lessons.countInCourse(targetCourseId) >= maxPerCourse) {
			throw new ApiException(HttpStatus.CONFLICT, "LESSON_LIMIT_REACHED");
		}
		return copier.copy(sourceLessonId, teacherId, targetCourseId, teacherId);
	}

	@Transactional
	public Lesson rename(UUID teacherId, UUID courseId, UUID lessonId, String title) {
		lockForWrite(teacherId, courseId);
		Instant now = clock.instant().truncatedTo(ChronoUnit.MILLIS);
		if (lessons.updateTitle(lessonId, courseId, teacherId, title, now) == 0) {
			throw ApiException.notFound();
		}
		events.publishEvent(new LessonContentChanged(lessonId));
		return lessons.findByIdInCourse(lessonId, courseId, teacherId).orElseThrow(ApiException::notFound);
	}

	@Transactional
	public Lesson move(UUID teacherId, UUID courseId, UUID lessonId, BigInteger requested) {
		lockForWrite(teacherId, courseId);
		int old = lessons.findByIdInCourse(lessonId, courseId, teacherId)
				.orElseThrow(ApiException::notFound)
				.position();
		int count = lessons.countInCourse(courseId);
		int target = requested.max(BigInteger.ONE).min(BigInteger.valueOf(count)).intValueExact();
		if (target > old) {
			lessons.shiftRange(courseId, old + 1, target, -1);
		}
		else if (target < old) {
			lessons.shiftRange(courseId, target, old - 1, 1);
		}
		Instant now = clock.instant().truncatedTo(ChronoUnit.MILLIS);
		lessons.setPosition(lessonId, courseId, teacherId, target, now);
		return lessons.findByIdInCourse(lessonId, courseId, teacherId).orElseThrow(ApiException::notFound);
	}

	@Transactional
	public void delete(UUID teacherId, UUID courseId, UUID lessonId) {
		lockForWrite(teacherId, courseId);
		// Access rows first, so locks follow the answer submit order (assignment, access, item).
		lessons.deleteAccess(lessonId, courseId);
		int old = lessons.deleteReturningPosition(lessonId, courseId, teacherId).orElseThrow(ApiException::notFound);
		lessons.closeGap(courseId, old);
	}

	private void lockForWrite(UUID teacherId, UUID courseId) {
		// The user row is locked before the course row, as in CourseService.rename, to avoid a deadlock.
		users.findActiveByIdForUpdate(teacherId)
				.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED"));
		if (!lessons.lockCourse(courseId, teacherId)) {
			throw ApiException.notFound();
		}
	}

	@Transactional(readOnly = true)
	public List<Lesson> list(UUID teacherId, UUID courseId) {
		if (!lessons.courseExists(courseId, teacherId)) {
			throw ApiException.notFound();
		}
		return lessons.findByCourse(courseId, teacherId);
	}

	@Transactional(readOnly = true)
	public List<LessonWithCounts> listWithCounts(UUID teacherId, UUID courseId) {
		if (!lessons.courseExists(courseId, teacherId)) {
			throw ApiException.notFound();
		}
		return lessons.findByCourseWithCounts(courseId, teacherId);
	}
}
