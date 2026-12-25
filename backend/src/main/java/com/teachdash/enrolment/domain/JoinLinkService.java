package com.teachdash.enrolment.domain;

import java.time.Clock;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import com.teachdash.accounts.domain.AccountService;
import com.teachdash.accounts.domain.MailDelivery;
import com.teachdash.accounts.domain.MailDeliveryProperties;
import com.teachdash.accounts.domain.PasswordLinkService;
import com.teachdash.accounts.domain.User;
import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.common.ApiException;
import com.teachdash.common.TokenGenerator;
import com.teachdash.common.TokenHash;
import com.teachdash.enrolment.persistence.PendingRegistrationRepository;
import com.teachdash.enrolment.persistence.TeacherJoinLinkRepository;
import com.teachdash.enrolment.persistence.TeacherStudentRepository;
import com.teachdash.mail.domain.MailLocale;
import com.teachdash.mail.domain.MailOrigin;
import com.teachdash.mail.domain.MailService;

@Service
public class JoinLinkService {

	private final UserRepository users;
	private final TeacherJoinLinkRepository joinLinks;
	private final TeacherStudentRepository assignments;
	private final AccountService accounts;
	private final PendingRegistrationRepository pendingRegistrations;
	private final PasswordLinkService links;
	private final MailService mail;
	private final MailDeliveryProperties delivery;
	private final String baseUrl;
	private final Clock clock;
	private final TransactionTemplate transaction;

	JoinLinkService(
			UserRepository users,
			TeacherJoinLinkRepository joinLinks,
			TeacherStudentRepository assignments,
			AccountService accounts,
			PendingRegistrationRepository pendingRegistrations,
			PasswordLinkService links,
			MailService mail,
			MailDeliveryProperties delivery,
			@Value("${APP_BASE_URL}") String baseUrl,
			Clock clock,
			PlatformTransactionManager transactionManager) {
		this.users = users;
		this.joinLinks = joinLinks;
		this.assignments = assignments;
		this.accounts = accounts;
		this.pendingRegistrations = pendingRegistrations;
		this.links = links;
		this.mail = mail;
		this.delivery = delivery;
		this.baseUrl = baseUrl.endsWith("/")
				? baseUrl.substring(0, baseUrl.length() - 1)
				: baseUrl;
		this.clock = clock;
		this.transaction = new TransactionTemplate(transactionManager);
	}

	@Transactional(readOnly = true)
	public String previewTeacherName(String token) {
		UUID teacherId = joinLinks.findTeacherId(token, clock.instant()).orElseThrow(JoinLinkService::invalidLink);
		return users.findById(teacherId)
				.filter(User::isActive)
				.orElseThrow(JoinLinkService::invalidLink)
				.getName();
	}

	/**
	 * Stores a pending registration instead of an account (accounts R21) and, in {@code smtp} mode, mails the link
	 * that creates it; a throttled address (429) rolls the registration back. Returns the link in {@code response}
	 * mode only, else empty. Bcrypt runs before the transaction starts, so no database connection is held while
	 * hashing.
	 */
	public Optional<String> joinAsVisitor(
			String token,
			String name,
			String email,
			String timeZone,
			String nativeLanguage,
			String password) {
		String passwordHash = accounts.hashPassword(password);
		boolean mailed = delivery.delivery() == MailDelivery.SMTP;
		return transaction.execute(status -> {
			UUID teacherId = lockTeacher(token);
			if (users.findByEmailIgnoreCase(email).isPresent()) {
				throw ApiException.field(HttpStatus.CONFLICT, "EMAIL_TAKEN", "email");
			}
			if (mailed) {
				links.requireDeliverable(email);
			}
			String verificationToken = TokenGenerator.generate();
			pendingRegistrations.upsert(
					TokenHash.sha256Hex(verificationToken),
					email,
					name,
					timeZone,
					nativeLanguage,
					passwordHash,
					teacherId,
					clock.instant().plus(PendingRegistrationRepository.VALIDITY));
			String link = baseUrl + "/verify-email#token=" + verificationToken;
			if (!mailed) {
				return Optional.of(link);
			}
			mail.enqueue(email, "verify-email", MailLocale.of(nativeLanguage), Map.of("link", link),
					MailOrigin.ADMIN);
			return Optional.empty();
		});
	}

	@Transactional
	public UUID joinAsStudent(String token, UUID studentId) {
		UUID teacherId = lockTeacher(token);
		users.findByIdForUpdate(studentId)
				.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED"));
		if (assignments.exists(teacherId, studentId)) {
			throw new ApiException(HttpStatus.CONFLICT, "ALREADY_ENROLLED");
		}
		if (assignments.hasTeacher(studentId)) {
			throw new ApiException(HttpStatus.CONFLICT, "STUDENT_EXISTS");
		}
		if (!assignments.insert(teacherId, studentId, clock.instant())) {
			String code = assignments.exists(teacherId, studentId)
					? "ALREADY_ENROLLED"
					: "STUDENT_EXISTS";
			throw new ApiException(HttpStatus.CONFLICT, code);
		}
		return teacherId;
	}

	/**
	 * Finds the link's teacher and locks the teacher row. A parallel deactivation or link
	 * regeneration updates or waits on this row, so after the lock the link is read again: if it
	 * changed or is gone, the join is refused instead of using a link that was just replaced.
	 */
	private UUID lockTeacher(String token) {
		UUID teacherId = joinLinks.findTeacherId(token, clock.instant()).orElseThrow(JoinLinkService::invalidLink);
		users.findActiveByIdForUpdate(teacherId).orElseThrow(JoinLinkService::invalidLink);
		if (!joinLinks.findTeacherId(token, clock.instant()).filter(teacherId::equals).isPresent()) {
			throw invalidLink();
		}
		return teacherId;
	}

	private static ApiException invalidLink() {
		return new ApiException(HttpStatus.GONE, "LINK_INVALID");
	}
}
