package com.teachdash.enrolment.domain;

import java.time.Clock;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.teachdash.accounts.domain.AccountService;
import com.teachdash.accounts.domain.CreatedAccount;
import com.teachdash.accounts.domain.MailedAccount;
import com.teachdash.accounts.domain.PasswordLinkService;
import com.teachdash.accounts.domain.Role;
import com.teachdash.accounts.domain.TokenPurpose;
import com.teachdash.accounts.domain.User;
import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.common.ApiException;
import com.teachdash.enrolment.persistence.TeacherStudentRepository;

@Service
public class StudentRegistrationService {

	private static final Set<String> REFUSALS = Set.of("EMAIL_TAKEN", "STUDENT_EXISTS", "ALREADY_ENROLLED");

	private final UserRepository users;
	private final TeacherStudentRepository assignments;
	private final AccountService accounts;
	private final PasswordLinkService links;
	private final Clock clock;
	private final TeacherMailLimiter mailLimiter;
	private final TeacherLookupLimiter lookupLimiter;

	StudentRegistrationService(
			UserRepository users,
			TeacherStudentRepository assignments,
			AccountService accounts,
			PasswordLinkService links,
			Clock clock,
			TeacherMailLimiter mailLimiter,
			TeacherLookupLimiter lookupLimiter) {
		this.users = users;
		this.assignments = assignments;
		this.accounts = accounts;
		this.links = links;
		this.clock = clock;
		this.mailLimiter = mailLimiter;
		this.lookupLimiter = lookupLimiter;
	}

	@Transactional
	public CreatedAccount register(
			UUID teacherId,
			String name,
			String email,
			String timeZone,
			String nativeLanguage) {
		Registration registration = registerStudent(teacherId, name, email, timeZone, nativeLanguage, false);
		return new CreatedAccount(registration.id(), registration.link());
	}

	/** Registers or assigns the student and queues the set-password mail in the same transaction. */
	@Transactional
	public MailedAccount registerMailed(
			UUID teacherId,
			String name,
			String email,
			String timeZone,
			String nativeLanguage) {
		Registration registration = registerStudent(teacherId, name, email, timeZone, nativeLanguage, true);
		return new MailedAccount(registration.id(), registration.email());
	}

	private Registration registerStudent(
			UUID teacherId,
			String name,
			String email,
			String timeZone,
			String nativeLanguage,
			boolean mailed) {
		// A parallel deactivation updates this row, so it either finishes first (401 here)
		// or waits until this registration commits and then releases the new student too.
		users.findActiveByIdForUpdate(teacherId)
				.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED"));
		lookupLimiter.check(teacherId);
		try {
			return registerChecked(teacherId, name, email, timeZone, nativeLanguage, mailed);
		}
		catch (ApiException e) {
			if (REFUSALS.contains(e.code())) {
				lookupLimiter.count(teacherId);
			}
			throw e;
		}
	}

	private Registration registerChecked(
			UUID teacherId,
			String name,
			String email,
			String timeZone,
			String nativeLanguage,
			boolean mailed) {
		Optional<User> existing = users.findByEmailIgnoreCase(email);
		if (existing.isEmpty()) {
			CreatedAccount created = accounts.createPasswordlessUser(
					Role.STUDENT, name, email, timeZone, nativeLanguage, teacherId);
			assignments.insert(teacherId, created.id(), clock.instant());
			if (mailed) {
				mailLimiter.take(teacherId);
				links.queueLinkMail(email, nativeLanguage, TokenPurpose.SET_PASSWORD, created.setPasswordLink(),
						teacherId);
				return new Registration(created.id(), email, null);
			}
			return new Registration(created.id(), email, created.setPasswordLink());
		}
		if (existing.get().getRole() != Role.STUDENT) {
			throw ApiException.field(HttpStatus.CONFLICT, "EMAIL_TAKEN", "email");
		}
		// Re-read under the lock so the password hash is current.
		User student = users.findByIdForUpdate(existing.get().getId()).orElseThrow();
		return assignExisting(teacherId, student, mailed);
	}

	private Registration assignExisting(UUID teacherId, User student, boolean mailed) {
		UUID studentId = student.getId();
		if (assignments.exists(teacherId, studentId)) {
			throw new ApiException(HttpStatus.CONFLICT, "ALREADY_ENROLLED");
		}
		if (assignments.hasTeacher(studentId)) {
			throw new ApiException(HttpStatus.CONFLICT, "STUDENT_EXISTS");
		}
		if (student.getPasswordHash() != null) {
			throw new ApiException(HttpStatus.CONFLICT, "STUDENT_EXISTS");
		}
		if (!assignments.insert(teacherId, studentId, clock.instant())) {
			String code = assignments.exists(teacherId, studentId)
					? "ALREADY_ENROLLED"
					: "STUDENT_EXISTS";
			throw new ApiException(HttpStatus.CONFLICT, code);
		}
		if (mailed) {
			mailLimiter.take(teacherId);
			links.issueMailedLink(studentId, teacherId, TokenPurpose.SET_PASSWORD);
			return new Registration(studentId, student.getEmail(), null);
		}
		return new Registration(studentId, student.getEmail(), links.issueSetPasswordLink(studentId, teacherId));
	}

	private record Registration(
			UUID id,
			String email,
			String link) {
	}
}
