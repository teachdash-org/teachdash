package com.teachdash.answers.domain;

import java.util.List;
import java.util.UUID;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.answers.persistence.AnswerRepository;
import com.teachdash.answers.persistence.AnswerRepository.AnswerableItem;
import com.teachdash.common.ApiException;
import com.teachdash.courses.persistence.CourseRepository;
import com.teachdash.items.domain.ItemType;
import com.teachdash.items.domain.ItemTypeRegistry;
import com.teachdash.media.domain.AnswerMediaService;

@Service
public class AnswerResetService {

	private final UserRepository users;

	private final CourseRepository courses;

	private final AnswerRepository answers;

	private final ItemTypeRegistry registry;

	private final AnswerMediaService answerMedia;

	private final ApplicationEventPublisher events;

	AnswerResetService(
			UserRepository users,
			CourseRepository courses,
			AnswerRepository answers,
			ItemTypeRegistry registry,
			AnswerMediaService answerMedia,
			ApplicationEventPublisher events) {
		this.users = users;
		this.courses = courses;
		this.answers = answers;
		this.registry = registry;
		this.answerMedia = answerMedia;
		this.events = events;
	}

	@Transactional
	public void resetItem(UUID teacherId, UUID courseId, UUID studentId, UUID lessonId, UUID itemId) {
		lockLesson(teacherId, courseId, studentId, lessonId);
		AnswerableItem item = answers.findItemInLesson(lessonId, itemId).orElseThrow(ApiException::notFound);
		registry.find(item.type()).filter(ItemType::answerable).orElseThrow(ApiException::notFound);
		answerMedia.replaceLinks(studentId, itemId, List.of());
		boolean answerDeleted = answers.deleteByStudentAndItem(studentId, itemId) == 1;
		if (answerDeleted) {
			events.publishEvent(new AnswerUpdated(studentId, lessonId, itemId));
			events.publishEvent(new AnswerReset(studentId, lessonId, itemId));
		}
		if (answers.deleteUnfinishedByStudentAndItem(studentId, itemId) && !answerDeleted) {
			events.publishEvent(new UnfinishedChanged(studentId, lessonId, itemId, true));
		}
	}

	@Transactional
	public void resetLesson(UUID teacherId, UUID courseId, UUID studentId, UUID lessonId) {
		lockLesson(teacherId, courseId, studentId, lessonId);
		List<UUID> answered = answers.findAnsweredItemIdsOfLesson(studentId, lessonId);
		answerMedia.deleteLinksOfLesson(studentId, lessonId);
		answers.deleteByStudentAndLesson(studentId, lessonId);
		answered.forEach(itemId -> {
			events.publishEvent(new AnswerUpdated(studentId, lessonId, itemId));
			events.publishEvent(new AnswerReset(studentId, lessonId, itemId));
		});
		answers.deleteUnfinishedByStudentAndLesson(studentId, lessonId)
				.stream()
				.filter(itemId -> !answered.contains(itemId))
				.forEach(itemId -> events.publishEvent(new UnfinishedChanged(studentId, lessonId, itemId, true)));
	}

	/** The lock order of the unassign and the endings: teacher, course, assignment; no access row, a closed lesson may be reset. */
	private void lockLesson(UUID teacherId, UUID courseId, UUID studentId, UUID lessonId) {
		users.findActiveByIdForUpdate(teacherId)
				.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED"));
		if (!courses.lockCourse(courseId, teacherId)
				|| !answers.lockAssignment(studentId, courseId)
				|| !answers.lessonInCourse(courseId, lessonId)) {
			throw ApiException.notFound();
		}
	}
}
