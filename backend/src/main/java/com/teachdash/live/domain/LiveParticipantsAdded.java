package com.teachdash.live.domain;

import java.util.List;
import java.util.UUID;

/** Published inside the add transaction with the newly inserted students only. */
public record LiveParticipantsAdded(
		UUID sessionId,
		List<UUID> studentIds) {
}
