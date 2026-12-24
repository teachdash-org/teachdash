package com.teachdash.answers.api;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasKey;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.answers.support.AnswerReviewApiTest;
import com.teachdash.answers.support.HeldLock;
import com.teachdash.media.support.AnswerFiles.Row;
import com.teachdash.media.support.LogCapture;
import com.teachdash.media.support.RecordingFixtures;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** answers R12: the teacher of the student sets, replaces and removes a comment on an answer. */
class AnswerCommentApiTest extends AnswerReviewApiTest {

	/** The row is the given one: the comment columns are the only thing a comment may change. */
	private static void assertRowUnchanged(AnswerRow before, AnswerRow after) {
		assertEquals(before, after);
	}

	private static void assertComment(Comment comment, String text, Instant at) {
		assertEquals(new Comment(text, at), comment);
	}

	private static void assertNoComment(Comment comment) {
		assertEquals(new Comment(null, null), comment);
	}

	@Test
	@DisplayName("[answers/R12-S1] The teacher sets, replaces and repeats a comment, and only the comment columns change")
	void theTeacherSetsReplacesAndRepeatsACommentAndOnlyTheCommentColumnsChange() {
		// given teacher A with "English B1", "Anna Smith" and "Boris Black", the voice item answered by both, a verdict correct on Anna's answer
		Answered anna = answeredVoice();
		VoiceOpen open = anna.open();
		UUID boris = anotherVoiceStudent(open, "Boris Black", "boris@example.com");
		submitVoice(loggedInAs("boris@example.com"), open.teacher(), boris, open.course(), open.lesson(), anna.item());
		setVerdict(anna.studentId(), anna.item(), "correct", now());
		AnswerRow annaBefore = readAnswer(anna.studentId(), anna.item());
		AnswerRow borisBefore = readAnswer(boris, anna.item());
		Verdict verdictBefore = verdictOf(anna.studentId(), anna.item());

		// when teacher A reads Anna's answers, sends the comment, a minute later a replacement, a minute later the replacement again
		String submittedAt = okEntries(teacherReads(anna.teacher(), open.course(), anna.studentId(), open.lesson()), 1)
				.get(0).get("submittedAt").asString();
		Instant first = now();
		Response one = put(anna, body("Good, but say it slower", submittedAt));
		Comment afterOne = commentOf(anna.studentId(), anna.item());
		testClock().advance(Duration.ofMinutes(1));
		Response two = put(anna, body("Much better", submittedAt));
		Comment afterTwo = commentOf(anna.studentId(), anna.item());
		testClock().advance(Duration.ofMinutes(1));
		Response three = put(anna, body("Much better", submittedAt));
		Comment afterThree = commentOf(anna.studentId(), anna.item());

		// then all three responses are 204 with no body
		assertNoContent(one);
		assertNoContent(two);
		assertNoContent(three);
		// and the comment and its time follow the three requests
		assertComment(afterOne, "Good, but say it slower", first);
		assertComment(afterTwo, "Much better", first.plus(Duration.ofMinutes(1)));
		assertComment(afterThree, "Much better", first.plus(Duration.ofMinutes(2)));
		// and the verdict, answer, snapshot and submitted_at of Anna's row are unchanged
		assertRowUnchanged(annaBefore, readAnswer(anna.studentId(), anna.item()));
		assertEquals(verdictBefore, verdictOf(anna.studentId(), anna.item()));
		// and Boris's row has no comment and is unchanged
		assertNoComment(commentOf(boris, anna.item()));
		assertRowUnchanged(borisBefore, readAnswer(boris, anna.item()));
	}

	@Test
	@DisplayName("[answers/R12-S2] A Russian comment is stored as given in an open and in a closed lesson, on any type, and unknown properties are ignored")
	void aRussianCommentIsStoredAsGivenInAnOpenAndInAClosedLessonOnAnyType() {
		// given teacher A with "Литература 9 класс" (ru), "Анна Иванова", the lesson "Сочинение" closed for her, the photo item "Фото тетради" answered and the gap-fill item "Лес" answered ["сосна"] (wrong)
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Литература 9 класс", "ru", null);
		UUID lesson = createLesson(teacher, course, "Сочинение", 1);
		UUID part = createPart(teacher, lesson, "Часть", 1);
		UUID photo = titledPhotoItem(teacher, part, 1, "Фото тетради");
		UUID forest = createGapFillItem(teacher, part, "Лес", 2, 1, gap("ёлка"));
		UUID anna = assignedStudent(teacher, course, "Анна Иванова", "anna@example.com");
		createAnswer(anna, photo, "unchecked", "{\"mediaIds\": [\"" + UUID.randomUUID() + "\"]}");
		createAnswer(anna, forest, "wrong", "[\"сосна\"]");
		TestClient teacherClient = loggedInAs("a@example.com");
		AnswerRow photoBefore = readAnswer(anna, photo);
		AnswerRow forestBefore = readAnswer(anna, forest);
		Verdict forestVerdict = verdictOf(anna, forest);
		String text = "  Хорошо, ёлка 🙂\nНо проверь окончания  ";
		String withExtras = body(text, submittedAtOf(anna, photo));
		withExtras = withExtras.substring(0, withExtras.length() - 1) + ", \"result\": \"wrong\", \"extra\": 1}";
		Instant time = now();

		// when teacher A comments the photo with unknown properties, comments "Лес", opens the lesson and replaces the first comment
		Response first = put(teacherClient, course, anna, lesson, photo, withExtras);
		Comment photoAfterFirst = commentOf(anna, photo);
		Response second = put(teacherClient, course, anna, lesson, forest,
				body("Ёлка, а не сосна", submittedAtOf(anna, forest)));
		open(teacherClient, course, anna, lesson).then().statusCode(204);
		Response third = put(teacherClient, course, anna, lesson, photo, body("Ещё раз", submittedAtOf(anna, photo)));

		// then all responses are 204
		assertNoContent(first);
		assertNoContent(second);
		assertNoContent(third);
		// and the first row stored the text exactly as sent, then the replacement, with the clock as time
		assertComment(photoAfterFirst, text, time);
		assertComment(commentOf(anna, photo), "Ещё раз", time);
		// and "Лес" has its comment, the result wrong and checked_at null, unchanged
		assertComment(commentOf(anna, forest), "Ёлка, а не сосна", time);
		assertEquals(new Verdict("wrong", null), verdictOf(anna, forest));
		assertEquals(forestVerdict, verdictOf(anna, forest));
		assertRowUnchanged(forestBefore, readAnswer(anna, forest));
		assertRowUnchanged(photoBefore, readAnswer(anna, photo));
	}

	@Test
	@DisplayName("[answers/R12-S3] DELETE removes the comment, and DELETE with no comment is 204 too")
	void deleteRemovesTheCommentAndDeleteWithNoCommentIsNoContentToo() {
		// given a voice answer with a comment and the verdict wrong, and a gap-fill answer ["cat"] with no comment
		Answered voice = answeredVoice();
		VoiceOpen open = voice.open();
		UUID gapItem = createGapFillItem(open.teacher(), open.part(), "Cats", 2, 1, gap("cat"));
		createAnswer(voice.studentId(), gapItem, "correct", "[\"cat\"]");
		setVerdict(voice.studentId(), voice.item(), "wrong", now());
		setComment(voice.studentId(), voice.item(), "Say it slower", now());
		AnswerRow voiceBefore = readAnswer(voice.studentId(), voice.item());
		Verdict voiceVerdict = verdictOf(voice.studentId(), voice.item());
		List<String> gapBefore = tableState().stream().filter(row -> row.contains(gapItem.toString())).toList();

		// when teacher A sends DELETE for the voice item, again for it, and for the gap-fill item
		Response first = delete(voice, voice.item());
		Comment afterFirst = commentOf(voice.studentId(), voice.item());
		Response second = delete(voice, voice.item());
		Response third = delete(voice, gapItem);

		// then all three are 204 with no body
		assertNoContent(first);
		assertNoContent(second);
		assertNoContent(third);
		// and the voice row has no comment and keeps the result wrong and its checked_at
		assertNoComment(afterFirst);
		assertNoComment(commentOf(voice.studentId(), voice.item()));
		assertEquals(voiceVerdict, verdictOf(voice.studentId(), voice.item()));
		assertRowUnchanged(voiceBefore, readAnswer(voice.studentId(), voice.item()));
		// and the gap-fill row is unchanged with the result correct
		assertEquals(gapBefore, tableState().stream().filter(row -> row.contains(gapItem.toString())).toList());
		assertEquals("correct", verdictOf(voice.studentId(), gapItem).result());
	}

	@Test
	@DisplayName("[answers/R12-S4] A comment on an answer the student has submitted again is 409 ANSWER_CHANGED, submittedAt is compared in milliseconds and only the strict forms are accepted")
	void aCommentOnAnAnswerSubmittedAgainIsConflictAndSubmittedAtIsStrict() {
		// given a voice answer read by teacher A and then answered again, and a photo answer with submitted_at "2026-03-01T10:00:00.123Z"
		Answered a = answeredVoice();
		VoiceOpen open = a.open();
		String readBefore = submittedAtOf(a.studentId(), a.item());
		testClock().advance(Duration.ofMinutes(1));
		submitVoice(a.student(), open.teacher(), a.studentId(), open.course(), open.lesson(), a.item());
		UUID photo = titledPhotoItem(open.teacher(), open.part(), 2, "Photo");
		submitPhotos(a.student(), open.teacher(), a.studentId(), open.course(), open.lesson(), photo, 1);
		setSubmittedAt(a.studentId(), photo, Instant.parse("2026-03-01T10:00:00.123Z"));

		// when teacher A comments the voice item with the old submittedAt, and the photo item with each of the eleven forms
		Response voice = put(a, body("ok", readBefore));
		Comment voiceAfter = commentOf(a.studentId(), a.item());
		List<String> forms = List.of("2026-03-01T10:00:00.123987Z", "2026-03-01T10:00:00.124Z",
				"2026-03-01T10:00:00.123Z", "2026-03-01T11:00:00.123+01:00", "2026-03-01T10:00:00.123",
				"2026-03-01T10:00:00.1230000000Z", "2026-03-01 10:00:00.123Z", "2026-03-01T10:00Z",
				"+300000-01-01T00:00:00Z",
				"-9999-01-01T00:00:00Z", "+999999999-01-01T00:00:00Z");
		List<Response> photos = new ArrayList<>();
		List<Comment> stored = new ArrayList<>();
		for (String form : forms) {
			testClock().advance(Duration.ofSeconds(1));
			photos.add(put(a, photo, body("text " + stored.size(), form)));
			stored.add(commentOf(a.studentId(), photo));
		}

		// then the voice request is 409 ANSWER_CHANGED and the voice row has no comment
		assertConflict(voice, "ANSWER_CHANGED");
		assertNoComment(voiceAfter);
		// and the photo responses are 204, 409, 204 and 204
		assertNoContent(photos.get(0));
		assertConflict(photos.get(1), "ANSWER_CHANGED");
		assertNoContent(photos.get(2));
		assertNoContent(photos.get(3));
		// and the 409 changed nothing
		assertEquals(stored.get(0), stored.get(1));
		// and the last seven are 400 VALIDATION_FAILED at submittedAt INVALID_FORMAT and changed nothing
		for (int i = 4; i < forms.size(); i++) {
			assertErrors(photos.get(i), List.of(error("submittedAt", "INVALID_FORMAT")));
			assertEquals(stored.get(3), stored.get(i));
		}
	}

	@Test
	@DisplayName("[answers/R12-S5] A missing or invalid text or submittedAt is 400 VALIDATION_FAILED at that field, the limits count UTF-16 units, and a refused value is never echoed")
	void aMissingOrInvalidTextOrSubmittedAtIsValidationFailed() {
		// given a voice answer with the comment "Старый" already set
		Answered a = answeredVoice();
		setComment(a.studentId(), a.item(), "Старый", now());
		String s = submittedAtOf(a.studentId(), a.item());
		List<String> before = tableState();
		String at = ", \"submittedAt\": \"" + s + "\"}";

		// when teacher A sends the seventeen bodies in turn
		List<String> bodies = List.of(
				"{\"submittedAt\": \"" + s + "\"}",
				"{\"text\": null" + at,
				"{\"text\": \"\"" + at,
				"{\"text\": \"   \"" + at,
				"{\"text\": \"\\n\\t\"" + at,
				"{\"text\": \"\\u00a0\"" + at,
				"{\"text\": 1" + at,
				"{\"text\": [\"a\"]" + at,
				"{\"text\": \"a\\u0000b\"" + at,
				"{\"text\": \"a\\ud800b\"" + at,
				"{\"text\": \"" + "ё".repeat(2001) + "\"" + at,
				"{\"text\": \"" + "😀".repeat(1001) + "\"" + at,
				"{\"text\": \"ok\"}",
				"{\"text\": \"ok\", \"submittedAt\": null}",
				"{\"text\": \"ok\", \"submittedAt\": \"yesterday\"}",
				"{\"text\": 1, \"submittedAt\": \"yesterday\"}",
				"{\"text\": \"a\\u0000" + SECRET_FAULT + "\"" + at);
		List<Response> responses = new ArrayList<>();
		for (String body : bodies) {
			responses.add(put(a, body));
		}
		List<String> afterRefused = tableState();
		Response longest = put(a, body("ё".repeat(2000), s));
		Comment afterLongest = commentOf(a.studentId(), a.item());
		Response emoji = put(a, body("😀".repeat(1000), s));
		Comment afterEmoji = commentOf(a.studentId(), a.item());

		// then each of the first seventeen is 400 VALIDATION_FAILED with exactly the errors of its body, sorted by field
		List<List<Map<String, String>>> expected = List.of(
				List.of(error("text", "REQUIRED")),
				List.of(error("text", "REQUIRED")),
				List.of(error("text", "REQUIRED")),
				List.of(error("text", "REQUIRED")),
				List.of(error("text", "REQUIRED")),
				List.of(error("text", "REQUIRED")),
				List.of(error("text", "INVALID_TYPE")),
				List.of(error("text", "INVALID_TYPE")),
				List.of(error("text", "INVALID_FORMAT")),
				List.of(error("text", "INVALID_FORMAT")),
				List.of(error("text", "TOO_LONG")),
				List.of(error("text", "TOO_LONG")),
				List.of(error("submittedAt", "REQUIRED")),
				List.of(error("submittedAt", "REQUIRED")),
				List.of(error("submittedAt", "INVALID_FORMAT")),
				List.of(error("submittedAt", "INVALID_FORMAT"), error("text", "INVALID_TYPE")),
				List.of(error("text", "INVALID_FORMAT")));
		for (int i = 0; i < responses.size(); i++) {
			assertErrors(responses.get(i), expected.get(i), "секретныйсбой");
		}
		// and the row keeps "Старый" until the last two
		assertEquals(before, afterRefused);
		// and the last two are 204 and store the texts exactly
		assertNoContent(longest);
		assertEquals("ё".repeat(2000), afterLongest.text());
		assertNoContent(emoji);
		assertEquals("😀".repeat(1000), afterEmoji.text());
	}

	@Test
	@DisplayName("[answers/R12-S6] An item with no answer row is 404, and the lookup comes before the input check")
	void anItemWithNoAnswerRowIsNotFoundBeforeTheInputCheck() {
		// given a lesson open holding an unanswered voice item and an answered one
		Answered a = answeredVoice();
		UUID unanswered = createItem(a.open().teacher(), a.open().part(), "voice-recording", VOICE_NO_TEXT, 2,
				"Unanswered");
		List<String> before = tableState();

		// when teacher A sends a valid PUT, PUT {"text": ""} and DELETE for the unanswered item
		Response valid = put(a, unanswered, body("Good", Instant.now(clock)));
		Response invalid = put(a, unanswered, "{\"text\": \"\"}");
		Response deleted = delete(a, unanswered);

		// then all three are 404 NOT_FOUND with no errors property and equal bodies
		for (Response response : List.of(valid, invalid, deleted)) {
			assertNotFoundResponse(response);
			assertEquals(bodyOf(valid), bodyOf(response));
		}
		// and no row exists for the unanswered item and the answered row is unchanged
		assertNull(readAnswer(a.studentId(), unanswered));
		assertEquals(before, tableState());
	}

	@Test
	@DisplayName("[answers/R12-S7] Another teacher's course, student, lesson, item or answer and malformed ids are one identical 404")
	void anotherTeachersDataAndMalformedIdsAreOneIdentical404() {
		// given teacher A with "Anna" and "Вера", "English B1" and "English B2", teacher B with "Грамматика", "Борис" and the removed "Глеб"
		UUID teacherA = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID anna = teacherStudent(teacherA, "Anna", "anna@example.com");
		UUID vera = teacherStudent(teacherA, "Вера", "vera@example.com");
		UUID b1 = createCourse(teacherA, "English B1", "en", "en");
		assignCourse(b1, anna);
		UUID greetings = createLesson(teacherA, b1, "Greetings", 1);
		UUID greetingsItem = answeredItem(teacherA, greetings, "voice-recording", VOICE_NO_TEXT, anna);
		UUID articles = createLesson(teacherA, b1, "Articles", 2);
		UUID articlesItem = answeredItem(teacherA, articles, "voice-recording", VOICE_NO_TEXT, anna);
		UUID b2 = createCourse(teacherA, "English B2", "en", "en");
		assignCourse(b2, anna);
		assignCourse(b2, vera);
		UUID travel = createLesson(teacherA, b2, "Travel", 1);
		UUID travelItem = answeredItem(teacherA, travel, "photo-answer", PHOTO_PAYLOAD, anna);
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		UUID grammar = createCourse(teacherB, "Грамматика", "ru", null);
		UUID boris = assignedStudent(teacherB, grammar, "Борис", "boris@example.com");
		UUID gleb = assignedStudent(teacherB, grammar, "Глеб", "gleb@example.com");
		UUID verb = createLesson(teacherB, grammar, "Глагол", 1);
		UUID verbItem = answeredItem(teacherB, verb, "voice-recording", VOICE_NO_TEXT, boris);
		TestClient a = loggedInAs("a@example.com");
		TestClient b = loggedInAs("b@example.com");
		b.delete("/api/teacher/students/" + gleb).then().statusCode(204);
		UUID unassigned = teacherStudent(teacherA, "Unassigned", "unassigned@example.com");
		Response referenceRead = teacherReads(a, grammar, anna, verb);
		List<String> before = tableState();
		String valid = body("Good", Instant.now(clock));

		// when teacher A sends PUT and DELETE for the data of another teacher, for mismatching, unknown and malformed ids, teacher B for "Борис" with A's lesson, and teacher A for "Глеб" and the unassigned student
		List<Object[]> hidden = new ArrayList<>();
		hidden.add(new Object[] { grammar, anna, greetings, greetingsItem });
		hidden.add(new Object[] { b1, anna, verb, greetingsItem });
		hidden.add(new Object[] { b1, anna, greetings, verbItem });
		hidden.add(new Object[] { b1, boris, greetings, greetingsItem });
		hidden.add(new Object[] { b1, vera, greetings, greetingsItem });
		hidden.add(new Object[] { b1, anna, greetings, travelItem });
		hidden.add(new Object[] { b1, anna, greetings, articlesItem });
		hidden.add(new Object[] { b1, anna, articles, greetingsItem });
		hidden.add(new Object[] { b2, anna, greetings, greetingsItem });
		hidden.add(new Object[] { UUID.randomUUID(), anna, greetings, greetingsItem });
		hidden.add(new Object[] { b1, UUID.randomUUID(), greetings, greetingsItem });
		hidden.add(new Object[] { b1, anna, UUID.randomUUID(), greetingsItem });
		hidden.add(new Object[] { b1, anna, greetings, UUID.randomUUID() });
		for (String malformed : List.of("abc", "123")) {
			hidden.add(new Object[] { malformed, anna, greetings, greetingsItem });
			hidden.add(new Object[] { b1, malformed, greetings, greetingsItem });
			hidden.add(new Object[] { b1, anna, malformed, greetingsItem });
			hidden.add(new Object[] { b1, anna, greetings, malformed });
		}
		hidden.add(new Object[] { grammar, gleb, verb, verbItem });
		hidden.add(new Object[] { b1, unassigned, greetings, greetingsItem });
		List<Response> responses = new ArrayList<>();
		for (Object[] ids : hidden) {
			responses.add(put(a, ids[0], ids[1], ids[2], ids[3], valid));
			responses.add(delete(a, ids[0], ids[1], ids[2], ids[3]));
		}
		responses.add(put(b, grammar, boris, greetings, verbItem, valid));
		responses.add(delete(b, grammar, boris, greetings, verbItem));

		// then every response is the same 404 as the read of R9-S6, naming no title, answer or comment
		for (Response response : responses) {
			assertNotFoundResponse(response);
			response.then()
					.body(not(containsString("Greetings")))
					.body(not(containsString("Travel")))
					.body(not(containsString("Глагол")))
					.body(not(containsString("Good")));
			assertEquals(bodyOf(referenceRead), bodyOf(response));
		}
		// and no row of any student has changed
		assertEquals(before, tableState());
	}

	@Test
	@DisplayName("[answers/R12-S8] A student and an admin get 403, a deactivated teacher and a visitor get 401, and the check order holds")
	void aStudentAndAnAdminGet403AVisitorAndADeactivatedTeacherGet401AndTheCheckOrderHolds() {
		// given teacher A, Anna with an answered voice item, another student, an admin, a visitor and teacher B deactivated after login
		Answered a = answeredVoice();
		VoiceOpen open = a.open();
		anotherVoiceStudent(open, "Boris Black", "boris@example.com");
		TestClient otherStudent = loggedInAs("boris@example.com");
		TestClient admin = loggedInAdmin();
		TestClient visitor = newClient();
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		TestClient deactivated = loggedInAs("b@example.com");
		setInactive(teacherB);
		String sa = submittedAtOf(a.studentId(), a.item());
		String valid = body("Good", sa);
		List<String> before = tableState();

		// when each of them sends PUT and DELETE for the item and for an unknown item, and teacher A sends the three ordered requests
		List<Response> forbidden = new ArrayList<>();
		for (TestClient client : List.of(a.student(), otherStudent, admin)) {
			forbidden.add(put(client, open.course(), a.studentId(), open.lesson(), a.item(), valid));
			forbidden.add(delete(client, open.course(), a.studentId(), open.lesson(), a.item()));
			forbidden.add(put(client, open.course(), a.studentId(), open.lesson(), UUID.randomUUID(), valid));
			forbidden.add(delete(client, open.course(), a.studentId(), open.lesson(), UUID.randomUUID()));
		}
		List<Response> unauthenticated = new ArrayList<>();
		for (TestClient client : List.of(visitor, deactivated)) {
			unauthenticated.add(put(client, open.course(), a.studentId(), open.lesson(), a.item(), valid));
			unauthenticated.add(delete(client, open.course(), a.studentId(), open.lesson(), a.item()));
			unauthenticated.add(put(client, open.course(), a.studentId(), open.lesson(), UUID.randomUUID(), valid));
			unauthenticated.add(delete(client, open.course(), a.studentId(), open.lesson(), UUID.randomUUID()));
		}
		Response unknownItem = put(a, UUID.randomUUID(), "{\"text\": \"\"}");
		Response invalidBody = put(a, "{\"text\": \"\"}");
		Response olderBody = put(a,
				body("Good", readAnswer(a.studentId(), a.item()).submittedAt().minus(Duration.ofMinutes(1))));

		// then the students and the admin get 403 FORBIDDEN, the visitor and teacher B 401 UNAUTHENTICATED, none with an answer
		for (Response response : forbidden) {
			assertForbidden(response);
			response.then().body(not(containsString("mediaId")));
		}
		for (Response response : unauthenticated) {
			assertUnauthenticated(response);
			response.then().body(not(containsString("mediaId")));
		}
		// and teacher A gets 404, 400 and 409 ANSWER_CHANGED in this order
		assertNotFoundResponse(unknownItem);
		assertEquals(400, invalidBody.statusCode(), invalidBody.asString());
		assertEquals("VALIDATION_FAILED", invalidBody.jsonPath().getString("code"));
		assertConflict(olderBody, "ANSWER_CHANGED");
		// and no row has changed
		assertEquals(before, tableState());
	}

	@Test
	@DisplayName("[answers/R12-S9] A new submit after a comment clears the comment and the verdict, and the old read is refused")
	void aNewSubmitAfterACommentClearsTheCommentAndTheVerdictAndTheOldReadIsRefused() {
		// given Anna's voice answer with the verdict correct and the comment "Good" set
		Answered a = answeredVoice();
		String firstSubmittedAt = submittedAtOf(a.studentId(), a.item());
		setVerdict(a.studentId(), a.item(), "correct", now());
		setComment(a.studentId(), a.item(), "Good", now());

		// when a minute later Anna submits another file, and teacher A sends the comment "Again" with the submittedAt of the first answer
		testClock().advance(Duration.ofMinutes(1));
		Instant secondTime = now();
		Row second = submitVoice(a.student(), a.open().teacher(), a.studentId(), a.open().course(), a.open().lesson(),
				a.item());
		AnswerRow afterSubmit = readAnswer(a.studentId(), a.item());
		Verdict verdictAfterSubmit = verdictOf(a.studentId(), a.item());
		Comment commentAfterSubmit = commentOf(a.studentId(), a.item());
		Response response = put(a, body("Again", firstSubmittedAt));

		// then after the submit the row is unchecked with checked_at, comment_text and commented_at null, the second file and the new submitted_at
		assertEquals(new Verdict("unchecked", null), verdictAfterSubmit);
		assertNoComment(commentAfterSubmit);
		assertEquals(voiceAnswer(second), answerOf(afterSubmit));
		assertEquals(secondTime, afterSubmit.submittedAt());
		// and the comment request is 409 ANSWER_CHANGED and the row still has no comment
		assertConflict(response, "ANSWER_CHANGED");
		assertNoComment(commentOf(a.studentId(), a.item()));
	}

	@Test
	@DisplayName("[answers/R12-S10] A submit arriving during a comment queues behind it, and the comment does not survive the submit")
	void aSubmitArrivingDuringACommentQueuesBehindIt() throws Exception {
		// given Anna's answered voice item read by teacher A, and the test holding Anna's answer row FOR UPDATE
		Answered a = answeredVoice();
		String sa = submittedAtOf(a.studentId(), a.item());
		Row second = files().create(a.studentId(), a.open().teacher(), RecordingFixtures.webm(800));

		// when teacher A sends the comment, the test sees it wait, a minute passes, Anna submits another file, the test sees it wait, and the lock is released
		Raced raced;
		try (HeldLock lock = new HeldLock(dataSource, LOCK_ANSWER, a.studentId(), a.item())) {
			raced = race(lock,
					new Step("the comment", () -> {
					}, () -> put(a, body("Good", sa))),
					new Step("the submit", () -> testClock().advance(Duration.ofMinutes(1)),
							() -> submitRaw(a.student(), a.open().course(), a.open().lesson(), a.item(),
									mediaBody(second.id()))));
		}

		// then the comment is 204 and the submit is 200
		Response comment = raced.responses().get(0);
		Response submit = raced.responses().get(1);
		assertAll(
				() -> assertEquals(204, comment.statusCode(), described("the comment", comment)),
				() -> assertEquals(200, submit.statusCode(), described("the submit", submit)));
		// and the row ends with the second file, unchecked, no comment, no commented_at and the new submitted_at
		AnswerRow row = readAnswer(a.studentId(), a.item());
		assertEquals(voiceAnswer(second), answerOf(row));
		assertEquals(new Verdict("unchecked", null), verdictOf(a.studentId(), a.item()));
		assertNoComment(commentOf(a.studentId(), a.item()));
		assertEquals(now(), row.submittedAt());
	}

	@Test
	@DisplayName("[answers/R12-S11] An unassign, a student removal or a teacher deactivation arriving during a comment queues behind it and never gives a 500")
	void anEndingArrivingDuringACommentQueuesBehindIt() throws Exception {
		// given teacher A with "Anna", "Борис" and a bystander, teacher B with "Вера", each with an answered voice item in an open lesson
		UUID teacherA = createTeacher("a@example.com", TEACHER_PASSWORD);
		Answered anna = answeredVoiceFor(teacherA, "English B1", "en", "en", "Anna", "anna@example.com");
		UUID cyril = anotherVoiceStudent(anna.open(), "Cyril", "cyril@example.com");
		submitVoice(loggedInAs("cyril@example.com"), teacherA, cyril, anna.open().course(), anna.open().lesson(),
				anna.item());
		Answered boris = answeredVoiceFor(teacherA, "Английский B2", "ru", "en", "Борис", "boris@example.com");
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		Answered vera = answeredVoiceFor(teacherB, "Грамматика", "ru", null, "Вера", "vera@example.com");
		TestClient b = loggedInAs("b@example.com");
		Answered veraAsB = new Answered(vera.open(), vera.item(), vera.student(), b, vera.file());
		TestClient admin = loggedInAdmin();
		AnswerRow cyrilBefore = readAnswer(cyril, anna.item());

		// when in three runs the comment is sent and seen waiting, the ending is sent and seen waiting, and the lock is released
		Raced unassign = commentThenEnding(anna, "the unassign", () -> anna.teacher().delete(
				"/api/teacher/courses/" + anna.open().course() + "/students/" + anna.studentId()));
		Raced removal = commentThenEnding(boris, "the removal",
				() -> boris.teacher().delete("/api/teacher/students/" + boris.studentId()));
		Raced deactivation = commentThenEnding(veraAsB, "the deactivation",
				() -> admin.post("/api/admin/teachers/" + teacherB + "/deactivate"));

		// then in each run the comment is 204 and the ending is 204
		for (Raced raced : List.of(unassign, removal, deactivation)) {
			Response comment = raced.responses().get(0);
			Response ending = raced.responses().get(1);
			assertAll(
					() -> assertEquals(204, comment.statusCode(), described("the comment", comment)),
					() -> assertEquals(204, ending.statusCode(), described("the ending", ending)));
		}
		// and no answer, lesson_access row or assignment of the ended student exists
		assertNothingLeft(anna.studentId(), anna.open().course());
		assertNothingLeft(boris.studentId(), boris.open().course());
		assertNothingLeft(vera.studentId(), vera.open().course());
		// and the bystander's answer is unchanged
		assertEquals(cyrilBefore, readAnswer(cyril, anna.item()));
	}

	private Raced commentThenEnding(Answered a, String endingName, Callable<Response> ending) throws Exception {
		String sa = submittedAtOf(a.studentId(), a.item());
		try (HeldLock lock = new HeldLock(dataSource, LOCK_ANSWER, a.studentId(), a.item())) {
			return race(lock,
					new Step("the comment", () -> {
					}, () -> put(a, body("Good", sa))),
					new Step(endingName, () -> {
					}, ending));
		}
	}

	@Test
	@DisplayName("[answers/R12-S12] No answer, comment or refused value reaches the log")
	void noAnswerCommentOrRefusedValueReachesTheLog() {
		// given a voice item titled "секретныйключ" answered with a file, a gap-fill item with the gap "секретныйключ" answered ["секретныйответ"], and the log captured
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen open = openVoiceLesson(teacher, "English B1", "en", "en", "Anna Smith", "anna@example.com");
		UUID voice = createItem(teacher, open.part(), "voice-recording", VOICE_NO_TEXT, 1, SECRET_KEY);
		UUID gapItem = createGapFillItem(teacher, open.part(), "Cats", 2, 1, gap(SECRET_KEY));
		submitVoice(loggedInAs("anna@example.com"), teacher, open.student(), open.course(), open.lesson(), voice);
		createAnswer(open.student(), gapItem, "wrong", "[\"" + SECRET_ANSWER + "\"]");
		TestClient teacherClient = loggedInAs("a@example.com");
		String sa = submittedAtOf(open.student(), voice);
		String gapSa = submittedAtOf(open.student(), gapItem);

		try (LogCapture capture = new LogCapture()) {
			// when teacher A sets the comment on both answers, replaces and removes the comment of the voice item, and sends the two refused bodies
			List<Response> accepted = new ArrayList<>();
			accepted.add(put(teacherClient, open.course(), open.student(), open.lesson(), voice,
					body("секретныйкомментарий", sa)));
			accepted.add(put(teacherClient, open.course(), open.student(), open.lesson(), gapItem,
					body("секретныйкомментарий", gapSa)));
			accepted.add(put(teacherClient, open.course(), open.student(), open.lesson(), voice,
					body("секретныйкомментарий два", sa)));
			accepted.add(delete(teacherClient, open.course(), open.student(), open.lesson(), voice));
			Response refusedOne = put(teacherClient, open.course(), open.student(), open.lesson(), voice,
					"{\"text\": \"" + SECRET_FAULT + "\", \"submittedAt\": \"" + SECRET_FAULT + "\"}");
			Response refusedTwo = put(teacherClient, open.course(), open.student(), open.lesson(), voice,
					"{\"text\": \"a\\u0000" + SECRET_FAULT + "\", \"submittedAt\": \"" + sa + "\"}");

			// then the responses are 204 for the four accepted requests and 400 for the two refused ones
			for (Response response : accepted) {
				assertNoContent(response);
			}
			assertEquals(400, refusedOne.statusCode(), refusedOne.asString());
			assertEquals(400, refusedTwo.statusCode(), refusedTwo.asString());
			// and the log holds none of the secrets and no snapshot text
			String log = capture.text();
			for (String value : List.of(SECRET_KEY, SECRET_ANSWER, "секретныйкомментарий", SECRET_FAULT, "Say hello",
					"Fill: ")) {
				assertFalse(log.contains(value), "The log holds " + value);
			}
		}
	}

	@Test
	@DisplayName("[answers/R12-S13] A body over 64 KiB, a malformed body and an empty or non-object body are refused with the codes and the order of the submit")
	void bodiesOver64KiBMalformedEmptyAndNonObjectAreRefusedInTheOrderOfTheSubmit() {
		// given a voice answer read by teacher A
		Answered a = answeredVoice();
		String sa = submittedAtOf(a.studentId(), a.item());
		String valid = body("ok", sa);
		String exact = valid + " ".repeat(65536 - valid.length());
		String over = valid + " ".repeat(65537 - valid.length());
		UUID unknown = UUID.randomUUID();
		String trailing = valid + " xyz";
		Instant time = now();
		List<String> before = tableState();

		// when teacher A sends the bodies in the order of the scenario
		Response accepted = put(a, exact);
		Comment afterAccepted = commentOf(a.studentId(), a.item());
		List<String> stateAfterAccepted = tableState();
		Response overItem = put(a, over);
		Response overUnknown = put(a, unknown, over);
		Response brokenUnknown = put(a, unknown, "{\"text\":");
		Response trailingUnknown = put(a, unknown, trailing);
		Response brokenItem = put(a, "{\"text\":");
		Response trailingItem = put(a, trailing);
		List<Response> notObjects = new ArrayList<>();
		for (String text : List.of("", "null", "[]", "\"x\"", "5", "{}")) {
			notObjects.add(put(a, text));
		}

		// then the first is 204
		assertNoContent(accepted);
		// and the 65537 bytes to the item are 413 FILE_TOO_LARGE with limitBytes 65536 and no errors property
		overItem.then().statusCode(413)
				.body("code", equalTo("FILE_TOO_LARGE"))
				.body("limitBytes", equalTo(65536))
				.body("$", not(hasKey("errors")));
		// and the 65537 bytes to the unknown item id are 404
		assertNotFoundResponse(overUnknown);
		// and the broken and trailing bodies to the unknown item are 404
		assertNotFoundResponse(brokenUnknown);
		assertNotFoundResponse(trailingUnknown);
		// and the same to the item are 400 MALFORMED_REQUEST with no errors property
		for (Response response : List.of(brokenItem, trailingItem)) {
			response.then().statusCode(400)
					.body("code", equalTo("MALFORMED_REQUEST"))
					.body("$", not(hasKey("errors")));
		}
		// and the last six are 400 VALIDATION_FAILED with REQUIRED at submittedAt and at text
		for (Response response : notObjects) {
			assertErrors(response, List.of(error("submittedAt", "REQUIRED"), error("text", "REQUIRED")));
		}
		// and only the first request changed the row
		assertComment(afterAccepted, "ok", time);
		assertEquals(stateAfterAccepted, tableState());
		assertFalse(before.equals(stateAfterAccepted));
	}
}
