package com.teachdash.groups.domain;

import java.util.UUID;

/** How the members with the lesson open did on one item; the four counts add up to their number. */
public record GroupItemResult(
		UUID itemId,
		UUID partId,
		String type,
		String title,
		int correct,
		int wrong,
		int unchecked,
		int notAnswered) {
}
