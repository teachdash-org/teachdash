package com.teachdash.homework.api;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.homework.support.HomeworkApiTest;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** homework R1: the teacher creates, lists and reads a homework of one own student. */
class HomeworkCreateApiTest extends HomeworkApiTest {

	@Test
	@DisplayName("[homework/R1-S1] A homework is created with title, instruction, due date and items of two lessons, in en and ru")
	void aHomeworkIsCreatedWithAllFields() {
		// given teacher A with the courses "English B1" and "Литература 9 класс", Anna assigned to both
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		createCourse(teacher, "Литература 9 класс", "ru", "ru");
		UUID anna = assignedStudent(teacher, course, "Anna Smith", "anna@example.com");
		// and the lessons "Greetings" and "Урок два" open for her with a gap-fill and a voice-recording item
		UUID greetings = createLesson(teacher, course, "Greetings", 1);
		UUID lessonTwo = createLesson(teacher, course, "Урок два", 2);
		createAccess(course, anna, greetings);
		createAccess(course, anna, lessonTwo);
		UUID fill = createGapFillItem(teacher, createPart(teacher, greetings, "Hello", 1), "Fill the gaps", 1, 1,
				gap("cat"));
		UUID voice = createItem(teacher, createPart(teacher, lessonTwo, "Говорим", 1), "voice-recording",
				VOICE_NO_TEXT, 1, "Скажи привет");
		Instant now = Instant.now(clock);
		TestClient client = loggedInAs("a@example.com");

		// when teacher A creates the homework
		Response response = postJson(client, homeworkPath(course, anna), """
				{"title": "Неделя 1", "instruction": "Do both, then say it aloud 🙂", "dueDate": "2026-03-20",
				 "itemIds": ["%s", "%s"]}
				""".formatted(voice, fill));

		// then the response is 201 with no-store and the exact homework
		response.then().statusCode(201).header("Cache-Control", containsString("no-store"));
		JsonNode body = tree(response);
		assertEquals(HOMEWORK_KEYS, keysOf(body));
		assertEquals("Неделя 1", body.get("title").asString());
		assertEquals("Do both, then say it aloud 🙂", body.get("instruction").asString());
		assertEquals("2026-03-20", body.get("dueDate").asString());
		assertEquals("new", body.get("status").asString());
		assertEquals(now, instantOf(body.get("createdAt")));
		for (String name : List.of("sentAt", "completedAt", "reviewComment", "reviewCommentAt")) {
			assertEquals(true, body.get(name).isNull(), name);
		}
		// and the items are in the order sent, each with exactly the item properties
		JsonNode items = body.get("items");
		assertEquals(2, items.size());
		assertEquals(HOMEWORK_ITEM_KEYS, keysOf(items.get(0)));
		assertEquals(voice.toString(), items.get(0).get("itemId").asString());
		assertEquals(lessonTwo.toString(), items.get(0).get("lessonId").asString());
		assertEquals("Урок два", items.get(0).get("lessonTitle").asString());
		assertEquals("voice-recording", items.get(0).get("type").asString());
		assertEquals("Скажи привет", items.get(0).get("title").asString());
		assertEquals("todo", items.get(0).get("state").asString());
		assertEquals(fill.toString(), items.get(1).get("itemId").asString());
		assertEquals(greetings.toString(), items.get(1).get("lessonId").asString());
		assertEquals("Greetings", items.get(1).get("lessonTitle").asString());
		assertEquals("gap-fill", items.get(1).get("type").asString());
		assertEquals("Fill the gaps", items.get(1).get("title").asString());
		assertEquals("todo", items.get(1).get("state").asString());
		// and the row holds teacher A, the course and Anna, null sent, completed and review columns
		assertEquals(1, readAllHomework().size());
		HomeworkRow row = readAllHomework().get(0);
		assertEquals(teacher, row.teacherId());
		assertEquals(course, row.courseId());
		assertEquals(anna, row.studentId());
		assertNull(row.sentAt());
		assertNull(row.completedAt());
		assertNull(row.reviewComment());
		assertNull(row.reviewCommentAt());
		// and the positions are in the order sent
		assertEquals(List.of(voice, fill), homeworkItemIds(row.id()));
		assertEquals(List.of(1, 2), readHomeworkItems(row.id()).stream().map(HomeworkItemRow::position).toList());
	}

	@Test
	@DisplayName("[homework/R1-S2] A homework with only itemIds has no title, instruction or due date, and creating it touches no answer")
	void aHomeworkWithOnlyItemIdsHasNoOptionalFields() {
		// given teacher A with a student, a lesson open for them with an answered gap-fill item and a photo item
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID student = assignedStudent(teacher, course, "Anna Smith", "anna@example.com");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		createAccess(course, student, lesson);
		UUID part = createPart(teacher, lesson, "Hello", 1);
		UUID answered = createGapFillItem(teacher, part, "Cats", 1, 1, gap("cat"));
		UUID photo = titledPhotoItem(teacher, part, 2, "Photo");
		createAnswer(student, answered, "correct", "[\"cat\"]");
		AnswerRow answerBefore = readAnswer(student, answered);
		TestClient client = loggedInAs("a@example.com");

		// when teacher A creates it with only itemIds and then with the same plus null title, instruction and due date
		Response first = postJson(client, homeworkPath(course, student),
				"{\"itemIds\": [\"%s\", \"%s\"]}".formatted(answered, photo));
		Response second = postJson(client, homeworkPath(course, student), """
				{"itemIds": ["%s", "%s"], "title": null, "instruction": null, "dueDate": null}
				""".formatted(answered, photo));

		// then the first is 201 with null title, instruction and due date, status new and two items
		first.then().statusCode(201);
		JsonNode body = tree(first);
		assertEquals(true, body.get("title").isNull());
		assertEquals(true, body.get("instruction").isNull());
		assertEquals(true, body.get("dueDate").isNull());
		assertEquals("new", body.get("status").asString());
		assertEquals(2, body.get("items").size());
		// and the second is 409 ITEM_IN_HOMEWORK at itemIds[0]
		second.then().statusCode(409);
		assertEquals("ITEM_IN_HOMEWORK", second.jsonPath().getString("code"));
		assertEquals(List.of(error("itemIds[0]", "ITEM_IN_HOMEWORK")), second.jsonPath().getList("errors"));
		// and the refused second request created no homework and the answer row is unchanged
		assertEquals(1, readAllHomework().size());
		assertEquals(List.of(answered, photo), homeworkItemIds(readAllHomework().get(0).id()));
		assertEquals(answerBefore, readAnswer(student, answered));
	}

	private record Case(
			String body,
			String field,
			String code) {
	}

	@Test
	@DisplayName("[homework/R1-S3] A body of the wrong shape is 400 with the field and the code, and creates nothing")
	void aBodyOfTheWrongShapeIsRefused() {
		// given teacher A with a student and a lesson open for them holding gap-fill items
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID student = assignedStudent(teacher, course, "Anna Smith", "anna@example.com");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		createAccess(course, student, lesson);
		UUID part = createPart(teacher, lesson, "Hello", 1);
		List<UUID> items = new ArrayList<>();
		for (int i = 1; i <= 5; i++) {
			items.add(createGapFillItem(teacher, part, "Item " + i, i, 1, gap("cat")));
		}
		UUID item = items.get(0);
		String ids = "\"itemIds\": [\"" + item + "\"]";
		List<UUID> fiftyOne = new ArrayList<>();
		for (int i = 0; i < 51; i++) {
			fiftyOne.add(UUID.randomUUID());
		}
		String fiftyOneIds = String.join(",", fiftyOne.stream().map(id -> "\"" + id + "\"").toList());
		String longTitle = "a".repeat(201);
		String longInstruction = "ё".repeat(2001);
		String manyEmoji = "😀".repeat(1001);
		List<Case> refused = List.of(
				new Case("{" + ids + ", \"title\": \"   \"}", "title", "REQUIRED"),
				new Case("{" + ids + ", \"title\": \"" + longTitle + "\"}", "title", "TOO_LONG"),
				new Case("{" + ids + ", \"instruction\": \"  \"}", "instruction", "REQUIRED"),
				new Case("{" + ids + ", \"instruction\": \"" + longInstruction + "\"}", "instruction", "TOO_LONG"),
				new Case("{" + ids + ", \"instruction\": \"" + manyEmoji + "\"}", "instruction", "TOO_LONG"),
				new Case("{" + ids + ", \"instruction\": \"a\\u0000b\"}", "instruction", "INVALID_FORMAT"),
				new Case("{" + ids + ", \"instruction\": 5}", "instruction", "INVALID_TYPE"),
				new Case("{" + ids + ", \"dueDate\": 20260320}", "dueDate", "INVALID_TYPE"),
				new Case("{" + ids + ", \"dueDate\": \"2026-13-01\"}", "dueDate", "INVALID_FORMAT"),
				new Case("{" + ids + ", \"dueDate\": \"2026-02-30\"}", "dueDate", "INVALID_FORMAT"),
				new Case("{" + ids + ", \"dueDate\": \"20.03.2026\"}", "dueDate", "INVALID_FORMAT"),
				new Case("{" + ids + ", \"dueDate\": \"+2026-03-20\"}", "dueDate", "INVALID_FORMAT"),
				new Case("{" + ids + ", \"dueDate\": \"12026-03-20\"}", "dueDate", "INVALID_FORMAT"),
				new Case("{" + ids + ", \"dueDate\": \"2026-3-5\"}", "dueDate", "INVALID_FORMAT"),
				new Case("{}", "itemIds", "REQUIRED"),
				new Case("{\"itemIds\": null}", "itemIds", "REQUIRED"),
				new Case("{\"itemIds\": []}", "itemIds", "REQUIRED"),
				new Case("{\"itemIds\": [" + fiftyOneIds + "]}", "itemIds", "TOO_LONG"),
				new Case("{\"itemIds\": [null]}", "itemIds[0]", "REQUIRED"),
				new Case("{\"itemIds\": [\"abc\"]}", "itemIds[0]", "INVALID_FORMAT"),
				new Case("{\"itemIds\": [\"1-1-1-1-1\"]}", "itemIds[0]", "INVALID_FORMAT"),
				new Case("{\"itemIds\": [\"" + item.toString().replace("-", "") + "\"]}", "itemIds[0]",
						"INVALID_FORMAT"),
				new Case("{\"itemIds\": [\"" + item + "\", \"" + item + "\"]}", "itemIds[1]", "INVALID_FORMAT"));
		// and three accepted bodies, each with an item of its own
		String maxTitle = "{\"itemIds\": [\"" + items.get(1) + "\"], \"title\": \"" + "ё".repeat(200) + "\"}";
		String maxInstruction = "{\"itemIds\": [\"" + items.get(2) + "\"], \"instruction\": \"" + "ё".repeat(2000)
				+ "\"}";
		String maxEmoji = "{\"itemIds\": [\"" + items.get(3) + "\"], \"instruction\": \"" + "😀".repeat(1000) + "\"}";
		TestClient client = loggedInAs("a@example.com");

		// when teacher A sends each body in turn
		List<Response> refusals = new ArrayList<>();
		for (Case c : refused) {
			refusals.add(postJson(client, homeworkPath(course, student), c.body()));
		}
		List<Response> accepted = List.of(
				postJson(client, homeworkPath(course, student), maxTitle),
				postJson(client, homeworkPath(course, student), maxInstruction),
				postJson(client, homeworkPath(course, student), maxEmoji));

		// then each refused body is 400 with exactly its one error and no echo of a sent value
		for (int i = 0; i < refused.size(); i++) {
			Case c = refused.get(i);
			assertErrors(refusals.get(i), List.of(error(c.field(), c.code())), "20.03.2026", "abc", "12026",
					"2026-3-5");
		}
		// and the three accepted bodies are 201
		for (Response response : accepted) {
			response.then().statusCode(201);
		}
		// and no refused body created a row
		assertEquals(3, countHomework());
		assertEquals(3, countHomeworkItems());
	}

	@Test
	@DisplayName("[homework/R1-S4] The list holds only this student's homework of this course, newest first")
	void theListHoldsOnlyThisStudentsHomeworkNewestFirst() {
		// given teacher A with Anna, Boris and Вера, the courses "English B1" and "English B2", Anna and Boris in both
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID b1 = createCourse(teacher, "English B1", "en", "en");
		UUID b2 = createCourse(teacher, "English B2", "en", "en");
		UUID anna = assignedStudent(teacher, b1, "Anna", "anna@example.com");
		assignCourse(b2, anna);
		UUID boris = assignedStudent(teacher, b1, "Boris", "boris@example.com");
		assignCourse(b2, boris);
		UUID vera = assignedStudent(teacher, b1, "Вера", "vera@example.com");
		UUID itemB1 = anItem(teacher, b1);
		UUID itemB1Second = anItem(teacher, b1);
		UUID itemB2 = anItem(teacher, b2);
		Instant noon = Instant.parse("2026-03-10T12:00:00Z");
		Instant eleven = noon.minus(1, ChronoUnit.HOURS);
		Instant ten = noon.minus(2, ChronoUnit.HOURS);
		// and Anna's homework in B1 at 10:00 (titled, with a due date), 11:00 and two at 12:00
		UUID first = createHomework(UUID.randomUUID(), teacher, b1, anna, "Неделя 1", null, "2026-03-20", "new", ten,
				itemB1, itemB1Second);
		UUID second = createHomework(UUID.randomUUID(), teacher, b1, anna, null, null, null, "new", eleven, itemB1);
		UUID tieHigh = createHomework(UUID.fromString("00000000-0000-0000-0000-000000000002"), teacher, b1, anna,
				null, null, null, "new", noon, itemB1);
		UUID tieLow = createHomework(UUID.fromString("00000000-0000-0000-0000-000000000001"), teacher, b1, anna,
				null, null, null, "new", noon, itemB1);
		// and one of Anna in B2 and one of Boris in B1
		createHomework(UUID.randomUUID(), teacher, b2, anna, null, null, null, "new", noon, itemB2);
		createHomework(UUID.randomUUID(), teacher, b1, boris, null, null, null, "new", noon, itemB1);
		TestClient client = loggedInAs("a@example.com");

		// when teacher A lists Anna's homework in B1 and Вера's
		Response annas = client.get(homeworkPath(b1, anna));
		Response veras = client.get(homeworkPath(b1, vera));

		// then Anna's is 200 with no-store and four exact entries, newest first, ties by id
		annas.then().statusCode(200).header("Cache-Control", containsString("no-store"));
		JsonNode entries = tree(annas);
		assertEquals(4, entries.size());
		for (JsonNode entry : entries) {
			assertEquals(HOMEWORK_LIST_KEYS, keysOf(entry));
		}
		assertEquals(List.of(tieLow.toString(), tieHigh.toString(), second.toString(), first.toString()),
				List.of(entries.get(0).get("id").asString(), entries.get(1).get("id").asString(),
						entries.get(2).get("id").asString(), entries.get(3).get("id").asString()));
		// and the oldest holds its title, due date, status and item count
		assertEquals("Неделя 1", entries.get(3).get("title").asString());
		assertEquals("2026-03-20", entries.get(3).get("dueDate").asString());
		assertEquals("new", entries.get(3).get("status").asString());
		assertEquals(2, entries.get(3).get("itemCount").asInt());
		assertEquals(ten, instantOf(entries.get(3).get("createdAt")));
		// and Вера's is 200 with an empty array
		veras.then().statusCode(200);
		assertEquals(0, tree(veras).size());
	}

	@Test
	@DisplayName("[homework/R1-S5] One homework is read with its items in order, with lesson and item titles in ru")
	void oneHomeworkIsReadWithItsItemsInOrder() {
		// given teacher A with the course "Литература 9 класс" and the student "Анна Иванова"
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Литература 9 класс", "ru", "ru");
		UUID anna = assignedStudent(teacher, course, "Анна Иванова", "anna@example.com");
		// and the lessons "Сочинение" and "Диктант" open for her
		UUID essay = createLesson(teacher, course, "Сочинение", 1);
		UUID dictation = createLesson(teacher, course, "Диктант", 2);
		createAccess(course, anna, essay);
		createAccess(course, anna, dictation);
		UUID photo = titledPhotoItem(teacher, createPart(teacher, dictation, "Тетрадь", 1), 1, "Фото тетради");
		UUID essayPart = createPart(teacher, essay, "Текст", 1);
		UUID voice = untitledVoiceItem(teacher, essayPart, 1);
		UUID forest = createGapFillItem(teacher, essayPart, "Лес", 2, 1, gap("дерево"));
		// and a homework of hers with the items at positions 1 to 3, one done, with a review comment, created directly
		Instant created = Instant.parse("2026-03-10T09:00:00Z");
		Instant reviewed = Instant.parse("2026-03-11T09:00:00.500Z");
		UUID homework = createHomework(UUID.randomUUID(), teacher, course, anna, "Неделя 1", "Сделай всё", null,
				"new", created);
		addHomeworkItem(homework, photo, 1, "todo");
		addHomeworkItem(homework, voice, 2, "done");
		addHomeworkItem(homework, forest, 3, "redo");
		setReviewComment(homework, "Хорошо 🙂", reviewed);
		TestClient client = loggedInAs("a@example.com");

		// when teacher A reads the homework
		Response response = client.get(homeworkPath(course, anna, homework));

		// then the response is 200 with no-store and exactly the homework properties
		response.then().statusCode(200).header("Cache-Control", containsString("no-store"));
		JsonNode body = tree(response);
		assertEquals(HOMEWORK_KEYS, keysOf(body));
		assertEquals("Хорошо 🙂", body.get("reviewComment").asString());
		assertEquals(reviewed, instantOf(body.get("reviewCommentAt")));
		// and the three items are in position order with the stored states
		JsonNode items = body.get("items");
		assertEquals(3, items.size());
		for (JsonNode item : items) {
			assertEquals(HOMEWORK_READ_ITEM_KEYS, keysOf(item));
		}
		assertEquals(photo.toString(), items.get(0).get("itemId").asString());
		assertEquals(dictation.toString(), items.get(0).get("lessonId").asString());
		assertEquals("Диктант", items.get(0).get("lessonTitle").asString());
		assertEquals("Фото тетради", items.get(0).get("title").asString());
		assertEquals("todo", items.get(0).get("state").asString());
		assertEquals(voice.toString(), items.get(1).get("itemId").asString());
		assertEquals(essay.toString(), items.get(1).get("lessonId").asString());
		assertEquals("Сочинение", items.get(1).get("lessonTitle").asString());
		assertEquals(true, items.get(1).get("title").isNull());
		assertEquals("done", items.get(1).get("state").asString());
		assertEquals(forest.toString(), items.get(2).get("itemId").asString());
		assertEquals(essay.toString(), items.get(2).get("lessonId").asString());
		assertEquals("Сочинение", items.get(2).get("lessonTitle").asString());
		assertEquals("Лес", items.get(2).get("title").asString());
		assertEquals("redo", items.get(2).get("state").asString());
	}

	@Test
	@DisplayName("[homework/R1-S6] A list of more than 50 entries is one error, whatever its entries are")
	void aListOfMoreThanFiftyEntriesIsOneError() {
		// given teacher A with the course "Литература 9 класс", the student "Анна Иванова" assigned to it and a lesson open for her
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Литература 9 класс", "ru", null);
		UUID student = assignedStudent(teacher, course, "Анна Иванова", "anna@example.com");
		createAccess(course, student, createLesson(teacher, course, "Сочинение", 1));
		TestClient client = loggedInAs("a@example.com");
		String repeated = "\"" + UUID.randomUUID() + "\"";
		List<String> entries = new ArrayList<>(List.of("\"   \"", "\"abc\"", "null", "5", repeated, repeated));
		for (int i = 0; i < 45; i++) {
			entries.add("\"" + UUID.randomUUID() + "\"");
		}
		assertEquals(51, entries.size());

		// when teacher A sends 51 entries and then the same list without its last id
		Response tooLong = postJson(client, homeworkPath(course, student),
				"{\"itemIds\": [" + String.join(", ", entries) + "]}");
		Response fifty = postJson(client, homeworkPath(course, student),
				"{\"itemIds\": [" + String.join(", ", entries.subList(0, 50)) + "]}");

		// then the first is 400 with the one error TOO_LONG at itemIds
		assertErrors(tooLong, List.of(error("itemIds", "TOO_LONG")));
		// and the second is 400 with the errors of its entries
		assertErrors(fifty, List.of(
				error("itemIds[0]", "INVALID_FORMAT"),
				error("itemIds[1]", "INVALID_FORMAT"),
				error("itemIds[2]", "REQUIRED"),
				error("itemIds[3]", "INVALID_TYPE"),
				error("itemIds[5]", "INVALID_FORMAT")));
		// and neither creates a homework
		assertEquals(0, countHomework());
	}

	private int lessonPosition;

	/** A gap-fill item in a new lesson of the course, open for nobody. */
	private UUID anItem(UUID teacher, UUID course) {
		UUID lesson = createLesson(teacher, course, "Lesson " + UUID.randomUUID(), ++lessonPosition);
		return createGapFillItem(teacher, createPart(teacher, lesson, "Part", 1), "Item", 1, 1, gap("cat"));
	}
}
