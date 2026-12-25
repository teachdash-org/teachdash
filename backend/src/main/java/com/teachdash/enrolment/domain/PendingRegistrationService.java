package com.teachdash.enrolment.domain;

import java.time.Clock;
import java.time.Instant;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.teachdash.accounts.domain.AccountService;
import com.teachdash.accounts.domain.Role;
import com.teachdash.accounts.domain.User;
import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.common.ApiException;
import com.teachdash.common.TokenHash;
import com.teachdash.enrolment.persistence.PendingRegistrationRepository;
import com.teachdash.enrolment.persistence.TeacherStudentRepository;

/** What happens to a pending registration after the join: its use by the mailed link, or its expiry. */
@Service
public class PendingRegistrationService {

	private final PendingRegistrationRepository pendingRegistrations;
	private final UserRepository users;
	private final TeacherStudentRepository assignments;
	private final AccountService accounts;
	private final Clock clock;

	PendingRegistrationService(
			PendingRegistrationRepository pendingRegistrations,
			UserRepository users,
			TeacherStudentRepository assignments,
			AccountService accounts,
			Clock clock) {
		this.pendingRegistrations = pendingRegistrations;
		this.users = users;
		this.assignments = assignments;
		this.accounts = accounts;
		this.clock = clock;
	}

	/**
	 * Creates the verified student of the token's registration and assigns the stored teacher. A dead token or an
	 * inactive teacher (410) is answered before a taken email (409); a refusal rolls back, so the registration stays.
	 * Locks the teacher, then the pending row, then writes {@code users}, the same order as the join.
	 */
	@Transactional
	public VerifiedStudent verify(String token) {
		String tokenHash = TokenHash.sha256Hex(token);
		Instant now = clock.instant();
		UUID teacherId = pendingRegistrations.findTeacherId(tokenHash)
				.orElseThrow(PendingRegistrationService::invalidLink);
		User teacher = users.findActiveByIdForUpdate(teacherId)
				.orElseThrow(PendingRegistrationService::invalidLink);
		PendingRegistration pending = pendingRegistrations.deleteUnexpired(tokenHash, now)
				.orElseThrow(PendingRegistrationService::invalidLink);
		User student = accounts.createUserWithPassword(
				Role.STUDENT,
				pending.name(),
				pending.email(),
				pending.timeZone(),
				pending.nativeLanguage(),
				pending.passwordHash());
		users.markEmailVerified(student.getId(), now);
		assignments.insert(pending.teacherId(), student.getId(), now);
		return new VerifiedStudent(student, teacher.getName());
	}

	public void purgeExpired() {
		pendingRegistrations.deleteExpired(clock.instant());
	}

	private static ApiException invalidLink() {
		return new ApiException(HttpStatus.GONE, "LINK_INVALID");
	}
}
