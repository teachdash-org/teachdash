package com.teachdash.vocabulary.api;

import static com.teachdash.support.EchoCheck.assertAbsent;
import static com.teachdash.support.EchoCheck.assertLogAbsent;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.slf4j.LoggerFactory;

import io.restassured.response.Response;

import com.teachdash.media.support.LogCapture;
import com.teachdash.support.TestClient;
import com.teachdash.vocabulary.support.PracticeApiTest;

/** vocabulary R12: what becomes of terms and of rows of before. */
class TermLifecycleTest extends PracticeApiTest {

	private static Executable labelled(String label, Executable check) {
		return () -> assertAll(label, check);
	}

	private static String coursePath(UUID course) {
		return "/api/teacher/courses/" + course;
	}

	private static String lessonPath(UUID course, OpenLesson lesson) {
		return coursePath(course) + "/lessons/" + lesson.lessonId();
	}

	@Test
	@DisplayName("[vocabulary/R12-S9] Terms stay after their course, lesson or item is deleted")
	void termsStayAfterTheirCourseLessonOrItemIsDeleted() {
		// given a student with two terms in each of two courses and two terms of lessons of a third
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID maths = createCourse(teacher, "Maths", "en", null);
		UUID sets = createCourse(teacher, "Sets", "en", null);
		UUID physics = createCourse(teacher, "Физика", "ru", null);
		UUID student = assignedStudent(teacher, maths, "Anna", "anna@example.com", "ru");
		assignCourse(sets, student);
		assignCourse(physics, student);
		insertTerm(student, teacher, maths, "set", "a collection", "en");
		UUID mathsMap = insertTerm(student, teacher, maths, "map", "a function", "en");
		insertTerm(student, teacher, sets, "set", "a collection", "en");
		UUID setsMap = insertTerm(student, teacher, sets, "map", "a function", "en");
		OpenLesson first = openLessonWithItem(teacher, physics, student, "Сила", 1);
		OpenLesson second = openLessonWithItem(teacher, physics, student, "Масса", 2);
		UUID force = insertTerm(student, teacher, physics, physics, first.lessonId(), first.itemId(), "Сила",
				"F = m·a", null, "ru", Instant.now(clock));
		UUID mass = insertTerm(student, teacher, physics, physics, second.lessonId(), second.itemId(), "Масса",
				"мера инертности", null, "ru", Instant.now(clock));
		TestClient teacherClient = loggedInAs("a@example.com");
		TestClient client = loggedInAs("anna@example.com");

		// when the teacher deletes the item, its lesson, the other lesson and all three courses
		List<Response> deletions = new ArrayList<>();
		deletions.add(teacherClient.delete(
				lessonPath(physics, first) + "/parts/" + first.partId() + "/items/" + first.itemId()));
		deletions.add(teacherClient.delete(lessonPath(physics, first)));
		deletions.add(teacherClient.delete(lessonPath(physics, second)));
		for (UUID course : List.of(maths, sets, physics)) {
			deletions.add(teacherClient.delete(coursePath(course)));
		}

		// then every deletion is 204 and the six rows have no course, lesson or item
		assertEquals(List.of(204, 204, 204, 204, 204, 204), deletions.stream().map(Response::statusCode).toList());
		assertEquals(6, jdbc.sql("""
				select count(*) from vocabulary_entries
				where student_id = :student and course_id is null and lesson_id is null and item_id is null
				""").param("student", student).query(Long.class).single());

		// and the student lists, patches, answers and deletes
		Response listed = listEntries(client, "kind", "TERM");
		Response inMaths = client.patch(entryPath(mathsMap), fields("text", "set"));
		Response inSets = client.patch(entryPath(setsMap), fields("text", "set"));
		Response definition = client.patch(entryPath(force), fields("translation", "F = m·a, ньютон"));
		Response answered = answer(client, force, "TYPE", "Сила");
		Response deleted = client.delete(entryPath(mass));

		// then
		assertAll(
				labelled("list", () -> {
					listed.then().statusCode(200);
					assertEquals(6, listed.jsonPath().getInt("total"));
					assertEquals(List.of("map", "map", "set", "set", "Масса", "Сила"),
							textsOf(listed).stream().sorted().toList());
					for (Map<String, Object> item : listed.jsonPath().<Map<String, Object>>getList("items")) {
						assertNull(item.get("course"));
						assertNull(item.get("lesson"));
						assertNull(item.get("itemId"));
						assertEquals("TERM", item.get("kind"));
					}
				}),
				labelled("map to set in Maths", () -> assertConflict(inMaths, "DUPLICATE_ENTRY")),
				labelled("map to set in Sets", () -> assertConflict(inSets, "DUPLICATE_ENTRY")),
				labelled("definition", () -> definition.then().statusCode(200)),
				labelled("answer", () -> answered.then().statusCode(200)),
				labelled("delete", () -> assertEquals(204, deleted.statusCode())));
	}

	@Test
	@DisplayName("[vocabulary/R12-S10] Terms go with their student and their teacher")
	void termsGoWithTheirStudentAndTheirTeacher() {
		// given students X and Y of teacher A with terms
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Физика", "ru", null);
		UUID x = assignedStudent(teacher, course, "Xenia", "x@example.com", "ru");
		UUID y = assignedStudent(teacher, course, "Yan", "y@example.com", "ru");
		OpenLesson lesson = openLessonWithItem(teacher, course, x, "Сила", 1);
		insertTerm(x, teacher, course, course, lesson.lessonId(), lesson.itemId(), "Сила", "F = m·a", null, "ru",
				Instant.now(clock));
		insertTerm(x, teacher, null, UUID.randomUUID(), null, null, "Масса", "мера", null, "ru", Instant.now(clock));
		UUID yTerm = insertTerm(y, teacher, course, "Сила", "F = m·a", "ru");
		UUID yOrphan = insertTerm(y, teacher, null, UUID.randomUUID(), null, null, "set", "a collection", null, "en",
				Instant.now(clock));

		// when X's user row is deleted and later A's user row
		jdbc.sql("delete from users where id = :id").param("id", x).update();
		Set<UUID> afterFirst = allEntryIds();
		jdbc.sql("delete from users where id = :id").param("id", teacher).update();

		// then after the first only Y's terms remain, and after the second none
		assertEquals(Set.of(yTerm, yOrphan), afterFirst);
		assertEquals(Set.of(), allEntryIds());
	}

	private Set<UUID> allEntryIds() {
		return jdbc.sql("select id from vocabulary_entries").query(UUID.class).set();
	}

	@Test
	@DisplayName("[vocabulary/R12-S11] A row stored without a kind is read as a word with every value the same")
	void aRowStoredWithoutAKindIsReadAsAWord() {
		// given a student with a row that names no kind, with a course, a lesson, an item and fixed times
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Русский язык", "en", "ru");
		UUID student = assignedStudent(teacher, course, "Anna", "anna@example.com", "en");
		OpenLesson lesson = openLessonWithItem(teacher, course, student, "Деревья", 1);
		Instant created = Instant.parse("2026-03-04T05:06:07.123Z");
		Instant updated = Instant.parse("2026-04-05T06:07:08.456Z");
		UUID id = insertEntry(student, teacher, course, lesson.lessonId(), lesson.itemId(), "Ёлка", "fir tree",
				"Ёлка в лесу.", "ru", "en", created);
		jdbc.sql("update vocabulary_entries set updated_at = :updated where id = :id")
				.param("updated", Timestamp.from(updated))
				.param("id", id)
				.update();
		TestClient client = loggedInAs("anna@example.com");

		// when the student lists with no kind
		Response response = listEntries(client);

		// then the item has kind WORD and every other property as stored
		response.then().statusCode(200);
		assertEquals(1, response.jsonPath().getList("items").size());
		Map<String, Object> item = new HashMap<>(response.jsonPath().getMap("items[0]"));
		assertEquals(created, Instant.parse((String) item.remove("createdAt")));
		assertEquals(updated, Instant.parse((String) item.remove("updatedAt")));
		Map<String, Object> expected = new HashMap<>();
		expected.put("id", id.toString());
		expected.put("kind", "WORD");
		expected.put("text", "Ёлка");
		expected.put("translation", "fir tree");
		expected.put("context", "Ёлка в лесу.");
		expected.put("sourceLanguage", "ru");
		expected.put("translationLanguage", "en");
		expected.put("course", Map.of("id", course.toString(), "title", "Русский язык"));
		expected.put("lesson", Map.of("id", lesson.lessonId().toString(), "title", "Деревья"));
		expected.put("itemId", lesson.itemId().toString());
		expected.put("addedBy", "STUDENT");
		expected.put("practice", null);
		assertEquals(expected, item);
	}

	@Test
	@DisplayName("[vocabulary/R12-S12] No answer and no log names the course of a deleted course's term")
	void noAnswerAndNoLogNamesTheCourseOfADeletedCoursesTerm() {
		// given a student with a term whose course the teacher then deleted, and the log captured after that
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID gone = createCourse(teacher, "Физика", "ru", null);
		UUID other = createCourse(teacher, "Механика", "ru", null);
		UUID student = assignedStudent(teacher, gone, "Anna", "anna@example.com", "ru");
		assignCourse(other, student);
		String term = "Zq-Термин-5531";
		String definition = "Жq-Определение-6641";
		String context = "Zq-Context-7751";
		UUID id = insertTerm(student, teacher, gone, gone, null, null, term, definition, context, "ru",
				Instant.now(clock));
		TestClient teacherClient = loggedInAs("a@example.com");
		TestClient client = loggedInAs("anna@example.com");
		assertEquals(204, teacherClient.delete(coursePath(gone)).statusCode());

		try (LogCapture logs = new LogCapture()) {
			LoggerFactory.getLogger(TermLifecycleTest.class).info("capture-marker-R12-S12");

			// when the student lists, patches, adds, gets a batch, answers and deletes
			Response listed = listEntries(client, "kind", "ALL");
			Response patched = client.patch(entryPath(id),
					fields("translation", "Жq-Новое-8861", "context", "Zq-Context-9971"));
			Map<String, Object> again = body(other, term, "Жq-Другое-1181");
			again.put("context", "Zq-Context-2291");
			Response added = add(client, again);
			Response batch = batch(client, "mode", "TYPE", "kind", "TERM");
			Response answered = answer(client, id, "TYPE", term);
			Response deleted = client.delete(entryPath(id));

			// then every call happened, and no body and no log line holds the deleted course's id or a term
			List<Response> responses = List.of(listed, patched, added, batch, answered, deleted);
			assertAll(
					labelled("list", () -> {
						listed.then().statusCode(200);
						assertEquals(1, listed.jsonPath().getInt("total"));
					}),
					labelled("patch", () -> patched.then().statusCode(200)),
					labelled("add", () -> added.then().statusCode(201)),
					labelled("batch", () -> batch.then().statusCode(200)),
					labelled("answer", () -> answered.then().statusCode(200)),
					labelled("delete", () -> assertEquals(204, deleted.statusCode())),
					labelled("bodies", () -> responses.forEach(r -> assertAbsent(r, gone.toString()))),
					labelled("log", () -> {
						String text = logs.text().toLowerCase(Locale.ROOT);
						assertTrue(text.contains("capture-marker-r12-s12"), "the log output is not captured");
						assertFalse(text.contains(gone.toString()), "The log holds the deleted course's id");
						assertLogAbsent(text, List
								.of(term, definition, context, "Жq-Новое-8861", "Zq-Context-9971",
										"Жq-Другое-1181", "Zq-Context-2291")
								.stream()
								.map(value -> value.toLowerCase(Locale.ROOT))
								.collect(Collectors.toList())
								.toArray(String[]::new));
					}));
		}
	}
}
