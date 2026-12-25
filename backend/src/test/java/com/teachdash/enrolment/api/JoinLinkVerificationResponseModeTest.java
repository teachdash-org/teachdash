package com.teachdash.enrolment.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.enrolment.support.PendingRegistrations;
import com.teachdash.mail.support.MailLogCapture;
import com.teachdash.mail.support.MailTest;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** student-enrolment R9-S16: the visitor's join in response mode. */
class JoinLinkVerificationResponseModeTest extends MailTest {

	@Test
	@DisplayName("[student-enrolment/R9-S16] In response mode the answer carries the link and nothing is mailed")
	void theAnswerCarriesTheLinkAndNothingIsMailed() {
		// given response mode and teacher A with a join link
		UUID teacherA = createTeacher("a@example.com", "teacher-pass-1");
		String joinToken = createJoinLink(teacherA);
		String email = address("nina.r9s16");
		String password = "secret-password-16";
		TestClient visitor = newClient();

		// when a client with no session joins 6 times with the same new email, and the worker runs due jobs
		List<Response> responses = new ArrayList<>();
		List<String> lines;
		try (MailLogCapture logs = new MailLogCapture()) {
			for (int i = 0; i < 6; i++) {
				responses.add(visitor.post("/api/join-links/join", Map.of(
						"token", joinToken,
						"name", "Nina",
						"email", email,
						"timeZone", "UTC",
						"nativeLanguage", "en",
						"password", password)));
			}
			worker.runDue();
			lines = logs.allMessages();
		}

		// then every response is 202 with exactly mailedTo and verifyLink
		for (Response response : responses) {
			assertEquals(202, response.statusCode(), response.asString());
			assertEquals(Set.of("mailedTo", "verifyLink"), response.jsonPath().getMap("$").keySet());
		}
		// and each verifyLink starts with APP_BASE_URL followed by /verify-email#token=
		for (Response response : responses) {
			String link = response.path("verifyLink");
			assertTrue(link.startsWith(APP_BASE_URL + "/verify-email#token="), link);
		}
		// and no mail.send job exists and no mail is sent
		assertEquals(List.of(), mailJobs());
		assertEquals(0, sender.calls());
		// and no log line written by the requests contains a returned token or link, the password or the email address
		List<String> secrets = new ArrayList<>(List.of(password, email.substring(0, email.indexOf('@'))));
		for (Response response : responses) {
			secrets.add(response.path("verifyLink"));
			secrets.add(PendingRegistrations.verifyToken(response));
		}
		for (String line : lines) {
			String lower = line.toLowerCase(Locale.ROOT);
			for (String secret : secrets) {
				assertFalse(lower.contains(secret.toLowerCase(Locale.ROOT)), line);
			}
		}
	}
}
