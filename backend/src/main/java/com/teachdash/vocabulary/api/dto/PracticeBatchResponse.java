package com.teachdash.vocabulary.api.dto;

import java.util.List;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonInclude;

import com.teachdash.vocabulary.domain.VocabularyPracticeService;
import com.teachdash.vocabulary.domain.VocabularyPracticeService.Batch;

public record PracticeBatchResponse(
		String mode,
		String sourceLanguage,
		String translationLanguage,
		List<Pair> pairs,
		List<Task> tasks) {

	public record Pair(
			String sourceLanguage,
			String translationLanguage,
			int total,
			int learned) {
	}

	public record Task(
			UUID entryId,
			String prompt,
			@JsonInclude(JsonInclude.Include.NON_NULL) List<String> options) {

		@Override
		public String toString() {
			return "Task[entryId=" + entryId + "]";
		}
	}

	public static PracticeBatchResponse from(String mode, Batch batch) {
		return new PracticeBatchResponse(
				mode,
				batch.sourceLanguage(),
				batch.translationLanguage(),
				batch.pairs()
						.stream()
						.map(pair -> new Pair(pair.sourceLanguage(), pair.translationLanguage(), pair.total(),
								pair.learned()))
						.toList(),
				tasks(batch.tasks()));
	}

	static List<Task> tasks(List<VocabularyPracticeService.Task> tasks) {
		return tasks.stream().map(task -> new Task(task.entryId(), task.prompt(), task.options())).toList();
	}

	@Override
	public String toString() {
		return "PracticeBatchResponse[mode=" + mode + ", pairs=" + pairs + ", tasks=" + tasks.size() + "]";
	}
}
