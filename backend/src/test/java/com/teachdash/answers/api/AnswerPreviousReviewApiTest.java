package com.teachdash.answers.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.locks.LockSupport;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.simple.JdbcClient;

import com.teachdash.answers.support.AnswerReviewApiTest;
import com.teachdash.media.support.AnswerFiles.Row;
import com.teachdash.media.support.RecordingFixtures;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** answers R21 and R22: the teacher's last review kept as previous when the student submits again, and its read. */
class AnswerPreviousReviewApiTest extends AnswerReviewApiTest {

	private static final Duration MINUTE = Duration.ofMinutes(1);

	private static final Set<String> PREVIOUS_ENTRY = Set.of("result", "checkedAt", "comment", "commentedAt",
			"answerSubmittedAt");

	/** The five previous_* columns of an answer as stored. */
	private record Previous(
			String result,
			Instant checkedAt,
			String comment,
			Instant commentedAt,
			Instant submittedAt) {
	}

	/** A write of the test in its own open transaction, and the check that a request waits behind it. */
	private static final class UncommittedWrite implements AutoCloseable {

		private static final Duration WAIT_LIMIT = Duration.ofSeconds(20);

		private final Connection connection;

		private final int pid;

		private boolean committed;

		UncommittedWrite(javax.sql.DataSource dataSource, String sql, Object... params) throws SQLException {
			connection = dataSource.getConnection();
			connection.setAutoCommit(false);
			try (PreparedStatement statement = connection.prepareStatement(sql)) {
				for (int i = 0; i < params.length; i++) {
					statement.setObject(i + 1, params[i]);
				}
				statement.executeUpdate();
			}
			try (PreparedStatement statement = connection.prepareStatement("select pg_backend_pid()");
					ResultSet row = statement.executeQuery()) {
				row.next();
				pid = row.getInt(1);
			}
		}

		void awaitWaiter(JdbcClient jdbc, Future<?> request) {
			long deadline = System.nanoTime() + WAIT_LIMIT.toNanos();
			while (System.nanoTime() < deadline) {
				long waiting = jdbc.sql("""
						select count(*) from pg_stat_activity a
						where a.datname = current_database() and cast(:holder as int) = any (pg_blocking_pids(a.pid))
						""").param("holder", pid).query(Long.class).single();
				if (waiting > 0) {
					return;
				}
				if (request.isDone()) {
					throw new AssertionError("the submit ended before it was seen waiting behind the write");
				}
				LockSupport.parkNanos(Duration.ofMillis(5).toNanos());
			}
			throw new AssertionError("the submit was not seen waiting behind the write within " + WAIT_LIMIT);
		}

		void commit() throws SQLException {
			connection.commit();
			committed = true;
		}

		@Override
		public void close() throws SQLException {
			try {
				if (!committed) {
					connection.rollback();
				}
			}
			finally {
				connection.close();
			}
		}
	}

	private static Timestamp timestamp(Instant instant) {
		return instant == null ? null : Timestamp.from(instant);
	}

	private static Instant instant(java.sql.Timestamp value) {
		return value == null ? null : value.toInstant().truncatedTo(ChronoUnit.MILLIS);
	}

	/** Stores the five previous_* columns directly. */
	private void setPrevious(UUID student, UUID item, Previous previous) {
		jdbc.sql("""
				update answers
				set previous_result = :result, previous_checked_at = :checkedAt, previous_comment = :comment,
				    previous_commented_at = :commentedAt, previous_submitted_at = :submittedAt
				where student_id = :student and item_id = :item
				""")
				.param("result", previous.result())
				.param("checkedAt", timestamp(previous.checkedAt()))
				.param("comment", previous.comment())
				.param("commentedAt", timestamp(previous.commentedAt()))
				.param("submittedAt", timestamp(previous.submittedAt()))
				.param("student", student)
				.param("item", item)
				.update();
	}

	private Previous previousOf(UUID student, UUID item) {
		return jdbc.sql("""
				select previous_result, previous_checked_at, previous_comment, previous_commented_at,
				       previous_submitted_at
				from answers where student_id = :student and item_id = :item
				""")
				.param("student", student)
				.param("item", item)
				.query((rs, i) -> new Previous(
						rs.getString("previous_result"),
						instant(rs.getTimestamp("previous_checked_at")),
						rs.getString("previous_comment"),
						instant(rs.getTimestamp("previous_commented_at")),
						instant(rs.getTimestamp("previous_submitted_at"))))
				.single();
	}

	/** The verdict taken back, as the verdict DELETE leaves the row. */
	private void takeVerdictBack(UUID student, UUID item) {
		jdbc.sql(
				"update answers set result = 'unchecked', checked_at = null where student_id = :student and item_id = :item")
				.param("student", student)
				.param("item", item)
				.update();
	}

	private Row newFile(UUID student, UUID teacher) {
		return files().create(student, teacher, RecordingFixtures.webm(300));
	}

	/** The student submits a new file to the voice item. */
	private Response resubmit(TestClient client, VoiceOpen open, UUID item) {
		Row file = newFile(open.student(), open.teacher());
		return submitRaw(client, open.course(), open.lesson(), item, mediaBody(file.id()));
	}

	private Response resubmit(Answered a, UUID item) {
		return resubmit(a.student(), a.open(), item);
	}

	private Response resubmitPhoto(TestClient client, VoiceOpen open, UUID item) {
		Row photo = freePhoto(open.student(), open.teacher());
		return submitRaw(client, open.course(), open.lesson(), item, idsBody(photo.id()));
	}

	private static String formatted(Instant instant) {
		return instant == null ? null : DateTimeFormatter.ISO_INSTANT.format(instant);
	}

	private static String textOf(JsonNode node) {
		return node.isNull() ? null : node.asString();
	}

	private static void assertPrevious(JsonNode entry, Previous expected) {
		JsonNode previous = entry.get("previous");
		assertNotNull(previous, "the entry has no property previous");
		assertEquals(PREVIOUS_ENTRY, names(previous));
		assertEquals(expected.result(), textOf(previous.get("result")));
		assertEquals(formatted(expected.checkedAt()), textOf(previous.get("checkedAt")));
		assertEquals(expected.comment(), textOf(previous.get("comment")));
		assertEquals(formatted(expected.commentedAt()), textOf(previous.get("commentedAt")));
		assertEquals(formatted(expected.submittedAt()), textOf(previous.get("answerSubmittedAt")));
	}

	@Test
	@DisplayName("[answers/R21-S1] A verdict only is kept, and the comment parts are null")
	void aVerdictOnlyIsKeptAndTheCommentPartsAreNull() {
		// given "Anna Smith" in "English B1" with a voice item answered at T1 and the verdict wrong set at T1 plus one minute, with no comment
		Answered a = answeredVoice();
		Instant t1 = now();
		setVerdict(a.studentId(), a.item(), "wrong", t1.plus(MINUTE));

		// when the clock is advanced by one more minute and Anna submits a new file
		testClock().advance(MINUTE.multipliedBy(2));
		Response response = resubmit(a, a.item());

		// then the response is 200 and the row has the result unchecked and the current review columns null
		response.then().statusCode(200);
		assertEquals("unchecked", readAnswer(a.studentId(), a.item()).result());
		assertNull(verdictOf(a.studentId(), a.item()).checkedAt());
		assertEquals(new Comment(null, null), commentOf(a.studentId(), a.item()));
		// and previous holds the verdict with its time and the earlier submit time, with the comment parts null
		assertEquals(new Previous("wrong", t1.plus(MINUTE), null, null, t1), previousOf(a.studentId(), a.item()));
	}

	@Test
	@DisplayName("[answers/R21-S2] A comment only is kept, and the verdict parts are null")
	void aCommentOnlyIsKeptAndTheVerdictPartsAreNull() {
		// given "Анна Иванова" in "Литература 9 класс" (ru, no target) with a photo-answer item answered at T1 and the comment "Перепиши ещё раз, ёлка" set at T1 plus one minute, with no verdict
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen open = openVoiceLesson(teacher, "Литература 9 класс", "ru", null, "Анна Иванова",
				"anna.ivanova@example.com");
		UUID item = titledPhotoItem(teacher, open.part(), 1, "Тетрадь");
		TestClient anna = loggedInAs("anna.ivanova@example.com");
		submitPhotos(anna, teacher, open.student(), open.course(), open.lesson(), item, 1);
		Instant t1 = now();
		setComment(open.student(), item, "Перепиши ещё раз, ёлка", t1.plus(MINUTE));

		// when the clock is advanced by one more minute and she submits another photo
		testClock().advance(MINUTE.multipliedBy(2));
		Response response = resubmitPhoto(anna, open, item);

		// then the response is 200 and the current comment, comment time and verdict time are null
		response.then().statusCode(200);
		assertEquals(new Comment(null, null), commentOf(open.student(), item));
		assertNull(verdictOf(open.student(), item).checkedAt());
		// and previous holds the comment exactly with its time and T1, with the verdict parts null
		assertEquals(new Previous(null, null, "Перепиши ещё раз, ёлка", t1.plus(MINUTE), t1),
				previousOf(open.student(), item));
	}

	@Test
	@DisplayName("[answers/R21-S3] An auto-checked answer with a comment keeps the comment, and the system's result is never kept")
	void anAutoCheckedAnswerWithACommentKeepsTheCommentAndTheSystemsResultIsNeverKept() {
		// given a gap-fill item answered ["cat"] (correct, checked_at null) at T1 with the comment "Good" and to redo in a returned homework, and a second gap-fill item answered ["dog"] (wrong) with no comment
		Open open = openGapFill("Anna Smith", "anna@example.com", gap("cat"));
		UUID second = createGapFillItem(open.teacher(), open.part(), "Dogs", 2, 1, gap("cat"));
		createAnswer(open.student(), open.item(), "correct", "[\"cat\"]");
		createAnswer(open.student(), second, "wrong", "[\"dog\"]");
		Instant t1 = now();
		setComment(open.student(), open.item(), "Good", t1.plus(MINUTE));
		UUID homework = createHomework(open.teacher(), open.course(), open.student(), null, null, null, "returned", t1,
				open.item());
		setItemState(homework, open.item(), "redo");
		testClock().advance(MINUTE.multipliedBy(2));
		TestClient anna = loggedInAs("anna@example.com");

		// when the student submits ["bird"] to both
		Response first = submit(anna, open.course(), open.lesson(), open.item(), "bird");
		Response other = submit(anna, open.course(), open.lesson(), second, "bird");

		// then the first row has previous_comment "Good" with its time and T1, and no verdict part although the old result was correct
		first.then().statusCode(200);
		other.then().statusCode(200);
		assertEquals(new Previous(null, null, "Good", t1.plus(MINUTE), t1), previousOf(open.student(), open.item()));
		// and the second row has all five previous_* null
		assertEquals(new Previous(null, null, null, null, null), previousOf(open.student(), second));
	}

	@Test
	@DisplayName("[answers/R21-S4] A verdict and a comment are both kept")
	void aVerdictAndACommentAreBothKept() {
		// given a voice item answered at T1, the verdict correct set at T1 plus one minute and the comment "Nice" at T1 plus two minutes
		Answered a = answeredVoice();
		Instant t1 = now();
		setVerdict(a.studentId(), a.item(), "correct", t1.plus(MINUTE));
		setComment(a.studentId(), a.item(), "Nice", t1.plus(MINUTE.multipliedBy(2)));

		// when the clock is advanced by one more minute and the student submits a new file
		testClock().advance(MINUTE.multipliedBy(3));
		Response response = resubmit(a, a.item());

		// then the row has the result unchecked and the current review columns null
		response.then().statusCode(200);
		assertEquals("unchecked", readAnswer(a.studentId(), a.item()).result());
		assertNull(verdictOf(a.studentId(), a.item()).checkedAt());
		assertEquals(new Comment(null, null), commentOf(a.studentId(), a.item()));
		// and previous holds the verdict, the comment, their times and T1
		assertEquals(
				new Previous("correct", t1.plus(MINUTE), "Nice", t1.plus(MINUTE.multipliedBy(2)), t1),
				previousOf(a.studentId(), a.item()));
	}

	@Test
	@DisplayName("[answers/R21-S5] A second resubmit before any new review keeps the first previous")
	void aSecondResubmitBeforeAnyNewReviewKeepsTheFirstPrevious() {
		// given a voice item answered at T1, reviewed (wrong, "Again") and answered again at T2, so that previous holds that review with T1, and no new review
		Answered a = answeredVoice();
		Instant t1 = now();
		Previous first = new Previous("wrong", t1.plus(MINUTE), "Again", t1.plus(MINUTE.multipliedBy(2)), t1);
		setPrevious(a.studentId(), a.item(), first);
		testClock().advance(MINUTE.multipliedBy(5));
		setSubmittedAt(a.studentId(), a.item(), now());

		// when the clock is advanced and the student submits a third time at T3, and then a fourth time at T4
		testClock().advance(MINUTE);
		Row third = newFile(a.studentId(), a.open().teacher());
		submitRaw(a.student(), a.open().course(), a.open().lesson(), a.item(), mediaBody(third.id()))
				.then().statusCode(200);
		Previous afterThird = previousOf(a.studentId(), a.item());
		testClock().advance(MINUTE);
		Instant t4 = now();
		Row fourth = newFile(a.studentId(), a.open().teacher());
		submitRaw(a.student(), a.open().course(), a.open().lesson(), a.item(), mediaBody(fourth.id()))
				.then().statusCode(200);

		// then after each submit the five previous_* columns are still the first review
		assertEquals(first, afterThird);
		assertEquals(first, previousOf(a.studentId(), a.item()));
		// and the row holds the answer and the submit time of the latest submit
		AnswerRow row = readAnswer(a.studentId(), a.item());
		assertEquals(voiceAnswer(fourth), answerOf(row));
		assertEquals(t4, row.submittedAt().truncatedTo(ChronoUnit.MILLIS));
	}

	@Test
	@DisplayName("[answers/R21-S6] A new review replaces previous on the next resubmit, and a verdict-only review wipes an older kept comment")
	void aNewReviewReplacesPreviousOnTheNextResubmitAndAVerdictOnlyReviewWipesAnOlderKeptComment() {
		// given review R1 (wrong, "First") kept as previous after a resubmit at T2, and then the verdict correct set on the answer submitted at T2, with no comment
		Answered a = answeredVoice();
		Instant t1 = now();
		setPrevious(a.studentId(), a.item(),
				new Previous("wrong", t1.plus(MINUTE), "First", t1.plus(MINUTE.multipliedBy(2)), t1));
		testClock().advance(MINUTE.multipliedBy(5));
		Instant t2 = now();
		setSubmittedAt(a.studentId(), a.item(), t2);
		setVerdict(a.studentId(), a.item(), "correct", t2.plus(MINUTE));

		// when the clock is advanced and the student submits again at T3
		testClock().advance(MINUTE.multipliedBy(2));
		Response response = resubmit(a, a.item());

		// then previous is the second verdict with its time, the comment "First" is gone, and previous_submitted_at is T2
		response.then().statusCode(200);
		assertEquals(new Previous("correct", t2.plus(MINUTE), null, null, t2), previousOf(a.studentId(), a.item()));
	}

	@Test
	@DisplayName("[answers/R21-S7] A verdict taken back before the resubmit leaves no verdict part, and a row with nothing left changes nothing")
	void aVerdictTakenBackBeforeTheResubmitLeavesNoVerdictPartAndARowWithNothingLeftChangesNothing() {
		// given "Hello" and "Bye" answered at T1 with the verdict correct, the comment "Keep" on "Hello" only, both verdicts taken back, and "Bye" holding a kept previous from T0
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen open = openVoiceLesson(teacher, "English B1", "en", "en", "Anna Smith", "anna@example.com");
		UUID hello = createItem(teacher, open.part(), "voice-recording", VOICE_NO_TEXT, 1, "Hello");
		UUID bye = createItem(teacher, open.part(), "voice-recording", VOICE_NO_TEXT, 2, "Bye");
		TestClient anna = loggedInAs("anna@example.com");
		submitVoice(anna, teacher, open.student(), open.course(), open.lesson(), hello);
		submitVoice(anna, teacher, open.student(), open.course(), open.lesson(), bye);
		Instant t1 = now();
		Instant t0 = t1.minus(Duration.ofHours(1));
		Previous kept = new Previous("wrong", t0.plus(MINUTE), null, null, t0);
		setPrevious(open.student(), bye, kept);
		setVerdict(open.student(), hello, "correct", t1.plus(MINUTE));
		setVerdict(open.student(), bye, "correct", t1.plus(MINUTE));
		setComment(open.student(), hello, "Keep", t1.plus(MINUTE.multipliedBy(2)));
		takeVerdictBack(open.student(), hello);
		takeVerdictBack(open.student(), bye);
		testClock().advance(MINUTE.multipliedBy(3));

		// when the student submits to "Hello" and to "Bye"
		Response toHello = resubmit(anna, open, hello);
		Response toBye = resubmit(anna, open, bye);

		// then "Hello" has previous_comment "Keep" with its time and T1, and no verdict part
		toHello.then().statusCode(200);
		toBye.then().statusCode(200);
		assertEquals(new Previous(null, null, "Keep", t1.plus(MINUTE.multipliedBy(2)), t1),
				previousOf(open.student(), hello));
		// and "Bye" has the five previous_* unchanged
		assertEquals(kept, previousOf(open.student(), bye));
	}

	@Test
	@DisplayName("[answers/R21-S8] A verdict racing a submit, and a comment racing a submit, each end with one outcome and never a 500")
	void aVerdictRacingASubmitAndACommentRacingASubmitEachEndWithOneOutcomeAndNeverA500() throws Exception {
		// given a voice item answered at T1 with no review, a second and a third such item, and the test holding its own database transactions
		Answered a = answeredVoice();
		VoiceOpen open = a.open();
		UUID forComment = voiceItem(open.teacher(), open.part(), 2);
		UUID forStale = voiceItem(open.teacher(), open.part(), 3);
		submitVoice(a.student(), open.teacher(), open.student(), open.course(), open.lesson(), forComment);
		submitVoice(a.student(), open.teacher(), open.student(), open.course(), open.lesson(), forStale);
		Instant t1 = now();
		Instant reviewedAt = t1.plus(Duration.ofSeconds(30));
		testClock().advance(MINUTE);
		ExecutorService pool = Executors.newFixedThreadPool(2);
		Response verdictCase;
		Response commentCase;
		Row verdictFile = newFile(open.student(), open.teacher());
		Row commentFile = newFile(open.student(), open.teacher());
		Response stale;
		String staleSubmittedAt = submittedAtOf(open.student(), forStale);
		try {
			// when the test holds an uncommitted verdict write on the row, sends the submit, waits until it is seen waiting, commits and waits for the submit
			try (UncommittedWrite write = new UncommittedWrite(dataSource,
					"update answers set result = 'wrong', checked_at = ? where student_id = ? and item_id = ?",
					timestamp(reviewedAt), open.student(), a.item())) {
				Future<Response> submit = pool.submit(() -> submitRaw(a.student(), open.course(), open.lesson(),
						a.item(), mediaBody(verdictFile.id())));
				write.awaitWaiter(jdbc, submit);
				write.commit();
				verdictCase = submit.get(30, TimeUnit.SECONDS);
			}
			// and the same with an uncommitted comment write "Keep" in place of the verdict
			try (UncommittedWrite write = new UncommittedWrite(dataSource,
					"update answers set comment_text = 'Keep', commented_at = ? where student_id = ? and item_id = ?",
					timestamp(reviewedAt), open.student(), forComment)) {
				Future<Response> submit = pool.submit(() -> submitRaw(a.student(), open.course(), open.lesson(),
						forComment, mediaBody(commentFile.id())));
				write.awaitWaiter(jdbc, submit);
				write.commit();
				commentCase = submit.get(30, TimeUnit.SECONDS);
			}
		}
		finally {
			pool.shutdownNow();
		}
		// and in the third case the submit completes first and then the teacher sends the verdict PUT with the submittedAt read before the submit
		resubmit(a, forStale).then().statusCode(200);
		stale = a.teacher().put(verdictPath(open.course(), open.student(), open.lesson(), forStale),
				verdictBody("wrong", staleSubmittedAt));

		// then in the first case the submit is 200 and the row has the new answer, no current verdict and previous_result wrong with T1
		assertEquals(200, verdictCase.statusCode(), described("the submit", verdictCase));
		assertEquals(voiceAnswer(verdictFile), answerOf(readAnswer(open.student(), a.item())));
		assertNull(verdictOf(open.student(), a.item()).checkedAt());
		assertEquals(new Previous("wrong", reviewedAt, null, null, t1), previousOf(open.student(), a.item()));
		// and in the second case the submit is 200 and the row has the new answer, no current comment, previous_comment "Keep" and no verdict part
		assertEquals(200, commentCase.statusCode(), described("the submit", commentCase));
		assertEquals(voiceAnswer(commentFile), answerOf(readAnswer(open.student(), forComment)));
		assertEquals(new Comment(null, null), commentOf(open.student(), forComment));
		assertEquals(new Previous(null, null, "Keep", reviewedAt, t1), previousOf(open.student(), forComment));
		// and in the third case the verdict is 409 ANSWER_CHANGED, the row has no current verdict and its previous_* are unchanged
		assertConflict(stale, "ANSWER_CHANGED");
		assertNull(verdictOf(open.student(), forStale).checkedAt());
		assertEquals(new Previous(null, null, null, null, null), previousOf(open.student(), forStale));
	}

	@Test
	@DisplayName("[answers/R21-S9] The verdict and comment endpoints never change previous")
	void theVerdictAndCommentEndpointsNeverChangePrevious() {
		// given teacher A with a voice item answered at T2 with previous_* set from a review of the answer of T1
		Answered a = answeredVoice();
		Instant t2 = now();
		Instant t1 = t2.minus(Duration.ofHours(1));
		Previous kept = new Previous("wrong", t1.plus(MINUTE), "Old", t1.plus(MINUTE.multipliedBy(2)), t1);
		setPrevious(a.studentId(), a.item(), kept);
		String sa = submittedAtOf(a.studentId(), a.item());
		String verdictPath = verdictPath(a.open().course(), a.studentId(), a.open().lesson(), a.item());

		// when teacher A sends the verdict PUT (correct, then wrong), the comment PUT twice, the comment DELETE and the verdict DELETE
		List<Response> responses = new java.util.ArrayList<>();
		List<Previous> after = new java.util.ArrayList<>();
		responses.add(a.teacher().put(verdictPath, verdictBody("correct", sa)));
		after.add(previousOf(a.studentId(), a.item()));
		responses.add(a.teacher().put(verdictPath, verdictBody("wrong", sa)));
		after.add(previousOf(a.studentId(), a.item()));
		responses.add(put(a, body("First", sa)));
		after.add(previousOf(a.studentId(), a.item()));
		responses.add(put(a, body("Second", sa)));
		after.add(previousOf(a.studentId(), a.item()));
		responses.add(delete(a, a.item()));
		after.add(previousOf(a.studentId(), a.item()));
		responses.add(a.teacher().delete(verdictPath));
		after.add(previousOf(a.studentId(), a.item()));

		// then every response is 2xx and after each request the five previous_* columns equal what they were
		for (Response response : responses) {
			assertTrue(response.statusCode() / 100 == 2, described("a request", response));
		}
		assertEquals(List.of(kept, kept, kept, kept, kept, kept), after);
	}

	@Test
	@DisplayName("[answers/R21-S10] A restart and a reset delete the row with its previous")
	void aRestartAndAResetDeleteTheRowWithItsPrevious() {
		// given "Hello" and "Bye" answered with a kept previous, and a third answered item of another student with previous set
		Answered a = answeredVoice();
		VoiceOpen open = a.open();
		UUID bye = voiceItem(open.teacher(), open.part(), 2);
		submitVoice(a.student(), open.teacher(), open.student(), open.course(), open.lesson(), bye);
		UUID boris = anotherVoiceStudent(open, "Boris Black", "boris@example.com");
		submitVoice(loggedInAs("boris@example.com"), open.teacher(), boris, open.course(), open.lesson(), a.item());
		Instant t0 = now().minus(Duration.ofHours(1));
		Previous kept = new Previous("wrong", t0.plus(MINUTE), "Old", t0.plus(MINUTE.multipliedBy(2)), t0);
		setPrevious(a.studentId(), a.item(), kept);
		setPrevious(a.studentId(), bye, kept);
		setPrevious(boris, a.item(), kept);

		// when the student restarts "Hello", and then teacher A resets the lesson of the student
		Response restart = a.student().delete(answerPath(open.course(), open.lesson(), a.item()));
		boolean helloGone = readAnswer(a.studentId(), a.item()) == null;
		Previous byeAfterRestart = previousOf(a.studentId(), bye);
		Response reset = a.teacher().delete(teacherAnswersPath(open.course(), a.studentId(), open.lesson()));

		// then after the restart no row exists for "Hello" and "Bye" is unchanged
		assertTrue(restart.statusCode() / 100 == 2, described("the restart", restart));
		assertTrue(helloGone);
		assertEquals(kept, byeAfterRestart);
		// and after the reset no row of the student exists in the lesson
		assertTrue(reset.statusCode() / 100 == 2, described("the reset", reset));
		assertTrue(readAnswers().stream().noneMatch(row -> row.studentId().equals(a.studentId())));
		// and a new submit to "Hello" writes a row with all five previous_* null, and the other student's row is unchanged
		submitVoice(a.student(), open.teacher(), open.student(), open.course(), open.lesson(), a.item());
		assertEquals(new Previous(null, null, null, null, null), previousOf(a.studentId(), a.item()));
		assertEquals(kept, previousOf(boris, a.item()));
	}

	@Test
	@DisplayName("[answers/R21-S11] An item edit does not touch previous")
	void anItemEditDoesNotTouchPrevious() {
		// given a gap-fill item at version 1 answered ["cat"] with a comment kept as previous_*, and teacher A
		Open open = openGapFill("Anna Smith", "anna@example.com", gap("cat"));
		createAnswer(open.student(), open.item(), "correct", "[\"cat\"]");
		Instant t0 = now().minus(Duration.ofHours(1));
		setPrevious(open.student(), open.item(), new Previous(null, null, "Old", t0.plus(MINUTE), t0));
		AnswerRow before = readAnswer(open.student(), open.item());
		Previous previousBefore = previousOf(open.student(), open.item());
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A edits the item to version 2 with a new title and another gap
		Response edit = teacher.patch(itemUrl(open.course(), open.lesson(), open.part(), open.item()),
				Map.of("version", 1, "title", "Dogs", "payload", gapFillPayload(gap("cat"), gap("bird"))));

		// then the row is unchanged with the same previous_*, the answer, the snapshot and the item version 1
		succeeds(edit);
		assertEquals(before, readAnswer(open.student(), open.item()));
		assertEquals(previousBefore, previousOf(open.student(), open.item()));
	}

	@Test
	@DisplayName("[answers/R22-S1] Both reads give previous null before any review, also after a resubmit with none")
	void bothReadsGivePreviousNullBeforeAnyReviewAlsoAfterAResubmitWithNone() {
		// given "Anna Smith" with a voice item answered, then answered again with no review in between
		Answered a = answeredVoice();
		testClock().advance(MINUTE);
		resubmit(a, a.item()).then().statusCode(200);

		// when Anna reads the answers of the lesson and teacher A reads Anna's answers of the lesson
		JsonNode student = okEntries(studentReads(a.student(), a.open().course(), a.open().lesson()), 1);
		JsonNode teacher = okEntries(teacherReads(a.teacher(), a.open().course(), a.studentId(), a.open().lesson()), 1);

		// then both entries have the property previous equal to null
		assertTrue(student.get(0).has("previous"));
		assertTrue(student.get(0).get("previous").isNull());
		assertTrue(teacher.get(0).has("previous"));
		assertTrue(teacher.get(0).get("previous").isNull());
	}

	@Test
	@DisplayName("[answers/R22-S2] Both reads give the kept verdict and comment with the time of the earlier answer")
	void bothReadsGiveTheKeptVerdictAndCommentWithTheTimeOfTheEarlierAnswer() {
		// given a voice item answered at T1, the verdict wrong at T1 plus one minute, the comment "Say it slowly" at T1 plus two minutes, and answered again at T1 plus three minutes
		Answered a = answeredVoice();
		Instant t1 = now();
		testClock().advance(MINUTE.multipliedBy(3));
		resubmit(a, a.item()).then().statusCode(200);
		Previous kept = new Previous("wrong", t1.plus(MINUTE), "Say it slowly", t1.plus(MINUTE.multipliedBy(2)), t1);
		setPrevious(a.studentId(), a.item(), kept);

		// when Anna reads the answers of the lesson and teacher A reads Anna's answers of the lesson
		JsonNode student = okEntries(studentReads(a.student(), a.open().course(), a.open().lesson()), 1);
		JsonNode teacher = okEntries(teacherReads(a.teacher(), a.open().course(), a.studentId(), a.open().lesson()), 1);

		// then both entries have previous with exactly the five properties and the kept values
		assertPrevious(student.get(0), kept);
		assertPrevious(teacher.get(0), kept);
		// and submittedAt is T1 plus three minutes while checkedAt, comment and commentedAt of the entry are null
		for (JsonNode entry : List.of(student.get(0), teacher.get(0))) {
			assertEquals(t1.plus(MINUTE.multipliedBy(3)), submittedAt(entry));
			assertTrue(entry.get("checkedAt").isNull());
			assertTrue(entry.get("comment").isNull());
			assertTrue(entry.get("commentedAt").isNull());
		}
	}

	@Test
	@DisplayName("[answers/R22-S3] A kept verdict only and a kept Russian comment only have the other parts null")
	void aKeptVerdictOnlyAndAKeptRussianCommentOnlyHaveTheOtherPartsNull() {
		// given teacher A with "English B1" and "Anna Smith", and "Литература 9 класс" and "Анна Иванова", each with an answered photo item, kept as previous with the verdict correct and the comment "Хорошо, но перепиши ёжика", then answered again
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen english = openVoiceLesson(teacher, "English B1", "en", "en", "Anna Smith", "anna@example.com");
		VoiceOpen russian = openVoiceLesson(teacher, "Литература 9 класс", "ru", null, "Анна Иванова",
				"anna.ivanova@example.com");
		UUID englishItem = titledPhotoItem(teacher, english.part(), 1, "Notebook");
		UUID russianItem = titledPhotoItem(teacher, russian.part(), 1, "Тетрадь");
		TestClient anna = loggedInAs("anna@example.com");
		TestClient ivanova = loggedInAs("anna.ivanova@example.com");
		submitPhotos(anna, teacher, english.student(), english.course(), english.lesson(), englishItem, 1);
		submitPhotos(ivanova, teacher, russian.student(), russian.course(), russian.lesson(), russianItem, 1);
		Instant t1 = now();
		testClock().advance(MINUTE.multipliedBy(3));
		resubmitPhoto(anna, english, englishItem).then().statusCode(200);
		resubmitPhoto(ivanova, russian, russianItem).then().statusCode(200);
		Previous englishKept = new Previous("correct", t1.plus(MINUTE), null, null, t1);
		Previous russianKept = new Previous(null, null, "Хорошо, но перепиши ёжика", t1.plus(MINUTE.multipliedBy(2)),
				t1);
		setPrevious(english.student(), englishItem, englishKept);
		setPrevious(russian.student(), russianItem, russianKept);
		TestClient teacherClient = loggedInAs("a@example.com");

		// when each student reads the answers of the lesson and teacher A reads each student's answers
		JsonNode annaRead = okEntries(studentReads(anna, english.course(), english.lesson()), 1).get(0);
		JsonNode ivanovaRead = okEntries(studentReads(ivanova, russian.course(), russian.lesson()), 1).get(0);
		JsonNode teacherEnglish = okEntries(
				teacherReads(teacherClient, english.course(), english.student(), english.lesson()), 1).get(0);
		JsonNode teacherRussian = okEntries(
				teacherReads(teacherClient, russian.course(), russian.student(), russian.lesson()), 1).get(0);

		// then the English previous has only the verdict part, the Russian previous only the comment part, both with the earlier answer's time
		assertPrevious(annaRead, englishKept);
		assertPrevious(ivanovaRead, russianKept);
		// and the student's and the teacher's reads give the same previous for each
		assertEquals(annaRead.get("previous"), teacherEnglish.get("previous"));
		assertEquals(ivanovaRead.get("previous"), teacherRussian.get("previous"));
	}
}
