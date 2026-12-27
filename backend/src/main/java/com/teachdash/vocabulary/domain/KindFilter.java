package com.teachdash.vocabulary.domain;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;

import com.teachdash.common.ApiException;
import com.teachdash.common.FieldErrorCodes;
import com.teachdash.common.FieldErrorDetail;

/** The {@code kind} parameter of the reads: which entries, or courses for which entries, are asked for. */
public enum KindFilter {

	WORD, TERM, ALL;

	/** Absent or blank is {@code WORD}; an unknown value adds an error on {@code kind} that does not repeat it. */
	public static KindFilter parse(String value, List<FieldErrorDetail> errors) {
		if (value == null || value.isBlank()) {
			return WORD;
		}
		return Arrays.stream(values()).filter(kind -> kind.name().equals(value)).findFirst().orElseGet(() -> {
			errors.add(new FieldErrorDetail("kind", FieldErrorCodes.INVALID_FORMAT));
			return null;
		});
	}

	public static KindFilter parse(String value) {
		List<FieldErrorDetail> errors = new ArrayList<>();
		KindFilter kind = parse(value, errors);
		if (!errors.isEmpty()) {
			throw ApiException.fields(errors);
		}
		return kind;
	}

	/** The value of the {@code kind} column; null for both kinds. */
	public String stored() {
		return this == ALL ? null : name().toLowerCase(Locale.ROOT);
	}
}
