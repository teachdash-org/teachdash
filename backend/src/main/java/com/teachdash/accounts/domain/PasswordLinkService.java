package com.teachdash.accounts.domain;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Collection;
import java.util.HexFormat;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import com.teachdash.accounts.persistence.OneTimeTokenRepository;
import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.common.ApiException;
import com.teachdash.common.TokenGenerator;
import com.teachdash.mail.domain.MailLocale;
import com.teachdash.mail.domain.MailOrigin;
import com.teachdash.mail.domain.MailService;

/** One-time set/reset password links (design D5); reusable for other roles. */
@Service
public class PasswordLinkService {

	private static final Logger log = LoggerFactory.getLogger(PasswordLinkService.class);

	private static final Duration VALIDITY = Duration.ofDays(7);
	// Copy of the mail queue's address rule (MailService); a test keeps the two in step.
	private static final Pattern DELIVERABLE_ADDRESS = Pattern
			.compile("[^\\s,;:<>()\\[\\]\"\\\\@]+@[^\\s,;:<>()\\[\\]\"\\\\@]+");
	private static final int MAX_ADDRESS_LENGTH = 320;

	private final OneTimeTokenRepository tokens;
	private final UserRepository users;
	private final PasswordEncoder passwordEncoder;
	private final Clock clock;
	private final TransactionTemplate transaction;
	private final MailService mail;
	private final String baseUrl;

	PasswordLinkService(
			OneTimeTokenRepository tokens,
			UserRepository users,
			PasswordEncoder passwordEncoder,
			Clock clock,
			PlatformTransactionManager transactionManager,
			MailService mail,
			@Value("${APP_BASE_URL}") String baseUrl) {
		this.tokens = tokens;
		this.users = users;
		this.passwordEncoder = passwordEncoder;
		this.clock = clock;
		this.transaction = new TransactionTemplate(transactionManager);
		this.mail = mail;
		this.baseUrl = baseUrl.endsWith("/")
				? baseUrl.substring(0, baseUrl.length() - 1)
				: baseUrl;
	}

	/**
	 * Issues a set-password link. A teacher issuer voids only its own older unused links,
	 * an admin voids all of the account's.
	 */
	@Transactional
	public String issueSetPasswordLink(UUID userId, UUID issuerId) {
		// Locks the user row first: user before links, see lock order.
		users.findByIdForUpdate(userId);
		return store(userId, TokenPurpose.SET_PASSWORD, issuerId);
	}

	/**
	 * Issues a reset link for an active account. A teacher issuer voids only its own older
	 * unused links, an admin voids all. Nothing is stored or invalidated for a missing or
	 * deactivated account.
	 */
	@Transactional
	public String issueResetLink(UUID userId, UUID issuerId) {
		User user = users.findByIdForUpdate(userId)
				.orElseThrow(() -> ApiException.notFound());
		if (!user.isActive()) {
			throw new ApiException(HttpStatus.CONFLICT, "TARGET_ACCOUNT_DEACTIVATED");
		}
		return store(userId, TokenPurpose.RESET_PASSWORD, issuerId);
	}

	/**
	 * Issues a link of the purpose and queues it by mail in the caller's transaction; returns the
	 * user the mail went to, not the link. A throttled address (429) rolls back the caller's whole transaction.
	 */
	@Transactional
	public User issueMailedLink(UUID userId, UUID issuerId, TokenPurpose purpose) {
		return issueMailedLink(userId, issuerId, purpose, true);
	}

	/** As above; {@code throttled=false} skips the shared per-address mail throttle (self-service reset only). */
	@Transactional
	public User issueMailedLink(UUID userId, UUID issuerId, TokenPurpose purpose, boolean throttled) {
		String link = purpose == TokenPurpose.RESET_PASSWORD
				? issueResetLink(userId, issuerId)
				: issueSetPasswordLink(userId, issuerId);
		User user = users.findById(userId).orElseThrow(() -> ApiException.notFound());
		MailOrigin origin = throttled ? originOf(issuerId) : null;
		queueLinkMail(user.getEmail(), user.getNativeLanguage(), purpose, link, origin);
		return user;
	}

	/** Refuses with 422 an address the mail queue cannot take; the caller's transaction rolls back what it stored. */
	public void requireDeliverable(String email) {
		boolean deliverable = email != null
				&& email.length() <= MAX_ADDRESS_LENGTH
				&& DELIVERABLE_ADDRESS.matcher(email).matches();
		if (!deliverable) {
			throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "EMAIL_NOT_DELIVERABLE");
		}
	}

	/** Queues the mail that carries the link, in the template and language of the purpose. */
	@Transactional
	public void queueLinkMail(String email, String nativeLanguage, TokenPurpose purpose, String link,
			UUID issuerId) {
		queueLinkMail(email, nativeLanguage, purpose, link, originOf(issuerId));
	}

	private void queueLinkMail(
			String email, String nativeLanguage, TokenPurpose purpose, String link, MailOrigin origin) {
		requireDeliverable(email);
		String template = purpose == TokenPurpose.RESET_PASSWORD ? "reset-password" : "set-password";
		MailLocale locale = MailLocale.of(nativeLanguage);
		Map<String, String> params = Map.of("link", link);
		if (origin != null) {
			mail.enqueue(email, template, locale, params, origin);
		}
		else {
			mail.enqueue(email, template, locale, params, false);
		}
	}

	private MailOrigin originOf(UUID issuerId) {
		return users.findById(issuerId)
				.map(issuer -> issuer.getRole() == Role.ADMIN ? MailOrigin.ADMIN : MailOrigin.TEACHER)
				.orElseThrow(() -> new IllegalStateException("Issuer not found: " + issuerId));
	}

	private String store(UUID userId, TokenPurpose purpose, UUID issuerId) {
		String token = TokenGenerator.generate();
		Instant now = clock.instant();
		boolean adminIssuer = users.findById(issuerId)
				.map(issuer -> issuer.getRole() == Role.ADMIN)
				.orElseThrow(() -> new IllegalStateException("Issuer not found: " + issuerId));
		if (adminIssuer) {
			tokens.markUnusedAsUsed(userId, now);
		}
		else {
			tokens.markUnusedIssuedByAsUsed(userId, issuerId, now);
		}
		try {
			tokens.save(OneTimeToken.create(
					hash(token),
					userId,
					issuerId,
					purpose,
					now,
					now.plus(VALIDITY)));
		}
		catch (DuplicateKeyException e) {
			throw new ApiException(HttpStatus.CONFLICT, "LINK_CONFLICT");
		}
		return baseUrl + "/set-password#token=" + token;
	}

	/** Makes all unused links of the account unusable. */
	public void invalidateLinks(UUID userId) {
		tokens.markUnusedAsUsed(userId, clock.instant());
	}

	/** Deletes the pending mails to the address an account no longer has; logs the count, never the address. */
	public void cancelPendingMails(UUID userId, String oldEmail) {
		int cancelled = mail.cancelPending(oldEmail);
		if (cancelled > 0) {
			log.info("Cancelled {} pending mails of account {} to its old address", cancelled, userId);
		}
	}

	/** Makes the unused links that the issuer issued for any of the accounts unusable. */
	public void invalidateLinksIssuedBy(Collection<UUID> userIds, UUID issuerId) {
		if (userIds.isEmpty()) {
			return;
		}
		tokens.markUnusedIssuedByAsUsedForAll(userIds, issuerId, clock.instant());
	}

	/**
	 * Sets the password, consumes the link and revokes older sessions; returns the updated user.
	 * The link is checked and the password hashed before the transaction starts, so no database
	 * connection is held while hashing; the update itself re-checks the link atomically.
	 */
	public User use(String token, String password) {
		OneTimeToken stored = tokens.findById(hash(token))
				.orElseThrow(PasswordLinkService::invalid);
		Instant now = clock.instant();
		User user = users.findById(stored.getUserId())
				.orElseThrow(PasswordLinkService::invalid);
		if (!user.isActive()) {
			throw new ApiException(HttpStatus.UNAUTHORIZED, "ACCOUNT_DEACTIVATED");
		}
		boolean usedOrExpired = stored.getUsedAt() != null || !stored.getExpiresAt().isAfter(now);
		if (usedOrExpired) {
			throw invalid();
		}
		String passwordHash = passwordEncoder.encode(password);
		return transaction.execute(status -> {
			// Locks the user row first: user before links, see lock order.
			users.findByIdForUpdate(user.getId()).orElseThrow(PasswordLinkService::invalid);
			if (tokens.markUsed(stored.getId(), now) != 1) {
				throw invalid();
			}
			tokens.markUnusedAsUsed(user.getId(), now);
			users.updatePasswordHashAndRevokeSessions(user.getId(), passwordHash);
			users.markEmailVerified(user.getId(), now);
			return users.findById(user.getId()).orElseThrow(PasswordLinkService::invalid);
		});
	}

	/** Read-only check: 410 unless the link is unused, unexpired and its account active. */
	public void requireUsable(String token) {
		OneTimeToken stored = tokens.findById(hash(token))
				.orElseThrow(PasswordLinkService::invalid);
		boolean usedOrExpired = stored.getUsedAt() != null
				|| !stored.getExpiresAt().isAfter(clock.instant());
		if (usedOrExpired) {
			throw invalid();
		}
		boolean active = users.findById(stored.getUserId())
				.map(User::isActive)
				.orElse(false);
		if (!active) {
			throw invalid();
		}
	}

	private static ApiException invalid() {
		return new ApiException(HttpStatus.GONE, "LINK_INVALID");
	}

	private static String hash(String token) {
		try {
			byte[] digest = MessageDigest.getInstance("SHA-256")
					.digest(token.getBytes(StandardCharsets.UTF_8));
			return HexFormat.of().formatHex(digest);
		}
		catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException(e);
		}
	}
}
