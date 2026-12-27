package com.teachdash.homework.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.homework.support.StudentHomeworkApiTest;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** homework R4: the student lists and reads their own homework. */
class StudentHomeworkReadApiTest extends StudentHomeworkApiTest {

	private static final UUID FIRST_ID = UUID.fromString("00000000-0000-0000-0000-000000000001");

	private static final UUID SECOND_ID = UUID.fromString("00000000-0000-0000-0000-000000000002");

	@Test
	@DisplayName("[homework/R4-S1] The list holds all courses and statuses newest first, with the item and answered counts")
	void theListHoldsAllCoursesAndStatusesNewestFirst() {
		// given a logged-in student "Anna Smith" assigned to the course "English B1" and to the course "Литература 9 класс" of teacher A
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID english = createCourse(teacher, "English B1", "en", "en");
		UUID literature = createCourse(teacher, "Литература 9 класс", "ru", null);
		UUID anna = assignedStudent(teacher, english, "Anna Smith", "anna@example.com");
		assignCourse(literature, anna);
		// and a student "Boris" assigned to "English B1" with a homework, a student "Вера" with no homework
		UUID boris = assignedStudent(teacher, english, "Boris", "boris@example.com");
		assignedStudent(teacher, english, "Вера", "vera@example.com");
		UUID englishPart = createPart(teacher, createLesson(teacher, english, "Greetings", 1), "Hello", 1);
		UUID one = createGapFillItem(teacher, englishPart, "One", 1, 1, gap("cat"));
		UUID two = createGapFillItem(teacher, englishPart, "Two", 2, 1, gap("cat"));
		UUID three = createGapFillItem(teacher, englishPart, "Three", 3, 1, gap("cat"));
		UUID four = createGapFillItem(teacher, englishPart, "Four", 4, 1, gap("cat"));
		UUID literaturePart = createPart(teacher, createLesson(teacher, literature, "Урок", 1), "Часть", 1);
		UUID five = createGapFillItem(teacher, literaturePart, "Пять", 1, 1, gap("кот"));
		UUID six = createGapFillItem(teacher, literaturePart, "Шесть", 2, 1, gap("кот"));
		// and homework of Anna created directly, one of them with two answered items of which one is wrong and one unchecked
		Instant ten = Instant.parse("2026-03-10T10:00:00Z");
		Instant twelve = Instant.parse("2026-03-10T12:00:00Z");
		UUID week = createHomework(teacher, english, anna, "Неделя 1", null, "2026-03-20", "completed", ten, one, two,
				three);
		UUID untitled = createHomework(FIRST_ID, teacher, english, anna, null, null, null, "new", twelve, four);
		UUID essay = createHomework(SECOND_ID, teacher, literature, anna, "Сочинение", null, null, "on review", twelve,
				five, six);
		createAnswer(anna, one, "wrong", "[\"dog\"]");
		createAnswer(anna, two, "unchecked", "[\"cat\"]");
		createAnswer(anna, five, "correct", "[\"кот\"]");
		createAnswer(anna, six, "correct", "[\"кот\"]");
		createHomework(teacher, english, boris, "Boris week", null, null, "new", ten, one);
		TestClient annaClient = loggedInAs("anna@example.com");
		TestClient veraClient = loggedInAs("vera@example.com");

		// when "Anna Smith" sends GET /api/student/homework and "Вера" sends it
		Response annaResponse = listHomework(annaClient);
		Response veraResponse = listHomework(veraClient);

		// then the first response is 200 with no-store and a plain array of three entries in the order 12:00, 12:00, 10:00
		JsonNode list = okList(annaResponse, 3);
		for (JsonNode entry : list) {
			assertEquals(STUDENT_LIST_KEYS, keysOf(entry));
		}
		assertEquals(List.of(untitled.toString(), essay.toString(), week.toString()),
				List.of(list.get(0).get("id").asString(), list.get(1).get("id").asString(),
						list.get(2).get("id").asString()));
		// and createdAt is the creation instant of each
		assertEquals(List.of(twelve, twelve, ten),
				List.of(instantOf(list.get(0).get("createdAt")), instantOf(list.get(1).get("createdAt")),
						instantOf(list.get(2).get("createdAt"))));
		// and the last has the course, title, due date, status and the two counts
		JsonNode last = list.get(2);
		assertEquals(english.toString(), last.get("courseId").asString());
		assertEquals("English B1", last.get("courseTitle").asString());
		assertEquals("Неделя 1", last.get("title").asString());
		assertEquals("2026-03-20", last.get("dueDate").asString());
		assertEquals("completed", last.get("status").asString());
		assertEquals(3, last.get("itemCount").asInt());
		assertEquals(2, last.get("answeredCount").asInt());
		// and the entry of "Сочинение" has its course, status and answeredCount 2
		JsonNode essayEntry = list.get(1);
		assertEquals("Литература 9 класс", essayEntry.get("courseTitle").asString());
		assertEquals("Сочинение", essayEntry.get("title").asString());
		assertEquals("on review", essayEntry.get("status").asString());
		assertEquals(2, essayEntry.get("answeredCount").asInt());
		// and the untitled one has title and dueDate null and answeredCount 0
		JsonNode untitledEntry = list.get(0);
		assertTrue(untitledEntry.get("title").isNull());
		assertTrue(untitledEntry.get("dueDate").isNull());
		assertEquals(0, untitledEntry.get("answeredCount").asInt());
		// and Boris's homework is absent, and "Вера" gets 200 []
		assertEquals(3, list.size());
		okList(veraResponse, 0);
	}

	@Test
	@DisplayName("[homework/R4-S2] One homework is read with the teacher, the review comment and items that carry the student projection and the answer entry of R8, in ru")
	void oneHomeworkIsReadWithTheTeacherTheCommentAndTheItems() {
		// given a logged-in student "Анна Иванова" assigned to the course "Литература 9 класс" of the teacher "Мария Петрова"
		UUID teacher = createUser("TEACHER", "Мария Петрова", "a@example.com", TEACHER_PASSWORD, true);
		UUID course = createCourse(teacher, "Литература 9 класс", "ru", null);
		UUID anna = assignedStudent(teacher, course, "Анна Иванова", "anna@example.com");
		// and the lessons "Сказки" and "Басни" open for her
		UUID tales = createLesson(teacher, course, "Сказки", 1);
		UUID fables = createLesson(teacher, course, "Басни", 2);
		createAccess(course, anna, tales);
		createAccess(course, anna, fables);
		UUID forest = createGapFillItem(teacher, createPart(teacher, fables, "Часть", 1), "Лес", 1, 1, gap("кот"),
				gap("сидит", "лежит"));
		UUID talesPart = createPart(teacher, tales, "Часть", 1);
		UUID voice = untitledVoiceItem(teacher, talesPart, 1);
		UUID house = createGapFillItem(teacher, talesPart, "Дом", 2, 1, gap("дом"));
		// and a returned homework of hers holding "Лес" (redo), the voice item (todo) and "Дом" (done)
		Instant created = Instant.parse("2026-03-04T09:00:00Z");
		Instant sent = Instant.parse("2026-03-05T09:00:00Z");
		Instant commented = Instant.parse("2026-03-06T09:00:00Z");
		UUID homework = createHomework(teacher, course, anna, "Неделя 1", "Сделай оба, ёлка", "2026-03-20",
				"returned", created, forest, voice, house);
		setItemState(homework, forest, "redo");
		setItemState(homework, house, "done");
		setSentAt(homework, sent);
		setReviewComment(homework, "Перепиши ещё раз", commented);
		// and her answers to "Лес" with the earlier review kept and to "Дом"
		createAnswer(anna, forest, "wrong", "[\"кот\",\"сидит\"]");
		storePrevious(anna, forest, "wrong", sent, "Проверь окончания", commented, sent);
		createAnswer(anna, house, "correct", "[\"дом\"]");
		TestClient client = loggedInAs("anna@example.com");

		// when Анна sends GET /api/student/homework/{homeworkId}, and then reads the answers of "Басни" and of "Сказки"
		Response response = readHomework(client, homework);
		JsonNode fableAnswers = okEntries(studentReads(client, course, fables), 1);
		JsonNode taleAnswers = okEntries(studentReads(client, course, tales), 1);
		JsonNode fableLesson = tree(read(client, course, fables));
		JsonNode taleLesson = tree(read(client, course, tales));

		// then the response is 200 with no-store and exactly the homework properties
		JsonNode body = okHomework(response);
		assertEquals("Мария Петрова", body.get("teacherName").asString());
		assertEquals("Литература 9 класс", body.get("courseTitle").asString());
		assertEquals("returned", body.get("status").asString());
		assertTrue(body.get("completedAt").isNull());
		assertEquals("Неделя 1", body.get("title").asString());
		assertEquals("Сделай оба, ёлка", body.get("instruction").asString());
		assertEquals("2026-03-20", body.get("dueDate").asString());
		assertEquals(created, instantOf(body.get("createdAt")));
		assertEquals(sent, instantOf(body.get("sentAt")));
		assertEquals("Перепиши ещё раз", body.get("reviewComment").asString());
		assertEquals(commented, instantOf(body.get("reviewCommentAt")));
		// and items has three entries in position order, each with exactly the item properties
		JsonNode items = body.get("items");
		assertEquals(3, items.size());
		for (JsonNode item : items) {
			assertEquals(STUDENT_ITEM_UNFINISHED_KEYS, keysOf(item));
			assertTrue(item.get("hint").isNull());
			assertTrue(item.get("maxAttempts").isNull());
			assertTrue(item.get("available").asBoolean());
			assertTrue(item.get("unfinished").isNull());
		}
		assertEquals(List.of(forest.toString(), voice.toString(), house.toString()),
				List.of(items.get(0).get("id").asString(), items.get(1).get("id").asString(),
						items.get(2).get("id").asString()));
		// and the states, locks, lesson titles and the null title of the voice item
		assertEquals(List.of("redo", "todo", "done"),
				List.of(items.get(0).get("state").asString(), items.get(1).get("state").asString(),
						items.get(2).get("state").asString()));
		assertEquals(List.of(false, false, true),
				List.of(items.get(0).get("locked").asBoolean(), items.get(1).get("locked").asBoolean(),
						items.get(2).get("locked").asBoolean()));
		assertEquals(List.of("Басни", "Сказки", "Сказки"),
				List.of(items.get(0).get("lessonTitle").asString(), items.get(1).get("lessonTitle").asString(),
						items.get(2).get("lessonTitle").asString()));
		assertTrue(items.get(1).get("title").isNull());
		// and id, type, title, hint and content equal the student's lesson read, and the content of "Лес" holds no accepted answers
		assertSameAsLesson(items.get(0), lessonItem(fableLesson, forest));
		assertSameAsLesson(items.get(1), lessonItem(taleLesson, voice));
		assertSameAsLesson(items.get(2), lessonItem(taleLesson, house));
		assertFalse(items.get(0).get("content").toString().contains("лежит"));
		// and answer of "Лес" and of "Дом" equals the entry of the lesson answers read, previous and locked included, and is null for the voice item
		assertEquals(STUDENT_ENTRY, keysOf(items.get(0).get("answer")));
		assertEquals(entryOf(fableAnswers, forest), items.get(0).get("answer"));
		assertEquals(entryOf(taleAnswers, house), items.get(2).get("answer"));
		assertCompleteAndUnits(items.get(0).get("answer"), completeUnits(2));
		assertCompleteAndUnits(items.get(2).get("answer"), completeUnits(1));
		assertTrue(items.get(0).get("answer").get("previous").isObject());
		assertTrue(items.get(1).get("answer").isNull());
	}

	@Test
	@DisplayName("[homework/R4-S3] An item of a closed lesson is listed without content and without answer, and counts as answered in the list")
	void anItemOfAClosedLessonIsListedWithoutContentAndAnswer() {
		// given a logged-in student "Anna Smith" assigned to the course "English B1" of teacher A, the lessons "Greetings" and "Articles" with a gap-fill item with a hint each, both answered by Anna
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID anna = assignedStudent(teacher, course, "Anna Smith", "anna@example.com");
		UUID greetings = createLesson(teacher, course, "Greetings", 1);
		UUID articles = createLesson(teacher, course, "Articles", 2);
		createAccess(course, anna, greetings);
		createAccess(course, anna, articles);
		UUID hello = createGapFillItem(teacher, createPart(teacher, greetings, "Hello", 1), "Hello", 1, 1, gap("cat"));
		UUID article = createGapFillItem(teacher, createPart(teacher, articles, "A", 1), "Article", 1, 1, gap("cat"));
		setHint(hello, "Say it to a friend");
		setHint(article, "Count the nouns");
		createAnswer(anna, hello, "correct", "[\"cat\"]");
		createAnswer(anna, article, "wrong", "[\"dog\"]");
		// and a returned homework of hers holding both items, "Greetings" done and "Articles" redo
		UUID homework = createHomework(teacher, course, anna, null, null, null, "returned", Instant.now(clock), hello,
				article);
		setItemState(homework, hello, "done");
		setItemState(homework, article, "redo");
		TestClient client = loggedInAs("anna@example.com");
		JsonNode greetingsLesson = tree(read(client, course, greetings));
		JsonNode articlesLesson = tree(read(client, course, articles));
		JsonNode greetingsAnswers = okEntries(studentReads(client, course, greetings), 1);
		JsonNode articlesAnswers = okEntries(studentReads(client, course, articles), 1);
		// and "Articles" closed for her
		closeLesson(course, anna, articles);

		// when Anna reads the homework and lists her homework, and then teacher A opens "Articles" again and Anna reads the homework
		Response closedRead = readHomework(client, homework);
		Response list = listHomework(client);
		createAccess(course, anna, articles);
		Response openedRead = readHomework(client, homework);

		// then the first read has two items, the first available with its hint, content and answer
		JsonNode closed = okHomework(closedRead).get("items");
		assertEquals(2, closed.size());
		assertTrue(closed.get(0).get("available").asBoolean());
		assertEquals(STUDENT_ITEM_UNFINISHED_KEYS, keysOf(closed.get(0)));
		assertEquals("Say it to a friend", closed.get(0).get("hint").asString());
		assertEquals(lessonItem(greetingsLesson, hello).get("hint"), closed.get(0).get("hint"));
		assertEquals(lessonItem(greetingsLesson, hello).get("content"), closed.get(0).get("content"));
		assertEquals(entryOf(greetingsAnswers, hello), closed.get(0).get("answer"));
		// and the second keeps id, type, title, lessonId and lessonTitle, with no hint, no content, no answer, state redo and locked false
		JsonNode second = closed.get(1);
		assertEquals(STUDENT_ITEM_UNFINISHED_KEYS, keysOf(second));
		assertEquals(article.toString(), second.get("id").asString());
		assertEquals("gap-fill", second.get("type").asString());
		assertEquals("Article", second.get("title").asString());
		assertEquals(articles.toString(), second.get("lessonId").asString());
		assertEquals("Articles", second.get("lessonTitle").asString());
		assertFalse(second.get("available").asBoolean());
		assertTrue(second.get("hint").isNull());
		assertTrue(second.get("maxAttempts").isNull());
		assertTrue(second.get("content").isNull());
		assertTrue(second.get("answer").isNull());
		assertTrue(second.get("unfinished").isNull());
		assertEquals("redo", second.get("state").asString());
		assertFalse(second.get("locked").asBoolean());
		// and the list entry has itemCount 2 and answeredCount 2
		JsonNode entry = okList(list, 1).get(0);
		assertEquals(2, entry.get("itemCount").asInt());
		assertEquals(2, entry.get("answeredCount").asInt());
		// and after the lesson is opened again the second item has available true, its hint, content and answer
		JsonNode reopened = okHomework(openedRead).get("items").get(1);
		assertTrue(reopened.get("available").asBoolean());
		assertEquals("Count the nouns", reopened.get("hint").asString());
		assertEquals(lessonItem(articlesLesson, article).get("hint"), reopened.get("hint"));
		assertEquals(lessonItem(articlesLesson, article).get("content"), reopened.get("content"));
		assertEquals(entryOf(articlesAnswers, article), reopened.get("answer"));
	}

	@Test
	@DisplayName("[homework/R4-S7] The student's homework items carry the hints, the teacher's reads do not")
	void theStudentsHomeworkItemsCarryTheHintsAndTheTeachersReadsDoNot() {
		// given a student of teacher A with an English and a Russian homework of open lessons, each with hinted items and one without a hint
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID english = createCourse(teacher, "English B1", "en", "en");
		UUID russian = createCourse(teacher, "Литература 9 класс", "ru", null);
		UUID anna = assignedStudent(teacher, english, "Anna Smith", "anna@example.com");
		assignCourse(russian, anna);
		Hinted englishHomework = hintedHomework(teacher, english, anna, "Think of the article", "Look at the verb");
		Hinted russianHomework = hintedHomework(teacher, russian, anna, "Вспомните падеж", "Найдите сказуемое");
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacherClient = loggedInAs("a@example.com");

		// when the student reads both homeworks and the lessons, and teacher A reads both homeworks
		List<Hinted> both = List.of(englishHomework, russianHomework);
		List<Response> studentReads = both.stream().map(h -> readHomework(student, h.homework())).toList();
		List<Response> lessonReads = both.stream().map(h -> read(student, h.course(), h.lesson())).toList();
		List<Response> teacherReads = both.stream()
				.map(h -> teacherClient.get(homeworkPath(h.course(), anna, h.homework())))
				.toList();

		// then the items of teacher A's reads have no hint property
		for (Response response : teacherReads) {
			assertEquals(200, response.statusCode(), response.asString());
			JsonNode items = tree(response).get("items");
			assertEquals(3, items.size());
			for (JsonNode item : items) {
				assertEquals(HOMEWORK_READ_ITEM_KEYS, keysOf(item));
			}
		}
		// and each student item's hint equals the one of the lesson read, the stored text or null
		for (int i = 0; i < both.size(); i++) {
			Hinted hinted = both.get(i);
			JsonNode items = okHomework(studentReads.get(i)).get("items");
			JsonNode lesson = tree(lessonReads.get(i));
			assertEquals(hinted.items().size(), items.size());
			for (int k = 0; k < items.size(); k++) {
				JsonNode item = items.get(k);
				UUID id = hinted.items().get(k);
				String hint = hinted.hints().get(k);
				assertEquals(STUDENT_ITEM_KEYS, keysOf(item));
				assertEquals(id.toString(), item.get("id").asString());
				if (hint == null) {
					assertTrue(item.get("hint").isNull());
				}
				else {
					assertEquals(hint, item.get("hint").asString());
				}
				assertEquals(lessonItem(lesson, id).get("hint"), item.get("hint"));
			}
		}
	}

	@Test
	@DisplayName("[homework/R4-S8] A homework item carries the attempt limit and its answer the attempts")
	void aHomeworkItemCarriesTheLimitAndItsAnswerTheAttempts() {
		// given an English and a Russian homework, each with an answered limited and unlimited item, and a limited one of a closed lesson
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID english = createCourse(teacher, "English B1", "en", "en");
		UUID russian = createCourse(teacher, "Литература 9 класс", "ru", null);
		UUID anna = assignedStudent(teacher, english, "Anna Smith", "anna@example.com");
		assignCourse(russian, anna);
		Limited englishHomework = limitedHomework(teacher, english, anna, "cat", "dog");
		Limited russianHomework = limitedHomework(teacher, russian, anna, "кот", "пёс");
		UUID shut = createLesson(teacher, english, "Shut", 2);
		UUID shutItem = createGapFillItem(teacher, createPart(teacher, shut, "Part", 1), "Shut", 1, 1, gap("cat"));
		setMaxAttempts(shutItem, 2);
		createAnswer(anna, shutItem, "wrong", "[\"dog\"]");
		addHomeworkItem(englishHomework.homework(), shutItem, 3, "todo");
		createAccess(english, anna, shut);
		closeLesson(english, anna, shut);
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacherClient = loggedInAs("a@example.com");

		// when the student reads both homeworks and teacher A reads them
		List<Limited> both = List.of(englishHomework, russianHomework);
		List<Response> studentReads = both.stream().map(h -> readHomework(student, h.homework())).toList();
		List<Response> teacherReads = both.stream()
				.map(h -> teacherClient.get(homeworkPath(h.course(), anna, h.homework())))
				.toList();

		// then each open student item and its answer carry the limit, and the closed one neither
		JsonNode closed = okHomework(studentReads.get(0)).get("items").get(2);
		assertEquals(json("null"), closed.get("maxAttempts"));
		assertEquals(json("null"), closed.get("answer"));
		for (Response read : studentReads) {
			JsonNode items = okHomework(read).get("items");
			assertLimit(items.get(0), "2");
			assertLimit(items.get(1), "null");
		}
		// and the teacher's entries have both and the items themselves no maxAttempts
		for (int i = 0; i < both.size(); i++) {
			teacherReads.get(i).then().statusCode(200);
			JsonNode items = tree(teacherReads.get(i)).get("items");
			assertEquals(i == 0 ? 3 : 2, items.size());
			List<String> limits = i == 0 ? List.of("2", "null", "2") : List.of("2", "null");
			for (int k = 0; k < items.size(); k++) {
				assertEquals(HOMEWORK_READ_ITEM_KEYS, keysOf(items.get(k)));
				assertEquals(json("1"), items.get(k).get("answer").get("attempts"));
				assertEquals(json(limits.get(k)), items.get(k).get("answer").get("maxAttempts"));
			}
		}
	}

	@Test
	@DisplayName("[homework/R4-S9] The student reads the same creation time as the teacher, unchanged by an edit")
	void theStudentReadsTheCreationTimeOfTheTeacherUnchangedByAnEdit() {
		// given teacher A and a student of teacher A with an English course and a Russian course
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID english = createCourse(teacher, "English B1", "en", "en");
		UUID russian = createCourse(teacher, "Литература 9 класс", "ru", null);
		UUID anna = assignedStudent(teacher, english, "Anna Smith", "anna@example.com");
		assignCourse(russian, anna);
		UUID englishItem = openItem(teacher, english, anna, "cat");
		UUID russianItem = openItem(teacher, russian, anna, "кот");
		// and an English and a Russian homework that teacher A created for the student through the API
		TestClient teacherClient = loggedInAs("a@example.com");
		Instant englishCreated = Instant.now(clock);
		UUID englishHomework = createdThroughApi(teacherClient, homeworkPath(english, anna), "Week 1", englishItem);
		testClock().advance(Duration.ofMinutes(1));
		Instant russianCreated = Instant.now(clock);
		UUID russianHomework = createdThroughApi(teacherClient, homeworkPath(russian, anna), "Неделя 1", russianItem);
		// and the clock moved on, the title of the Russian one edited while new, and the clock moved on again
		testClock().advance(Duration.ofHours(1));
		patchJson(teacherClient, homeworkPath(russian, anna, russianHomework),
				"{\"title\": \"Неделя вторая\", \"instruction\": null, \"dueDate\": null}")
				.then()
				.statusCode(200);
		testClock().advance(Duration.ofHours(1));
		TestClient student = loggedInAs("anna@example.com");

		// when the student lists their homework and reads both, and teacher A lists each course and reads both
		Response studentList = listHomework(student);
		Response englishRead = readHomework(student, englishHomework);
		Response russianRead = readHomework(student, russianHomework);
		JsonNode englishTeacherList = tree(teacherClient.get(homeworkPath(english, anna)));
		JsonNode russianTeacherList = tree(teacherClient.get(homeworkPath(russian, anna)));
		JsonNode englishTeacherRead = tree(teacherClient.get(homeworkPath(english, anna, englishHomework)));
		JsonNode russianTeacherRead = tree(teacherClient.get(homeworkPath(russian, anna, russianHomework)));

		// then createdAt of the student's list entry and read equals the teacher's and is the instant of the creation
		JsonNode list = okList(studentList, 2);
		assertCreationTime(englishCreated, englishHomework, list, okHomework(englishRead), englishTeacherList,
				englishTeacherRead);
		assertCreationTime(russianCreated, russianHomework, list, okHomework(russianRead), russianTeacherList,
				russianTeacherRead);
	}

	private static void assertCreationTime(Instant created, UUID homework, JsonNode studentList, JsonNode studentRead,
			JsonNode teacherList, JsonNode teacherRead) {
		JsonNode entry = withId(studentList, homework);
		assertEquals(STUDENT_LIST_KEYS, keysOf(entry));
		assertEquals(1, teacherList.size());
		Instant ofTeacherList = instantOf(withId(teacherList, homework).get("createdAt"));
		Instant ofTeacherRead = instantOf(teacherRead.get("createdAt"));
		assertEquals(ofTeacherList, instantOf(entry.get("createdAt")));
		assertEquals(ofTeacherRead, instantOf(studentRead.get("createdAt")));
		assertEquals(created, instantOf(entry.get("createdAt")));
		assertEquals(created, instantOf(studentRead.get("createdAt")));
	}

	private static JsonNode withId(JsonNode entries, UUID homework) {
		for (JsonNode entry : entries) {
			if (homework.toString().equals(entry.get("id").asString())) {
				return entry;
			}
		}
		throw new IllegalStateException("No homework " + homework + " in the list");
	}

	/** A gap-fill item of a new lesson of the course, open for the student. */
	private UUID openItem(UUID teacher, UUID course, UUID student, String word) {
		UUID lesson = createLesson(teacher, course, "Lesson", 1);
		createAccess(course, student, lesson);
		return createGapFillItem(teacher, createPart(teacher, lesson, "Part", 1), "One", 1, 1, gap(word));
	}

	private static UUID createdThroughApi(TestClient teacher, String path, String title, UUID item) {
		Response response = postJson(teacher, path,
				"{\"title\": \"%s\", \"itemIds\": [\"%s\"]}".formatted(title, item));
		response.then().statusCode(201);
		return UUID.fromString(tree(response).get("id").asString());
	}

	private static void assertLimit(JsonNode item, String maxAttempts) {
		assertEquals(json(maxAttempts), item.get("maxAttempts"));
		assertEquals(json("1"), item.get("answer").get("attempts"));
		assertEquals(json(maxAttempts), item.get("answer").get("maxAttempts"));
	}

	private record Limited(
			UUID course,
			UUID homework) {
	}

	/** An open lesson with an answered item limited to 2 and an answered one without a limit, in a new homework. */
	private Limited limitedHomework(UUID teacher, UUID course, UUID student, String word, String wrong) {
		UUID lesson = createLesson(teacher, course, "Lesson", 1);
		createAccess(course, student, lesson);
		UUID part = createPart(teacher, lesson, "Part", 1);
		UUID limited = createGapFillItem(teacher, part, "One", 1, 1, gap(word));
		UUID free = createGapFillItem(teacher, part, "Two", 2, 1, gap(word));
		setMaxAttempts(limited, 2);
		createAnswer(student, limited, "wrong", "[\"" + wrong + "\"]");
		createAnswer(student, free, "wrong", "[\"" + wrong + "\"]");
		return new Limited(course, homeworkOf(teacher, course, student, "new", limited, free));
	}

	/** A homework with its course, lesson, items in position order and their hints, null for none. */
	private record Hinted(
			UUID course,
			UUID lesson,
			UUID homework,
			List<UUID> items,
			List<String> hints) {
	}

	/** An open lesson of three items, the first and the last with a hint, and a new homework holding them. */
	private Hinted hintedHomework(UUID teacher, UUID course, UUID student, String first, String last) {
		UUID lesson = createLesson(teacher, course, "Lesson", 1);
		createAccess(course, student, lesson);
		UUID part = createPart(teacher, lesson, "Part", 1);
		UUID one = createGapFillItem(teacher, part, "One", 1, 1, gap("cat"));
		UUID two = createGapFillItem(teacher, part, "Two", 2, 1, gap("cat"));
		UUID three = createGapFillItem(teacher, part, "Three", 3, 1, gap("cat"));
		setHint(one, first);
		setHint(three, last);
		UUID homework = homeworkOf(teacher, course, student, "new", one, two, three);
		return new Hinted(course, lesson, homework, List.of(one, two, three), Arrays.asList(first, null, last));
	}

	private static void assertSameAsLesson(JsonNode item, JsonNode lessonItem) {
		assertEquals(lessonItem.get("id"), item.get("id"));
		assertEquals(lessonItem.get("type"), item.get("type"));
		assertEquals(lessonItem.get("title"), item.get("title"));
		assertEquals(lessonItem.get("hint"), item.get("hint"));
		assertEquals(lessonItem.get("content"), item.get("content"));
		assertEquals(lessonItem.get("maxAttempts"), item.get("maxAttempts"));
	}
}
