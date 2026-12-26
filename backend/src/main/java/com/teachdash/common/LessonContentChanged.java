package com.teachdash.common;

import java.util.UUID;

/** STUB (live-events-followups). Published inside the transaction of a write to the content of a lesson. */
public record LessonContentChanged(
		UUID lessonId) {
}
