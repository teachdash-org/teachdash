package com.teachdash.groups.domain;

import java.time.Clock;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.common.ApiException;
import com.teachdash.courseassignment.domain.CourseAssignmentService;
import com.teachdash.courses.persistence.CourseRepository;
import com.teachdash.groups.persistence.GroupCourseRepository;
import com.teachdash.groups.persistence.GroupRepository;
import com.teachdash.lessonaccess.domain.LessonAccessService;
import com.teachdash.lessonaccess.persistence.LessonAccessRepository;

/**
 * The courses of a group and the lessons open for it. Every write first locks the teacher's user row, before it
 * reads the group or its members, so student removal, course deletion and teacher deactivation cannot change them
 * under it.
 */
@Service
public class GroupCourseService {

	private final UserRepository users;

	private final CourseRepository courses;

	private final GroupRepository groups;

	private final GroupCourseRepository groupCourses;

	private final CourseAssignmentService assignments;

	private final LessonAccessService lessonAccess;

	private final LessonAccessRepository access;

	private final Clock clock;

	GroupCourseService(
			UserRepository users,
			CourseRepository courses,
			GroupRepository groups,
			GroupCourseRepository groupCourses,
			CourseAssignmentService assignments,
			LessonAccessService lessonAccess,
			LessonAccessRepository access,
			Clock clock) {
		this.users = users;
		this.courses = courses;
		this.groups = groups;
		this.groupCourses = groupCourses;
		this.assignments = assignments;
		this.lessonAccess = lessonAccess;
		this.access = access;
		this.clock = clock;
	}

	@Transactional
	public void assign(UUID teacherId, UUID groupId, UUID courseId) {
		lockTeacher(teacherId);
		requireGroup(teacherId, groupId);
		// A group without members calls no service that would check the course.
		courses.findByIdAndTeacher(courseId, teacherId).orElseThrow(ApiException::notFound);
		for (UUID studentId : groups.findMemberIds(groupId, teacherId)) {
			assignments.assign(teacherId, courseId, studentId);
		}
		// After the members' rows, so the foreign key's share lock on the course is never upgraded.
		groupCourses.insertIfAbsent(groupId, courseId, teacherId, clock.instant().truncatedTo(ChronoUnit.MILLIS));
	}

	/** Removes the record only: the members keep what they have. */
	@Transactional
	public void remove(UUID teacherId, UUID groupId, UUID courseId) {
		lockTeacher(teacherId);
		if (groupCourses.delete(groupId, courseId, teacherId) == 0) {
			throw ApiException.notFound();
		}
	}

	@Transactional(readOnly = true)
	public List<GroupCourse> list(UUID teacherId, UUID groupId) {
		requireGroup(teacherId, groupId);
		return groupCourses.findByGroup(groupId, teacherId);
	}

	@Transactional
	public void openLesson(UUID teacherId, UUID groupId, UUID courseId, UUID lessonId) {
		lockTeacher(teacherId);
		requireLessonOfGroup(teacherId, groupId, courseId, lessonId);
		for (UUID studentId : assignedMembers(teacherId, groupId, courseId)) {
			lessonAccess.open(teacherId, courseId, studentId, lessonId);
		}
		groupCourses.openLessonIfAbsent(groupId, courseId, lessonId);
	}

	@Transactional
	public void closeLesson(UUID teacherId, UUID groupId, UUID courseId, UUID lessonId) {
		lockTeacher(teacherId);
		requireLessonOfGroup(teacherId, groupId, courseId, lessonId);
		for (UUID studentId : assignedMembers(teacherId, groupId, courseId)) {
			lessonAccess.close(teacherId, courseId, studentId, lessonId);
		}
		groupCourses.closeLesson(groupId, courseId, lessonId);
	}

	@Transactional(readOnly = true)
	public List<GroupLesson> listLessons(UUID teacherId, UUID groupId, UUID courseId) {
		requireGroup(teacherId, groupId);
		requireGroupCourse(teacherId, groupId, courseId);
		return groupCourses.findLessons(groupId, courseId, teacherId);
	}

	/**
	 * The members assigned to the course; the others are skipped. Asked before the call, because a 404 from the
	 * single-student service would mark this transaction rollback-only.
	 */
	private List<UUID> assignedMembers(UUID teacherId, UUID groupId, UUID courseId) {
		return groups.findMemberIds(groupId, teacherId).stream()
				.filter(studentId -> access.assignedToCourse(courseId, studentId))
				.toList();
	}

	private void requireLessonOfGroup(UUID teacherId, UUID groupId, UUID courseId, UUID lessonId) {
		requireGroup(teacherId, groupId);
		requireGroupCourse(teacherId, groupId, courseId);
		if (!access.lessonInCourse(courseId, lessonId)) {
			throw ApiException.notFound();
		}
	}

	private void requireGroupCourse(UUID teacherId, UUID groupId, UUID courseId) {
		if (!groupCourses.exists(groupId, courseId, teacherId)) {
			throw ApiException.notFound();
		}
	}

	private void requireGroup(UUID teacherId, UUID groupId) {
		groups.findByIdAndTeacher(groupId, teacherId).orElseThrow(ApiException::notFound);
	}

	/** Gives 401 if the teacher was deactivated after the session filter. */
	private void lockTeacher(UUID teacherId) {
		users.findActiveByIdForUpdate(teacherId)
				.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED"));
	}
}
