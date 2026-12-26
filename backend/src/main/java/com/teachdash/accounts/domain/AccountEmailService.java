package com.teachdash.accounts.domain;

import java.util.UUID;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.common.ApiException;

/** Corrects the address of an account that has no password yet; shared by the admin and teacher paths. */
@Service
public class AccountEmailService {

	private final UserRepository users;
	private final PasswordLinkService links;

	AccountEmailService(UserRepository users, PasswordLinkService links) {
		this.users = users;
		this.links = links;
	}

	/**
	 * Locks the account and checks it exists, is active and has no password yet.
	 * Callers that spend a budget run this first, so a refusal spends nothing.
	 */
	@Transactional
	public void requireCorrectableState(UUID userId) {
		lockCorrectable(userId);
	}

	private User lockCorrectable(UUID userId) {
		User user = users.findByIdForUpdate(userId).orElseThrow(ApiException::notFound);
		if (!user.isActive()) {
			throw new ApiException(HttpStatus.CONFLICT, "TARGET_ACCOUNT_DEACTIVATED");
		}
		if (user.getPasswordHash() != null) {
			throw new ApiException(HttpStatus.CONFLICT, "EMAIL_LOCKED");
		}
		return user;
	}

	/** Throws 409 EMAIL_TAKEN when another account has the address. */
	@Transactional
	public void requireEmailFree(UUID userId, String newEmail) {
		boolean taken = users.findByEmailIgnoreCase(newEmail)
				.filter(other -> !other.getId().equals(userId))
				.isPresent();
		if (taken) {
			throw emailTaken();
		}
	}

	/** Stores the address, voids all unused links and returns a new set-password link; nothing is mailed. */
	@Transactional
	public String correct(UUID userId, String newEmail, UUID issuerId) {
		store(userId, newEmail);
		return links.issueSetPasswordLink(userId, issuerId);
	}

	/** Stores the address, voids all unused links and mails a new set-password link; returns the stored address. */
	@Transactional
	public String correctMailed(UUID userId, String newEmail, UUID issuerId) {
		store(userId, newEmail);
		return links.issueMailedLink(userId, issuerId, TokenPurpose.SET_PASSWORD).getEmail();
	}

	private void store(UUID userId, String newEmail) {
		User user = lockCorrectable(userId);
		requireEmailFree(userId, newEmail);
		String oldEmail = user.getEmail();
		try {
			users.updateEmail(userId, newEmail);
		}
		catch (DuplicateKeyException e) {
			throw emailTaken();
		}
		links.invalidateLinks(userId);
		links.cancelPendingMails(userId, oldEmail);
	}

	private static ApiException emailTaken() {
		return ApiException.field(HttpStatus.CONFLICT, "EMAIL_TAKEN", "email");
	}
}
