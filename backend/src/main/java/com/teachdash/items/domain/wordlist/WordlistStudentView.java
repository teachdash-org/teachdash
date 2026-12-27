package com.teachdash.items.domain.wordlist;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;

public record WordlistStudentView(
		@JsonInclude(JsonInclude.Include.NON_NULL) String translationLanguage,
		List<Row> words) {

	public record Row(
			String word,
			String translation) {
	}
}
