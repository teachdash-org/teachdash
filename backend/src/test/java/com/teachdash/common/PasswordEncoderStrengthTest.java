package com.teachdash.common;

import static org.hamcrest.MatcherAssert.assertThat;
import static org.hamcrest.Matchers.startsWith;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;

/** The other tests run with a cheap encoder (TestClockConfig), so this one checks the real bean. */
class PasswordEncoderStrengthTest {

	@Test
	@DisplayName("The application stores passwords as bcrypt with strength 10")
	void applicationEncoderIsBcryptWithStrengthTen() {
		// given
		PasswordEncoder encoder = new SecurityConfig().passwordEncoder();

		// when
		String stored = encoder.encode("a password");

		// then
		assertThat(stored, startsWith("{bcrypt}$2a$10$"));
	}
}
