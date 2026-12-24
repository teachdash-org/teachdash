package com.teachdash.homework.domain;

import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import com.teachdash.common.ApiException;
import com.teachdash.homework.persistence.HomeworkRepository;
import com.teachdash.homework.persistence.HomeworkRepository.CourseItem;
import com.teachdash.items.domain.ItemType;
import com.teachdash.items.domain.ItemTypeRegistry;

/** The 409 rules of a homework: which items may be assigned and how many homework a student may hold. */
@Component
class HomeworkRules {

	static final int MAX_HOMEWORK = 100;

	static final int MAX_ITEMS = 50;

	private final HomeworkRepository homework;

	private final ItemTypeRegistry registry;

	HomeworkRules(HomeworkRepository homework, ItemTypeRegistry registry) {
		this.homework = homework;
		this.registry = registry;
	}

	/**
	 * Per item in the order given: not of this course (404), lesson not open, teacher-only, not answerable, in
	 * another open homework.
	 */
	void checkItems(UUID courseId, UUID studentId, List<UUID> itemIds) {
		for (int i = 0; i < itemIds.size(); i++) {
			CourseItem item = homework.findCourseItem(courseId, itemIds.get(i)).orElseThrow(ApiException::notFound);
			String field = "itemIds[" + i + "]";
			if (!homework.isLessonOpen(courseId, studentId, item.lessonId())) {
				throw ApiException.field(HttpStatus.CONFLICT, "LESSON_NOT_OPEN", field);
			}
			if (item.teacherOnly()) {
				throw ApiException.field(HttpStatus.CONFLICT, "ITEM_TEACHER_ONLY", field);
			}
			if (registry.find(item.type()).filter(ItemType::answerable).isEmpty()) {
				throw ApiException.field(HttpStatus.CONFLICT, "ITEM_NOT_ANSWERABLE", field);
			}
			if (homework.isItemInOpenHomework(courseId, studentId, item.id())) {
				throw ApiException.field(HttpStatus.CONFLICT, "ITEM_IN_HOMEWORK", field);
			}
		}
	}

	/** The rules of one item added to an existing homework; the item is already known to be of the course. */
	void checkAddedItem(UUID courseId, UUID studentId, CourseItem item) {
		if (!homework.isLessonOpen(courseId, studentId, item.lessonId())) {
			throw new ApiException(HttpStatus.CONFLICT, "LESSON_NOT_OPEN");
		}
		if (item.teacherOnly()) {
			throw new ApiException(HttpStatus.CONFLICT, "ITEM_TEACHER_ONLY");
		}
		if (registry.find(item.type()).filter(ItemType::answerable).isEmpty()) {
			throw new ApiException(HttpStatus.CONFLICT, "ITEM_NOT_ANSWERABLE");
		}
		if (homework.isItemInOpenHomework(courseId, studentId, item.id())) {
			throw new ApiException(HttpStatus.CONFLICT, "ITEM_IN_HOMEWORK");
		}
	}

	void checkItemLimit(UUID homeworkId) {
		if (homework.countItems(homeworkId) >= MAX_ITEMS) {
			throw new ApiException(HttpStatus.CONFLICT, "HOMEWORK_ITEM_LIMIT_REACHED");
		}
	}

	void checkHomeworkLimit(UUID courseId, UUID studentId) {
		if (homework.countHomework(courseId, studentId) >= MAX_HOMEWORK) {
			throw new ApiException(HttpStatus.CONFLICT, "HOMEWORK_LIMIT_REACHED");
		}
	}
}
