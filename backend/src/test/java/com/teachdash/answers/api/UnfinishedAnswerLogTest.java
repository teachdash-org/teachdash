package com.teachdash.answers.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;

import com.teachdash.answers.support.AnswerUnitApiTest;
import com.teachdash.answers.support.UnfinishedAnswers;
import com.teachdash.support.TestClient;

/** answers R25: no answer text and no item payload reaches the log. */
class UnfinishedAnswerLogTest extends AnswerUnitApiTest {

	private static final String DRAFT = "секретныйчерновик";

	private static final String SECOND = "секретныйвторой";

	private static final String KEY = "секретныйключ";

	@Test
	@DisplayName("[answers/R25-S18] No answer text reaches the log")
	void noAnswerTextReachesTheLog() {
		// given a student with a gap-fill item, and the log output being captured
		Open open = openGapFill("Anna", "anna@example.com", gap(KEY));
		UUID second = createGapFillItem(open.teacher(), open.part(), "Second", 2, 1, gap(KEY));
		UnfinishedAnswers unfinished = new UnfinishedAnswers(jdbc, clock);
		unfinished.insert(open.student(), second, "[\"" + SECOND + "\"]");
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");
		String path = UnfinishedAnswers.itemPath(open.course(), open.lesson(), open.item());
		String tooLong = "{\"answer\": [\"badsecret" + "x".repeat(65536) + "\"]}";

		try (LogCapture capture = new LogCapture()) {
			// when the student saves a draft, a value too long holding "badsecret" and a broken one, reads and deletes it, and teacher A reads
			Response saved = student.put(path, "{\"answer\": [\"" + DRAFT + "\"]}");
			Response large = student.put(path, tooLong);
			Response broken = student.put(path, "{\"answer\": [\"brokensecret\"");
			Response studentRead = student.get(UnfinishedAnswers.studentReadPath(open.course(), open.lesson()));
			Response deleted = student.delete(path);
			Response teacherRead = teacher
					.get(UnfinishedAnswers.teacherReadPath(open.course(), open.student(), open.lesson()));

			// then each request did its work
			assertEquals(204, saved.statusCode());
			assertEquals(413, large.statusCode());
			assertEquals(400, broken.statusCode());
			assertEquals(200, studentRead.statusCode());
			assertTrue(studentRead.asString().contains(DRAFT), "the student read holds no draft");
			assertEquals(204, deleted.statusCode());
			assertEquals(200, teacherRead.statusCode());
			assertTrue(teacherRead.asString().contains(SECOND), "the teacher read holds no draft");
			// and the captured log holds none of those strings and no item payload text
			String log = capture.text();
			for (String text : List.of(DRAFT, SECOND, "badsecret", "brokensecret", KEY, "Fill: ")) {
				assertFalse(log.contains(text), "the log holds " + text);
			}
		}
	}
}
