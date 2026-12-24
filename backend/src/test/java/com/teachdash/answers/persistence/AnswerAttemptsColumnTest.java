package com.teachdash.answers.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;

import com.teachdash.answers.support.AnswersApiTest;

class AnswerAttemptsColumnTest extends AnswersApiTest {

	@Test
	@DisplayName("answers.attempts defaults to 1 and refuses 0")
	void theColumnDefaultsToOneAndRefusesZero() {
		// given an answer row inserted without a counter
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		jdbc.sql("""
				insert into answers (student_id, item_id, course_id, item_type, result, answer, item_version,
				                     item_snapshot, submitted_at)
				values (:student, :item, :course, 'gap-fill', 'wrong', '["dog"]', 1, '{}', :now)
				""")
				.param("student", open.student())
				.param("item", open.item())
				.param("course", open.course())
				.param("now", Timestamp.from(Instant.now(clock)))
				.update();
		UUID student = open.student();

		// when and then it counts 1, and 0 is refused and leaves the value
		assertEquals(1, storedAttempts(student, open.item()));
		assertThrows(DataIntegrityViolationException.class, () -> setAttempts(student, open.item(), 0));
		assertEquals(1, storedAttempts(student, open.item()));
	}
}
