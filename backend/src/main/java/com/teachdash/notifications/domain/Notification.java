package com.teachdash.notifications.domain;

import java.time.Instant;
import java.util.UUID;

import tools.jackson.databind.JsonNode;

/** A stored notification as its recipient sees it; the type is the stored name of a {@link NotificationType}. */
public record Notification(
		UUID id,
		String type,
		JsonNode params,
		Instant createdAt,
		boolean read) {
}
