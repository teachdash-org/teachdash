package com.teachdash.lessonaccess.domain;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.teachdash.accounts.domain.User;
import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.common.ApiException;
import com.teachdash.courses.persistence.CourseRepository;
import com.teachdash.lessonaccess.persistence.LessonAccessRepository;
import com.teachdash.notifications.domain.NotificationPair;
import com.teachdash.notifications.domain.NotificationType;
import com.teachdash.notifications.domain.Notifications;

@Service
public class LessonAccessService {

	private final UserRepository users;

	private final CourseRepository courses;

	private final LessonAccessRepository access;

	private final Notifications notifications;

	private final Clock clock;

	LessonAccessService(
			UserRepository users,
			CourseRepository courses,
			LessonAccessRepository access,
			Notifications notifications,
			Clock clock) {
		this.users = users;
		this.courses = courses;
		this.access = access;
		this.notifications = notifications;
		this.clock = clock;
	}

	@Transactional
	public void open(UUID teacherId, UUID courseId, UUID studentId, UUID lessonId) {
		User teacher = lockAndCheck(teacherId, courseId, studentId, lessonId);
		Instant now = clock.instant().truncatedTo(ChronoUnit.MILLIS);
		if (access.insertIfAbsent(courseId, studentId, lessonId, now)) {
			notifyLessonOpened(teacher, courseId, lessonId, access.lessonTitle(lessonId), studentId);
		}
	}

	@Transactional
	public void close(UUID teacherId, UUID courseId, UUID studentId, UUID lessonId) {
		lockAndCheck(teacherId, courseId, studentId, lessonId);
		access.delete(courseId, studentId, lessonId);
	}

	@Transactional
	public void openAllLessons(UUID teacherId, UUID courseId, UUID studentId) {
		User teacher = lockTeacherAndCourse(teacherId, courseId);
		requireAssigned(courseId, studentId);
		Instant now = clock.instant().truncatedTo(ChronoUnit.MILLIS);
		int opened = access.insertAllLessonsIfAbsent(teacherId, courseId, studentId, now);
		if (opened > 0) {
			String courseTitle = courses.findByIdAndTeacher(courseId, teacherId).orElseThrow().title();
			notifications.add(studentId, NotificationType.LESSONS_OPENED,
					Map.of("courseId", courseId, "courseTitle", courseTitle, "count", opened,
							"teacherName", teacher.getName()),
					new NotificationPair(teacherId, studentId));
		}
	}

	@Transactional
	public void closeAllLessons(UUID teacherId, UUID courseId, UUID studentId) {
		lockTeacherAndCourse(teacherId, courseId);
		requireAssigned(courseId, studentId);
		access.deleteAllLessons(teacherId, courseId, studentId);
	}

	@Transactional
	public void openLessonForAll(UUID teacherId, UUID courseId, UUID lessonId) {
		User teacher = lockTeacherAndCourse(teacherId, courseId);
		requireLessonInCourse(courseId, lessonId);
		Instant now = clock.instant().truncatedTo(ChronoUnit.MILLIS);
		List<UUID> studentIds = access.insertForAllStudentsIfAbsent(teacherId, courseId, lessonId, now);
		if (!studentIds.isEmpty()) {
			String lessonTitle = access.lessonTitle(lessonId);
			for (UUID studentId : studentIds) {
				notifyLessonOpened(teacher, courseId, lessonId, lessonTitle, studentId);
			}
		}
	}

	@Transactional
	public void closeLessonForAll(UUID teacherId, UUID courseId, UUID lessonId) {
		lockTeacherAndCourse(teacherId, courseId);
		requireLessonInCourse(courseId, lessonId);
		access.deleteForAllStudents(teacherId, courseId, lessonId);
	}

	@Transactional(readOnly = true)
	public List<LessonAccessItem> list(UUID teacherId, UUID courseId, UUID studentId) {
		courses.findByIdAndTeacher(courseId, teacherId).orElseThrow(ApiException::notFound);
		if (!access.assignedToCourse(courseId, studentId)) {
			throw ApiException.notFound();
		}
		return access.findLessonsWithAccess(courseId, studentId);
	}

	@Transactional(readOnly = true)
	public List<LessonAccessStudent> listStudents(UUID teacherId, UUID courseId, UUID lessonId) {
		courses.findByIdAndTeacher(courseId, teacherId).orElseThrow(ApiException::notFound);
		if (!access.lessonInCourse(courseId, lessonId)) {
			throw ApiException.notFound();
		}
		return access.findStudentsWithAccess(courseId, lessonId);
	}

	private void notifyLessonOpened(User teacher, UUID courseId, UUID lessonId, String lessonTitle, UUID studentId) {
		notifications.add(studentId, NotificationType.LESSON_OPENED,
				Map.of("lessonId", lessonId, "courseId", courseId, "lessonTitle", lessonTitle,
						"teacherName", teacher.getName()),
				new NotificationPair(teacher.getId(), studentId));
	}

	private User lockAndCheck(UUID teacherId, UUID courseId, UUID studentId, UUID lessonId) {
		User teacher = lockTeacherAndCourse(teacherId, courseId);
		requireAssigned(courseId, studentId);
		requireLessonInCourse(courseId, lessonId);
		return teacher;
	}

	private User lockTeacherAndCourse(UUID teacherId, UUID courseId) {
		// Teacher row before course row, so lock orders cannot cycle.
		User teacher = users.findActiveByIdForUpdate(teacherId)
				.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED"));
		if (!courses.lockCourse(courseId, teacherId)) {
			throw ApiException.notFound();
		}
		return teacher;
	}

	private void requireAssigned(UUID courseId, UUID studentId) {
		if (!access.assignedToCourse(courseId, studentId)) {
			throw ApiException.notFound();
		}
	}

	private void requireLessonInCourse(UUID courseId, UUID lessonId) {
		if (!access.lessonInCourse(courseId, lessonId)) {
			throw ApiException.notFound();
		}
	}
}
