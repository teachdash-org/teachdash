package com.teachdash.groups.domain;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

import org.postgresql.util.PSQLException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.common.ApiException;
import com.teachdash.courseassignment.domain.CourseAssignmentService;
import com.teachdash.enrolment.persistence.TeacherStudentRepository;
import com.teachdash.groups.persistence.GroupCourseRepository;
import com.teachdash.groups.persistence.GroupRepository;
import com.teachdash.lessonaccess.domain.LessonAccessService;

/**
 * Every write first locks the teacher's user row, as course assignment, student removal and teacher deactivation
 * do, so the limits are exact and those writes never interleave.
 */
@Service
public class GroupService {

	private static final String NAME_INDEX = "student_groups_teacher_name_uq";

	private final UserRepository users;

	private final TeacherStudentRepository students;

	private final GroupRepository groups;

	private final Clock clock;

	private final int maxPerTeacher;

	private final int maxMembers;

	private final GroupCourseRepository groupCourses;

	private final CourseAssignmentService assignments;

	private final LessonAccessService lessonAccess;

	GroupService(
			UserRepository users,
			TeacherStudentRepository students,
			GroupRepository groups,
			GroupCourseRepository groupCourses,
			CourseAssignmentService assignments,
			LessonAccessService lessonAccess,
			Clock clock,
			@Value("${teachdash.groups.max-per-teacher}") int maxPerTeacher,
			@Value("${teachdash.groups.max-members}") int maxMembers) {
		requirePositive("teachdash.groups.max-per-teacher", maxPerTeacher);
		requirePositive("teachdash.groups.max-members", maxMembers);
		this.users = users;
		this.students = students;
		this.groups = groups;
		this.groupCourses = groupCourses;
		this.assignments = assignments;
		this.lessonAccess = lessonAccess;
		this.clock = clock;
		this.maxPerTeacher = maxPerTeacher;
		this.maxMembers = maxMembers;
	}

	@Transactional
	public Group create(UUID teacherId, String name) {
		lockTeacher(teacherId);
		if (groups.countByTeacher(teacherId) >= maxPerTeacher) {
			throw new ApiException(HttpStatus.CONFLICT, "GROUP_LIMIT_REACHED");
		}
		Instant now = clock.instant().truncatedTo(ChronoUnit.MILLIS);
		Group group = new Group(UUID.randomUUID(), name, now, 0);
		try {
			groups.insert(teacherId, group);
		}
		catch (DuplicateKeyException e) {
			throw translateDuplicate(e);
		}
		return group;
	}

	@Transactional(readOnly = true)
	public List<Group> list(UUID teacherId) {
		return groups.findByTeacher(teacherId);
	}

	@Transactional(readOnly = true)
	public GroupDetail get(UUID teacherId, UUID id) {
		Group group = groups.findByIdAndTeacher(id, teacherId).orElseThrow(ApiException::notFound);
		return new GroupDetail(group, groups.findMembers(id, teacherId));
	}

	@Transactional
	public Group rename(UUID teacherId, UUID id, String name) {
		lockTeacher(teacherId);
		int updated;
		try {
			updated = groups.updateName(id, teacherId, name);
		}
		catch (DuplicateKeyException e) {
			throw translateDuplicate(e);
		}
		if (updated == 0) {
			throw ApiException.notFound();
		}
		return groups.findByIdAndTeacher(id, teacherId).orElseThrow(ApiException::notFound);
	}

	@Transactional
	public void delete(UUID teacherId, UUID id) {
		lockTeacher(teacherId);
		if (groups.delete(id, teacherId) == 0) {
			throw ApiException.notFound();
		}
	}

	/** A new member gets the group's courses and open lessons; a member already gets nothing again. */
	@Transactional
	public void addMember(UUID teacherId, UUID groupId, UUID studentId) {
		lockTeacher(teacherId);
		Group group = groups.findByIdAndTeacher(groupId, teacherId).orElseThrow(ApiException::notFound);
		if (!students.exists(teacherId, studentId)) {
			throw ApiException.notFound();
		}
		if (groups.isMember(groupId, teacherId, studentId)) {
			return;
		}
		if (group.memberCount() >= maxMembers) {
			throw new ApiException(HttpStatus.CONFLICT, "GROUP_FULL");
		}
		for (UUID courseId : groupCourses.findCourseIds(groupId, teacherId)) {
			assignments.assign(teacherId, courseId, studentId);
			for (UUID lessonId : groupCourses.findOpenLessonIds(groupId, courseId, teacherId)) {
				lessonAccess.open(teacherId, courseId, studentId, lessonId);
			}
		}
		// After the student's rows, as in the group writes.
		groups.insertMember(groupId, teacherId, studentId, clock.instant().truncatedTo(ChronoUnit.MILLIS));
	}

	@Transactional
	public void removeMember(UUID teacherId, UUID groupId, UUID studentId) {
		lockTeacher(teacherId);
		if (groups.deleteMember(groupId, teacherId, studentId) == 0) {
			throw ApiException.notFound();
		}
	}

	/** Gives 401 if the teacher was deactivated after the session filter. */
	private void lockTeacher(UUID teacherId) {
		users.findActiveByIdForUpdate(teacherId)
				.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED"));
	}

	private static void requirePositive(String property, int value) {
		if (value < 1) {
			throw new IllegalArgumentException(property + " must be at least 1, got " + value);
		}
	}

	private static RuntimeException translateDuplicate(DuplicateKeyException e) {
		for (Throwable cause = e; cause != null; cause = cause.getCause()) {
			if (cause instanceof PSQLException psql
					&& psql.getServerErrorMessage() != null
					&& NAME_INDEX.equals(psql.getServerErrorMessage().getConstraint())) {
				return ApiException.field(HttpStatus.CONFLICT, "TITLE_TAKEN", "name");
			}
		}
		return e;
	}
}
