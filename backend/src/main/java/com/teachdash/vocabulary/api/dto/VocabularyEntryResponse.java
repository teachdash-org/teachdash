package com.teachdash.vocabulary.api.dto;

import java.time.Instant;
import java.util.UUID;

import com.teachdash.vocabulary.domain.VocabularyEntry;

public record VocabularyEntryResponse(
		UUID id,
		String kind,
		String text,
		String translation,
		String context,
		String sourceLanguage,
		String translationLanguage,
		Ref course,
		Ref lesson,
		UUID itemId,
		String addedBy,
		Instant createdAt,
		Instant updatedAt) {

	public record Ref(
			UUID id,
			String title) {
	}

	public static VocabularyEntryResponse from(VocabularyEntry entry) {
		return new VocabularyEntryResponse(
				entry.id(),
				entry.kind(),
				entry.text(),
				entry.translation(),
				entry.context(),
				entry.sourceLanguage(),
				entry.translationLanguage(),
				entry.courseId() == null ? null : new Ref(entry.courseId(), entry.courseTitle()),
				entry.lessonId() == null ? null : new Ref(entry.lessonId(), entry.lessonTitle()),
				entry.itemId(),
				entry.addedBy(),
				entry.createdAt(),
				entry.updatedAt());
	}

	@Override
	public String toString() {
		return "VocabularyEntryResponse[id=" + id + "]";
	}
}
