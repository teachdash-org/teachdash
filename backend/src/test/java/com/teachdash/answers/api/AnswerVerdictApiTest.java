package com.teachdash.answers.api;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasKey;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import javax.sql.DataSource;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.teachdash.answers.support.AnswersReadApiTest;
import com.teachdash.answers.support.HeldLock;
import com.teachdash.media.support.AnswerFiles.Row;
import com.teachdash.media.support.LogCapture;
import com.teachdash.media.support.RecordingFixtures;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** answers R10: the teacher of the student sets and takes back the verdict on an answer the system does not check. */
class AnswerVerdictApiTest extends AnswersReadApiTest {

	private static final Duration REQUEST_LIMIT = Duration.ofSeconds(30);

	private static final String LOCK_ANSWER = "select 1 from answers where student_id = ? and item_id = ? for update";

	private static final String SECRET_KEY = "секретныйключ";

	private static final String SECRET_ANSWER = "секретныйответ";

	private static final String SECRET_FAULT = "секретныйсбой";

	@Autowired
	private DataSource dataSource;

	/** Teacher A with a course, a lesson open for the student, a voice-recording item the student has answered. */
	private record Answered(
			VoiceOpen open,
			UUID item,
			TestClient student,
			TestClient teacher,
			Row file) {

		UUID studentId() {
			return open.student();
		}
	}

	/** The result and the time of the verdict as stored. */
	private record Verdict(
			String result,
			Instant checkedAt) {
	}

	private record Step(
			String name,
			Runnable before,
			Callable<Response> request) {
	}

	/** Teacher A, "English B1" (en, en), "Anna Smith" with the lesson open and the voice item "Say hello" answered. */
	private Answered answeredVoice() {
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		return answeredVoiceFor(teacher, "English B1", "en", "en", "Anna Smith", "anna@example.com");
	}

	private Answered answeredVoiceFor(
			UUID teacher,
			String courseTitle,
			String instruction,
			String target,
			String studentName,
			String studentEmail) {
		VoiceOpen open = openVoiceLesson(teacher, courseTitle, instruction, target, studentName, studentEmail);
		UUID item = createItem(teacher, open.part(), "voice-recording", VOICE_NO_TEXT, 1, "Say hello");
		return answered(open, item, open.student(), studentEmail, null);
	}

	private Answered answered(VoiceOpen open, UUID item, UUID student, String studentEmail, String teacherEmail) {
		TestClient studentClient = loggedInAs(studentEmail);
		Row file = submitVoice(studentClient, open.teacher(), student, open.course(), open.lesson(), item);
		TestClient teacherClient = teacherEmail == null ? loggedInAs("a@example.com") : loggedInAs(teacherEmail);
		return new Answered(new VoiceOpen(open.teacher(), open.course(), open.lesson(), open.part(), student), item,
				studentClient, teacherClient, file);
	}

	private static String verdictPath(Object course, Object student, Object lesson, Object item) {
		return "/api/teacher/courses/" + course + "/students/" + student + "/lessons/" + lesson + "/items/" + item
				+ "/answer/verdict";
	}

	private static String body(String result, Object submittedAt) {
		return "{\"result\": \"" + result + "\", \"submittedAt\": \"" + submittedAt + "\"}";
	}

	private static Response put(TestClient client, Object course, Object student, Object lesson, Object item,
			String body) {
		return client.put(verdictPath(course, student, lesson, item), body);
	}

	private static Response put(Answered a, UUID item, String body) {
		return put(a.teacher(), a.open().course(), a.studentId(), a.open().lesson(), item, body);
	}

	private static Response put(Answered a, String body) {
		return put(a, a.item(), body);
	}

	private static Response delete(TestClient client, Object course, Object student, Object lesson, Object item) {
		return client.delete(verdictPath(course, student, lesson, item));
	}

	private static Response delete(Answered a, UUID item) {
		return delete(a.teacher(), a.open().course(), a.studentId(), a.open().lesson(), item);
	}

	private Instant now() {
		return Instant.now(clock).truncatedTo(ChronoUnit.MILLIS);
	}

	/** The submittedAt of the stored answer, as the read gives it. */
	private String submittedAtOf(UUID student, UUID item) {
		return readAnswer(student, item).submittedAt().toString();
	}

	private Verdict verdictOf(UUID student, UUID item) {
		return jdbc.sql("select result, checked_at from answers where student_id = :student and item_id = :item")
				.param("student", student)
				.param("item", item)
				.query((rs, i) -> new Verdict(rs.getString("result"),
						rs.getTimestamp("checked_at") == null ? null : rs.getTimestamp("checked_at").toInstant()))
				.single();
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

	private void setSubmittedAt(UUID student, UUID item, Instant submittedAt) {
		jdbc.sql("update answers set submitted_at = :at where student_id = :student and item_id = :item")
				.param("at", Timestamp.from(submittedAt))
				.param("student", student)
				.param("item", item)
				.update();
	}

	/** Every stored answer with its verdict, answer, snapshot and times, as comparable text. */
	private List<String> tableState() {
		return jdbc.sql("""
				select student_id || '|' || item_id || '|' || result || '|' || coalesce(checked_at::text, '-') || '|'
				       || submitted_at::text || '|' || answer::text || '|' || item_version || '|'
				       || item_snapshot::text
				from answers order by student_id, item_id
				""")
				.query(String.class)
				.list();
	}

	private static void assertNoContent(Response response) {
		assertEquals(204, response.statusCode(), response.asString());
		assertEquals("", response.asString());
	}

	private static void assertConflict(Response response, String code) {
		response.then().statusCode(409)
				.body("code", equalTo(code))
				.body("$", not(hasKey("errors")));
	}

	/** The row is the given one but for the result. */
	private static void assertOnlyResultChanged(AnswerRow before, AnswerRow after, String result) {
		assertEquals(new AnswerRow(before.studentId(), before.itemId(), before.courseId(), before.itemType(), result,
				before.answer(), before.itemVersion(), before.snapshot(), before.submittedAt()), after);
	}

	private static void assertVerdict(Verdict verdict, String result, Instant checkedAt) {
		assertEquals(new Verdict(result, checkedAt), verdict);
	}

	// race helpers

	private record Raced(
			List<Response> responses) {
	}

	/** Starts each request after the previous one is seen waiting behind the lock, then releases the lock. */
	private Raced race(HeldLock lock, Step... steps) throws Exception {
		ExecutorService pool = Executors.newFixedThreadPool(2);
		try {
			Set<Integer> waiting = new HashSet<>();
			List<Future<Response>> requests = new ArrayList<>();
			for (Step step : steps) {
				step.before().run();
				Future<Response> request = pool.submit(step.request());
				requests.add(request);
				lock.awaitNewWaiter(jdbc, waiting, step.name(), request);
			}
			lock.release();
			List<Response> responses = new ArrayList<>();
			for (int i = 0; i < steps.length; i++) {
				responses.add(requests.get(i).get(REQUEST_LIMIT.toSeconds(), TimeUnit.SECONDS));
			}
			return new Raced(responses);
		}
		finally {
			lock.release();
			pool.shutdownNow();
			if (!pool.awaitTermination(REQUEST_LIMIT.toSeconds(), TimeUnit.SECONDS)) {
				throw new AssertionError("a request did not end within " + REQUEST_LIMIT + " after the race");
			}
		}
	}

	private static String described(String name, Response response) {
		return name + " answered " + response.statusCode() + " " + response.asString();
	}

	private long countInCourse(String table, UUID student, UUID course) {
		return jdbc.sql("select count(*) from " + table + " where student_id = :student and course_id = :course")
				.param("student", student)
				.param("course", course)
				.query(Long.class)
				.single();
	}

	private void assertNothingLeft(UUID student, UUID course) {
		assertAll(
				() -> assertEquals(0, countInCourse("answers", student, course), "answers of the student"),
				() -> assertEquals(0, countInCourse("lesson_access", student, course), "lesson_access of the student"),
				() -> assertEquals(0, countInCourse("course_assignments", student, course),
						"assignment of the student"));
	}

	// scenarios

	@Test
	@DisplayName("[answers/R10-S1] The teacher sets a verdict on a voice answer, changes and repeats it, and only the verdict columns change")
	void theTeacherSetsAVerdictOnAVoiceAnswerChangesAndRepeatsIt() {
		// given teacher A with "English B1", the students "Anna Smith" and "Boris Black", the lesson open for both, the voice item "Say hello" answered by both with a file, the injected clock fixed
		Answered anna = answeredVoice();
		VoiceOpen open = anna.open();
		UUID boris = anotherVoiceStudent(open, "Boris Black", "boris@example.com");
		submitVoice(loggedInAs("boris@example.com"), open.teacher(), boris, open.course(), open.lesson(), anna.item());
		AnswerRow annaBefore = readAnswer(anna.studentId(), anna.item());
		AnswerRow borisBefore = readAnswer(boris, anna.item());

		// when teacher A reads Anna's answers and sends correct, then (a minute later) wrong, then (a minute later) wrong again, each with the submittedAt read
		JsonNode read = okEntries(teacherReads(anna.teacher(), open.course(), anna.studentId(), open.lesson()), 1);
		String submittedAt = read.get(0).get("submittedAt").asString();
		Instant first = now();
		Response one = put(anna, body("correct", submittedAt));
		Verdict afterOne = verdictOf(anna.studentId(), anna.item());
		testClock().advance(Duration.ofMinutes(1));
		Response two = put(anna, body("wrong", submittedAt));
		Verdict afterTwo = verdictOf(anna.studentId(), anna.item());
		testClock().advance(Duration.ofMinutes(1));
		Response three = put(anna, body("wrong", submittedAt));
		Verdict afterThree = verdictOf(anna.studentId(), anna.item());

		// then all three responses are 204 with no body
		assertNoContent(one);
		assertNoContent(two);
		assertNoContent(three);
		// and the result and checked_at follow the three requests
		assertVerdict(afterOne, "correct", first);
		assertVerdict(afterTwo, "wrong", first.plus(Duration.ofMinutes(1)));
		assertVerdict(afterThree, "wrong", first.plus(Duration.ofMinutes(2)));
		// and Anna's row changed only in the verdict, and Boris's row is unchanged and unchecked
		assertOnlyResultChanged(annaBefore, readAnswer(anna.studentId(), anna.item()), "wrong");
		assertEquals(borisBefore, readAnswer(boris, anna.item()));
		assertVerdict(verdictOf(boris, anna.item()), "unchecked", null);
	}

	@Test
	@DisplayName("[answers/R10-S2] A verdict on a Russian photo answer is stored, and unknown properties are ignored")
	void aVerdictOnARussianPhotoAnswerIsStoredAndUnknownPropertiesAreIgnored() {
		// given teacher A with "Литература 9 класс" (ru), "Анна Иванова" with the lesson open holding the photo item "Фото тетради" answered with one photo
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen open = openVoiceLesson(teacher, "Литература 9 класс", "ru", null, "Анна Иванова",
				"anna@example.com");
		UUID photo = titledPhotoItem(teacher, open.part(), 1, "Фото тетради");
		TestClient student = loggedInAs("anna@example.com");
		submitPhotos(student, teacher, open.student(), open.course(), open.lesson(), photo, 1);
		TestClient teacherClient = loggedInAs("a@example.com");
		AnswerRow before = readAnswer(open.student(), photo);

		// when teacher A sends the verdict wrong with the properties comment "ёлка" and extra 1
		Response response = put(teacherClient, open.course(), open.student(), open.lesson(), photo,
				"{\"result\": \"wrong\", \"submittedAt\": \"" + before.submittedAt()
						+ "\", \"comment\": \"ёлка\", \"extra\": 1}");

		// then the response is 204 and the row is wrong with checked_at the clock
		assertNoContent(response);
		assertVerdict(verdictOf(open.student(), photo), "wrong", now());
		// and the title, the answer and the snapshot are unchanged
		assertOnlyResultChanged(before, readAnswer(open.student(), photo), "wrong");
		assertEquals("Фото тетради", readItem(photo).title());
	}

	@Test
	@DisplayName("[answers/R10-S3] DELETE takes the verdict back, and DELETE on an unchecked answer is 204 too")
	void deleteTakesTheVerdictBackAndOnAnUncheckedAnswerIsNoContentToo() {
		// given a voice answer with the verdict correct and a photo answer without a verdict in one open lesson
		Answered voice = answeredVoice();
		VoiceOpen open = voice.open();
		UUID photo = titledPhotoItem(open.teacher(), open.part(), 2, "Photo");
		submitPhotos(voice.student(), open.teacher(), voice.studentId(), open.course(), open.lesson(), photo, 1);
		setVerdict(voice.studentId(), voice.item(), "correct", now());
		AnswerRow voiceBefore = readAnswer(voice.studentId(), voice.item());
		AnswerRow photoBefore = readAnswer(voice.studentId(), photo);

		// when teacher A sends DELETE for the voice item, again for the voice item, and for the photo item
		Response first = delete(voice, voice.item());
		Response second = delete(voice, voice.item());
		Response third = delete(voice, photo);

		// then all three are 204 with no body
		assertNoContent(first);
		assertNoContent(second);
		assertNoContent(third);
		// and both rows are unchecked with checked_at null and nothing else changed
		assertVerdict(verdictOf(voice.studentId(), voice.item()), "unchecked", null);
		assertVerdict(verdictOf(voice.studentId(), photo), "unchecked", null);
		assertOnlyResultChanged(voiceBefore, readAnswer(voice.studentId(), voice.item()), "unchecked");
		assertEquals(photoBefore, readAnswer(voice.studentId(), photo));
	}

	@Test
	@DisplayName("[answers/R10-S4] A verdict on an answer of an auto-checked type is 409 ANSWER_AUTO_CHECKED, for PUT and DELETE, and stores nothing")
	void aVerdictOnAnAutoCheckedAnswerIsConflictForPutAndDelete() {
		// given a student with a lesson open holding a gap-fill item answered ["cat"] (correct) and a gap-fill item answered ["dog"] (wrong)
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen open = openVoiceLesson(teacher, "English B1", "en", "en", "Anna Smith", "anna@example.com");
		UUID cats = createGapFillItem(teacher, open.part(), "Cats", 1, 1, gap("cat"));
		UUID dogs = createGapFillItem(teacher, open.part(), "Dogs", 2, 1, gap("cat"));
		createAnswer(open.student(), cats, "correct", "[\"cat\"]");
		createAnswer(open.student(), dogs, "wrong", "[\"dog\"]");
		Answered a = new Answered(open, cats, null, loggedInAs("a@example.com"), null);
		List<String> before = tableState();
		Instant older = readAnswer(open.student(), dogs).submittedAt().minus(Duration.ofMinutes(1));

		// when teacher A sends PUT wrong for the first, PUT correct with an older submittedAt for the second, and DELETE for both
		Response putFirst = put(a, cats, body("wrong", submittedAtOf(open.student(), cats)));
		Response putSecond = put(a, dogs, body("correct", older));
		Response deleteFirst = delete(a, cats);
		Response deleteSecond = delete(a, dogs);

		// then all four are 409 ANSWER_AUTO_CHECKED with no errors property
		for (Response response : List.of(putFirst, putSecond, deleteFirst, deleteSecond)) {
			assertConflict(response, "ANSWER_AUTO_CHECKED");
		}
		// and both rows are unchanged
		assertEquals(before, tableState());
		assertVerdict(verdictOf(open.student(), cats), "correct", null);
		assertVerdict(verdictOf(open.student(), dogs), "wrong", null);
	}

	@Test
	@DisplayName("[answers/R10-S5] A verdict on an answer the student has submitted again is 409 ANSWER_CHANGED and stores nothing")
	void aVerdictOnAnAnswerSubmittedAgainIsConflictAndStoresNothing() {
		// given a voice answer read by teacher A, then answered again by the student with another file a minute later
		Answered a = answeredVoice();
		String readBefore = submittedAtOf(a.studentId(), a.item());
		testClock().advance(Duration.ofMinutes(1));
		Row second = submitVoice(a.student(), a.open().teacher(), a.studentId(), a.open().course(), a.open().lesson(),
				a.item());
		AnswerRow before = readAnswer(a.studentId(), a.item());

		// when teacher A sends PUT correct with the submittedAt read before the resubmit
		Response response = put(a, body("correct", readBefore));

		// then the response is 409 ANSWER_CHANGED with no errors property
		assertConflict(response, "ANSWER_CHANGED");
		// and the row is unchanged: unchecked, checked_at null, the second file
		assertVerdict(verdictOf(a.studentId(), a.item()), "unchecked", null);
		assertEquals(before, readAnswer(a.studentId(), a.item()));
		assertEquals(voiceAnswer(second), answerOf(readAnswer(a.studentId(), a.item())));
	}

	@Test
	@DisplayName("[answers/R10-S6] submittedAt is compared at millisecond precision")
	void submittedAtIsComparedAtMillisecondPrecision() {
		// given a photo answer whose row has submitted_at "2026-03-01T10:00:00.123Z"
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen open = openVoiceLesson(teacher, "English B1", "en", "en", "Anna Smith", "anna@example.com");
		UUID photo = titledPhotoItem(teacher, open.part(), 1, "Photo");
		submitPhotos(loggedInAs("anna@example.com"), teacher, open.student(), open.course(), open.lesson(), photo, 1);
		setSubmittedAt(open.student(), photo, Instant.parse("2026-03-01T10:00:00.123Z"));
		TestClient teacherClient = loggedInAs("a@example.com");

		// when teacher A sends correct with ...123987Z, then wrong with ...124Z, then correct with ...123Z
		Response micros = put(teacherClient, open.course(), open.student(), open.lesson(), photo,
				body("correct", "2026-03-01T10:00:00.123987Z"));
		Verdict afterMicros = verdictOf(open.student(), photo);
		Response later = put(teacherClient, open.course(), open.student(), open.lesson(), photo,
				body("wrong", "2026-03-01T10:00:00.124Z"));
		Verdict afterLater = verdictOf(open.student(), photo);
		Response exact = put(teacherClient, open.course(), open.student(), open.lesson(), photo,
				body("correct", "2026-03-01T10:00:00.123Z"));

		// then the first is 204 and sets correct, the second is 409 ANSWER_CHANGED and keeps it, the third is 204
		assertNoContent(micros);
		assertEquals("correct", afterMicros.result());
		assertNotNull(afterMicros.checkedAt());
		assertConflict(later, "ANSWER_CHANGED");
		assertEquals(afterMicros, afterLater);
		assertNoContent(exact);
	}

	@Test
	@DisplayName("[answers/R10-S7] A missing or invalid result or submittedAt is 400 VALIDATION_FAILED at that field, and a refused value is never echoed")
	void aMissingOrInvalidResultOrSubmittedAtIsValidationFailed() {
		// given a voice answer with the verdict correct already set
		Answered a = answeredVoice();
		setVerdict(a.studentId(), a.item(), "correct", now());
		String sa = submittedAtOf(a.studentId(), a.item());
		List<String> before = tableState();

		// when teacher A sends the sixteen bodies in turn
		List<String> bodies = List.of(
				"{\"submittedAt\": \"" + sa + "\"}",
				"{\"result\": null, \"submittedAt\": \"" + sa + "\"}",
				"{\"result\": \"unchecked\", \"submittedAt\": \"" + sa + "\"}",
				"{\"result\": \"Correct\", \"submittedAt\": \"" + sa + "\"}",
				"{\"result\": 1, \"submittedAt\": \"" + sa + "\"}",
				"{\"result\": \"" + SECRET_FAULT + "\", \"submittedAt\": \"" + sa + "\"}",
				"{\"result\": \"wrong\"}",
				"{\"result\": \"wrong\", \"submittedAt\": null}",
				"{\"result\": \"wrong\", \"submittedAt\": \"yesterday\"}",
				"{\"result\": \"wrong\", \"submittedAt\": 1767225600000}",
				"{\"result\": \"wrong\", \"submittedAt\": \"2026-03-01\"}",
				"{\"result\": \"bad\", \"submittedAt\": \"yesterday\"}",
				"{\"result\": 1}",
				"{\"result\": \"wrong\", \"submittedAt\": \"+300000-01-01T00:00:00Z\"}",
				"{\"result\": \"wrong\", \"submittedAt\": \"-9999-01-01T00:00:00Z\"}",
				"{\"result\": \"wrong\", \"submittedAt\": \"+999999999-01-01T00:00:00Z\"}");
		List<Response> responses = new ArrayList<>();
		for (String body : bodies) {
			responses.add(put(a, body));
		}

		// then each response is 400 VALIDATION_FAILED with exactly the errors of its body, in the order of the fields
		List<List<Map<String, String>>> expected = List.of(
				List.of(error("result", "REQUIRED")),
				List.of(error("result", "REQUIRED")),
				List.of(error("result", "INVALID_FORMAT")),
				List.of(error("result", "INVALID_FORMAT")),
				List.of(error("result", "INVALID_FORMAT")),
				List.of(error("result", "INVALID_FORMAT")),
				List.of(error("submittedAt", "REQUIRED")),
				List.of(error("submittedAt", "REQUIRED")),
				List.of(error("submittedAt", "INVALID_FORMAT")),
				List.of(error("submittedAt", "INVALID_FORMAT")),
				List.of(error("submittedAt", "INVALID_FORMAT")),
				List.of(error("result", "INVALID_FORMAT"), error("submittedAt", "INVALID_FORMAT")),
				List.of(error("result", "INVALID_FORMAT"), error("submittedAt", "REQUIRED")),
				List.of(error("submittedAt", "INVALID_FORMAT")),
				List.of(error("submittedAt", "INVALID_FORMAT")),
				List.of(error("submittedAt", "INVALID_FORMAT")));
		for (int i = 0; i < responses.size(); i++) {
			assertErrors(responses.get(i), expected.get(i), SECRET_FAULT);
		}
		// and the row is unchanged with the result correct
		assertEquals(before, tableState());
		assertEquals("correct", verdictOf(a.studentId(), a.item()).result());
	}

	@Test
	@DisplayName("[answers/R10-S8] An item with no answer row is 404, and the lookup comes before the input check")
	void anItemWithNoAnswerRowIsNotFoundBeforeTheInputCheck() {
		// given a lesson open holding a voice item the student has not answered and one answered with a file
		Answered a = answeredVoice();
		UUID unanswered = createItem(a.open().teacher(), a.open().part(), "voice-recording", VOICE_NO_TEXT, 2,
				"Unanswered");
		List<String> before = tableState();

		// when teacher A sends a valid PUT, PUT {"result": "bad"} and DELETE for the unanswered item
		Response valid = put(a, unanswered, body("correct", Instant.now(clock)));
		Response invalid = put(a, unanswered, "{\"result\": \"bad\"}");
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
	@DisplayName("[answers/R10-S9] Another teacher's course, student, lesson, item or answer and malformed ids are one identical 404")
	void anotherTeachersDataAndMalformedIdsAreOneIdentical404() {
		// given teacher A with "Anna" and "Вера", "English B1" (Anna; "Greetings" and "Articles" open, each with an answered voice item) and "English B2" (Anna and "Вера"; "Travel" with an answered photo item)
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
		// and teacher B with "Грамматика", "Глагол" with an answered voice item, "Борис" and the removed "Глеб"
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
		String valid = body("correct", Instant.now(clock));

		// when teacher A sends PUT and DELETE for the data of another teacher, for mismatching ids, unknown ids and malformed ids, teacher B for "Борис" with A's lesson, and teacher A for "Глеб" and the unassigned student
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

		// then every response is the same 404 as the read of R9-S6, naming no title and no answer
		for (Response response : responses) {
			assertNotFoundResponse(response);
			response.then()
					.body(not(containsString("Greetings")))
					.body(not(containsString("Travel")))
					.body(not(containsString("Глагол")));
			assertEquals(bodyOf(referenceRead), bodyOf(response));
		}
		// and no row of any student has changed
		assertEquals(before, tableState());
	}

	/** An item in a new part of the lesson, answered directly by the student. */
	private UUID answeredItem(UUID teacher, UUID lesson, String type, String payload, UUID student) {
		UUID part = createPart(teacher, lesson, "Part", 1);
		UUID item = createItem(teacher, part, type, payload, 1, "Item");
		createAnswer(student, item, "unchecked", "{\"mediaId\": \"" + UUID.randomUUID() + "\"}");
		return item;
	}

	@Test
	@DisplayName("[answers/R10-S10] The verdict works in an open and in a closed lesson")
	void theVerdictWorksInAnOpenAndInAClosedLesson() {
		// given a voice answer in a lesson that is closed for the student
		Answered a = answeredVoice();
		VoiceOpen open = a.open();
		close(a.teacher(), open.course(), a.studentId(), open.lesson()).then().statusCode(204);
		String sa = submittedAtOf(a.studentId(), a.item());

		// when teacher A sets wrong on the closed lesson, opens it and sets correct, closes it again and takes the verdict back
		Response wrong = put(a, body("wrong", sa));
		Verdict afterWrong = verdictOf(a.studentId(), a.item());
		open(a.teacher(), open.course(), a.studentId(), open.lesson()).then().statusCode(204);
		Response correct = put(a, body("correct", sa));
		Verdict afterCorrect = verdictOf(a.studentId(), a.item());
		close(a.teacher(), open.course(), a.studentId(), open.lesson()).then().statusCode(204);
		Response back = delete(a, a.item());
		Verdict afterBack = verdictOf(a.studentId(), a.item());

		// then the three responses are 204 and the row shows wrong, correct and unchecked with checked_at null at the end
		assertNoContent(wrong);
		assertNoContent(correct);
		assertNoContent(back);
		assertEquals("wrong", afterWrong.result());
		assertEquals("correct", afterCorrect.result());
		assertVerdict(afterBack, "unchecked", null);
	}

	@Test
	@DisplayName("[answers/R10-S11] A student and an admin get 403, a deactivated teacher and a visitor get 401, and the check order holds")
	void aStudentAndAnAdminGet403AVisitorAndADeactivatedTeacherGet401AndTheCheckOrderHolds() {
		// given teacher A, Anna with an answered voice item and an answered gap-fill item, another student, an admin, a visitor and teacher B deactivated after login
		Answered a = answeredVoice();
		VoiceOpen open = a.open();
		UUID gapItem = createGapFillItem(open.teacher(), open.part(), "Cats", 2, 1, gap("cat"));
		createAnswer(a.studentId(), gapItem, "wrong", "[\"dog\"]");
		anotherVoiceStudent(open, "Boris Black", "boris@example.com");
		TestClient otherStudent = loggedInAs("boris@example.com");
		TestClient admin = loggedInAdmin();
		TestClient visitor = newClient();
		UUID teacherB = createTeacher("b@example.com", TEACHER_PASSWORD);
		TestClient deactivated = loggedInAs("b@example.com");
		setInactive(teacherB);
		String sa = submittedAtOf(a.studentId(), a.item());
		String valid = body("correct", sa);
		List<String> before = tableState();

		// when each of them sends PUT and DELETE for the voice item and for an unknown item, and teacher A sends the three ordered requests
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
		Response unknownItem = put(a, UUID.randomUUID(), "{\"result\": \"bad\"}");
		Response invalidBody = put(a, gapItem, "{\"result\": \"bad\"}");
		Response olderBody = put(a, gapItem,
				body("correct", readAnswer(a.studentId(), gapItem).submittedAt().minus(Duration.ofMinutes(1))));

		// then the students and the admin get 403 FORBIDDEN, the visitor and teacher B 401 UNAUTHENTICATED, none with an answer
		for (Response response : forbidden) {
			assertForbidden(response);
			response.then().body(not(containsString("mediaId")));
		}
		for (Response response : unauthenticated) {
			assertUnauthenticated(response);
			response.then().body(not(containsString("mediaId")));
		}
		// and teacher A gets 404, 400 and 409 ANSWER_AUTO_CHECKED in this order
		assertNotFoundResponse(unknownItem);
		assertEquals(400, invalidBody.statusCode(), invalidBody.asString());
		assertEquals("VALIDATION_FAILED", invalidBody.jsonPath().getString("code"));
		assertConflict(olderBody, "ANSWER_AUTO_CHECKED");
		// and no row has changed
		assertEquals(before, tableState());
	}

	@Test
	@DisplayName("[answers/R10-S12] A new submit after a verdict resets the result to the type's check and checkedAt to null, and the old read is refused")
	void aNewSubmitAfterAVerdictResetsTheVerdictAndTheOldReadIsRefused() {
		// given Anna's voice answer with the verdict correct set by teacher A
		Answered a = answeredVoice();
		String firstSubmittedAt = submittedAtOf(a.studentId(), a.item());
		setVerdict(a.studentId(), a.item(), "correct", now());

		// when a minute later Anna submits another file, and teacher A sends wrong with the submittedAt of the first answer
		testClock().advance(Duration.ofMinutes(1));
		Instant secondTime = now();
		Row second = submitVoice(a.student(), a.open().teacher(), a.studentId(), a.open().course(), a.open().lesson(),
				a.item());
		AnswerRow afterSubmit = readAnswer(a.studentId(), a.item());
		Verdict verdictAfterSubmit = verdictOf(a.studentId(), a.item());
		Response response = put(a, body("wrong", firstSubmittedAt));

		// then after the submit the row is unchecked with checked_at null, the second file and the new submitted_at
		assertVerdict(verdictAfterSubmit, "unchecked", null);
		assertEquals(voiceAnswer(second), answerOf(afterSubmit));
		assertEquals(secondTime, afterSubmit.submittedAt());
		// and the verdict request is 409 ANSWER_CHANGED and the row is still unchecked with checked_at null
		assertConflict(response, "ANSWER_CHANGED");
		assertVerdict(verdictOf(a.studentId(), a.item()), "unchecked", null);
	}

	@Test
	@DisplayName("[answers/R10-S13] A submit arriving during a verdict queues behind it, and the verdict does not survive the submit")
	void aSubmitArrivingDuringAVerdictQueuesBehindIt() throws Exception {
		// given Anna's answered voice item read by teacher A, and the test holding Anna's answer row FOR UPDATE
		Answered a = answeredVoice();
		OpenIds ids = new OpenIds(a);
		String sa = submittedAtOf(a.studentId(), a.item());
		Row second = files().create(a.studentId(), a.open().teacher(), RecordingFixtures.webm(800));

		// when teacher A sends the verdict correct, the test sees it wait, a minute passes, Anna submits another file, the test sees it wait, and the lock is released
		Raced raced;
		try (HeldLock lock = new HeldLock(dataSource, LOCK_ANSWER, a.studentId(), a.item())) {
			raced = race(lock,
					new Step("the verdict", () -> {
					}, () -> put(a, body("correct", sa))),
					new Step("the submit", () -> testClock().advance(Duration.ofMinutes(1)),
							() -> submitRaw(a.student(), ids.course(), ids.lesson(), a.item(),
									mediaBody(second.id()))));
		}

		// then the verdict is 204 and the submit is 200
		Response verdict = raced.responses().get(0);
		Response submit = raced.responses().get(1);
		assertAll(
				() -> assertEquals(204, verdict.statusCode(), described("the verdict", verdict)),
				() -> assertEquals(200, submit.statusCode(), described("the submit", submit)));
		// and the row ends with the second file, unchecked, checked_at null and the new submitted_at
		AnswerRow row = readAnswer(a.studentId(), a.item());
		assertEquals(voiceAnswer(second), answerOf(row));
		assertVerdict(verdictOf(a.studentId(), a.item()), "unchecked", null);
		assertEquals(now(), row.submittedAt());
	}

	/** The course and lesson of a fixture. */
	private record OpenIds(
			UUID course,
			UUID lesson) {

		OpenIds(Answered a) {
			this(a.open().course(), a.open().lesson());
		}
	}

	@Test
	@DisplayName("[answers/R10-S14] An unassign, a student removal or a teacher deactivation arriving during a verdict queues behind it and never gives a 500")
	void anEndingArrivingDuringAVerdictQueuesBehindIt() throws Exception {
		// given teacher A with "Anna", "Борис" and a bystander in two courses and teacher B with "Вера", each with an answered voice item in an open lesson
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

		// when in three runs the verdict is sent and seen waiting on the held lock, the ending (unassign, removal, deactivation) is sent and seen waiting, and the lock is released
		Raced unassign = verdictThenEnding(anna, "the unassign", () -> anna.teacher().delete(
				"/api/teacher/courses/" + anna.open().course() + "/students/" + anna.studentId()));
		Raced removal = verdictThenEnding(boris, "the removal",
				() -> boris.teacher().delete("/api/teacher/students/" + boris.studentId()));
		Raced deactivation = verdictThenEnding(veraAsB, "the deactivation",
				() -> admin.post("/api/admin/teachers/" + teacherB + "/deactivate"));

		// then in each run the verdict is 204 and the ending is 204
		for (Raced raced : List.of(unassign, removal, deactivation)) {
			Response verdict = raced.responses().get(0);
			Response ending = raced.responses().get(1);
			assertAll(
					() -> assertEquals(204, verdict.statusCode(), described("the verdict", verdict)),
					() -> assertEquals(204, ending.statusCode(), described("the ending", ending)));
		}
		// and no answer, lesson_access row or assignment of the ended student exists
		assertNothingLeft(anna.studentId(), anna.open().course());
		assertNothingLeft(boris.studentId(), boris.open().course());
		assertNothingLeft(vera.studentId(), vera.open().course());
		// and the bystander's answer is unchanged
		assertEquals(cyrilBefore, readAnswer(cyril, anna.item()));
	}

	private Raced verdictThenEnding(Answered a, String endingName, Callable<Response> ending) throws Exception {
		String sa = submittedAtOf(a.studentId(), a.item());
		try (HeldLock lock = new HeldLock(dataSource, LOCK_ANSWER, a.studentId(), a.item())) {
			return race(lock,
					new Step("the verdict", () -> {
					}, () -> put(a, body("correct", sa))),
					new Step(endingName, () -> {
					}, ending));
		}
	}

	@Test
	@DisplayName("[answers/R10-S15] No answer, comment or refused value reaches the log")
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
			// when teacher A sets a verdict, takes it back, sends the body with "секретныйсбой" and sends a verdict for the gap-fill item
			Response set = put(teacherClient, open.course(), open.student(), open.lesson(), voice, body("correct", sa));
			Response back = delete(teacherClient, open.course(), open.student(), open.lesson(), voice);
			Response refused = put(teacherClient, open.course(), open.student(), open.lesson(), voice,
					body(SECRET_FAULT, SECRET_FAULT));
			Response autoChecked = put(teacherClient, open.course(), open.student(), open.lesson(), gapItem,
					body("correct", gapSa));

			// then the responses are 204, 204, 400 and 409 ANSWER_AUTO_CHECKED
			assertNoContent(set);
			assertNoContent(back);
			assertEquals(400, refused.statusCode(), refused.asString());
			assertConflict(autoChecked, "ANSWER_AUTO_CHECKED");
			// and the log holds none of the secrets and no snapshot text
			String log = capture.text();
			for (String value : List.of(SECRET_KEY, SECRET_ANSWER, SECRET_FAULT, "Say hello", "Fill: ")) {
				assertFalse(log.contains(value), "The log holds " + value);
			}
		}
	}

	@Test
	@DisplayName("[answers/R10-S16] A body over 64 KiB, a malformed body and an empty or non-object body are refused with the codes and the order of the submit")
	void bodiesOver64KiBMalformedEmptyAndNonObjectAreRefusedInTheOrderOfTheSubmit() {
		// given a voice answer read by teacher A
		Answered a = answeredVoice();
		String sa = submittedAtOf(a.studentId(), a.item());
		String valid = body("correct", sa);
		String exact = valid + " ".repeat(65536 - valid.length());
		String over = valid + " ".repeat(65537 - valid.length());
		UUID unknown = UUID.randomUUID();
		String trailing = valid + " xyz";
		Instant time = now();

		// when teacher A sends the bodies in the order of the scenario
		Response accepted = put(a, exact);
		Verdict afterAccepted = verdictOf(a.studentId(), a.item());
		Response overItem = put(a, over);
		Response overUnknown = put(a, unknown, over);
		Response brokenUnknown = put(a, unknown, "{\"result\":");
		Response trailingUnknown = put(a, unknown, trailing);
		Response brokenItem = put(a, "{\"result\":");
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
		// and the last six are 400 VALIDATION_FAILED with REQUIRED at result and at submittedAt
		for (Response response : notObjects) {
			assertErrors(response, List.of(error("result", "REQUIRED"), error("submittedAt", "REQUIRED")));
		}
		// and only the first request changed the row
		assertVerdict(afterAccepted, "correct", time);
		assertEquals(afterAccepted, verdictOf(a.studentId(), a.item()));
	}

	@Test
	@DisplayName("[answers/R10-S17] submittedAt accepts Z or a numeric offset and 0 to 9 fraction digits, and is compared in milliseconds")
	void submittedAtAcceptsZOrAnOffsetAndZeroToNineFractionDigits() {
		// given a photo answer with submitted_at "2026-03-01T10:00:00.000Z"
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen open = openVoiceLesson(teacher, "English B1", "en", "en", "Anna Smith", "anna@example.com");
		UUID photo = titledPhotoItem(teacher, open.part(), 1, "Photo");
		submitPhotos(loggedInAs("anna@example.com"), teacher, open.student(), open.course(), open.lesson(), photo, 1);
		setSubmittedAt(open.student(), photo, Instant.parse("2026-03-01T10:00:00.000Z"));
		TestClient teacherClient = loggedInAs("a@example.com");

		// when teacher A sends the three accepted forms and then the three refused ones
		List<Response> accepted = new ArrayList<>();
		List<Verdict> verdicts = new ArrayList<>();
		for (String form : List.of("2026-03-01T10:00:00Z", "2026-03-01T11:00:00.0+01:00",
				"2026-03-01T10:00:00.000000000Z")) {
			accepted.add(put(teacherClient, open.course(), open.student(), open.lesson(), photo,
					body("correct", form)));
			verdicts.add(verdictOf(open.student(), photo));
		}
		List<String> before = tableState();
		List<Response> refused = new ArrayList<>();
		for (String form : List.of("2026-03-01T10:00:00", "2026-03-01T10:00:00.0000000000Z",
				"2026-03-01 10:00:00Z")) {
			refused.add(put(teacherClient, open.course(), open.student(), open.lesson(), photo,
					body("wrong", form)));
		}

		// then the first three are 204 and set the verdict
		for (int i = 0; i < accepted.size(); i++) {
			assertNoContent(accepted.get(i));
			assertEquals("correct", verdicts.get(i).result());
			assertNotNull(verdicts.get(i).checkedAt());
		}
		// and the last three are 400 VALIDATION_FAILED with exactly INVALID_FORMAT at submittedAt
		for (Response response : refused) {
			assertErrors(response, List.of(error("submittedAt", "INVALID_FORMAT")));
		}
		// and the last three changed nothing
		assertEquals(before, tableState());
	}
}
