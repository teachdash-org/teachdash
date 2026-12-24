package com.teachdash.groups.domain;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.time.Clock;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** The configured group limits are checked when the service is built. */
class GroupServiceTest {

	private static GroupService service(int maxPerTeacher, int maxMembers) {
		return new GroupService(null, null, null, null, null, null, Clock.systemUTC(), maxPerTeacher, maxMembers);
	}

	private static void assertRefused(int maxPerTeacher, int maxMembers, String property, int value) {
		var refused = assertThrows(IllegalArgumentException.class, () -> service(maxPerTeacher, maxMembers));
		assertEquals(property + " must be at least 1, got " + value, refused.getMessage());
	}

	@Test
	@DisplayName("D2: a group limit below 1 is refused at start")
	void aGroupLimitBelowOneIsRefused() {
		// given the two limit properties
		String groups = "teachdash.groups.max-per-teacher";
		String members = "teachdash.groups.max-members";

		// when the service is built with 0 or -1 for one of them
		// then it is refused, naming that property
		assertRefused(0, 30, groups, 0);
		assertRefused(-1, 30, groups, -1);
		assertRefused(50, 0, members, 0);
		assertRefused(50, -1, members, -1);
	}

	@Test
	@DisplayName("D2: a group limit of 1 is accepted")
	void aGroupLimitOfOneIsAccepted() {
		// given the smallest allowed value for both limits
		int limit = 1;

		// when the service is built with it
		// then it is accepted
		assertDoesNotThrow(() -> service(limit, limit));
	}
}
