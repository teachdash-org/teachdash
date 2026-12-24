package com.teachdash.homework.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import com.teachdash.homework.support.HomeworkReviewApiTest;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** homework R3, R4 and R7 and api-errors R2 for teacher-only items. */
class TeacherOnlyHomeworkApiTest extends HomeworkReviewApiTest {

	/** A course of teacher A for the student with an open and a closed lesson and a new homework. */
	private record Refusals(
			UUID course,
			UUID visible,
			UUID hidden,
			UUID theory,
			UUID shut,
			UUID homework) {
	}

	private Refusals refusals(UUID teacher, UUID student, String title, String language, String word) {
		UUID course = createCourse(teacher, title, language, null);
		assignCourse(course, student);
		UUID lesson = createLesson(teacher, course, "Lesson " + word, 1);
		createAccess(course, student, lesson);
		UUID part = createPart(teacher, lesson, "Part", 1);
		UUID visible = createGapFillItem(teacher, part, "Visible " + word, 1, 1, gap(word));
		UUID hidden = createGapFillItem(teacher, part, "Hidden " + word, 2, 1, gap(word));
		UUID theory = createItem(teacher, part, "theory", allTypePayloads().get("theory"), 3, "Note " + word);
		UUID other = createGapFillItem(teacher, part, "Other " + word, 4, 1, gap(word));
		UUID closed = createLesson(teacher, course, "Closed " + word, 2);
		UUID shut = createGapFillItem(teacher, createPart(teacher, closed, "Part", 1), "Shut " + word, 1, 1,
				gap(word));
		hideItem(hidden);
		hideItem(theory);
		hideItem(shut);
		return new Refusals(course, visible, hidden, theory, shut,
				createHomework(teacher, course, student, other));
	}

	private static String itemIds(UUID... ids) {
		List<String> quoted = new ArrayList<>();
		for (UUID id : ids) {
			quoted.add("\"" + id + "\"");
		}
		return "{\"itemIds\": [" + String.join(", ", quoted) + "]}";
	}

	private static void assertCode(Response response, int status, String code) {
		assertEquals(status, response.statusCode(), response.asString());
		assertEquals(code, response.jsonPath().getString("code"), response.asString());
	}

	@Test
	@DisplayName("[homework/R3-S10] A teacher-only item is refused")
	void aTeacherOnlyItemIsRefused() {
		// given a student of teacher A with an English and a Russian course, each with hidden items and a new homework
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID student = createUser("STUDENT", "Anna Smith", "anna@example.com", "student-pass-1", true);
		assignStudent(teacher, student);
		List<Refusals> courses = List.of(
				refusals(teacher, student, "English B1", "en", "cat"),
				refusals(teacher, student, "Литература 9 класс", "ru", "кот"));
		Rows before = rows();
		List<String> items = itemSnapshot();
		TestClient client = loggedInAs("a@example.com");

		// when teacher A creates with a hidden item and adds one, and does both with the hidden item of a closed lesson
		List<Executable> checks = new ArrayList<>();
		for (Refusals c : courses) {
			String path = homeworkPath(c.course(), student);
			Response mixed = client.post(path, itemIds(c.visible(), c.hidden()));
			Response theory = client.post(path, itemIds(c.theory()));
			Response added = client.put(homeworkItemPath(c.course(), student, c.homework(), c.hidden()));
			Response shut = client.post(path, itemIds(c.shut()));
			Response addedTheory = client.put(homeworkItemPath(c.course(), student, c.homework(), c.theory()));
			Response addedShut = client.put(homeworkItemPath(c.course(), student, c.homework(), c.shut()));

			// then a hidden item of an open lesson is 409 ITEM_TEACHER_ONLY, of a closed one 409 LESSON_NOT_OPEN
			checks.add(() -> assertCode(mixed, 409, "ITEM_TEACHER_ONLY"));
			checks.add(() -> assertCode(theory, 409, "ITEM_TEACHER_ONLY"));
			checks.add(() -> assertCode(added, 409, "ITEM_TEACHER_ONLY"));
			checks.add(() -> assertCode(shut, 409, "LESSON_NOT_OPEN"));
			checks.add(() -> assertCode(addedTheory, 409, "ITEM_TEACHER_ONLY"));
			checks.add(() -> assertCode(addedShut, 409, "LESSON_NOT_OPEN"));
		}
		// and nothing is stored or changed
		checks.add(() -> assertEquals(before, rows()));
		checks.add(() -> assertEquals(items, itemSnapshot()));
		assertAll(checks);
	}

	@Test
	@DisplayName("[homework/R4-S6] A completed homework leaves teacher-only items out")
	void aCompletedHomeworkLeavesTeacherOnlyItemsOut() {
		// given a completed English homework with two answered items, one then hidden
		Setup setup = englishSetup();
		UUID shown = answeredItem(setup, "Visible task");
		UUID hidden = answeredItem(setup, "Secret task");
		UUID english = homeworkOf(setup.teacher(), setup.course(), setup.student(), "completed", shown, hidden);
		// and a completed Russian homework whose only answered item is then hidden
		UUID course = createCourse(setup.teacher(), "Литература 9 класс", "ru", null);
		assignCourse(course, setup.student());
		UUID lesson = createLesson(setup.teacher(), course, "Сказки", 1);
		createAccess(course, setup.student(), lesson);
		UUID secret = createGapFillItem(setup.teacher(), createPart(setup.teacher(), lesson, "Часть", 1),
				"Тайное задание", 1, 1, gap("кот"));
		createAnswer(setup.student(), secret, "correct", "[\"кот\"]");
		UUID russian = homeworkOf(setup.teacher(), course, setup.student(), "completed", secret);
		hideItem(hidden);
		hideItem(secret);
		TestClient anna = loggedInAs("anna@example.com");

		// when the student lists their homework and reads both
		Response list = listHomework(anna);
		Response first = readHomework(anna, english);
		Response second = readHomework(anna, russian);

		// then the English one has one item and counts 1, and the Russian one is listed and read empty
		JsonNode entries = okList(list, 2);
		Map<String, List<Integer>> counts = new java.util.HashMap<>();
		for (JsonNode entry : entries) {
			counts.put(entry.get("id").asString(),
					List.of(entry.get("itemCount").asInt(), entry.get("answeredCount").asInt()));
		}
		JsonNode one = okHomework(first).get("items");
		JsonNode none = okHomework(second).get("items");
		assertAll(
				() -> assertEquals(Map.of(english.toString(), List.of(1, 1), russian.toString(), List.of(0, 0)),
						counts),
				() -> assertEquals(1, one.size(), one.toString()),
				() -> assertEquals(shown.toString(), one.get(0).get("id").asString()),
				() -> assertEquals(0, none.size(), none.toString()),
				// and no hidden title appears
				() -> {
					for (Response response : List.of(list, first, second)) {
						assertFalse(response.asString().contains("Secret task"), response.asString());
						assertFalse(response.asString().contains("Тайное задание"), response.asString());
					}
				});
	}

	@Test
	@DisplayName("[homework/R7-S10] The teacher still reads a hidden item of a completed homework, marked")
	void theTeacherStillReadsAHiddenItemOfACompletedHomeworkMarked() {
		// given a completed homework with an answered and an unanswered item, both then hidden
		Setup setup = englishSetup();
		UUID answered = answeredItem(setup, "Answered");
		UUID unanswered = item(setup, "Unanswered");
		UUID homework = homeworkOf(setup.teacher(), setup.course(), setup.student(), "completed", answered,
				unanswered);
		hideItem(answered);
		hideItem(unanswered);
		TestClient teacher = loggedInAs("a@example.com");

		// when the teacher reads the homework
		Response response = teacher.get(homeworkPath(setup.course(), setup.student(), homework));

		// then it holds both items with their R1 properties
		assertEquals(200, response.statusCode(), response.asString());
		JsonNode items = tree(response).get("items");
		assertEquals(2, items.size(), items.toString());
		JsonNode first = items.get(0);
		JsonNode second = items.get(1);
		List<Executable> checks = new ArrayList<>();
		for (JsonNode entry : List.of(first, second)) {
			checks.add(() -> assertEquals(new java.util.TreeSet<>(HOMEWORK_READ_ITEM_KEYS), keysOf(entry)));
			checks.add(() -> assertEquals(setup.lesson().toString(), entry.get("lessonId").asString()));
			checks.add(() -> assertEquals("gap-fill", entry.get("type").asString()));
		}
		checks.add(() -> assertEquals(answered.toString(), first.get("itemId").asString()));
		checks.add(() -> assertEquals("Answered", first.get("title").asString()));
		checks.add(() -> assertEquals(unanswered.toString(), second.get("itemId").asString()));
		checks.add(() -> assertEquals("Unanswered", second.get("title").asString()));
		// and the answered one's answer has teacherOnly true and the unanswered one's answer is null
		checks.add(() -> assertTrue(first.get("answer").path("teacherOnly").isBoolean(), first.toString()));
		checks.add(() -> assertTrue(first.get("answer").path("teacherOnly").asBoolean(), first.toString()));
		checks.add(() -> assertTrue(second.get("answer").isNull(), second.toString()));
		assertAll(checks);
	}

	@Test
	@DisplayName("[api-errors/R2-S8] A teacher-only refusal names the item only on the homework create")
	void aTeacherOnlyRefusalNamesTheItemOnlyOnTheHomeworkCreate() {
		// given a student with an open lesson with a visible and a hidden item, a new homework and an active session
		Setup setup = englishSetup();
		UUID visible = item(setup, "Visible");
		UUID hidden = item(setup, "Hidden");
		UUID homework = homeworkOf(setup.teacher(), setup.course(), setup.student(), "new", item(setup, "Other"));
		hideItem(hidden);
		UUID session = UUID.randomUUID();
		jdbc.sql("""
				insert into live_sessions (id, teacher_id, course_id, lesson_id, started_at)
				values (:id, :teacher, :course, :lesson, :now)
				""")
				.param("id", session)
				.param("teacher", setup.teacher())
				.param("course", setup.course())
				.param("lesson", setup.lesson())
				.param("now", Timestamp.from(Instant.now(clock)))
				.update();
		TestClient teacher = loggedInAs("a@example.com");

		// when the teacher creates a homework with it, adds it and follows it
		Response create = teacher.post(homeworkPath(setup.course(), setup.student()), itemIds(visible, hidden));
		Response add = teacher.put(homeworkItemPath(setup.course(), setup.student(), homework, hidden));
		Response follow = teacher.put("/api/teacher/live-sessions/" + session + "/state",
				"{\"partId\": \"" + setup.part() + "\", \"itemId\": \"" + hidden + "\"}");

		// then all are 409 ITEM_TEACHER_ONLY and only the create has errors
		assertAll(
				() -> assertCode(create, 409, "ITEM_TEACHER_ONLY"),
				() -> assertEquals(List.of(Map.of("field", "itemIds[1]", "code", "ITEM_TEACHER_ONLY")),
						create.jsonPath().getList("errors")),
				() -> assertPlainError(add, 409, "ITEM_TEACHER_ONLY"),
				() -> assertPlainError(follow, 409, "ITEM_TEACHER_ONLY"));
	}
}
