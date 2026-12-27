package com.teachdash.items.domain.wordlist;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record WordlistWord(
		@NotBlank @Size(max = 100) String word,
		@NotBlank @Size(max = 500) String translation) {
}
