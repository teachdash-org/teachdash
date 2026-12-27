package com.teachdash.answers.api;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.answers.support.AnswersReadApiTest;
import com.teachdash.media.support.AnswerFiles;
import com.teachdash.media.support.PhotoFixtures;
import com.teachdash.media.support.RecordingFixtures;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** answers R8: a student reads their own results of an open lesson. */
class StudentAnswersTest extends AnswersReadApiTest {

	@Test
	@DisplayName("[answers/R8-S1] An English lesson gives the answered items in position order with the exact properties and all three results")
	void anEnglishLessonGivesTheAnsweredItemsInOrder() {
		// given the student "Anna Smith" of teacher A with the lesson "Greetings" open for her
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		UUID warmUp = createPart(teacher, lesson, "Warm-up", 1);
		UUID practice = createPart(teacher, lesson, "Practice", 2);
		UUID cats = createGapFillItem(teacher, warmUp, "Cats", 1, 1, gap("cat", "kitty"), gap("mat", "rug"));
		UUID voice = untitledVoiceItem(teacher, warmUp, 2);
		UUID photo = titledPhotoItem(teacher, practice, 1, "Photo of your room");
		UUID anna = assignedStudent(teacher, course, "Anna Smith", "anna@example.com");
		createAccess(course, anna, lesson);
		TestClient client = loggedInAs("anna@example.com");
		// and she answered the photo item, the voice item, "Cats" and "Cats" again, a minute apart
		testClock().advance(Duration.ofMinutes(1));
		Instant photoTime = Instant.now(clock);
		List<AnswerFiles.Row> photos = submitPhotos(client, teacher, anna, course, lesson, photo, 1);
		testClock().advance(Duration.ofMinutes(1));
		Instant voiceTime = Instant.now(clock);
		AnswerFiles.Row recording = submitVoice(client, teacher, anna, course, lesson, voice);
		testClock().advance(Duration.ofMinutes(1));
		succeeds(submit(client, course, lesson, cats, "cow", "rug"));
		testClock().advance(Duration.ofMinutes(1));
		Instant catsTime = Instant.now(clock);
		succeeds(submit(client, course, lesson, cats, "dog", "rug"));

		// when Anna reads the answers of "Greetings"
		Response response = studentReads(client, course, lesson);

		// then the response is 200 with no-store and three entries in position order
		JsonNode entries = okEntries(response, 3);
		// and "Cats" is wrong with the answer of its second submit and its accepted answers
		assertStudentEntry(entries.get(0), cats, "wrong", strings("dog", "rug"), false,
				perGap(new String[] { "cat", "kitty" }, new String[] { "mat", "rug" }), strings("wrong", "correct"),
				completeUnits(2));
		assertEquals(catsTime, submittedAt(entries.get(0)));
		// and complete is true in all three, with two units for "Cats" and none for the others
		for (JsonNode entry : entries) {
			assertEquals(json("true"), entry.get("complete"));
		}
		assertEquals(2, entries.get(0).get("units").size());
		assertUnit(entries.get(0), "0", "wrong", 2, null, false, List.of("cat", "kitty"));
		assertUnit(entries.get(0), "1", "correct", 1, null, true, List.of("mat", "rug"));
		// and the voice item is unchecked with its file and no accepted answers
		assertStudentEntry(entries.get(1), voice, "unchecked", voiceAnswer(recording), false, null, null, NOT_CHECKED);
		assertEquals(voiceTime, submittedAt(entries.get(1)));
		// and the photo item is unchecked with its files and no accepted answers
		assertStudentEntry(entries.get(2), photo, "unchecked", photoAnswer(photos), false, null, null, NOT_CHECKED);
		assertEquals(photoTime, submittedAt(entries.get(2)));
		// and checkedAt, comment, commentedAt and previous are null in all three
		assertCheckedAtNull(entries);
		assertCommentNull(entries);
		assertPreviousNull(entries);
		// and attempts is 2 for "Cats" and 1 for the others, with maxAttempts null in all three
		assertEquals(json("2"), entries.get(0).get("attempts"));
		assertEquals(json("1"), entries.get(1).get("attempts"));
		assertEquals(json("1"), entries.get(2).get("attempts"));
		for (JsonNode entry : entries) {
			assertEquals(json("null"), entry.get("maxAttempts"));
		}
	}

	@Test
	@DisplayName("[answers/R8-S2] A Russian lesson gives a correct result with the accepted answers in Cyrillic, and a move changes the order")
	void aRussianLessonGivesCorrectResultsAndAMoveChangesTheOrder() {
		// given the student "Анна Иванова" with a lesson open holding the gap-fill items "Лес" and "Дом", both answered
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Литература 9 класс", "ru", null);
		UUID lesson = createLesson(teacher, course, "Урок", 1);
		UUID part = createPart(teacher, lesson, "Часть", 1);
		UUID forest = createGapFillItem(teacher, part, "Лес", 1, 1, gap("ёлка"), gap("Ёж", "ёж"));
		UUID house = createGapFillItem(teacher, part, "Дом", 2, 1, gap("кот"));
		UUID anna = assignedStudent(teacher, course, "Анна Иванова", "anna@example.com");
		createAccess(course, anna, lesson);
		TestClient client = loggedInAs("anna@example.com");
		succeeds(submit(client, course, lesson, forest, "ёлка", "ёж"));
		succeeds(submit(client, course, lesson, house, "кот"));
		// and teacher A moves "Дом" before "Лес"
		TestClient teacherClient = loggedInAs("a@example.com");
		succeeds(teacherClient.patch(itemUrl(course, lesson, part, house) + "/position", positionBody(1)));

		// when Анна Иванова reads the answers of the lesson
		Response response = studentReads(client, course, lesson);

		// then the entries are "Дом" and "Лес", both correct with the accepted answers
		JsonNode entries = okEntries(response, 2);
		assertStudentEntry(entries.get(0), house, "correct", strings("кот"), false, perGap(new String[] { "кот" }),
				strings("correct"), completeUnits(1));
		assertStudentEntry(entries.get(1), forest, "correct", strings("ёлка", "ёж"), false,
				perGap(new String[] { "ёлка" }, new String[] { "Ёж", "ёж" }), strings("correct", "correct"),
				completeUnits(2));
	}

	@Test
	@DisplayName("[answers/R8-S3] A lesson without answers and a lesson without parts give an empty list")
	void aLessonWithoutAnswersAndALessonWithoutPartsGiveAnEmptyList() {
		// given a student with the lesson "Greetings" open holding an unanswered gap-fill item and the lesson "Food" open with no parts
		Open open = openGapFill("Anna Smith", "anna@example.com", gap("cat"));
		UUID food = createLesson(open.teacher(), open.course(), "Food", 2);
		createAccess(open.course(), open.student(), food);
		TestClient client = loggedInAs("anna@example.com");

		// when the student reads the answers of "Greetings" and of "Food"
		Response greetings = studentReads(client, open.course(), open.lesson());
		Response noParts = studentReads(client, open.course(), food);

		// then both responses are 200 with an empty array
		okEntries(greetings, 0);
		okEntries(noParts, 0);
	}

	@Test
	@DisplayName("[answers/R8-S4] Only this student's answers of this lesson are listed")
	void onlyThisStudentsAnswersOfThisLessonAreListed() {
		// given Anna and "Борис" of teacher A with the lessons "Greetings" and "Food" open for both, one gap-fill item each
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID greetingsItem = open.item();
		UUID food = createLesson(open.teacher(), open.course(), "Food", 2);
		UUID foodItem = createGapFillItem(open.teacher(), createPart(open.teacher(), food, "Eat", 1), "Dogs", 1, 1,
				gap("dog"));
		createAccess(open.course(), open.student(), food);
		UUID boris = anotherOpenStudent(open, "Борис", "boris@example.com");
		createAccess(open.course(), boris, food);
		// and Anna answered both items, and "Борис" answered the item of "Greetings" differently
		createAnswer(open.student(), greetingsItem, "wrong", "[\"zqanna1\"]");
		createAnswer(open.student(), foodItem, "wrong", "[\"zqanna2\"]");
		createAnswer(boris, greetingsItem, "wrong", "[\"zqboris\"]");
		TestClient anna = loggedInAs("anna@example.com");
		TestClient borisClient = loggedInAs("boris@example.com");

		// when Anna and "Борис" read the answers of both lessons
		Response annaGreetings = studentReads(anna, open.course(), open.lesson());
		Response annaFood = studentReads(anna, open.course(), food);
		Response borisGreetings = studentReads(borisClient, open.course(), open.lesson());
		Response borisFood = studentReads(borisClient, open.course(), food);

		// then each response has the entries of that student and lesson only
		JsonNode annaGreetingsEntries = okEntries(annaGreetings, 1);
		assertEquals(greetingsItem.toString(), annaGreetingsEntries.get(0).get("itemId").asString());
		assertEquals(strings("zqanna1"), annaGreetingsEntries.get(0).get("answer"));
		JsonNode annaFoodEntries = okEntries(annaFood, 1);
		assertEquals(foodItem.toString(), annaFoodEntries.get(0).get("itemId").asString());
		assertEquals(strings("zqanna2"), annaFoodEntries.get(0).get("answer"));
		JsonNode borisEntries = okEntries(borisGreetings, 1);
		assertEquals(strings("zqboris"), borisEntries.get(0).get("answer"));
		okEntries(borisFood, 0);
		// and no response holds an answer of the other student
		borisGreetings.then().body(not(containsString("zqanna")));
		borisFood.then().body(not(containsString("zqanna")));
		annaGreetings.then().body(not(containsString("zqboris")));
		annaFood.then().body(not(containsString("zqboris")));
	}

	@Test
	@DisplayName("[answers/R8-S5] An item the student has not answered has no entry and no accepted answers, and the lesson read and the submit response carry none")
	void anUnansweredItemHasNoEntryAndNoAcceptedAnswers() {
		// given a student with an open lesson holding "Cats" (gap "cat") and "Dogs" (gap "dog"), who answered "Cats" only
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		createGapFillItem(open.teacher(), open.part(), "Dogs", 2, 1, gap("dog"));
		TestClient client = loggedInAs("anna@example.com");
		succeeds(submit(client, open.course(), open.lesson(), open.item(), "kitten"));

		// when the student reads the answers, reads the lesson, and submits ["cat"] to "Cats"
		Response answers = studentReads(client, open.course(), open.lesson());
		Response lesson = read(client, open.course(), open.lesson());
		Response submitted = submit(client, open.course(), open.lesson(), open.item(), "cat");

		// then the answers have exactly one entry, for "Cats", with its accepted answers
		JsonNode entries = okEntries(answers, 1);
		assertStudentEntry(entries.get(0), open.item(), "wrong", strings("kitten"), false,
				perGap(new String[] { "cat" }), strings("wrong"), completeUnits(1));
		// and "dog" is nowhere in the body
		answers.then().body(not(containsString("dog")));
		// and the lesson read has no acceptedAnswers and no marks property and no accepted answer
		lesson.then().statusCode(200)
				.body(not(containsString("acceptedAnswers")))
				.body(not(containsString("marks")))
				.body(not(containsString("\"cat\"")))
				.body(not(containsString("\"dog\"")));
		// and the submit response has exactly itemId, result, submittedAt, complete and units
		submitted.then().statusCode(200);
		assertEquals(SUBMIT_PROPERTIES, submitted.jsonPath().getMap("$").keySet());
		assertCompleteAndUnits(tree(submitted), completeUnits(1));
	}

	@Test
	@DisplayName("[answers/R8-S7] After an edit the old accepted answers and itemChanged show for a correct and a wrong answer, and a resubmit shows the new ones")
	void afterAnEditTheOldAcceptedAnswersAndItemChangedShow() {
		// given a student with an open lesson holding "Cats" (gap "cat") and "Dogs" (gap "dog"), answered ["cat"] and ["cow"] at version 1
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID dogs = createGapFillItem(open.teacher(), open.part(), "Dogs", 2, 1, gap("dog"));
		TestClient client = loggedInAs("anna@example.com");
		succeeds(submit(client, open.course(), open.lesson(), open.item(), "cat"));
		succeeds(submit(client, open.course(), open.lesson(), dogs, "cow"));
		// and teacher A edits "Cats" to "Lions" with two gaps and "Dogs" to the gap "wolf"
		TestClient teacher = loggedInAs("a@example.com");
		String cats = itemUrl(open.course(), open.lesson(), open.part(), open.item());
		String dogsUrl = itemUrl(open.course(), open.lesson(), open.part(), dogs);
		succeeds(teacher.patch(cats, editBody(1, "Lions", gapFillPayload(gap("lion"), gap("tiger")))));
		succeeds(teacher.patch(dogsUrl, editBody(1, "Dogs", gapFillPayload(gap("wolf")))));

		// when the student reads, teacher A moves "Dogs" before "Lions" and the student reads again
		Response first = studentReads(client, open.course(), open.lesson());
		succeeds(teacher.patch(dogsUrl + "/position", positionBody(1)));
		Response second = studentReads(client, open.course(), open.lesson());
		// and then the clock is advanced, the student submits ["lion", "tiger"] to "Lions" and reads again
		testClock().advance(Duration.ofMinutes(5));
		Instant resubmitTime = Instant.now(clock);
		succeeds(submit(client, open.course(), open.lesson(), open.item(), "lion", "tiger"));
		Response third = studentReads(client, open.course(), open.lesson());

		// then the first read has the old accepted answers, one array although the item now has two gaps
		JsonNode firstEntries = okEntries(first, 2);
		assertStudentEntry(firstEntries.get(0), open.item(), "correct", strings("cat"), true,
				perGap(new String[] { "cat" }), strings("correct"), completeUnits(1));
		assertStudentEntry(firstEntries.get(1), dogs, "wrong", strings("cow"), true, perGap(new String[] { "dog" }),
				strings("wrong"), completeUnits(1));
		// and the second read has the same entries in the order "Dogs", "Cats"
		JsonNode secondEntries = okEntries(second, 2);
		assertEquals(firstEntries.get(1), secondEntries.get(0));
		assertEquals(firstEntries.get(0), secondEntries.get(1));
		// and the third read has the new answer and accepted answers, and "Dogs" unchanged
		JsonNode thirdEntries = okEntries(third, 2);
		assertEquals(secondEntries.get(0), thirdEntries.get(0));
		assertStudentEntry(thirdEntries.get(1), open.item(), "correct", strings("lion", "tiger"), false,
				perGap(new String[] { "lion" }, new String[] { "tiger" }), strings("correct", "correct"),
				completeUnits(2));
		assertEquals(resubmitTime, submittedAt(thirdEntries.get(1)));
		// and no response before the resubmit contains the new values
		for (Response response : List.of(first, second)) {
			response.then()
					.body(not(containsString("lion")))
					.body(not(containsString("tiger")))
					.body(not(containsString("wolf")));
		}
	}

	@Test
	@DisplayName("[answers/R8-S8] A voice and a photo answer give their file ids, and the student reads the files by them")
	void aVoiceAndAPhotoAnswerGiveTheirFileIds() {
		// given a student with an open lesson holding a voice-recording item with a text and a photo-answer item
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen open = openVoiceLesson(teacher, "English B1", "en", "en", "Anna", "anna@example.com");
		UUID voice = voiceItem(teacher, open.part(), 1);
		UUID photo = photoItem(teacher, open.part(), 2, 3);
		TestClient client = loggedInAs("anna@example.com");
		// and the answers link one audio file and two photos uploaded through the upload endpoint
		byte[] audioBytes = RecordingFixtures.webm(900);
		byte[] firstPhoto = PhotoFixtures.png(300);
		byte[] secondPhoto = PhotoFixtures.png(400);
		String audioId = AnswerFiles.upload(client, audioBytes).jsonPath().getString("id");
		String firstId = AnswerFiles.uploadImage(client, firstPhoto, "one.png", "image/png").jsonPath().getString("id");
		String secondId = AnswerFiles.uploadImage(client, secondPhoto, "two.png", "image/png").jsonPath()
				.getString("id");
		succeeds(submitRaw(client, open.course(), open.lesson(), voice, mediaBody(audioId)));
		succeeds(submitRaw(client, open.course(), open.lesson(), photo, idsBody(secondId, firstId)));

		// when the student reads the answers and then each file by its id
		Response response = studentReads(client, open.course(), open.lesson());
		Response audio = client.get("/api/media/" + audioId);
		Response first = client.get("/api/media/" + firstId);
		Response second = client.get("/api/media/" + secondId);

		// then the voice entry has {mediaId} and the photo entry has {mediaIds} in the order given at submit
		JsonNode entries = okEntries(response, 2);
		assertStudentEntry(entries.get(0), voice, "unchecked", json(mediaBody(audioId)), false, null, null,
				NOT_CHECKED);
		assertStudentEntry(entries.get(1), photo, "unchecked", json(idsBody(secondId, firstId)), false, null, null,
				NOT_CHECKED);
		// and the media reads are 200 with the uploaded bytes
		assertEquals(200, audio.statusCode());
		assertArrayEquals(audioBytes, audio.asByteArray());
		assertEquals(200, first.statusCode());
		assertArrayEquals(firstPhoto, first.asByteArray());
		assertEquals(200, second.statusCode());
		assertArrayEquals(secondPhoto, second.asByteArray());
	}

	@Test
	@DisplayName("[answers/R8-S9] A closed lesson is not found and shows no accepted answers, and a reopened lesson shows them again")
	void aClosedLessonIsNotFoundAndAReopenedOneShowsTheAnswers() {
		// given a student with a lesson open holding a gap-fill item with the gap "cat", answered with "dog"
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		TestClient client = loggedInAs("anna@example.com");
		succeeds(submit(client, open.course(), open.lesson(), open.item(), "dog"));
		TestClient teacher = loggedInAs("a@example.com");

		// when the teacher closes the lesson, the student reads, the teacher opens it again and the student reads
		succeeds(close(teacher, open.course(), open.student(), open.lesson()));
		Response closed = studentReads(client, open.course(), open.lesson());
		succeeds(open(teacher, open.course(), open.student(), open.lesson()));
		Response reopened = studentReads(client, open.course(), open.lesson());

		// then the first read is 404 with no-store and neither the answer nor the accepted answer
		assertHidden(closed);
		closed.then()
				.body(not(containsString("cat")))
				.body(not(containsString("dog")))
				.body(not(containsString("marks")));
		// and the second read has the entry with its accepted answers
		JsonNode entries = okEntries(reopened, 1);
		assertStudentEntry(entries.get(0), open.item(), "wrong", strings("dog"), false, perGap(new String[] { "cat" }),
				strings("wrong"), completeUnits(1));
	}

	@Test
	@DisplayName("[answers/R8-S14] The marks of a gap-fill answer follow the answers R4 match of each gap with the course normalisation, and a type without units has none")
	void theMarksFollowTheMatchOfEachGapAndATypeWithoutUnitsHasNone() {
		// given the student "Анна Иванова" with a lesson open holding the gap-fill item "Лес" answered ["Елка", "уж"] and a voice item answered with a file
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Литература 9 класс", "ru", null);
		UUID lesson = createLesson(teacher, course, "Урок", 1);
		UUID part = createPart(teacher, lesson, "Часть", 1);
		UUID forest = createGapFillItem(teacher, part, "Лес", 1, 1, gap("ёлка"), gap("Ёж", "ёж"));
		UUID voice = untitledVoiceItem(teacher, part, 2);
		UUID anna = assignedStudent(teacher, course, "Анна Иванова", "anna@example.com");
		createAccess(course, anna, lesson);
		TestClient client = loggedInAs("anna@example.com");
		succeeds(submit(client, course, lesson, forest, "Елка", "уж"));
		submitVoice(client, teacher, anna, course, lesson, voice);

		// when "Анна Иванова" reads the answers of the lesson
		Response response = studentReads(client, course, lesson);

		// then "Лес" is wrong with the marks correct (yo-fold and case folding) and wrong, and its accepted answers
		JsonNode entries = okEntries(response, 2);
		assertStudentEntry(entries.get(0), forest, "wrong", strings("Елка", "уж"), false,
				perGap(new String[] { "ёлка" }, new String[] { "Ёж", "ёж" }), strings("correct", "wrong"),
				completeUnits(2));
		// and the voice entry has null marks and null accepted answers
		assertEquals(voice.toString(), entries.get(1).get("itemId").asString());
		assertEquals(true, entries.get(1).get("marks").isNull());
		assertEquals(true, entries.get(1).get("acceptedAnswers").isNull());
	}

	@Test
	@DisplayName("[answers/R8-S15] A closed lesson gives no previous, and a reopened lesson gives it again")
	void aClosedLessonGivesNoPreviousAndAReopenedLessonGivesItAgain() {
		// given a logged-in student "Анна Иванова" with a lesson open for her holding a voice-recording item answered, commented "Секретная правка" and answered again, and the teacher's lesson-access endpoints
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen open = openVoiceLesson(teacher, "Литература 9 класс", "ru", null, "Анна Иванова",
				"anna.ivanova@example.com");
		UUID item = voiceItem(teacher, open.part(), 1);
		TestClient anna = loggedInAs("anna.ivanova@example.com");
		submitVoice(anna, teacher, open.student(), open.course(), open.lesson(), item);
		Instant commented = Instant.now(clock);
		storePrevious(open.student(), item, null, null, "Секретная правка", commented, commented);
		TestClient teacherClient = loggedInAs("a@example.com");

		// when the teacher closes the lesson, the student reads the answers, the teacher opens the lesson again, and the student reads the answers
		succeeds(close(teacherClient, open.course(), open.student(), open.lesson()));
		Response closedRead = studentReads(anna, open.course(), open.lesson());
		succeeds(open(teacherClient, open.course(), open.student(), open.lesson()));
		Response reopenedRead = studentReads(anna, open.course(), open.lesson());

		// then the first read is 404 NOT_FOUND with no errors property and a body containing neither "Секретная правка" nor previous
		assertNotFoundResponse(closedRead);
		closedRead.then().body(not(containsString("Секретная правка"))).body(not(containsString("previous")));
		// and the second read is 200 with one entry whose previous.comment is "Секретная правка"
		JsonNode entries = okEntries(reopenedRead, 1);
		assertEquals("Секретная правка", entries.get(0).path("previous").path("comment").asString());
	}

	@Test
	@DisplayName("[answers/R8-S16] The entry says whether the item is locked by its homework")
	void theEntrySaysWhetherTheItemIsLockedByItsHomework() {
		// given a logged-in student "Анна Иванова" assigned to the course "Литература 9 класс" (instruction "ru", no target) of teacher A, with the lesson "Сказки" open for her holding six gap-fill items answered by her
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Литература 9 класс", "ru", null);
		UUID anna = assignedStudent(teacher, course, "Анна Иванова", "anna@example.com");
		UUID lesson = createLesson(teacher, course, "Сказки", 1);
		createAccess(course, anna, lesson);
		UUID part = createPart(teacher, lesson, "Часть", 1);
		List<UUID> items = new java.util.ArrayList<>();
		for (int position = 1; position <= 6; position++) {
			UUID item = createGapFillItem(teacher, part, "Задание " + position, position, 1, gap("кот"));
			createAnswer(anna, item, "correct", "[\"кот\"]");
			items.add(item);
		}
		UUID a = items.get(0);
		UUID b = items.get(1);
		UUID v = items.get(2);
		UUID g = items.get(3);
		UUID d = items.get(4);
		UUID e = items.get(5);
		// and "А" in a homework with the status on review, "Б" in one with completed, "В" with the state done and "Г" with the state redo in one with returned, "Д" in one with new, and "Е" in no homework
		Instant now = Instant.now(clock);
		createHomework(teacher, course, anna, null, null, null, "on review", now, a);
		createHomework(teacher, course, anna, null, null, null, "completed", now, b);
		UUID returned = createHomework(teacher, course, anna, null, null, null, "returned", now, v, g);
		setItemState(returned, v, "done");
		setItemState(returned, g, "redo");
		createHomework(teacher, course, anna, null, null, null, "new", now, d);
		TestClient client = loggedInAs("anna@example.com");

		// when Анна reads the answers of "Сказки"
		Response response = studentReads(client, course, lesson);

		// then the response is 200 with six entries, each with locked a boolean
		JsonNode entries = okEntries(response, 6);
		for (JsonNode entry : entries) {
			assertTrue(entry.get("locked").isBoolean());
		}
		// and locked is true for "А", "Б" and "В" and false for "Г", "Д" and "Е"
		assertEquals(List.of(true, true, true, false, false, false), List.of(
				entryOf(entries, a).get("locked").asBoolean(),
				entryOf(entries, b).get("locked").asBoolean(),
				entryOf(entries, v).get("locked").asBoolean(),
				entryOf(entries, g).get("locked").asBoolean(),
				entryOf(entries, d).get("locked").asBoolean(),
				entryOf(entries, e).get("locked").asBoolean()));
	}

	private static JsonNode entryOf(JsonNode entries, UUID item) {
		for (JsonNode entry : entries) {
			if (item.toString().equals(entry.get("itemId").asString())) {
				return entry;
			}
		}
		throw new IllegalStateException("No entry for item " + item);
	}
}
