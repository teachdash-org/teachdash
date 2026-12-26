package com.teachdash.live.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import io.restassured.response.Response;

import com.teachdash.live.support.LiveSessionApiTest;
import com.teachdash.support.TestClient;

/** items R15: the student homework read and the live state do not carry the flag. */
class AnswersSuggestedStudentLiveTest extends LiveSessionApiTest {

	private UUID homework(Teaching teaching, UUID student, UUID item) {
		UUID id = UUID.randomUUID();
		Timestamp now = Timestamp.from(Instant.now(clock));
		jdbc.sql("""
				insert into homework (id, teacher_id, course_id, student_id, status, created_at, updated_at)
				values (:id, :teacher, :course, :student, 'new', :now, :now)
				""")
				.param("id", id)
				.param("teacher", teaching.teacher())
				.param("course", teaching.course())
				.param("student", student)
				.param("now", now)
				.update();
		jdbc.sql("insert into homework_items (homework_id, item_id, position, state) values (:id, :item, 1, 'todo')")
				.param("id", id)
				.param("item", item)
				.update();
		return id;
	}

	@Test
	@DisplayName("[items/R15-S9] The student homework and the live state do not carry it")
	void theStudentHomeworkAndTheLiveStateDoNotCarryTheFlag() {
		// given a student with a homework holding a flagged item, and a session focused on that item
		UUID teacher = teacher("Teacher A", "a@example.com");
		Teaching teaching = teaching(teacher, "English B1", "Past simple");
		UUID anna = createUser("STUDENT", "Anna", "anna@example.com", "student-pass-1", true);
		assignStudent(teacher, anna);
		assignCourse(teaching.course(), anna);
		createAccess(teaching.course(), anna, teaching.lesson());
		UUID part = createPart(teacher, teaching.lesson(), "Reading", 1);
		UUID item = createItem(teacher, part, "theory", "{\"text\": \"Bread is warm.\"}", 1);
		setAnswersSuggested(item, true);
		UUID homework = homework(teaching, anna, item);
		UUID session = activeSession(teaching, anna);
		storeState(session, part, item, Instant.now(clock));
		TestClient student = loggedInAs("anna@example.com");

		// when the student reads the homework and the live state
		Map<String, Response> responses = new LinkedHashMap<>();
		responses.put("student homework", student.get("/api/student/homework/" + homework));
		responses.put("live state", student.get("/api/student/live-session/state"));

		// then both are 200, name the item and hold no flag
		List<Executable> checks = new ArrayList<>();
		responses.forEach((name, response) -> checks.add(() -> {
			assertEquals(200, response.statusCode(), name + " " + response.asString());
			assertTrue(response.asString().contains(item.toString()), name + " lacks the item");
			assertFalse(response.asString().contains("answersSuggested"), name + " " + response.asString());
			assertFalse(response.asString().contains("answers_suggested"), name + " " + response.asString());
		}));
		assertAll(checks);
	}
}
