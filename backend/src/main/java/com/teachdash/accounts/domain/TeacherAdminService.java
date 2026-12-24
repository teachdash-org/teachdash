package com.teachdash.accounts.domain;

import java.util.Optional;
import java.util.UUID;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.teachdash.accounts.persistence.TeacherListRepository;
import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.common.ApiException;
import com.teachdash.common.search.LikePattern;
import com.teachdash.common.search.PagedResponse;
import com.teachdash.plans.domain.PlanService;

/** Admin operations on teacher accounts (R5, R6, R8). */
@Service
public class TeacherAdminService {

	private final UserRepository users;
	private final TeacherListRepository teacherList;
	private final AccountService accounts;
	private final PasswordLinkService links;
	private final AccountEmailService emailCorrection;
	private final ApplicationEventPublisher events;
	private final PlanService plans;

	TeacherAdminService(
			UserRepository users,
			TeacherListRepository teacherList,
			AccountService accounts,
			PasswordLinkService links,
			AccountEmailService emailCorrection,
			ApplicationEventPublisher events,
			PlanService plans) {
		this.users = users;
		this.teacherList = teacherList;
		this.accounts = accounts;
		this.links = links;
		this.emailCorrection = emailCorrection;
		this.events = events;
		this.plans = plans;
	}

	public PagedResponse<User> listTeachers(String q, int page, int size) {
		String pattern = LikePattern.forSearch(q);
		return new PagedResponse<>(
				teacherList.findTeachersPage(pattern, size, (long) page * size),
				teacherList.countTeachers(pattern));
	}

	/** True for a teacher, active or not. */
	public boolean isTeacher(UUID id) {
		return users.existsByIdAndRole(id, Role.TEACHER);
	}

	/** Creates a teacher without a password on the initial tier; returns the id and the set-password link. */
	@Transactional
	public CreatedAccount createTeacher(String name, String email, String timeZone, String nativeLanguage,
			UUID adminId) {
		if (users.findByEmailIgnoreCase(email).isPresent()) {
			throw emailTaken();
		}
		CreatedAccount created = accounts.createPasswordlessUser(Role.TEACHER, name, email, timeZone, nativeLanguage,
				adminId);
		plans.assignInitial(created.id());
		return created;
	}

	/** Creates a teacher without a password and mails the set-password link; returns the id. */
	@Transactional
	public MailedAccount createTeacherMailed(String name, String email, String timeZone, String nativeLanguage,
			UUID adminId) {
		CreatedAccount created = createTeacher(name, email, timeZone, nativeLanguage, adminId);
		links.queueLinkMail(email, nativeLanguage, TokenPurpose.SET_PASSWORD, created.setPasswordLink(),
				adminId);
		return new MailedAccount(created.id(), email);
	}

	/**
	 * Deactivates the teacher and revokes their sessions (session version), then invalidates
	 * their unused links. The user row is always locked before its links.
	 */
	@Transactional
	public void deactivateTeacher(UUID id) {
		if (!users.existsByIdAndRole(id, Role.TEACHER)) {
			throw notFound();
		}
		users.deactivate(id);
		links.invalidateLinks(id);
		events.publishEvent(new TeacherDeactivated(id));
	}

	/** Returns a new set-password link when an inactive teacher never set a password. */
	@Transactional
	public Optional<String> reactivateTeacher(UUID id, UUID adminId) {
		User teacher = requireTeacher(id);
		if (teacher.isActive()) {
			return Optional.empty();
		}
		Optional<String> link = teacher.getPasswordHash() == null
				? Optional.of(links.issueSetPasswordLink(id, adminId))
				: Optional.empty();
		users.reactivate(id);
		return link;
	}

	/** Mails a new set-password link if an inactive teacher never set a password; returns the address. */
	@Transactional
	public Optional<String> reactivateTeacherMailed(UUID id, UUID adminId) {
		User teacher = requireTeacher(id);
		if (teacher.isActive()) {
			return Optional.empty();
		}
		boolean mailed = teacher.getPasswordHash() == null;
		if (mailed) {
			links.issueMailedLink(id, adminId, TokenPurpose.SET_PASSWORD);
		}
		users.reactivate(id);
		return mailed ? Optional.of(teacher.getEmail()) : Optional.empty();
	}

	/** Corrects the address of a teacher without a password; returns a new set-password link. */
	@Transactional
	public String correctTeacherEmail(UUID id, String email, UUID adminId) {
		requireTeacher(id);
		return emailCorrection.correct(id, email, adminId);
	}

	/** As above, but mails the link; returns the stored address. */
	@Transactional
	public String correctTeacherEmailMailed(UUID id, String email, UUID adminId) {
		requireTeacher(id);
		return emailCorrection.correctMailed(id, email, adminId);
	}

	private User requireTeacher(UUID id) {
		return users.findById(id)
				.filter(user -> user.getRole() == Role.TEACHER)
				.orElseThrow(TeacherAdminService::notFound);
	}

	/** Returns a reset link for the user; the admin's own account is rejected. */
	public String issueResetLink(UUID userId, UUID currentUserId) {
		if (userId.equals(currentUserId)) {
			throw ownAccount();
		}
		return links.issueResetLink(userId, currentUserId);
	}

	/** Mails a reset link to the user; returns the address. The admin's own account is rejected. */
	@Transactional
	public String issueResetLinkMailed(UUID userId, UUID currentUserId) {
		if (userId.equals(currentUserId)) {
			throw ownAccount();
		}
		links.issueMailedLink(userId, currentUserId, TokenPurpose.RESET_PASSWORD);
		return users.findById(userId).orElseThrow(TeacherAdminService::notFound).getEmail();
	}

	private static ApiException ownAccount() {
		return new ApiException(HttpStatus.CONFLICT, "OWN_ACCOUNT");
	}

	private static ApiException emailTaken() {
		return ApiException.field(HttpStatus.CONFLICT, "EMAIL_TAKEN", "email");
	}

	private static ApiException notFound() {
		return new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND");
	}
}
