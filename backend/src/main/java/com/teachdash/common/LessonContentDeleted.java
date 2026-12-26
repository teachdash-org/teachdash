package com.teachdash.common;

import java.util.UUID;

/** Published inside the transaction of a part or item delete, an item move or an item hide, for the live state; it also implies a content change. */
public record LessonContentDeleted(
		UUID lessonId) {
}
