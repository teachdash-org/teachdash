package com.teachdash.notifications.api;

import java.security.Principal;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.teachdash.common.search.PagedResponse;
import com.teachdash.notifications.api.dto.NotificationResponse;
import com.teachdash.notifications.api.dto.UnreadCountResponse;
import com.teachdash.notifications.domain.Notification;
import com.teachdash.notifications.domain.Notifications;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

/** The caller's own inbox, for any signed-in role: the recipient is always the session's user. */
@RestController
class NotificationController {

	private final Notifications notifications;

	NotificationController(Notifications notifications) {
		this.notifications = notifications;
	}

	@GetMapping("/api/notifications")
	PagedResponse<NotificationResponse> list(
			@RequestParam(defaultValue = "0") @Min(0) int page,
			@RequestParam(defaultValue = "20") @Min(1) @Max(100) int size,
			Principal principal) {
		UUID userId = UUID.fromString(principal.getName());
		PagedResponse<Notification> result = notifications.list(userId, page, size);
		return new PagedResponse<>(
				result.items().stream().map(NotificationResponse::from).toList(),
				result.total());
	}

	@GetMapping("/api/notifications/unread-count")
	UnreadCountResponse unreadCount(Principal principal) {
		UUID userId = UUID.fromString(principal.getName());
		return new UnreadCountResponse(notifications.unreadCount(userId));
	}

	@PostMapping("/api/notifications/{id}/read")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void markRead(@PathVariable UUID id, Principal principal) {
		UUID userId = UUID.fromString(principal.getName());
		notifications.markRead(userId, id);
	}

	@PostMapping("/api/notifications/read-all")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void readAll(Principal principal) {
		UUID userId = UUID.fromString(principal.getName());
		notifications.readAll(userId);
	}
}
