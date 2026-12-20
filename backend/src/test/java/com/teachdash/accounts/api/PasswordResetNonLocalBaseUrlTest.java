package com.teachdash.accounts.api;

import static org.hamcrest.Matchers.emptyOrNullString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

import com.teachdash.accounts.support.PasswordResetBase;

import io.restassured.response.Response;

/** R18-S19: in response mode on a base URL that is not loopback no reset link is returned or stored. */
@TestPropertySource(properties = { "teachdash.mail.delivery=response", "APP_BASE_URL=http://school.example" })
class PasswordResetNonLocalBaseUrlTest extends PasswordResetBase {

	@Test
	@DisplayName("[accounts/R18-S19] Response mode on a base URL that is not loopback returns nothing")
	void responseModeOnANonLoopbackBaseUrlReturnsNoLink() {
		// given response mode, APP_BASE_URL http://school.example, an active teacher, the admin, a deactivated teacher and an unknown address
		String active = address("anna.r18s19");
		String deactivated = address("bea.r18s19");
		String unknown = address("cora.r18s19");
		UUID activeId = createTeacher(active, "old-password-1");
		UUID deactivatedId = createUser("TEACHER", "Bea", deactivated, null, false);
		loggedInAdmin();
		UUID adminId = idOf("admin@example.com");
		var visitor = newClient();

		// when a visitor requests a password reset for each of the four addresses
		Response forActive = requestReset(visitor, active);
		Response forAdmin = requestReset(visitor, "admin@example.com");
		Response forDeactivated = requestReset(visitor, deactivated);
		Response forUnknown = requestReset(visitor, unknown);

		// then all four responses are 202 with an empty body
		forActive.then().statusCode(202).body(emptyOrNullString());
		forAdmin.then().statusCode(202).body(emptyOrNullString());
		forDeactivated.then().statusCode(202).body(emptyOrNullString());
		forUnknown.then().statusCode(202).body(emptyOrNullString());
		// and the same headers apart from Date
		assertEquals(headersWithoutDate(forActive), headersWithoutDate(forAdmin));
		assertEquals(headersWithoutDate(forActive), headersWithoutDate(forDeactivated));
		assertEquals(headersWithoutDate(forActive), headersWithoutDate(forUnknown));
		// and no link is stored for any of them
		assertEquals(0, tokenCount(activeId));
		assertEquals(0, tokenCount(adminId));
		assertEquals(0, tokenCount(deactivatedId));
		// and no mail.send job exists and no mail is sent
		assertTrue(mailJobs().isEmpty());
		assertEquals(0, sender.calls());
	}
}
