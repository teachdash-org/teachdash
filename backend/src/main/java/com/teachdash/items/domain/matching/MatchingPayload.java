package com.teachdash.items.domain.matching;

import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

/**
 * {@code extraRights} are right options that belong to no left item. It is optional: missing or null means none.
 */
public record MatchingPayload(
		@NotEmpty @Size(min = MIN_PAIRS, max = MAX_PAIRS) List<@Valid MatchingPair> pairs,
		@Size(max = MAX_EXTRA_RIGHTS) List<String> extraRights) {

	public static final int MIN_PAIRS = 2;

	public static final int MAX_PAIRS = 25;

	public static final int MAX_EXTRA_RIGHTS = 10;

	/** A payload without extra rights. */
	public MatchingPayload(List<MatchingPair> pairs) {
		this(pairs, null);
	}
}
