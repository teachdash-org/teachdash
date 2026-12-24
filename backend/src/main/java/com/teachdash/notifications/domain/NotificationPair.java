package com.teachdash.notifications.domain;

import java.util.UUID;

public record NotificationPair(
		UUID teacherId,
		UUID studentId) {
}
