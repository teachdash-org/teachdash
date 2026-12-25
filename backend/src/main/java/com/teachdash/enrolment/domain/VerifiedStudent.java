package com.teachdash.enrolment.domain;

import com.teachdash.accounts.domain.User;

/** The account that a verification link created, to sign in, and the name of its teacher. */
public record VerifiedStudent(
		User user,
		String teacherName) {
}
