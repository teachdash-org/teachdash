package com.teachdash.live.domain;

import java.util.List;

/** Ids stay text here, as in {@link StartLiveSessionRequest}. */
public record AddParticipantsRequest(
		List<String> studentIds) {
}
