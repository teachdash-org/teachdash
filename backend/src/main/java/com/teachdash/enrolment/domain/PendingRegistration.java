package com.teachdash.enrolment.domain;

import java.util.UUID;

/** A stored join-link registration (accounts R21); it carries the password hash and personal data. */
public record PendingRegistration(
		String email,
		String name,
		String timeZone,
		String nativeLanguage,
		String passwordHash,
		UUID teacherId) {

	@Override
	public String toString() {
		return "PendingRegistration[]";
	}
}
