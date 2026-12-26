package com.teachdash.enrolment.domain;

import java.util.UUID;
import java.util.function.Supplier;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.teachdash.accounts.domain.AccountEmailService;
import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.common.ApiException;
import com.teachdash.enrolment.persistence.TeacherStudentRepository;

@Service
public class StudentEmailService {

	private final UserRepository users;
	private final TeacherStudentRepository assignments;
	private final AccountEmailService emails;
	private final TeacherMailLimiter mailLimiter;
	private final TeacherLookupLimiter lookupLimiter;

	StudentEmailService(
			UserRepository users,
			TeacherStudentRepository assignments,
			AccountEmailService emails,
			TeacherMailLimiter mailLimiter,
			TeacherLookupLimiter lookupLimiter) {
		this.users = users;
		this.assignments = assignments;
		this.emails = emails;
		this.mailLimiter = mailLimiter;
		this.lookupLimiter = lookupLimiter;
	}

	/** Stores the address and returns a new set-password link; nothing is mailed. */
	@Transactional
	public String correct(UUID studentId, String newEmail, UUID teacherId) {
		requireOwnStudent(studentId, teacherId);
		emails.requireCorrectableState(studentId);
		lookupLimiter.check(teacherId);
		return countingTaken(teacherId, () -> {
			emails.requireEmailFree(studentId, newEmail);
			return emails.correct(studentId, newEmail, teacherId);
		});
	}

	/** Stores the address and mails a new set-password link; returns the stored address. */
	@Transactional
	public String correctMailed(UUID studentId, String newEmail, UUID teacherId) {
		requireOwnStudent(studentId, teacherId);
		emails.requireCorrectableState(studentId);
		lookupLimiter.check(teacherId);
		mailLimiter.take(teacherId);
		return countingTaken(teacherId, () -> {
			emails.requireEmailFree(studentId, newEmail);
			return emails.correctMailed(studentId, newEmail, teacherId);
		});
	}

	/** Counts an EMAIL_TAKEN, from the lookup or from the unique index at the store, as a refused lookup. */
	private String countingTaken(UUID teacherId, Supplier<String> correction) {
		try {
			return correction.get();
		}
		catch (ApiException e) {
			if ("EMAIL_TAKEN".equals(e.code())) {
				lookupLimiter.count(teacherId);
			}
			throw e;
		}
	}

	private void requireOwnStudent(UUID studentId, UUID teacherId) {
		users.findActiveByIdForUpdate(teacherId)
				.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED"));
		if (!assignments.exists(teacherId, studentId)) {
			throw ApiException.notFound();
		}
	}
}
