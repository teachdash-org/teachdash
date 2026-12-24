package com.teachdash.notifications.api.dto;

import java.time.Instant;
import java.util.UUID;

import com.teachdash.notifications.domain.Notification;

import tools.jackson.databind.JsonNode;

public record NotificationResponse(
		UUID id,
		String type,
		JsonNode params,
		Instant createdAt,
		boolean read) {

	public static NotificationResponse from(Notification notification) {
		return new NotificationResponse(
				notification.id(),
				notification.type(),
				notification.params(),
				notification.createdAt(),
				notification.read());
	}
}
