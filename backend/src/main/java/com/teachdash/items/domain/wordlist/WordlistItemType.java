package com.teachdash.items.domain.wordlist;

import java.util.ArrayList;
import java.util.List;

import org.springframework.stereotype.Component;

import com.teachdash.common.FieldErrorCodes;
import com.teachdash.common.FieldErrorDetail;
import com.teachdash.items.domain.ItemType;

@Component
public class WordlistItemType implements ItemType<WordlistPayload> {

	/** A definition of a course with no target language takes the longer limit of {@link WordlistWord}. */
	private static final int MAX_TRANSLATION = 200;

	@Override
	public String code() {
		return "wordlist";
	}

	@Override
	public Class<WordlistPayload> payloadClass() {
		return WordlistPayload.class;
	}

	@Override
	public List<FieldErrorDetail> courseChecks(WordlistPayload payload, boolean targetCourse) {
		if (!targetCourse) {
			return List.of();
		}
		List<FieldErrorDetail> errors = new ArrayList<>();
		if (payload.translationLanguage() == null || payload.translationLanguage().isBlank()) {
			errors.add(new FieldErrorDetail("translationLanguage", FieldErrorCodes.REQUIRED));
		}
		List<WordlistWord> words = payload.words() == null ? List.of() : payload.words();
		for (int i = 0; i < words.size(); i++) {
			WordlistWord word = words.get(i);
			if (word != null && word.translation() != null && word.translation().length() > MAX_TRANSLATION) {
				errors.add(new FieldErrorDetail("words[" + i + "].translation", FieldErrorCodes.TOO_LONG));
			}
		}
		return errors;
	}

	@Override
	public Object studentView(WordlistPayload payload) {
		if (payload == null || payload.words() == null
				|| payload.translationLanguage() != null && payload.translationLanguage().isBlank()) {
			throw corrupt();
		}
		List<WordlistStudentView.Row> rows = payload.words().stream().map(w -> {
			if (w == null || w.word() == null || w.translation() == null) {
				throw corrupt();
			}
			return new WordlistStudentView.Row(w.word(), w.translation());
		}).toList();
		return new WordlistStudentView(payload.translationLanguage(), rows);
	}

	private static IllegalStateException corrupt() {
		return new IllegalStateException("Corrupt wordlist payload");
	}
}
