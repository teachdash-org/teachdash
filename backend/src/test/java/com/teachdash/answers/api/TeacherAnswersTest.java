package com.teachdash.answers.api;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.answers.support.AnswersReadApiTest;
import com.teachdash.media.support.AnswerFiles.Row;
import com.teachdash.media.support.PhotoFixtures;
import com.teachdash.media.support.RecordingFixtures;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** answers R9: a teacher reads one own student's results of a lesson. */
class TeacherAnswersTest extends AnswersReadApiTest {

	@Test
	@DisplayName("[answers/R9-S1] An English lesson gives the answered items with the exact properties, the item as answered and all three results")
	void anEnglishLessonGivesTheItemsAsAnswered() {
		// given teacher A with the course "English B1", the student "Anna Smith" and the lesson "Greetings" with three items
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
		// and Anna answered all three, "Cats" with ["kitty", "dog"]
		TestClient student = loggedInAs("anna@example.com");
		succeeds(submit(student, course, lesson, cats, "kitty", "dog"));
		Row recording = submitVoice(student, teacher, anna, course, lesson, voice);
		List<Row> photos = submitPhotos(student, teacher, anna, course, lesson, photo, 2);
		TestClient teacherClient = loggedInAs("a@example.com");

		// when teacher A reads Anna's answers of "Greetings"
		Response response = teacherReads(teacherClient, course, anna, lesson);

		// then the response is 200 with no-store and three entries in position order
		JsonNode entries = okEntries(response, 3);
		// and "Cats" is wrong with the answer and the item as stored, key included
		assertTeacherEntry(entries.get(0), cats, "wrong", strings("kitty", "dog"), false,
				perGap(new String[] { "cat", "kitty" }, new String[] { "mat", "rug" }), strings("correct", "wrong"),
				"gap-fill", "Cats",
				json(readItem(cats).payload()), completeUnits(2));
		// and the voice item is unchecked with a null title and a payload without text
		assertTeacherEntry(entries.get(1), voice, "unchecked", voiceAnswer(recording), false, null, null,
				"voice-recording", null,
				json(VOICE_NO_TEXT), NOT_CHECKED);
		assertFalse(entries.get(1).get("item").get("payload").has("text"));
		// and the photo item is unchecked with its files
		assertTeacherEntry(entries.get(2), photo, "unchecked", photoAnswer(photos), false, null, null,
				"photo-answer",
				"Photo of your room", json(PHOTO_PAYLOAD), NOT_CHECKED);
		// and checkedAt, comment, commentedAt and previous are null in all three
		assertCheckedAtNull(entries);
		assertCommentNull(entries);
		assertPreviousNull(entries);
		// and complete is true in all three, with two units for "Cats" and none for the others
		assertEquals(2, entries.get(0).get("units").size());
		assertUnit(entries.get(0), "0", "correct", 1, null, true, List.of("cat", "kitty"));
		assertUnit(entries.get(0), "1", "wrong", 1, null, false, List.of("mat", "rug"));
		// and attempts is 1 and maxAttempts null in all three
		for (JsonNode entry : entries) {
			assertEquals(json("true"), entry.get("complete"));
			assertEquals(json("1"), entry.get("attempts"));
			assertEquals(json("null"), entry.get("maxAttempts"));
		}
		// and teacherOnly is false in all three
		for (JsonNode entry : entries) {
			assertTrue(entry.get("teacherOnly").isBoolean());
			assertFalse(entry.get("teacherOnly").asBoolean());
		}
	}

	@Test
	@DisplayName("[answers/R9-S2] A Russian lesson shows the item as answered after an edit, and the order follows the moves")
	void aRussianLessonShowsTheItemAsAnsweredAfterAnEdit() {
		// given teacher A with the course "Литература 9 класс", the student "Анна Иванова" and a lesson with "Лес" and "Дом"
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Литература 9 класс", "ru", null);
		UUID lesson = createLesson(teacher, course, "Урок", 1);
		UUID part = createPart(teacher, lesson, "Часть", 1);
		UUID forest = createGapFillItem(teacher, part, "Лес", 1, 1, gap("ёлка"), gap("Ёж", "ёж"));
		UUID house = createGapFillItem(teacher, part, "Дом", 2, 1, gap("кот"));
		UUID anna = assignedStudent(teacher, course, "Анна Иванова", "anna@example.com");
		createAccess(course, anna, lesson);
		JsonNode forestAsAnswered = json(readItem(forest).payload());
		JsonNode houseAsAnswered = json(readItem(house).payload());
		// and she answered both correctly
		TestClient student = loggedInAs("anna@example.com");
		succeeds(submit(student, course, lesson, forest, "ёлка", "ёж"));
		succeeds(submit(student, course, lesson, house, "кот"));
		// and teacher A edits "Лес" to "Бор" with other gaps and moves "Дом" before it
		TestClient teacherClient = loggedInAs("a@example.com");
		succeeds(teacherClient.patch(itemUrl(course, lesson, part, forest),
				editBody(1, "Бор", gapFillPayload(gap("сосна"), gap("ёж")))));
		succeeds(teacherClient.patch(itemUrl(course, lesson, part, house) + "/position", positionBody(1)));

		// when teacher A reads her answers of the lesson
		Response response = teacherReads(teacherClient, course, anna, lesson);

		// then the entries are "Дом" unchanged and "Лес" as it was answered, with itemChanged true
		JsonNode entries = okEntries(response, 2);
		assertTeacherEntry(entries.get(0), house, "correct", strings("кот"), false,
				perGap(new String[] { "кот" }), strings("correct"), "gap-fill", "Дом", houseAsAnswered,
				completeUnits(1));
		assertTeacherEntry(entries.get(1), forest, "correct", strings("ёлка", "ёж"), true,
				perGap(new String[] { "ёлка" }, new String[] { "Ёж", "ёж" }), strings("correct", "correct"),
				"gap-fill", "Лес", forestAsAnswered, completeUnits(2));
		// and neither the new title nor the new gap is shown
		response.then().body(not(containsString("Бор"))).body(not(containsString("сосна")));
	}

	@Test
	@DisplayName("[answers/R9-S3] A closed lesson is still read, and an open one gives the same entries")
	void aClosedLessonIsStillRead() {
		// given teacher A with a student assigned to a course, a lesson closed for the student holding an answered item
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		TestClient student = loggedInAs("anna@example.com");
		succeeds(submit(student, open.course(), open.lesson(), open.item(), "dog"));
		TestClient teacher = loggedInAs("a@example.com");
		succeeds(close(teacher, open.course(), open.student(), open.lesson()));

		// when teacher A reads the closed lesson, opens it and reads, and closes it and reads
		Response closed = teacherReads(teacher, open.course(), open.student(), open.lesson());
		succeeds(open(teacher, open.course(), open.student(), open.lesson()));
		Response opened = teacherReads(teacher, open.course(), open.student(), open.lesson());
		succeeds(close(teacher, open.course(), open.student(), open.lesson()));
		Response closedAgain = teacherReads(teacher, open.course(), open.student(), open.lesson());

		// then the three responses are 200 with the same one entry
		JsonNode entries = okEntries(closed, 1);
		assertTeacherEntry(entries.get(0), open.item(), "wrong", strings("dog"), false,
				perGap(new String[] { "cat" }), strings("wrong"), "gap-fill", "Cats",
				json(readItem(open.item()).payload()), completeUnits(1));
		assertEquals(entries, okEntries(opened, 1));
		assertEquals(entries, okEntries(closedAgain, 1));
	}

	@Test
	@DisplayName("[answers/R9-S4] A voice and a photo answer give their file ids, and the teacher reads the files by them")
	void aVoiceAndAPhotoAnswerGiveTheirFileIds() {
		// given teacher A with a student, a lesson with a voice item with a text and a photo item, and answers linking files
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen open = openVoiceLesson(teacher, "English B1", "en", "en", "Anna", "anna@example.com");
		UUID voice = voiceItem(teacher, open.part(), 1);
		UUID photo = photoItem(teacher, open.part(), 2, 3);
		TestClient student = loggedInAs("anna@example.com");
		byte[] audioBytes = RecordingFixtures.webm(900);
		Row audio = files().create(open.student(), teacher, audioBytes);
		succeeds(submitRaw(student, open.course(), open.lesson(), voice, mediaBody(audio.id())));
		byte[] photoBytes = PhotoFixtures.png(300);
		Row firstPhoto = files().createImage(open.student(), teacher, photoBytes, "image/png");
		Row secondPhoto = files().createImage(open.student(), teacher, photoBytes, "image/png");
		succeeds(submitRaw(student, open.course(), open.lesson(), photo, idsBody(firstPhoto.id(), secondPhoto.id())));
		TestClient teacherClient = loggedInAs("a@example.com");

		// when teacher A reads the answers and then each file by its id
		Response response = teacherReads(teacherClient, open.course(), open.student(), open.lesson());
		Response audioRead = teacherClient.get("/api/media/" + audio.id());
		Response firstRead = teacherClient.get("/api/media/" + firstPhoto.id());
		Response secondRead = teacherClient.get("/api/media/" + secondPhoto.id());

		// then the voice entry has {mediaId} and the photo entry {mediaIds}
		JsonNode entries = okEntries(response, 2);
		assertEquals(json(mediaBody(audio.id())), entries.get(0).get("answer"));
		assertEquals(json(idsBody(firstPhoto.id(), secondPhoto.id())), entries.get(1).get("answer"));
		// and the media reads are 200 with the uploaded bytes
		assertEquals(200, audioRead.statusCode());
		assertArrayEquals(audioBytes, audioRead.asByteArray());
		assertEquals(200, firstRead.statusCode());
		assertArrayEquals(photoBytes, firstRead.asByteArray());
		assertEquals(200, secondRead.statusCode());
		assertArrayEquals(photoBytes, secondRead.asByteArray());
	}

	@Test
	@DisplayName("[answers/R9-S5] An empty list for no answers, and only this student's answers of this lesson")
	void anEmptyListForNoAnswersAndOnlyThisStudentsAnswers() {
		// given teacher A with "Anna" and "Борис" assigned to "English B1" with the lessons "Greetings", "Food" and "Travel"
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID greetingsItem = open.item();
		UUID boris = assignedStudent(open.teacher(), open.course(), "Борис", "boris@example.com");
		UUID food = createLesson(open.teacher(), open.course(), "Food", 2);
		UUID foodItem = createGapFillItem(open.teacher(), createPart(open.teacher(), food, "Eat", 1), "Dogs", 1, 1,
				gap("dog"));
		UUID travel = createLesson(open.teacher(), open.course(), "Travel", 3);
		// and Anna answered both items and "Борис" answered the item of "Greetings"
		createAnswer(open.student(), greetingsItem, "wrong", "[\"zqanna1\"]");
		createAnswer(open.student(), foodItem, "wrong", "[\"zqanna2\"]");
		createAnswer(boris, greetingsItem, "wrong", "[\"zqboris\"]");
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A reads "Greetings" for Anna and for "Борис", "Food" for "Борис" and "Travel" for Anna
		Response annaGreetings = teacherReads(teacher, open.course(), open.student(), open.lesson());
		Response borisGreetings = teacherReads(teacher, open.course(), boris, open.lesson());
		Response borisFood = teacherReads(teacher, open.course(), boris, food);
		Response annaTravel = teacherReads(teacher, open.course(), open.student(), travel);

		// then the first has Anna's answer, the second the answer of "Борис", and the others are empty
		JsonNode annaEntries = okEntries(annaGreetings, 1);
		assertEquals(strings("zqanna1"), annaEntries.get(0).get("answer"));
		JsonNode borisEntries = okEntries(borisGreetings, 1);
		assertEquals(strings("zqboris"), borisEntries.get(0).get("answer"));
		okEntries(borisFood, 0);
		okEntries(annaTravel, 0);
	}

	@Test
	@DisplayName("[answers/R9-S10] The teacher reads previous with the item as answered, closed or open, and another teacher gets no previous")
	void theTeacherReadsPreviousWithTheItemAsAnsweredClosedOrOpenAndAnotherTeacherGetsNoPrevious() {
		// given teacher A with the course "English B1", the student "Anna Smith" and a lesson holding a gap-fill item answered by her, commented "Add the article" and answered again, closed for her, and teacher B with a student and a course
		Open open = openGapFill("Anna Smith", "anna@example.com", gap("cat"));
		createAnswer(open.student(), open.item(), "wrong", "[\"dog\"]");
		Instant commented = Instant.now(clock);
		storePrevious(open.student(), open.item(), null, null, "Add the article", commented, commented);
		JsonNode itemAsAnswered = json(readItem(open.item()).payload());
		TestClient teacherA = loggedInAs("a@example.com");
		succeeds(close(teacherA, open.course(), open.student(), open.lesson()));
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		UUID courseB = createCourse(teacherB, "Грамматика", "ru", null);
		assignedStudent(teacherB, courseB, "Борис", "boris@example.com");
		TestClient teacherBClient = loggedInAs("b@example.com");

		// when teacher A reads Anna's answers of the lesson (closed), the lesson is opened and teacher A reads again, and teacher B reads Anna's answers through A's course and lesson ids
		Response closedRead = teacherReads(teacherA, open.course(), open.student(), open.lesson());
		succeeds(open(teacherA, open.course(), open.student(), open.lesson()));
		Response openRead = teacherReads(teacherA, open.course(), open.student(), open.lesson());
		Response foreignRead = teacherReads(teacherBClient, open.course(), open.student(), open.lesson());

		// then the first two reads are 200 with the same one entry, whose previous has comment "Add the article" and result null and whose item is the item as answered last
		JsonNode closedEntries = okEntries(closedRead, 1);
		JsonNode openEntries = okEntries(openRead, 1);
		assertEquals(closedEntries, openEntries);
		JsonNode entry = openEntries.get(0);
		assertEquals("Add the article", entry.path("previous").path("comment").asString());
		assertTrue(entry.path("previous").path("result").isNull());
		assertEquals("gap-fill", entry.path("item").path("type").asString());
		assertEquals("Cats", entry.path("item").path("title").asString());
		assertEquals(itemAsAnswered, entry.path("item").path("payload"));
		// and teacher B's response is 404 NOT_FOUND with no errors property and a body containing neither "Add the article" nor previous
		assertNotFoundResponse(foreignRead);
		foreignRead.then().body(not(containsString("Add the article"))).body(not(containsString("previous")));
	}
}
