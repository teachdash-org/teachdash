package com.teachdash.accounts.domain;

import java.util.Optional;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.common.ApiException;

/** Self-service password reset (accounts R18). Never logs the address, link or token. */
@Service
public class PasswordResetService {

	private static final Logger log = LoggerFactory.getLogger(PasswordResetService.class);

	private final UserRepository users;
	private final PasswordLinkService links;
	private final TransactionTemplate transaction;

	PasswordResetService(
			UserRepository users,
			PasswordLinkService links,
			PlatformTransactionManager transactionManager) {
		this.users = users;
		this.links = links;
		this.transaction = new TransactionTemplate(transactionManager);
	}

	/**
	 * Mails a reset link to the active account with the address, if there is one. An undeliverable address is swallowed outside the
	 * transaction, so the rollback leaves no link and no mail job. The shared mail throttle is not used (mail R3).
	 */
	public void requestMailed(String email) {
		Optional<User> account = findActive(email);
		if (account.isEmpty()) {
			return;
		}
		UUID id = account.get().getId();
		try {
			transaction
					.executeWithoutResult(status -> links.issueMailedLink(id, id, TokenPurpose.RESET_PASSWORD, false));
		}
		catch (ApiException e) {
			if (!"EMAIL_NOT_DELIVERABLE".equals(e.code())) {
				throw e;
			}
			log.info("Password reset mail not queued: {}", e.code());
		}
	}

	private Optional<User> findActive(String email) {
		return users.findByEmailIgnoreCase(PasswordResetEmailLimiter.normalize(email))
				.filter(User::isActive);
	}
}
