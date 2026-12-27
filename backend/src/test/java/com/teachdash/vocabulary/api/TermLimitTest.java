package com.teachdash.vocabulary.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;

import javax.sql.DataSource;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.TestPropertySource;

import io.restassured.response.Response;

import com.teachdash.support.TestClient;
import com.teachdash.vocabulary.support.HeldCalls;
import com.teachdash.vocabulary.support.PracticeApiTest;

/** vocabulary R12: the per-student limit, set to 2. */
@TestPropertySource(properties = "teachdash.vocabulary.max-per-student=2")
class TermLimitTest extends PracticeApiTest {

	@Autowired
	private DataSource dataSource;

	private static Executable labelled(String label, Executable check) {
		return () -> assertAll(label, check);
	}

	@Test
	@DisplayName("[vocabulary/R12-S6] The cap counts words and terms together, also in parallel")
	void theCapCountsWordsAndTermsTogetherAlsoInParallel() throws Exception {
		// given the limit 2, a student with one word and a course with no target language
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID physics = createCourse(teacher, "Физика", "ru", null);
		UUID english = createCourse(teacher, "English B1", "ru", "en");
		UUID student = assignedStudent(teacher, physics, "Anna", "anna@example.com", "ru");
		assignCourse(english, student);
		insertEntry(student, teacher, "apple", "яблоко", "en", "ru");
		TestClient wordClient = loggedInAs("anna@example.com");
		List<Callable<Response>> calls = new ArrayList<>();
		for (String text : List.of("Сила", "Масса", "Путь", "Ёж")) {
			TestClient client = loggedInAs("anna@example.com");
			calls.add(() -> add(client, physics, text, "определение"));
		}

		// when the student sends 4 parallel adds of different terms, then adds a word
		HeldCalls.Held held = HeldCalls.behindStudent(dataSource, jdbc, student, calls);
		Response word = add(wordClient, english, "pear", "груша");

		// then each add waited for the student's row, one term is 201, three and the word are 409, 2 entries
		List<Response> created = held.responses().stream().filter(r -> r.statusCode() == 201).toList();
		assertAll(
				labelled("lock", () -> assertEquals(List.of(), held.notWaiting())),
				labelled("one created", () -> assertEquals(1, created.size(),
						held.responses().stream().map(Response::asString).toList().toString())),
				labelled("three refused", () -> {
					for (Response response : held.responses()) {
						if (response.statusCode() != 201) {
							assertConflict(response, "VOCABULARY_LIMIT_REACHED");
						}
					}
				}),
				labelled("word", () -> assertConflict(word, "VOCABULARY_LIMIT_REACHED")),
				labelled("stored", () -> assertEquals(2, countEntries(student))));
	}

	@Test
	@DisplayName("[vocabulary/R12-S8] Another student's term, an unassigned course and a teacher-only item are not found")
	void anotherStudentsTermAnUnassignedCourseAndATeacherOnlyItemAreNotFound() {
		// given students X and Y of teacher A, Y with a term, the courses of the scenario and X's cap reached
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		UUID assigned = createCourse(teacher, "Физика", "ru", null);
		UUID unassigned = createCourse(teacher, "Химия", "ru", null);
		UUID foreign = createCourse(teacherB, "Maths", "en", null);
		UUID x = assignedStudent(teacher, assigned, "Xenia", "x@example.com", "ru");
		UUID y = assignedStudent(teacher, assigned, "Yan", "y@example.com", "ru");
		OpenLesson lesson = openLessonWithItem(teacher, assigned, x, "Сила", 1);
		hideItem(lesson.itemId());
		UUID yTerm = insertTerm(y, teacher, assigned, "Сила", "F = m·a", "ru");
		insertTerm(x, teacher, assigned, "Масса", "мера инертности", "ru");
		insertTerm(x, teacher, assigned, "Путь", "s = v·t", "ru");
		Map<String, Object> before = jdbc.sql("select * from vocabulary_entries where id = :id")
				.param("id", yTerm)
				.query()
				.singleRow();
		TestClient client = loggedInAs("x@example.com");
		Map<String, Object> hidden = body(assigned, "Ёж", "зверь");
		hidden.put("lessonId", lesson.lessonId().toString());
		hidden.put("itemId", lesson.itemId().toString());

		// when X patches, deletes and practises Y's term and adds the three terms
		Map<String, Response> responses = new LinkedHashMap<>();
		responses.put("patch", client.patch(entryPath(yTerm), fields("translation", "другое")));
		responses.put("delete", client.delete(entryPath(yTerm)));
		responses.put("practise", answer(client, yTerm, "TYPE", "Сила"));
		responses.put("unassigned course", add(client, unassigned, "Ёж", "зверь"));
		responses.put("course of B", add(client, foreign, "Ёж", "зверь"));
		responses.put("teacher-only item", add(client, hidden));

		// then every response is 404, never 409, nothing is stored and Y's term is unchanged
		assertAll(responses.entrySet().stream()
				.<Executable>map(e -> labelled(e.getKey(), () -> assertNotFound(e.getValue()))));
		assertEquals(2, countEntries(x));
		assertEquals(1, countEntries(y));
		assertEquals(before, jdbc.sql("select * from vocabulary_entries where id = :id")
				.param("id", yTerm)
				.query()
				.singleRow());
		assertEquals(List.of(), states(yTerm));
	}
}
