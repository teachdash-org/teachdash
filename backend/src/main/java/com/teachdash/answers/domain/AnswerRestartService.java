package com.teachdash.answers.domain;

import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.teachdash.answers.persistence.AnswerRepository;
import com.teachdash.answers.persistence.AnswerRepository.AnswerableItem;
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

	AnswerRestartService(AnswerRepository answers, ItemTypeRegistry registry, AnswerMediaService answerMedia,
			HomeworkLockReader locks,
			ApplicationEventPublisher events) {
		this.answers = answers;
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
		if (item.maxAttempts() != null) {
			// No delete at all: one after this check would remove a first answer committed between the two.
			if (answers.hasAnswer(studentId, itemId)) {
				throw ApiException.conflict("RESTART_NOT_ALLOWED");
			}
			return;
		}
		deleteAnswer(studentId, lessonId, itemId);
	}

	@Transactional
	public void restartLesson(UUID studentId, UUID courseId, UUID lessonId) {
		lockLesson(studentId, courseId, lessonId);
		List<UUID> answered = answers.findAnsweredVisibleItemIdsOfLesson(studentId, lessonId);
		Set<UUID> locked = locks.lockedItems(studentId, answered);
		answered.stream()
				.filter(itemId -> !locked.contains(itemId))
				.forEach(itemId -> deleteAnswer(studentId, lessonId, itemId));
	}

	private void deleteAnswer(UUID studentId, UUID lessonId, UUID itemId) {
		answerMedia.replaceLinks(studentId, itemId, List.of());
		if (answers.deleteByStudentAndItem(studentId, itemId) == 1) {
			events.publishEvent(new AnswerSaved(studentId, lessonId, itemId));
		}
	}

	/** The lock order of the submit: teacher, student, assignment, then the access row. */
	private void lockLesson(UUID studentId, UUID courseId, UUID lessonId) {
		answerMedia.lockTeacherAndStudent(studentId);
		if (!answers.lockAssignment(studentId, courseId) || !answers.lockOpenLesson(studentId, courseId, lessonId)) {
			throw ApiException.notFound();
		}
	}
}
