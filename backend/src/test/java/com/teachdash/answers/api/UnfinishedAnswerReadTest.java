package com.teachdash.answers.api;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

import com.teachdash.answers.support.AnswerUnitApiTest;
import com.teachdash.answers.support.UnfinishedAnswers;
import com.teachdash.support.TestClient;

/** answers R26: what the student and the teacher read of the unfinished answers of a lesson. */
class UnfinishedAnswerReadTest extends AnswerUnitApiTest {

	private static final Set<String> STUDENT_KEYS = Set.of("itemId", "answer", "savedAt", "itemChanged");

	private static final Set<String> TEACHER_KEYS = Set.of("itemId", "answer", "savedAt", "itemChanged", "item");

	private static final String SECRET = "zqstored";

	private UnfinishedAnswers unfinished() {
		return new UnfinishedAnswers(jdbc, clock);
	}

	private static Response studentRead(TestClient client, Object course, Object lesson) {
		return client.get(UnfinishedAnswers.studentReadPath(course, lesson));
	}

	private static Response teacherRead(TestClient client, Object course, Object student, Object lesson) {
		return client.get(UnfinishedAnswers.teacherReadPath(course, student, lesson));
	}

	private void setPosition(UUID item, int position) {
		jdbc.sql("update items set position = :position where id = :item")
				.param("position", position)
				.param("item", item)
				.update();
	}

	private void close(UUID course, UUID student, UUID lesson) {
		jdbc.sql(
				"delete from lesson_access where course_id = :course and student_id = :student and lesson_id = :lesson")
				.param("course", course)
				.param("student", student)
				.param("lesson", lesson)
				.update();
	}

	private static List<String> itemIds(JsonNode entries) {
		return entries.valueStream().map(entry -> entry.get("itemId").asString()).toList();
	}

	private static List<String> ids(UUID... items) {
		return List.of(items).stream().map(UUID::toString).toList();
	}

	private static List<JsonNode> values(JsonNode entries) {
		return entries.valueStream().map(entry -> entry.get("answer")).toList();
	}

	/** The entry holds exactly the keys, and the value and time of the student's stored row. */
	private void assertStored(JsonNode entry, Set<String> keys, UUID student, UUID item, boolean itemChanged) {
		assertEquals(keys, names(entry), entry.toString());
		assertEquals(item.toString(), entry.get("itemId").asString());
		assertEquals(json(unfinished().row(student, item).answer()), entry.get("answer"));
		assertEquals(unfinished().row(student, item).savedAt(),
				OffsetDateTime.parse(entry.get("savedAt").asString()).toInstant());
		assertEquals(itemChanged, entry.get("itemChanged").asBoolean(), entry.toString());
	}

	@Test
	@DisplayName("[answers/R26-S1] The student reads own unfinished answers in lesson order")
	void theStudentReadsOwnUnfinishedAnswersInLessonOrder() {
		// given "Анна Иванова" with an open Russian lesson of two parts, three items with her rows and one with none
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		Open open = openGapFillFor(teacher, "Русский язык", "ru", null, "Анна Иванова", "anna@example.com",
				"Первый", gap("эталон-один"));
		UUID empty = createGapFillItem(teacher, open.part(), "Пустой", 2, 1, gap("эталон-два"));
		UUID secondPart = createPart(teacher, open.lesson(), "Вторая", 2);
		UUID one = createGapFillItem(teacher, secondPart, "Один", 3, 1, gap("эталон-три"));
		UUID other = createGapFillItem(teacher, secondPart, "Другой", 4, 1, gap("эталон-три"));
		// with the positions given so that lesson order is never the order by id: the larger id of the two is first
		boolean oneIsLarger = one.toString().compareTo(other.toString()) > 0;
		UUID second = oneIsLarger ? one : other;
		UUID third = oneIsLarger ? other : one;
		setPosition(second, 1);
		setPosition(third, 2);
		// and another student's row for each of the items
		UUID boris = anotherOpenStudent(open, "Борис", "boris@example.com");
		for (UUID item : List.of(open.item(), empty, second, third)) {
			unfinished().insert(boris, item, "[\"чужое\"]");
		}
		testClock().advance(Duration.ofMinutes(1));
		unfinished().insert(open.student(), third, "[\"сон\"]");
		testClock().advance(Duration.ofMinutes(1));
		unfinished().insert(open.student(), second, "[\"дом\"]");
		testClock().advance(Duration.ofMinutes(1));
		unfinished().insert(open.student(), open.item(), "[\"кот\"]");
		// and the second item then edited in its title
		loggedInAs("a@example.com").patch(itemUrl(open.course(), open.lesson(), secondPart, second),
				editBody(1, "Новое название", gapFillPayload(gap("эталон-три"))))
				.then()
				.statusCode(200);
		TestClient anna = loggedInAs("anna@example.com");

		// when she reads the unfinished answers of the lesson
		Response read = studentRead(anna, open.course(), open.lesson());

		// then it is 200 with no-store and three entries in part and item order
		JsonNode entries = okEntries(read, 3);
		assertEquals(ids(open.item(), second, third), itemIds(entries));
		// and each is exactly {itemId, answer, savedAt, itemChanged} with her stored value and time, changed for the edited one
		assertAll(
				() -> assertStored(entries.get(0), STUDENT_KEYS, open.student(), open.item(), false),
				() -> assertStored(entries.get(1), STUDENT_KEYS, open.student(), second, true),
				() -> assertStored(entries.get(2), STUDENT_KEYS, open.student(), third, false),
				() -> assertEquals(List.of(json("[\"кот\"]"), json("[\"дом\"]"), json("[\"сон\"]")), values(entries)),
				// and no property holds an accepted answer
				() -> assertFalse(entries.toString().contains("эталон"), entries.toString()));
	}

	@Test
	@DisplayName("[answers/R26-S2] Teacher-only and hidden items are not in the student read")
	void teacherOnlyAndHiddenItemsAreNotInTheStudentRead() {
		// given unfinished rows for a visible item, a teacher-only item and an item of a hidden part
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID teacherOnly = createGapFillItem(open.teacher(), open.part(), "Teacher only", 2, 1, gap("cat"));
		UUID hiddenPart = createPart(open.teacher(), open.lesson(), "Hidden", 2);
		UUID hidden = createGapFillItem(open.teacher(), hiddenPart, "Hidden item", 1, 1, gap("cat"));
		hideItem(teacherOnly);
		hidePart(hiddenPart);
		UUID boris = anotherOpenStudent(open, "Boris", "boris@example.com");
		for (UUID item : List.of(open.item(), teacherOnly, hidden)) {
			unfinished().insert(open.student(), item, "[\"anna\"]");
			unfinished().insert(boris, item, "[\"boris\"]");
		}
		TestClient anna = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");

		// when the student reads, and teacher A reads them
		Response asStudent = studentRead(anna, open.course(), open.lesson());
		Response asTeacher = teacherRead(teacher, open.course(), open.student(), open.lesson());

		// then the student gets the visible one only
		JsonNode mine = okEntries(asStudent, 1);
		assertEquals(ids(open.item()), itemIds(mine));
		assertEquals(List.of(json("[\"anna\"]")), values(mine));
		// and the teacher all three
		JsonNode all = okEntries(asTeacher, 3);
		assertEquals(ids(open.item(), teacherOnly, hidden), itemIds(all));
		assertEquals(List.of(json("[\"anna\"]"), json("[\"anna\"]"), json("[\"anna\"]")), values(all));
	}

	@Test
	@DisplayName("[answers/R26-S3] The teacher reads with the current item in an open and a closed lesson")
	void theTeacherReadsWithTheCurrentItemInAnOpenAndAClosedLesson() {
		// given teacher A with "Anna" and unfinished rows in an open lesson and in a lesson closed after the save
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID edited = createGapFillItem(open.teacher(), open.part(), "Before", 2, 1, gap("dog"));
		UUID shutLesson = createLesson(open.teacher(), open.course(), "Shut", 2);
		createAccess(open.course(), open.student(), shutLesson);
		UUID shutItem = createGapFillItem(open.teacher(), createPart(open.teacher(), shutLesson, "Part", 1),
				"Shut item", 1, 1, gap("owl"));
		// and another student's row for each of these items
		UUID boris = anotherOpenStudent(open, "Boris", "boris@example.com");
		for (UUID item : List.of(open.item(), edited, shutItem)) {
			unfinished().insert(boris, item, "[\"boris\"]");
		}
		unfinished().insert(open.student(), open.item(), "[\"anna one\"]");
		unfinished().insert(open.student(), edited, "[\"anna two\"]");
		unfinished().insert(open.student(), shutItem, "[\"anna three\"]");
		close(open.course(), open.student(), shutLesson);
		// and one item then edited in its payload and title
		TestClient teacher = loggedInAs("a@example.com");
		teacher.patch(itemUrl(open.course(), open.lesson(), open.part(), edited),
				editBody(1, "After", gapFillPayload(gap("wolf"))))
				.then()
				.statusCode(200);

		// when teacher A reads both lessons
		Response openRead = teacherRead(teacher, open.course(), open.student(), open.lesson());
		Response shutRead = teacherRead(teacher, open.course(), open.student(), shutLesson);

		// then there is one entry per item, holding Anna's value only
		JsonNode openEntries = okEntries(openRead, 2);
		JsonNode shutEntries = okEntries(shutRead, 1);
		assertEquals(ids(open.item(), edited), itemIds(openEntries));
		assertEquals(ids(shutItem), itemIds(shutEntries));
		assertEquals(List.of(json("[\"anna one\"]"), json("[\"anna two\"]")), values(openEntries));
		assertEquals(List.of(json("[\"anna three\"]")), values(shutEntries));
		// and each is exactly {itemId, answer, savedAt, itemChanged, item} with the item as it is now, changed for the edited one
		assertAll(
				() -> assertCurrent(openEntries.get(0), open.student(), open.item(), false, "Cats"),
				() -> assertCurrent(openEntries.get(1), open.student(), edited, true, "After"),
				() -> assertCurrent(shutEntries.get(0), open.student(), shutItem, false, "Shut item"));
	}

	/** The teacher entry: exact keys (so no marks and no accepted answers), the stored row and the current item. */
	private void assertCurrent(JsonNode entry, UUID student, UUID item, boolean itemChanged, String title) {
		assertStored(entry, TEACHER_KEYS, student, item, itemChanged);
		JsonNode current = entry.get("item");
		assertEquals(Set.of("type", "title", "payload"), names(current));
		assertEquals("gap-fill", current.get("type").asString());
		assertEquals(title, current.get("title").asString());
		assertEquals(storedPayload(item), current.get("payload"));
	}

	@Test
	@DisplayName("[answers/R26-S4] Nothing to show is an empty list")
	void nothingToShowIsAnEmptyList() {
		// given a student with three open lessons and no unfinished row: one with a visible item, while another student has a row for it, one with no part, and one with only a teacher-only item and an item of a hidden part
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID empty = createLesson(open.teacher(), open.course(), "Empty", 2);
		createAccess(open.course(), open.student(), empty);
		UUID hiddenOnly = createLesson(open.teacher(), open.course(), "Hidden only", 3);
		createAccess(open.course(), open.student(), hiddenOnly);
		UUID teacherOnly = createGapFillItem(open.teacher(), createPart(open.teacher(), hiddenOnly, "Shown", 1),
				"Teacher only", 1, 1, gap("cat"));
		hideItem(teacherOnly);
		UUID hiddenPart = createPart(open.teacher(), hiddenOnly, "Hidden", 2);
		createGapFillItem(open.teacher(), hiddenPart, "Hidden item", 1, 1, gap("cat"));
		hidePart(hiddenPart);
		UUID boris = anotherOpenStudent(open, "Boris", "boris@example.com");
		unfinished().insert(boris, open.item(), "[\"boris\"]");
		TestClient anna = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");

		// when the student and teacher A read each lesson
		Response asStudent = studentRead(anna, open.course(), open.lesson());
		Response asTeacher = teacherRead(teacher, open.course(), open.student(), open.lesson());
		Response emptyAsStudent = studentRead(anna, open.course(), empty);
		Response emptyAsTeacher = teacherRead(teacher, open.course(), open.student(), empty);
		Response hiddenAsStudent = studentRead(anna, open.course(), hiddenOnly);
		Response hiddenAsTeacher = teacherRead(teacher, open.course(), open.student(), hiddenOnly);

		// then all six are 200 []
		assertAll(
				() -> okEntries(asStudent, 0),
				() -> okEntries(asTeacher, 0),
				() -> okEntries(emptyAsStudent, 0),
				() -> okEntries(emptyAsTeacher, 0),
				() -> okEntries(hiddenAsStudent, 0),
				() -> okEntries(hiddenAsTeacher, 0));
	}

	/** A lesson with one item and the student's unfinished row on it, open for the student. */
	private UUID lessonWithRow(UUID teacher, UUID course, UUID student, int position) {
		UUID lesson = createLesson(teacher, course, "Lesson " + position, position);
		createAccess(course, student, lesson);
		UUID item = createGapFillItem(teacher, createPart(teacher, lesson, "Part", 1), "Item", 1, 1, gap("cat"));
		unfinished().insert(student, item, "[\"" + SECRET + "\"]");
		return lesson;
	}

	@Test
	@DisplayName("[answers/R26-S5] Misses and roles of the reads")
	void missesAndRolesOfTheReads() {
		// given teacher A with a student, an open and a closed lesson, each with an unfinished row
		UUID teacherA = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacherA, "English B1", "en", "en");
		UUID anna = assignedStudent(teacherA, course, "Anna", "anna@example.com");
		UUID lesson = lessonWithRow(teacherA, course, anna, 1);
		UUID shut = lessonWithRow(teacherA, course, anna, 2);
		close(course, anna, shut);
		// and an unassigned student of A, and a student to be removed with a row
		UUID vera = teacherStudent(teacherA, "Вера", "vera@example.com");
		UUID gleb = assignedStudent(teacherA, course, "Глеб", "gleb@example.com");
		createAccess(course, gleb, lesson);
		unfinished().insert(gleb, jdbc.sql("""
				select i.id from items i join parts p on p.id = i.part_id where p.lesson_id = :lesson
				""").param("lesson", lesson).query(UUID.class).single(), "[\"" + SECRET + "\"]");
		// and teacher B with a course, a lesson, a student and an unfinished row
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		UUID grammar = createCourse(teacherB, "Грамматика", "ru", null);
		UUID boris = assignedStudent(teacherB, grammar, "Борис", "boris@example.com");
		UUID verb = lessonWithRow(teacherB, grammar, boris, 1);
		TestClient annaClient = loggedInAs("anna@example.com");
		TestClient glebClient = loggedInAs("gleb@example.com");
		TestClient a = loggedInAs("a@example.com");
		TestClient admin = loggedInAdmin();
		TestClient visitor = newClient();
		a.delete("/api/teacher/students/" + gleb).then().statusCode(204);

		// when the student reads the closed, an unknown and B's lessons, and teacher A reads what is not theirs
		List<Response> studentMisses = new ArrayList<>();
		studentMisses.add(studentRead(annaClient, course, shut));
		studentMisses.add(studentRead(annaClient, course, UUID.randomUUID()));
		studentMisses.add(studentRead(annaClient, UUID.randomUUID(), lesson));
		studentMisses.add(studentRead(annaClient, grammar, verb));
		studentMisses.add(studentRead(annaClient, course, verb));
		studentMisses.add(studentRead(annaClient, grammar, lesson));
		studentMisses.add(studentRead(glebClient, course, lesson));
		List<Response> teacherMisses = new ArrayList<>();
		teacherMisses.add(teacherRead(a, grammar, boris, verb));
		teacherMisses.add(teacherRead(a, grammar, anna, lesson));
		teacherMisses.add(teacherRead(a, course, anna, verb));
		teacherMisses.add(teacherRead(a, course, boris, lesson));
		teacherMisses.add(teacherRead(a, course, vera, lesson));
		teacherMisses.add(teacherRead(a, course, gleb, lesson));
		teacherMisses.add(teacherRead(a, course, anna, UUID.randomUUID()));
		for (String malformed : List.of("abc", "123")) {
			studentMisses.add(studentRead(annaClient, malformed, lesson));
			studentMisses.add(studentRead(annaClient, course, malformed));
			teacherMisses.add(teacherRead(a, malformed, anna, lesson));
			teacherMisses.add(teacherRead(a, course, malformed, lesson));
			teacherMisses.add(teacherRead(a, course, anna, malformed));
		}
		// and the misses of answers R8 and R9, to compare with
		Response studentReference = studentReads(annaClient, course, UUID.randomUUID());
		Response teacherReference = teacherReads(a, course, anna, UUID.randomUUID());
		// and the admin and each wrong role send both reads, and the client sends both
		List<Response> wrongRole = List.of(
				studentRead(admin, course, lesson), teacherRead(admin, course, anna, lesson),
				studentRead(a, course, lesson), teacherRead(annaClient, course, anna, lesson));
		List<Response> noSession = List.of(
				studentRead(visitor, course, lesson), teacherRead(visitor, course, anna, lesson));
		Response ownStudent = studentRead(annaClient, course, lesson);
		Response ownTeacher = teacherRead(a, course, anna, lesson);

		// then every miss is the identical 404 of R8 and R9 with no value in it
		List<Executable> checks = new ArrayList<>();
		studentMisses.forEach(miss -> checks.add(() -> assertSameMiss(studentReference, miss)));
		teacherMisses.forEach(miss -> checks.add(() -> assertSameMiss(teacherReference, miss)));
		// and the wrong role is 403 and the client 401
		wrongRole.forEach(response -> checks.add(() -> {
			assertForbidden(response);
			response.then().body(not(containsString(SECRET)));
		}));
		noSession.forEach(response -> checks.add(() -> {
			assertUnauthenticated(response);
			response.then().body(not(containsString(SECRET)));
		}));
		// and the entitled reads show the values, so the misses hid something
		checks.add(() -> assertEquals(List.of(json("[\"" + SECRET + "\"]")), values(okEntries(ownStudent, 1))));
		checks.add(() -> assertEquals(List.of(json("[\"" + SECRET + "\"]")), values(okEntries(ownTeacher, 1))));
		assertAll(checks);
	}

	private static void assertSameMiss(Response reference, Response miss) {
		assertHidden(miss);
		assertEquals(bodyOf(reference), bodyOf(miss));
		assertFalse(miss.asString().contains(SECRET), miss.asString());
	}

	@Test
	@DisplayName("[answers/R26-S6] After a submit an empty unit of the unfinished value stands for the stored one")
	void afterASubmitAnEmptyUnitStandsForTheStoredOne() {
		// given a two-gap item with an unfinished row ["кот", "до"] and no answer, and another student's row
		Open open = openGapFill("Anna", "anna@example.com", gap("кот"), gap("дом"));
		unfinished().insert(open.student(), open.item(), "[\"кот\",\"до\"]");
		UUID boris = anotherOpenStudent(open, "Boris", "boris@example.com");
		unfinished().insert(boris, open.item(), "[\"кит\",\"да\"]");
		TestClient anna = loggedInAs("anna@example.com");

		// when the student submits ["кот", ""] and reads the unfinished answers
		ok(submit(anna, open.course(), open.lesson(), open.item(), "кот", ""));
		Response read = studentRead(anna, open.course(), open.lesson());

		// then the entry's answer is ["", "до"] and the stored answer holds "кот"
		assertAll(
				() -> assertEquals(List.of(json("[\"\",\"до\"]")), values(okEntries(read, 1))),
				() -> assertEquals("кот", storedAnswer(open, open.item()).get(0).asString()));
	}
}
