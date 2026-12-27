package com.teachdash.homework.api;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.homework.support.HomeworkReviewApiTest;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/** homework R7: the teacher reads a homework with the student's answers. */
class HomeworkReviewReadApiTest extends HomeworkReviewApiTest {

	@Test
	@DisplayName("[homework/R7-S1] The read holds each item's answer as the R9 entry, null when unanswered")
	void theReadHoldsEachAnswerAsTheEntryOrNull() {
		// given teacher A with "English B1", "Anna Smith" and the lesson "Greetings" open for her holding "Cats", "Dogs" and "Say hi"
		Setup setup = englishSetup();
		UUID teacher = setup.teacher();
		UUID anna = setup.student();
		UUID cats = createGapFillItem(teacher, setup.part(), "Cats", 1, 1, gap("cat", "kitty"));
		UUID dogs = createGapFillItem(teacher, setup.part(), "Dogs", 2, 1, gap("dog"));
		UUID sayHi = createItem(teacher, setup.part(), "voice-recording", VOICE_NO_TEXT, 3, "Say hi");
		// and the lesson "Birds" holding an untitled gap-fill item
		UUID birds = createLesson(teacher, setup.course(), "Birds", 2);
		createAccess(setup.course(), anna, birds);
		UUID untitled = createGapFillItem(teacher, createPart(teacher, birds, "Hello", 1), null, 1, 1, gap("owl"));
		// and Anna's answers to "Cats" (answered twice, the first reviewed with the comment "Add the article"), "Say hi" and the untitled item
		Instant first = Instant.now(clock);
		createAnswer(anna, cats, "wrong", "[\"dog\"]");
		storePrevious(anna, cats, "wrong", first.plus(Duration.ofMinutes(1)), "Add the article",
				first.plus(Duration.ofMinutes(2)), first);
		TestClient annaClient = loggedInAs("anna@example.com");
		submitVoice(annaClient, teacher, anna, setup.course(), setup.lesson(), sayHi);
		createAnswer(anna, untitled, "correct", "[\"owl\"]");
		// and an on review homework holding the four items with the states todo, done, todo and todo
		UUID homework = homeworkWithStates(setup, "on review", List.of(cats, dogs, sayHi, untitled), "todo", "done",
				"todo", "todo");
		// and teacher A's verdict wrong on "Cats", and "Birds" closed for Anna
		setVerdict(anna, cats, "wrong", first.plus(Duration.ofMinutes(3)));
		closeLesson(setup.course(), anna, birds);
		TestClient client = loggedInAs("a@example.com");

		// when teacher A reads the homework, and reads the answers of each lesson with the endpoint of answers R9
		Response read = client.get(homeworkPath(setup.course(), anna, homework));
		JsonNode greetings = okEntries(teacherReads(client, setup.course(), anna, setup.lesson()), 2);
		JsonNode birdsEntries = okEntries(teacherReads(client, setup.course(), anna, birds), 1);

		// then the read is 200 with no-store and the four items in order with their states and the existing properties
		read.then().statusCode(200).header("Cache-Control", containsString("no-store"));
		JsonNode items = tree(read).get("items");
		assertEquals(4, items.size());
		assertEquals(List.of("todo", "done", "todo", "todo"),
				items.valueStream().map(i -> i.get("state").asString()).toList());
		for (JsonNode item : items) {
			assertEquals(HOMEWORK_READ_ITEM_UNFINISHED_KEYS, keysOf(item));
			assertTrue(item.get("unfinished").isNull());
		}
		assertEquals(List.of(cats, dogs, sayHi, untitled).stream().map(UUID::toString).toList(),
				items.valueStream().map(i -> i.get("itemId").asString()).toList());
		assertEquals(
				List.of(setup.lesson(), setup.lesson(), setup.lesson(), birds).stream().map(UUID::toString).toList(),
				items.valueStream().map(i -> i.get("lessonId").asString()).toList());
		assertEquals(List.of("Greetings", "Greetings", "Greetings", "Birds"),
				items.valueStream().map(i -> i.get("lessonTitle").asString()).toList());
		assertEquals(List.of("gap-fill", "gap-fill", "voice-recording", "gap-fill"),
				items.valueStream().map(i -> i.get("type").asString()).toList());
		assertTrue(items.get(3).get("title").isNull());
		// and the answers of "Cats", "Say hi" and the untitled item equal the R9 entries property for property, with no locked
		assertEquals(entryOf(greetings, cats), items.get(0).get("answer"));
		assertEquals(entryOf(greetings, sayHi), items.get(2).get("answer"));
		assertEquals(entryOf(birdsEntries, untitled), items.get(3).get("answer"));
		for (int i : List.of(0, 2, 3)) {
			assertEquals(TEACHER_ENTRY, names(items.get(i).get("answer")));
			assertFalse(items.get(i).get("answer").has("locked"));
		}
		assertCompleteAndUnits(items.get(0).get("answer"), completeUnits(1));
		assertCompleteAndUnits(items.get(2).get("answer"), NOT_CHECKED);
		assertCompleteAndUnits(items.get(3).get("answer"), completeUnits(1));
		// and the one of "Cats" has the result wrong and a previous holding the comment, and the answer of "Dogs" is null
		assertEquals("wrong", items.get(0).get("answer").get("result").asString());
		assertEquals("Add the article", items.get(0).get("answer").get("previous").get("comment").asString());
		assertTrue(items.get(1).get("answer").isNull());
	}

	@Test
	@DisplayName("[homework/R7-S2] A Russian homework shows the answer with the item as answered, the teacher's comment and the new state")
	void aRussianHomeworkShowsTheAnswerAsAnswered() {
		// given teacher A with "Литература 9 класс" (ru, no target), "Анна Иванова" and a lesson open for her holding "Лес" answered by her
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		Open open = openGapFillFor(teacher, "Литература 9 класс", "ru", null, "Анна Иванова", "anna@example.com",
				"Лес", gap("ёлка"), gap("Ёж", "ёж"));
		createAnswer(open.student(), open.item(), "correct", "[\"ёлка\", \"ёж\"]");
		// and a comment put by teacher A on the answer, an on review homework holding the item
		Instant commentedAt = Instant.now(clock);
		setComment(open.student(), open.item(), "Хорошо, ёлка 🙂", commentedAt);
		UUID homework = homeworkOf(open.teacher(), open.course(), open.student(), "on review", open.item());
		TestClient client = loggedInAs("a@example.com");
		// and the item then edited to the title "Бор" and the gaps ("сосна") and ("ёж")
		client.patch(itemUrl(open.course(), open.lesson(), open.part(), open.item()),
				editBody(1, "Бор", gapFillPayload(gap("сосна"), gap("ёж")))).then().statusCode(200);

		// when teacher A reads the homework
		Response read = client.get(homeworkPath(open.course(), open.student(), homework));

		// then it is 200 with one item whose title is "Бор"
		read.then().statusCode(200);
		JsonNode items = tree(read).get("items");
		assertEquals(1, items.size());
		assertEquals("Бор", items.get(0).get("title").asString());
		// and its answer has itemChanged true and the comment with its time
		JsonNode answer = items.get(0).get("answer");
		assertFalse(answer.isNull(), "the item has no answer");
		assertTrue(answer.get("itemChanged").asBoolean());
		assertEquals("Хорошо, ёлка 🙂", answer.get("comment").asString());
		assertFalse(answer.get("commentedAt").isNull());
		// and the item of the answer is "Лес" with the gaps as answered, not "Бор" or "сосна"
		assertEquals("Лес", answer.get("item").get("title").asString());
		String payload = answer.get("item").get("payload").toString();
		assertTrue(payload.contains("ёлка") && payload.contains("Ёж"), payload);
		assertFalse(payload.contains("сосна"), payload);
		assertFalse(answer.toString().contains("Бор"), answer.toString());
	}

	@Test
	@DisplayName("[homework/R7-S8] A completed homework shows the student's current answer, not the reviewed one")
	void aCompletedHomeworkShowsTheCurrentAnswer() {
		// given teacher A with a student, a lesson open for them holding the gap-fill item "X"
		Setup setup = englishSetup();
		UUID teacher = setup.teacher();
		UUID anna = setup.student();
		UUID x = createGapFillItem(teacher, setup.part(), "X", 1, 1, gap("cat"));
		// and a completed homework 1 holding "X" with the state done, and the student's answer with the verdict correct
		createAnswer(anna, x, "wrong", "[\"dog\"]");
		setVerdict(anna, x, "correct", Instant.now(clock).plus(Duration.ofMinutes(1)));
		UUID first = homeworkWithStates(setup, "completed", List.of(x), "done");
		TestClient client = loggedInAs("a@example.com");
		// and a new homework 2 of the same student then given "X" by teacher A
		testClock().advance(Duration.ofHours(1));
		postJson(client, homeworkPath(setup.course(), anna), "{\"itemIds\": [\"%s\"]}".formatted(x)).then()
				.statusCode(201);
		// and teacher A then editing the gap of "X", and the student answering "X" again with a wrong answer
		client.patch(itemUrl(setup.course(), setup.lesson(), setup.part(), x),
				editBody(1, "X", gapFillPayload(gap("wolf")))).then().statusCode(200);
		TestClient annaClient = loggedInAs("anna@example.com");
		succeeds(submit(annaClient, setup.course(), setup.lesson(), x, "bird"));

		// when teacher A reads homework 1
		Response read = client.get(homeworkPath(setup.course(), anna, first));
		JsonNode entries = okEntries(teacherReads(client, setup.course(), anna, setup.lesson()), 1);

		// then it is 200 with the status completed and the item "X" with the state done
		read.then().statusCode(200);
		JsonNode body = tree(read);
		assertEquals("completed", body.get("status").asString());
		assertEquals(1, body.get("items").size());
		JsonNode item = body.get("items").get(0);
		assertEquals(x.toString(), item.get("itemId").asString());
		assertEquals("done", item.get("state").asString());
		// and its answer is the new one, equal to the entry of the R9 read, with no verdict and the old verdict in previous
		JsonNode answer = item.get("answer");
		assertEquals(entryOf(entries, x), answer);
		assertEquals("wrong", answer.get("result").asString());
		assertTrue(answer.get("checkedAt").isNull());
		assertEquals("correct", answer.get("previous").get("result").asString());
		assertEquals("bird", answer.get("answer").get(0).asString());
	}

	@Test
	@DisplayName("[homework/R7-S9] The writes of a homework answer with the six R1 properties and no answer, even when a stored answer cannot be read")
	void theWritesAnswerWithSixPropertiesEvenWhenAnAnswerCannotBeRead() {
		// given teacher A with a student, a lesson open for them holding the gap-fill items "Broken" and "Fine"
		Setup setup = englishSetup();
		UUID anna = setup.student();
		UUID broken = createGapFillItem(setup.teacher(), setup.part(), "Broken", 1, 1, gap("cat"));
		UUID fine = createGapFillItem(setup.teacher(), setup.part(), "Fine", 2, 1, gap("dog"));
		// and the student's answer to "Broken" whose stored item snapshot is damaged, and her answer to "Fine"
		createAnswer(anna, broken, "wrong", "[\"dog\"]");
		createAnswer(anna, fine, "correct", "[\"dog\"]");
		ObjectNode damaged = snapshotCopy(anna, broken);
		damaged.remove("payload");
		storeSnapshot(anna, broken, damaged);
		TestClient client = loggedInAs("a@example.com");

		// when teacher A creates a homework holding "Broken", edits it with PATCH, adds "Fine" and removes "Broken"
		Response created = postJson(client, homeworkPath(setup.course(), anna),
				"{\"itemIds\": [\"%s\"]}".formatted(broken));
		created.then().statusCode(201);
		UUID homework = UUID.fromString(tree(created).get("id").asString());
		List<UUID> afterCreate = homeworkItemIds(homework);
		Response patched = patchJson(client, homeworkPath(setup.course(), anna, homework),
				"{\"title\": \"Week 1\", \"instruction\": null, \"dueDate\": null}");
		String titleAfterPatch = readHomework(homework).title();
		Response added = client.put(homeworkItemPath(setup.course(), anna, homework, fine));
		List<UUID> afterAdd = homeworkItemIds(homework);
		Response removed = client.delete(homeworkItemPath(setup.course(), anna, homework, broken));
		List<UUID> afterRemove = homeworkItemIds(homework);

		// then the responses are 201, 200, 200 and 200, each with items of exactly the six properties and no answer
		created.then().statusCode(201);
		patched.then().statusCode(200);
		added.then().statusCode(200);
		removed.then().statusCode(200);
		for (Response response : List.of(created, patched, added, removed)) {
			JsonNode items = tree(response).get("items");
			assertFalse(items.isEmpty());
			for (JsonNode item : items) {
				assertEquals(HOMEWORK_ITEM_KEYS, keysOf(item));
				assertFalse(item.has("answer"));
			}
		}
		// and the homework stored after each call holds the change
		assertEquals(List.of(broken), afterCreate);
		assertEquals("Week 1", titleAfterPatch);
		assertEquals(List.of(broken, fine), afterAdd);
		assertEquals(List.of(fine), afterRemove);
	}
}
