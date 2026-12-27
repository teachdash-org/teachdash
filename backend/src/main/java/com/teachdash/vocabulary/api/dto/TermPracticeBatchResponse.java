package com.teachdash.vocabulary.api.dto;

import java.util.List;
import java.util.UUID;

import com.teachdash.vocabulary.domain.VocabularyPracticeService.TermBatch;

/** The batch of terms; {@code course} is null when the course of the group is deleted or not assigned. */
public record TermPracticeBatchResponse(
		String mode,
		List<Group> groups,
		UUID groupId,
		List<PracticeBatchResponse.Task> tasks) {

	public record Group(
			UUID groupId,
			VocabularyEntryResponse.Ref course,
			int total,
			int learned) {

		@Override
		public String toString() {
			return "Group[groupId=" + groupId + ", total=" + total + ", learned=" + learned + "]";
		}
	}

	public static TermPracticeBatchResponse from(String mode, TermBatch batch) {
		return new TermPracticeBatchResponse(
				mode,
				batch.groups()
						.stream()
						.map(group -> new Group(
								group.groupId(),
								group.courseId() == null
										? null
										: new VocabularyEntryResponse.Ref(group.courseId(), group.courseTitle()),
								group.total(),
								group.learned()))
						.toList(),
				batch.groupId(),
				PracticeBatchResponse.tasks(batch.tasks()));
	}

	@Override
	public String toString() {
		return "TermPracticeBatchResponse[mode=" + mode + ", groups=" + groups.size() + ", tasks=" + tasks.size() + "]";
	}
}
