package com.teachdash.live.domain;

import java.util.UUID;

/** The data of the participant-removed event. */
public record LiveParticipantRemoved(
		UUID studentId) {
}
