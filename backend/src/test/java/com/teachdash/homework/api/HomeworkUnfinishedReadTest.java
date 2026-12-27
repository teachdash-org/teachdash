package com.teachdash.homework.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

import com.teachdash.answers.support.UnfinishedAnswers;
import com.teachdash.homework.support.HomeworkReviewApiTest;
import com.teachdash.support.TestClient;

/** homework R4 and R7: the unfinished answers in the homework reads of the student and of the teacher. */
class HomeworkUnfinishedReadTest extends HomeworkReviewApiTest {

	private UnfinishedAnswers unfinished() {
		return new UnfinishedAnswers(jdbc, clock);
	}

	/** A lesson of the setup, open for its student, holding one gap-fill item. */
	private UUID itemOfAnotherLesson(Setup setup, UUID lesson, String title) {
		createAccess(setup.course(), setup.student(), lesson);
		UUID part = createPart(setup.teacher(), lesson, "Part", 1);
		return createGapFillItem(setup.teacher(), part, title, 1, 1, gap("cat"));
	}

	/** A second student of the course with a different unfinished value for each item. */
	private void otherRows(Setup setup, List<UUID> items) {
		UUID boris = assignedStudent(setup.teacher(), setup.course(), "Boris", "boris@example.com");
		items.forEach(item -> unfinished().insert(boris, item, "[\"boris\"]"));
	}

	private void assertUnfinished(
			JsonNode unfinished,
			Set<String> keys,
			UUID student,
			UUID item,
			String answerJson,
			boolean itemChanged) {
		assertTrue(unfinished != null && unfinished.isObject(), "unfinished: " + unfinished);
		assertEquals(keys, names(unfinished), unfinished.toString());
		assertEquals(json(answerJson), unfinished.get("answer"));
		assertEquals(unfinished().row(student, item).savedAt(),
				OffsetDateTime.parse(unfinished.get("savedAt").asString()).toInstant());
		assertEquals(itemChanged, unfinished.get("itemChanged").asBoolean(), unfinished.toString());
	}

	private static void assertNullUnfinished(JsonNode item) {
		assertTrue(item.has("unfinished") && item.get("unfinished").isNull(), item.toString());
	}

	@Test
	@DisplayName("[homework/R4-S10] The student reads the unfinished answer of each available item")
	void theStudentReadsTheUnfinishedAnswerOfEachAvailableItem() {
		// given an on review homework of an item, a locked item with an answer, an item with no row and one of a closed lesson
		Setup setup = englishSetup();
		UUID anna = setup.student();
		UUID plain = item(setup, "Plain");
		UUID locked = answeredItem(setup, "Locked");
		UUID none = item(setup, "None");
		UUID shutLesson = createLesson(setup.teacher(), setup.course(), "Shut", 2);
		UUID shut = itemOfAnotherLesson(setup, shutLesson, "Shut item");
		UUID homework = homeworkWithStates(setup, "on review", List.of(plain, locked, none, shut), "todo", "done",
				"todo", "todo");
		// and another student's row for each of these items
		otherRows(setup, List.of(plain, locked, none, shut));
		TestClient student = loggedInAs("anna@example.com");
		JsonNode listBefore = okList(listHomework(student), 1);
		// and her rows for the first, the locked one and the one of the closed lesson
		unfinished().insert(anna, plain, "[\"anna plain\"]");
		testClock().advance(Duration.ofMinutes(1));
		unfinished().insert(anna, locked, "[\"anna locked\"]");
		unfinished().insert(anna, shut, "[\"anna shut\"]");
		closeLesson(setup.course(), anna, shutLesson);
		// and the locked item edited in its title
		loggedInAs("a@example.com")
				.patch(itemUrl(setup.course(), setup.lesson(), setup.part(), locked),
						editBody(1, "Renamed", gapFillPayload(gap("cat"))))
				.then()
				.statusCode(200);

		// when the student reads the homework
		Response read = readHomework(student, homework);
		Response list = listHomework(student);

		// then unfinished is exactly {answer, savedAt, itemChanged} with her own value for the first two
		read.then().statusCode(200);
		JsonNode items = tree(read).get("items");
		assertEquals(4, items.size());
		assertEquals(List.of(true, false),
				List.of(items.get(0).get("available").asBoolean(), items.get(3).get("available").asBoolean()));
		Set<String> keys = Set.of("answer", "savedAt", "itemChanged");
		assertAll(
				() -> assertUnfinished(items.get(0).get("unfinished"), keys, anna, plain, "[\"anna plain\"]", false),
				// and itemChanged is true for the edited one
				() -> assertUnfinished(items.get(1).get("unfinished"), keys, anna, locked, "[\"anna locked\"]", true),
				// and it is null for the item with no row and the item of the closed lesson
				() -> assertNullUnfinished(items.get(2)),
				() -> assertNullUnfinished(items.get(3)),
				// and the list counts are as with no rows
				() -> assertEquals(1, listBefore.get(0).get("answeredCount").asInt()),
				() -> assertEquals(listBefore, okList(list, 1)));
	}

	@Test
	@DisplayName("[homework/R7-S11] The teacher reads the unfinished answer of every item")
	void theTeacherReadsTheUnfinishedAnswerOfEveryItem() {
		// given a homework of an item, one of a closed lesson, a teacher-only item and an item with no row
		Setup setup = englishSetup();
		UUID anna = setup.student();
		UUID plain = item(setup, "Plain");
		UUID shutLesson = createLesson(setup.teacher(), setup.course(), "Shut", 2);
		UUID shut = itemOfAnotherLesson(setup, shutLesson, "Shut item");
		UUID teacherOnly = item(setup, "Teacher only");
		UUID none = item(setup, "None");
		UUID homework = homeworkOf(setup.teacher(), setup.course(), anna, "new", plain, shut, teacherOnly, none);
		// and another student's row for each of these items
		otherRows(setup, List.of(plain, shut, teacherOnly, none));
		// and her rows for the first three
		unfinished().insert(anna, plain, "[\"anna plain\"]");
		testClock().advance(Duration.ofMinutes(1));
		unfinished().insert(anna, shut, "[\"anna shut\"]");
		unfinished().insert(anna, teacherOnly, "[\"anna only\"]");
		closeLesson(setup.course(), anna, shutLesson);
		hideItem(teacherOnly);
		TestClient teacher = loggedInAs("a@example.com");
		// and the plain item edited in its payload and title after the save
		teacher.patch(itemUrl(setup.course(), setup.lesson(), setup.part(), plain),
				editBody(1, "Renamed", gapFillPayload(gap("wolf"))))
				.then()
				.statusCode(200);

		// when teacher A reads it, and then edits the new homework with PATCH
		Response read = teacher.get(homeworkPath(setup.course(), anna, homework));
		Response patched = patchJson(teacher, homeworkPath(setup.course(), anna, homework),
				"{\"title\": \"Week 1\", \"instruction\": null, \"dueDate\": null}");

		// then unfinished is exactly {answer, savedAt, itemChanged, item} with the current item and her value for three
		read.then().statusCode(200);
		JsonNode items = tree(read).get("items");
		assertEquals(List.of(plain, shut, teacherOnly, none).stream().map(UUID::toString).toList(),
				items.valueStream().map(i -> i.get("itemId").asString()).toList());
		assertAll(
				() -> assertCurrent(items.get(0), anna, plain, "[\"anna plain\"]", true, "Renamed"),
				() -> assertCurrent(items.get(1), anna, shut, "[\"anna shut\"]", false, "Shut item"),
				() -> assertCurrent(items.get(2), anna, teacherOnly, "[\"anna only\"]", false, "Teacher only"),
				// and null for the fourth
				() -> assertNullUnfinished(items.get(3)),
				// and the PATCH answers items with no unfinished
				() -> {
					patched.then().statusCode(200);
					JsonNode answered = tree(patched).get("items");
					assertEquals(4, answered.size());
					for (JsonNode item : answered) {
						assertEquals(HOMEWORK_ITEM_KEYS, keysOf(item));
					}
				});
	}

	/** The unfinished entry of a teacher's homework item, with the item as it is now. */
	private void assertCurrent(
			JsonNode homeworkItem,
			UUID student,
			UUID item,
			String answerJson,
			boolean itemChanged,
			String title) {
		JsonNode unfinished = homeworkItem.get("unfinished");
		assertUnfinished(unfinished, Set.of("answer", "savedAt", "itemChanged", "item"), student, item, answerJson,
				itemChanged);
		JsonNode current = unfinished.get("item");
		assertEquals(Set.of("type", "title", "payload"), names(current));
		assertEquals("gap-fill", current.get("type").asString());
		assertEquals(title, current.get("title").asString());
		assertEquals(storedPayload(item), current.get("payload"));
	}
}
