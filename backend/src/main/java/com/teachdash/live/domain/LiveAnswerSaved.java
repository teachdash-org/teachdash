package com.teachdash.live.domain;

import java.util.UUID;

/** The payload of the events that the teacher streams get for one item of a student. */
public record LiveAnswerSaved(
		UUID studentId,
		UUID itemId) {
}
