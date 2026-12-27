package com.teachdash.answers.domain;

import java.util.UUID;

/** Published inside a transaction that changed the unfinished answer and left the answer as it was. */
public record UnfinishedChanged(
		UUID studentId,
		UUID lessonId,
		UUID itemId,
		// the change did not come from the student's own page, which has to read the item again
		boolean tellStudent) {
}
