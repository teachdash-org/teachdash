package com.teachdash.answers.domain;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.teachdash.answers.persistence.AnswerRepository;
import com.teachdash.answers.persistence.AnswerRepository.AnswerableItem;
import com.teachdash.answers.persistence.UnfinishedAnswerRepository;
import com.teachdash.common.ApiException;
import com.teachdash.homework.domain.HomeworkLockReader;
import com.teachdash.items.domain.ItemType;
import com.teachdash.items.domain.ItemTypeRegistry;
import com.teachdash.media.domain.AnswerMediaService;

@Service
public class AnswerRestartService {

	private final AnswerRepository answers;

	private final ItemTypeRegistry registry;

	private final AnswerMediaService answerMedia;

	private final HomeworkLockReader locks;

	private final ApplicationEventPublisher events;

	private final UnfinishedAnswerRepository unfinished;

	AnswerRestartService(AnswerRepository answers, ItemTypeRegistry registry, AnswerMediaService answerMedia,
			HomeworkLockReader locks,
			ApplicationEventPublisher events,
			UnfinishedAnswerRepository unfinished) {
		this.answers = answers;
		this.unfinished = unfinished;
		this.registry = registry;
		this.answerMedia = answerMedia;
		this.locks = locks;
		this.events = events;
	}

	@Transactional
	public void restartItem(UUID studentId, UUID courseId, UUID lessonId, UUID itemId) {
		lockLesson(studentId, courseId, lessonId);
		AnswerableItem item = answers.findVisibleItemInLesson(lessonId, itemId).orElseThrow(ApiException::notFound);
		registry.find(item.type()).filter(ItemType::answerable).orElseThrow(ApiException::notFound);
		if (locks.isLocked(studentId, itemId)) {
			throw ApiException.homeworkLocked();
		}
		boolean answerDeleted = false;
		if (item.maxAttempts() == null) {
			answerDeleted = deleteAnswer(studentId, lessonId, itemId);
		}
		// A limited item gets no delete of its answer at all, only of what is unfinished.
		else if (answers.hasAnswer(studentId, itemId)) {
			throw ApiException.conflict("RESTART_NOT_ALLOWED");
		}
		if (answers.deleteUnfinishedByStudentAndItem(studentId, itemId) && !answerDeleted) {
			events.publishEvent(new UnfinishedChanged(studentId, lessonId, itemId, true));
		}
	}

	@Transactional
	public void restartLesson(UUID studentId, UUID courseId, UUID lessonId) {
		lockLesson(studentId, courseId, lessonId);
		List<UUID> answered = answers.findAnsweredVisibleItemIdsOfLesson(studentId, lessonId);
		Set<UUID> locked = locks.lockedItems(studentId, answered);
		Set<UUID> deleted = new HashSet<>();
		answered.stream()
				.filter(itemId -> !locked.contains(itemId))
				.filter(itemId -> deleteAnswer(studentId, lessonId, itemId))
				.forEach(deleted::add);
		List<UUID> restartable = unfinished.findRestartableItemIds(studentId, lessonId);
		Set<UUID> lockedUnfinished = locks.lockedItems(studentId, restartable);
		restartable.stream()
				.filter(itemId -> !lockedUnfinished.contains(itemId))
				.filter(itemId -> answers.deleteUnfinishedByStudentAndItem(studentId, itemId)
						&& !deleted.contains(itemId))
				.forEach(itemId -> events.publishEvent(new UnfinishedChanged(studentId, lessonId, itemId, true)));
	}

	/** True when there was an answer, which is then announced. */
	private boolean deleteAnswer(UUID studentId, UUID lessonId, UUID itemId) {
		answerMedia.replaceLinks(studentId, itemId, List.of());
		boolean deleted = answers.deleteByStudentAndItem(studentId, itemId) == 1;
		if (deleted) {
			events.publishEvent(new AnswerSaved(studentId, lessonId, itemId));
		}
		return deleted;
	}

	/** The lock order of the submit: teacher, student, assignment, then the access row. */
	private void lockLesson(UUID studentId, UUID courseId, UUID lessonId) {
		answerMedia.lockTeacherAndStudent(studentId);
		if (!answers.lockAssignment(studentId, courseId) || !answers.lockOpenLesson(studentId, courseId, lessonId)) {
			throw ApiException.notFound();
		}
	}
}
