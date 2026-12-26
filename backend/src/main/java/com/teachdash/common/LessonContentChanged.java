package com.teachdash.common;

import java.util.UUID;

/**
 * Published inside the transaction of a write to the content of a lesson. A write that publishes
 * {@link LessonContentDeleted} for the lesson publishes no second event, as that one implies the change.
 */
public record LessonContentChanged(
		UUID lessonId) {
}
