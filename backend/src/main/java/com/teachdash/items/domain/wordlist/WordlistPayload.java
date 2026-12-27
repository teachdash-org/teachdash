package com.teachdash.items.domain.wordlist;

import java.util.List;

import com.teachdash.languages.api.validation.NativeLanguage;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** {@link WordlistItemType#courseChecks} holds the rules that depend on the course of the item. */
public record WordlistPayload(
		@NativeLanguage(blankIsRequired = false) String translationLanguage,
		@NotEmpty @Size(max = 50) List<@NotNull @Valid WordlistWord> words) {
}
