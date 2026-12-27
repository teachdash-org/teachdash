package com.teachdash.answers.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.answers.support.AnswerReviewApiTest;
import com.teachdash.media.support.AnswerFiles.Row;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** answers R13: the student and the teacher read the comment and when it was set. */
class AnswerCommentReadApiTest extends AnswerReviewApiTest {

	private static final String MILLIS_INSTANT = "\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z";

	/** comment and commentedAt are present; commentedAt is the instant as ISO-8601 UTC with milliseconds. */
	private static void assertCommentOf(JsonNode entry, String text, Instant at) {
		assertEquals(text, entry.get("comment").asString());
		String time = entry.get("commentedAt").asString();
		assertTrue(time.matches(MILLIS_INSTANT), time);
		assertEquals(at, OffsetDateTime.parse(time).toInstant());
	}

	private static void assertNoCommentIn(JsonNode entry) {
		assertTrue(entry.has("comment"));
		assertTrue(entry.get("comment").isNull());
		assertTrue(entry.has("commentedAt"));
		assertTrue(entry.get("commentedAt").isNull());
	}

	private static void assertCheckedAtOf(JsonNode entry, Instant at) {
		assertEquals(at, OffsetDateTime.parse(entry.get("checkedAt").asString()).toInstant());
	}

	@Test
	@DisplayName("[answers/R13-S1] After a comment both reads give the text and the time, with the verdict independent of it")
	void afterACommentBothReadsGiveTheTextAndTheTimeWithTheVerdictIndependentOfIt() {
		// given "Anna Smith" with a lesson open holding the voice item "Say hello" and the gap-fill item "Cats", both answered
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen open = openVoiceLesson(teacher, "English B1", "en", "en", "Anna Smith", "anna@example.com");
		UUID hello = createItem(teacher, open.part(), "voice-recording", VOICE_NO_TEXT, 1, "Say hello");
		UUID cats = createGapFillItem(teacher, open.part(), "Cats", 2, 1, gap("cat"));
		TestClient student = loggedInAs("anna@example.com");
		Row file = submitVoice(student, teacher, open.student(), open.course(), open.lesson(), hello);
		succeeds(submit(student, open.course(), open.lesson(), cats, "cat"));
		TestClient teacherClient = loggedInAs("a@example.com");
		// and teacher A set the comment "Good", a minute later replaced it with "Much better" and set the verdict wrong, and set "Nice" on "Cats"
		setComment(open.student(), hello, "Good", now());
		testClock().advance(Duration.ofMinutes(1));
		Instant later = now();
		setComment(open.student(), hello, "Much better", later);
		setVerdict(open.student(), hello, "wrong", later);
		setComment(open.student(), cats, "Nice", later);

		// when Anna reads her answers of the lesson and teacher A reads Anna's answers
		Response studentRead = studentReads(student, open.course(), open.lesson());
		Response teacherRead = teacherReads(teacherClient, open.course(), open.student(), open.lesson());

		// then both responses are 200 with no-store and two entries with exactly the properties of R8 and R9
		JsonNode studentEntries = okEntries(studentRead, 2);
		JsonNode teacherEntries = okEntries(teacherRead, 2);
		assertStudentEntry(studentEntries.get(0), hello, "wrong", voiceAnswer(file), false, null, null, NOT_CHECKED);
		assertStudentEntry(studentEntries.get(1), cats, "correct", strings("cat"), false,
				perGap(new String[] { "cat" }), strings("correct"), completeUnits(1));
		assertTeacherEntry(teacherEntries.get(0), hello, "wrong", voiceAnswer(file), false, null, null,
				"voice-recording", "Say hello", json(VOICE_NO_TEXT), NOT_CHECKED);
		assertTeacherEntry(teacherEntries.get(1), cats, "correct", strings("cat"), false,
				perGap(new String[] { "cat" }), strings("correct"), "gap-fill", "Cats",
				json(readItem(cats).payload()), completeUnits(1));
		// and "Say hello" has the replacement comment with its time, the result wrong and the later checkedAt
		for (JsonNode entries : List.of(studentEntries, teacherEntries)) {
			assertCommentOf(entries.get(0), "Much better", later);
			assertCheckedAtOf(entries.get(0), later);
			// and "Cats" has the comment "Nice", the result correct and checkedAt null
			assertCommentOf(entries.get(1), "Nice", later);
			assertTrue(entries.get(1).get("checkedAt").isNull());
		}
	}

	@Test
	@DisplayName("[answers/R13-S2] A comment on a Russian answer reads the same, an edit of the item changes nothing, and another student's comment is not shown")
	void aCommentOnARussianAnswerReadsTheSameAnEditChangesNothingAndAnotherStudentsCommentIsNotShown() {
		// given "Анна Иванова" and "Борис Петров" with a lesson open holding the photo item "Фото тетради" answered by both
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen open = openVoiceLesson(teacher, "Литература 9 класс", "ru", null, "Анна Иванова",
				"anna@example.com");
		UUID boris = anotherVoiceStudent(open, "Борис Петров", "boris@example.com");
		UUID photo = titledPhotoItem(teacher, open.part(), 1, "Фото тетради");
		TestClient anna = loggedInAs("anna@example.com");
		TestClient borisClient = loggedInAs("boris@example.com");
		List<Row> annaPhotos = submitPhotos(anna, teacher, open.student(), open.course(), open.lesson(), photo, 1);
		List<Row> borisPhotos = submitPhotos(borisClient, teacher, boris, open.course(), open.lesson(), photo, 1);
		TestClient teacherClient = loggedInAs("a@example.com");
		JsonNode asAnswered = json(readItem(photo).payload());
		// and teacher A set the comment on Anna's answer only, then edited the item title to "Тетрадь"
		String text = "Хорошо, ёлка 🙂\nНо проверь";
		testClock().advance(Duration.ofMinutes(1));
		Instant time = now();
		setComment(open.student(), photo, text, time);
		succeeds(teacherClient.patch(itemUrl(open.course(), open.lesson(), open.part(), photo),
				editBody(1, "Тетрадь", Map.of("prompt", "Photograph your answer.", "maxPhotos", 3))));

		// when both students read their answers and teacher A reads each student's answers
		Response annaRead = studentReads(anna, open.course(), open.lesson());
		Response borisRead = studentReads(borisClient, open.course(), open.lesson());
		Response teacherReadAnna = teacherReads(teacherClient, open.course(), open.student(), open.lesson());
		Response teacherReadBoris = teacherReads(teacherClient, open.course(), boris, open.lesson());

		// then Anna's entries (both reads) have the comment exactly, its time and itemChanged true
		JsonNode annaEntry = okEntries(annaRead, 1).get(0);
		JsonNode teacherAnnaEntry = okEntries(teacherReadAnna, 1).get(0);
		assertStudentEntry(annaEntry, photo, "unchecked", photoAnswer(annaPhotos), true, null, null, NOT_CHECKED);
		assertTeacherEntry(teacherAnnaEntry, photo, "unchecked", photoAnswer(annaPhotos), true, null, null,
				"photo-answer", "Фото тетради", asAnswered, NOT_CHECKED);
		assertCommentOf(annaEntry, text, time);
		assertCommentOf(teacherAnnaEntry, text, time);
		// and Boris's entries have comment and commentedAt null
		JsonNode borisEntry = okEntries(borisRead, 1).get(0);
		JsonNode teacherBorisEntry = okEntries(teacherReadBoris, 1).get(0);
		assertStudentEntry(borisEntry, photo, "unchecked", photoAnswer(borisPhotos), true, null, null, NOT_CHECKED);
		assertTeacherEntry(teacherBorisEntry, photo, "unchecked", photoAnswer(borisPhotos), true, null, null,
				"photo-answer", "Фото тетради", asAnswered, NOT_CHECKED);
		assertNoCommentIn(borisEntry);
		assertNoCommentIn(teacherBorisEntry);
	}

	@Test
	@DisplayName("[answers/R13-S3] After DELETE and after a resubmit the comment is null again, and a verdict taken back keeps it")
	void afterDeleteAndAfterAResubmitTheCommentIsNullAndAVerdictTakenBackKeepsIt() {
		// given "Анна Иванова" with a lesson open holding the voice items "Чтение", "Пересказ" and "Диалог", answered, each with a comment and the verdict correct
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen open = openVoiceLesson(teacher, "Литература 9 класс", "ru", null, "Анна Иванова",
				"anna@example.com");
		UUID reading = createItem(teacher, open.part(), "voice-recording", VOICE_NO_TEXT, 1, "Чтение");
		UUID retelling = createItem(teacher, open.part(), "voice-recording", VOICE_NO_TEXT, 2, "Пересказ");
		UUID dialogue = createItem(teacher, open.part(), "voice-recording", VOICE_NO_TEXT, 3, "Диалог");
		TestClient student = loggedInAs("anna@example.com");
		submitVoice(student, teacher, open.student(), open.course(), open.lesson(), reading);
		submitVoice(student, teacher, open.student(), open.course(), open.lesson(), retelling);
		submitVoice(student, teacher, open.student(), open.course(), open.lesson(), dialogue);
		testClock().advance(Duration.ofMinutes(1));
		Instant commentTime = now();
		for (UUID item : List.of(reading, retelling, dialogue)) {
			setComment(open.student(), item, "Комментарий", commentTime);
			setVerdict(open.student(), item, "correct", commentTime);
		}
		TestClient teacherClient = loggedInAs("a@example.com");

		// when teacher A removes the comment of "Чтение", the student submits "Пересказ" again, teacher A takes the verdict back on "Диалог", and both read
		delete(teacherClient, open.course(), open.student(), open.lesson(), reading);
		testClock().advance(Duration.ofMinutes(1));
		Instant secondSubmit = now();
		Row secondFile = submitVoice(student, teacher, open.student(), open.course(), open.lesson(), retelling);
		teacherClient.delete(verdictPath(open.course(), open.student(), open.lesson(), dialogue));
		Response studentRead = studentReads(student, open.course(), open.lesson());
		Response teacherRead = teacherReads(teacherClient, open.course(), open.student(), open.lesson());

		// then both reads are 200 with three entries
		JsonNode studentEntries = okEntries(studentRead, 3);
		JsonNode teacherEntries = okEntries(teacherRead, 3);
		for (JsonNode entries : List.of(studentEntries, teacherEntries)) {
			// and "Чтение" has no comment and the result correct
			assertNoCommentIn(entries.get(0));
			assertEquals("correct", entries.get(0).get("result").asString());
			// and "Пересказ" has no comment, the result unchecked, checkedAt null, the second file and the second submit time
			assertNoCommentIn(entries.get(1));
			assertEquals("unchecked", entries.get(1).get("result").asString());
			assertTrue(entries.get(1).get("checkedAt").isNull());
			assertEquals(voiceAnswer(secondFile), entries.get(1).get("answer"));
			assertEquals(secondSubmit, submittedAt(entries.get(1)));
			// and "Диалог" keeps its first comment and time, with the result unchecked and checkedAt null
			assertCommentOf(entries.get(2), "Комментарий", commentTime);
			assertEquals("unchecked", entries.get(2).get("result").asString());
			assertTrue(entries.get(2).get("checkedAt").isNull());
		}
		// and the entries have exactly the properties of R8 and R9
		assertEquals(STUDENT_ENTRY, names(studentEntries.get(0)));
		assertEquals(TEACHER_ENTRY, names(teacherEntries.get(0)));
	}
}
