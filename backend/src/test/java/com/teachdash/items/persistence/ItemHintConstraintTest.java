package com.teachdash.items.persistence;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;

import com.teachdash.support.ApiTest;

class ItemHintConstraintTest extends ApiTest {

	@Test
	@DisplayName("The database refuses a hint that is too long or only spaces and accepts no hint and 500 characters")
	void theHintIsNullOrANonBlankTextOfAtMost500Characters() {
		// given an item
		UUID teacher = createTeacher("a@example.com", "password-a-1");
		UUID course = createCourse(teacher, "Course", "en", "ru");
		UUID lesson = createLesson(teacher, course, "Lesson", 1);
		UUID part = createPart(teacher, lesson, "Part", 1);
		UUID item = createItem(teacher, part, "test-note", "{\"text\":\"x\"}", 1);

		// when / then the database refuses 501 characters and spaces only
		assertThatThrownBy(() -> setHint(item, "я".repeat(501)))
				.isInstanceOf(DataIntegrityViolationException.class);
		assertThatThrownBy(() -> setHint(item, "   "))
				.isInstanceOf(DataIntegrityViolationException.class);
		assertNull(storedHint(item));
		// and accepts 500 characters and null
		setHint(item, "я".repeat(500));
		assertEquals("я".repeat(500), storedHint(item));
		setHint(item, null);
		assertNull(storedHint(item));
	}
}
