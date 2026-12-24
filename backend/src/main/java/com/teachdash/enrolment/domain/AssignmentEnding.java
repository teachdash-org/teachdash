package com.teachdash.enrolment.domain;

import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.springframework.stereotype.Service;

import com.teachdash.accounts.domain.PasswordLinkService;
import com.teachdash.enrolment.persistence.TeacherStudentRepository;
import com.teachdash.notifications.domain.Notifications;

/**
 * The only way to delete from {@code teacher_students}: ending an assignment also deletes the
 * notifications of the pair and voids the unused links the teacher issued for the student. Runs in the caller's transaction, and the
 * teacher row must already be locked there ({@code select ... for update}); this class does
 * not lock.
 */
@Service
public class AssignmentEnding {

	private final TeacherStudentRepository assignments;

	private final PasswordLinkService links;

	private final Notifications notifications;

	AssignmentEnding(TeacherStudentRepository assignments, PasswordLinkService links, Notifications notifications) {
		this.assignments = assignments;
		this.links = links;
		this.notifications = notifications;
	}

	/**
	 * Ends one assignment and voids the teacher's unused links for the student.
	 * The teacher row must be locked in the current transaction.
	 *
	 * @return whether the assignment existed; nothing is voided when it did not
	 */
	public boolean end(UUID teacherId, UUID studentId) {
		notifications.deleteOfAssignment(teacherId, studentId);
		if (!assignments.delete(teacherId, studentId)) {
			return false;
		}
		links.invalidateLinksIssuedBy(Set.of(studentId), teacherId);
		return true;
	}

	/**
	 * Ends every assignment of the teacher and voids the teacher's unused links for those
	 * students in one statement. The teacher row must be locked in the current transaction.
	 */
	public void endAll(UUID teacherId) {
		notifications.deleteOfTeacher(teacherId);
		List<UUID> studentIds = assignments.deleteAllOfTeacher(teacherId);
		links.invalidateLinksIssuedBy(studentIds, teacherId);
	}
}
