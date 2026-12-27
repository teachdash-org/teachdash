package com.teachdash.answers.domain;

import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;

import org.springframework.stereotype.Component;

import com.teachdash.answers.persistence.AnswerRepository;
import com.teachdash.answers.persistence.UnfinishedAnswerRepository;
import com.teachdash.homework.persistence.HomeworkRepository;
import com.teachdash.items.domain.ItemAnswerCleanup;
import com.teachdash.media.domain.AnswerMediaService;

@Component
class ItemAnswerCleanupService implements ItemAnswerCleanup {

	private final AnswerRepository answers;

	private final HomeworkRepository homework;

	private final AnswerMediaService answerMedia;

	private final UnfinishedAnswerRepository unfinished;

	ItemAnswerCleanupService(AnswerRepository answers, HomeworkRepository homework, AnswerMediaService answerMedia,
			UnfinishedAnswerRepository unfinished) {
		this.answers = answers;
		this.unfinished = unfinished;
		this.homework = homework;
		this.answerMedia = answerMedia;
	}

	/** Assignments, then access rows, each in student id order, as the answer submit takes them. */
	@Override
	public Removed removeAllOfItem(UUID courseId, UUID lessonId, UUID itemId) {
		List<UUID> lockedStudents = Stream.concat(
				answers.findStudentIdsWithAnswer(itemId).stream(),
				unfinished.findStudentIds(itemId).stream())
				.distinct()
				.toList();
		answers.lockAssignments(courseId, lockedStudents);
		answers.lockAccess(lessonId, lockedStudents);
		// After the student locks: an earlier item lock would deadlock with an assignment delete queued behind a submit.
		answers.lockItem(itemId);
		List<UUID> students = answers.findStudentIdsWithAnswer(itemId);
		students.forEach(studentId -> answerMedia.replaceLinks(studentId, itemId, List.of()));
		int removedAnswers = answers.deleteByItem(itemId);
		unfinished.deleteByItem(itemId);
		int removedHomework = homework.deleteItemRows(itemId);
		return new Removed(removedAnswers, removedHomework);
	}
}
