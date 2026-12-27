package com.teachdash.answers.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.answers.support.AnswersReadApiTest;
import com.teachdash.media.support.AnswerFiles;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** answers R11: both reads give when the teacher's verdict was set. */
class AnswerCheckedAtReadApiTest extends AnswersReadApiTest {

	private static final String MILLIS_INSTANT = "\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z";

	@Test
	@DisplayName("[answers/R11-S1] An answer checked by its type and an answer without a verdict have checkedAt null in both reads")
	void anAnswerCheckedByItsTypeAndAnAnswerWithoutAVerdictHaveCheckedAtNull() {
		// given the student "Anna Smith" with a lesson open holding a gap-fill item "Cats" and a voice item, both answered
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		UUID part = createPart(teacher, lesson, "Warm-up", 1);
		UUID cats = createGapFillItem(teacher, part, "Cats", 1, 1, gap("cat"));
		UUID voice = untitledVoiceItem(teacher, part, 2);
		UUID anna = assignedStudent(teacher, course, "Anna Smith", "anna@example.com");
		createAccess(course, anna, lesson);
		TestClient student = loggedInAs("anna@example.com");
		succeeds(submit(student, course, lesson, cats, "cat"));
		submitVoice(student, teacher, anna, course, lesson, voice);
		TestClient teacherClient = loggedInAs("a@example.com");

		// when Anna reads her answers of the lesson and teacher A reads Anna's answers
		Response studentRead = studentReads(student, course, lesson);
		Response teacherRead = teacherReads(teacherClient, course, anna, lesson);

		// then both responses have two entries, each with checkedAt present and null
		JsonNode studentEntries = okEntries(studentRead, 2);
		JsonNode teacherEntries = okEntries(teacherRead, 2);
		for (JsonNode entries : new JsonNode[] { studentEntries, teacherEntries }) {
			for (JsonNode entry : entries) {
				assertTrue(entry.has("checkedAt"));
				assertTrue(entry.get("checkedAt").isNull());
			}
		}
		// and "Cats" is correct and the voice entry is unchecked
		assertEquals("correct", studentEntries.get(0).get("result").asString());
		assertEquals("unchecked", studentEntries.get(1).get("result").asString());
		assertEquals("correct", teacherEntries.get(0).get("result").asString());
		assertEquals("unchecked", teacherEntries.get(1).get("result").asString());
	}

	@Test
	@DisplayName("[answers/R11-S2] After a verdict both reads give the result and the time of the verdict")
	void afterAVerdictBothReadsGiveTheResultAndTheTimeOfTheVerdict() {
		// given the student "Anna Smith" with a lesson open holding a voice item answered with a file
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		UUID part = createPart(teacher, lesson, "Warm-up", 1);
		UUID voice = untitledVoiceItem(teacher, part, 1);
		UUID anna = assignedStudent(teacher, course, "Anna Smith", "anna@example.com");
		createAccess(course, anna, lesson);
		TestClient student = loggedInAs("anna@example.com");
		AnswerFiles.Row recording = submitVoice(student, teacher, anna, course, lesson, voice);
		Instant submittedAt = readAnswer(anna, voice).submittedAt();
		// and teacher A set the verdict wrong, then a minute later correct
		testClock().advance(Duration.ofSeconds(30));
		setVerdict(anna, voice, "wrong", now());
		testClock().advance(Duration.ofMinutes(1));
		Instant verdictTime = now();
		setVerdict(anna, voice, "correct", verdictTime);
		TestClient teacherClient = loggedInAs("a@example.com");

		// when Anna reads her answers and teacher A reads Anna's answers
		Response studentRead = studentReads(student, course, lesson);
		Response teacherRead = teacherReads(teacherClient, course, anna, lesson);

		// then both entries are correct with the time of the second verdict and the submit time unchanged
		JsonNode studentEntry = okEntries(studentRead, 1).get(0);
		JsonNode teacherEntry = okEntries(teacherRead, 1).get(0);
		assertStudentEntry(studentEntry, voice, "correct", voiceAnswer(recording), false, null, null, NOT_CHECKED);
		assertTeacherEntry(teacherEntry, voice, "correct", voiceAnswer(recording), false, null, null,
				"voice-recording", null, json(VOICE_NO_TEXT), NOT_CHECKED);
		assertCheckedAt(studentEntry, verdictTime);
		assertCheckedAt(teacherEntry, verdictTime);
		assertEquals(submittedAt, submittedAt(studentEntry));
		assertEquals(submittedAt, submittedAt(teacherEntry));
	}

	@Test
	@DisplayName("[answers/R11-S3] A verdict on a Russian answer reads the same, and an edit of the item changes nothing")
	void aVerdictOnARussianAnswerReadsTheSameAndAnEditOfTheItemChangesNothing() {
		// given "Анна Иванова" with a lesson open holding the photo-answer item "Фото тетради" answered with one photo
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Литература 9 класс", "ru", null);
		UUID lesson = createLesson(teacher, course, "Урок", 1);
		UUID part = createPart(teacher, lesson, "Часть", 1);
		UUID photo = titledPhotoItem(teacher, part, 1, "Фото тетради");
		UUID anna = assignedStudent(teacher, course, "Анна Иванова", "anna@example.com");
		createAccess(course, anna, lesson);
		TestClient student = loggedInAs("anna@example.com");
		var photos = submitPhotos(student, teacher, anna, course, lesson, photo, 1);
		JsonNode asAnswered = json(readItem(photo).payload());
		// and teacher A set the verdict wrong, then edited the item title to "Тетрадь"
		testClock().advance(Duration.ofMinutes(1));
		Instant verdictTime = now();
		setVerdict(anna, photo, "wrong", verdictTime);
		TestClient teacherClient = loggedInAs("a@example.com");
		testClock().advance(Duration.ofMinutes(1));
		succeeds(teacherClient.patch(itemUrl(course, lesson, part, photo),
				editBody(1, "Тетрадь", java.util.Map.of("prompt", "Photograph your answer.", "maxPhotos", 3))));

		// when Анна Иванова reads her answers and teacher A reads her answers
		Response studentRead = studentReads(student, course, lesson);
		Response teacherRead = teacherReads(teacherClient, course, anna, lesson);

		// then both entries are wrong with the time of the verdict and itemChanged true
		JsonNode studentEntry = okEntries(studentRead, 1).get(0);
		JsonNode teacherEntry = okEntries(teacherRead, 1).get(0);
		assertStudentEntry(studentEntry, photo, "wrong", photoAnswer(photos), true, null, null, NOT_CHECKED);
		assertTeacherEntry(teacherEntry, photo, "wrong", photoAnswer(photos), true, null, null, "photo-answer",
				"Фото тетради", asAnswered, NOT_CHECKED);
		assertCheckedAt(studentEntry, verdictTime);
		assertCheckedAt(teacherEntry, verdictTime);
	}

	@Test
	@DisplayName("[answers/R11-S4] After DELETE and after a resubmit checkedAt is null again, in both reads")
	void afterDeleteAndAfterAResubmitCheckedAtIsNullAgain() {
		// given "Анна Иванова" with a lesson open holding the voice items "Чтение" and "Пересказ", both answered
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Литература 9 класс", "ru", null);
		UUID lesson = createLesson(teacher, course, "Урок", 1);
		UUID part = createPart(teacher, lesson, "Часть", 1);
		UUID reading = createItem(teacher, part, "voice-recording", VOICE_NO_TEXT, 1, "Чтение");
		UUID retelling = createItem(teacher, part, "voice-recording", VOICE_NO_TEXT, 2, "Пересказ");
		UUID anna = assignedStudent(teacher, course, "Анна Иванова", "anna@example.com");
		createAccess(course, anna, lesson);
		TestClient student = loggedInAs("anna@example.com");
		submitVoice(student, teacher, anna, course, lesson, reading);
		submitVoice(student, teacher, anna, course, lesson, retelling);
		// and teacher A set the verdict correct on both
		testClock().advance(Duration.ofMinutes(1));
		setVerdict(anna, reading, "correct", now());
		setVerdict(anna, retelling, "correct", now());
		TestClient teacherClient = loggedInAs("a@example.com");

		// when teacher A takes the verdict back on "Чтение", the student submits "Пересказ" again, and both read
		teacherClient.delete(verdictPath(course, anna, lesson, reading));
		testClock().advance(Duration.ofMinutes(1));
		Instant secondSubmit = now();
		AnswerFiles.Row secondFile = submitVoice(student, teacher, anna, course, lesson, retelling);
		Response studentRead = studentReads(student, course, lesson);
		Response teacherRead = teacherReads(teacherClient, course, anna, lesson);

		// then both reads have the result unchecked and checkedAt null on both entries
		JsonNode studentEntries = okEntries(studentRead, 2);
		JsonNode teacherEntries = okEntries(teacherRead, 2);
		for (JsonNode entries : new JsonNode[] { studentEntries, teacherEntries }) {
			for (JsonNode entry : entries) {
				assertEquals("unchecked", entry.get("result").asString());
				assertTrue(entry.get("checkedAt").isNull());
			}
		}
		// and "Пересказ" has the second file and the time of the second submit
		JsonNode second = studentEntries.get(1);
		assertEquals(retelling.toString(), second.get("itemId").asString());
		assertEquals(voiceAnswer(secondFile), second.get("answer"));
		assertEquals(secondSubmit, submittedAt(second));
		assertNotEquals(secondSubmit, Instant.EPOCH);
	}

	private Instant now() {
		return Instant.now(clock).truncatedTo(ChronoUnit.MILLIS);
	}

	private static String verdictPath(UUID course, UUID student, UUID lesson, UUID item) {
		return "/api/teacher/courses/" + course + "/students/" + student + "/lessons/" + lesson + "/items/" + item
				+ "/answer/verdict";
	}

	/** Stores a verdict directly: the result and the time it was set. */
	private void setVerdict(UUID student, UUID item, String result, Instant checkedAt) {
		jdbc.sql(
				"update answers set result = :result, checked_at = :at where student_id = :student and item_id = :item")
				.param("result", result)
				.param("at", Timestamp.from(checkedAt))
				.param("student", student)
				.param("item", item)
				.update();
	}

	/** checkedAt is the instant, written as ISO-8601 UTC with milliseconds. */
	private static void assertCheckedAt(JsonNode entry, Instant expected) {
		String text = entry.get("checkedAt").asString();
		assertTrue(text.matches(MILLIS_INSTANT), text);
		assertEquals(expected, OffsetDateTime.parse(text).toInstant());
	}
}
