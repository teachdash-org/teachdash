package com.teachdash.enrolment.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.accounts.support.SmtpModeTest;
import com.teachdash.enrolment.support.PendingRegistrations;
import com.teachdash.mail.domain.MailMessage;
import com.teachdash.mail.support.MailLogCapture;
import com.teachdash.support.TestClient;

/** accounts R21-S12: the join, the mail and the verification in smtp mode. */
class EmailVerificationSecretsTest extends SmtpModeTest {

	private static final Pattern VERIFY_LINK = Pattern.compile("\\S*/verify-email#token=(\\S+)");

	@Test
	@DisplayName("[accounts/R21-S12] No secret is logged or stored as sent")
	void noSecretIsLoggedOrStoredAsSent() {
		// given smtp mode and teacher A with a join link
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		String joinToken = createJoinLink(teacherA);
		PendingRegistrations pending = new PendingRegistrations(jdbc, clock);
		String email = address("nina.r21s12");
		String password = "secret-password-21";
		TestClient visitor = newClient();

		// when a visitor joins, the worker runs due jobs, and the mailed token is used
		List<String> lines = new ArrayList<>();
		int joinStatus;
		String link = "missing-link";
		String token = "missing-token";
		List<Map<String, Object>> storedBeforeUse;
		List<PendingRegistrations.Row> rowsBeforeUse;
		int verifyStatus;
		try (MailLogCapture logs = new MailLogCapture()) {
			joinStatus = visitor.post("/api/join-links/join", Map.of(
					"token", joinToken,
					"name", "Nina",
					"email", email,
					"timeZone", "UTC",
					"nativeLanguage", "en",
					"password", password)).statusCode();
			worker.runDue();
			for (MailMessage mail : sender.sentTo(email)) {
				Matcher matcher = VERIFY_LINK.matcher(mail.body());
				if (matcher.find()) {
					link = matcher.group();
					token = matcher.group(1);
				}
			}
			storedBeforeUse = jdbc.sql("select * from pending_registrations").query().listOfRows();
			rowsBeforeUse = pending.forEmail(email);
			verifyStatus = visitor.post(PendingRegistrations.VERIFY, Map.of("token", token)).statusCode();
			worker.runDue();
			lines.addAll(logs.allMessages());
		}

		// then no log line written by the requests or the mail jobs contains a token, a verification link, a password,
		// a password hash or an email address
		// (first: the join, the mail and the use happened, so there are secrets that a line could contain)
		assertEquals(202, joinStatus);
		assertTrue(link.startsWith(APP_BASE_URL + "/verify-email#token="), link);
		assertEquals(1, rowsBeforeUse.size());
		assertEquals(201, verifyStatus);
		String userHash = jdbc.sql("select password_hash from users where lower(email) = lower(:email)")
				.param("email", email)
				.query(String.class)
				.single();
		List<String> secrets = List.of(token, joinToken, link, "verify-email#token=", password,
				rowsBeforeUse.get(0).passwordHash(), userHash, email.substring(0, email.indexOf('@')));
		for (String line : lines) {
			String lower = line.toLowerCase(Locale.ROOT);
			for (String secret : secrets) {
				assertFalse(lower.contains(secret.toLowerCase(Locale.ROOT)), line);
			}
		}
		// and before the use, no value of the pending registration in the database equals the token or the password
		assertEquals(1, storedBeforeUse.size());
		for (Object value : storedBeforeUse.get(0).values()) {
			assertNotEquals(token, String.valueOf(value));
			assertNotEquals(password, String.valueOf(value));
		}
	}
}
