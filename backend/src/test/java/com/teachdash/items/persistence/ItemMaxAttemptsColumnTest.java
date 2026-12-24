package com.teachdash.items.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;

import com.teachdash.support.ApiTest;

class ItemMaxAttemptsColumnTest extends ApiTest {

	@Test
	@DisplayName("items.max_attempts refuses 0 and 11 and accepts null, 1 and 10")
	void theColumnHoldsNullOrOneToTen() {
		// given an item with no limit
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID part = createPart(teacher, createLesson(teacher, course, "Greetings", 1), "Hello", 1);
		UUID item = createItem(teacher, part, "test-note", "{\"text\": \"One\"}", 1);
		assertNull(storedMaxAttempts(item));

		// when and then 1 and 10 are stored
		setMaxAttempts(item, 1);
		assertEquals(1, storedMaxAttempts(item));
		setMaxAttempts(item, 10);
		assertEquals(10, storedMaxAttempts(item));
		// and 0 and 11 are refused and leave the value
		assertThrows(DataIntegrityViolationException.class, () -> setMaxAttempts(item, 0));
		assertThrows(DataIntegrityViolationException.class, () -> setMaxAttempts(item, 11));
		assertEquals(10, storedMaxAttempts(item));
		// and null is stored again
		setMaxAttempts(item, null);
		assertNull(storedMaxAttempts(item));
	}
}
