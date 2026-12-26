package com.teachdash.answers.api;

import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Duration;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.locks.LockSupport;

import javax.sql.DataSource;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.teachdash.answers.support.VoiceAnswersApiTest;
import com.teachdash.media.support.AnswerFiles.Row;
import com.teachdash.media.support.RecordingFixtures;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** item-voice-recording R2-S11: which submits take the student's row lock. */
class VoiceRecordingAnswerLockTest extends VoiceAnswersApiTest {

	private static final Duration DEADLINE = Duration.ofSeconds(5);

	@Autowired
	private DataSource dataSource;

	/** The number of backends waiting for a lock held by the backend with the given pid, from pg_locks and pg_stat_activity. */
	private long waitingBehind(int holderPid) {
		return jdbc.sql("""
				select count(*)
				from pg_stat_activity a
				join pg_locks l on l.pid = a.pid and not l.granted
				where a.datname = current_database() and a.pid <> pg_backend_pid()
				  and cast(:holder as int) = any (pg_blocking_pids(a.pid))
				""").param("holder", holderPid).query(Long.class).single();
	}

	/** Polls until a backend waits behind the holder or the future is done, no fixed sleep. */
	private boolean awaitWaitOrDone(int holderPid, CompletableFuture<Response> pending) {
		long deadline = System.nanoTime() + DEADLINE.toNanos();
		while (System.nanoTime() < deadline) {
			if (waitingBehind(holderPid) > 0) {
				return true;
			}
			if (pending.isDone()) {
				return false;
			}
			LockSupport.parkNanos(Duration.ofMillis(5).toNanos());
		}
		return false;
	}

	@Test
	@DisplayName("[item-voice-recording/R2-S11] A submit to an item of another type takes no student row lock")
	void aSubmitToAnItemOfAnotherTypeTakesNoStudentRowLock() throws Exception {
		// given a logged-in student Anna of teacher A with a voice-recording item (with a free answer file F1 of hers) and a gap-fill item (an answerable item of another type) in an open lesson, and a test transaction holding Anna's user row FOR UPDATE
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen open = openVoiceLesson(teacher, "English B1", "en", "en", "Anna", "anna@example.com");
		UUID voice = voiceItem(teacher, open.part(), 1);
		UUID gap = createGapFillItem(teacher, open.part(), "Gaps", 2, 1, gap("cat"));
		Row f1 = files().create(open.student(), teacher, RecordingFixtures.webm(300));
		TestClient anna = loggedInAs("anna@example.com");

		boolean otherTypeWaited;
		boolean otherTypeDone;
		Response otherType = null;
		boolean voiceWaited;
		Response voiceResponse;
		try (Connection holder = dataSource.getConnection()) {
			holder.setAutoCommit(false);
			int holderPid;
			try (Statement statement = holder.createStatement()) {
				var pid = statement.executeQuery("select pg_backend_pid()");
				pid.next();
				holderPid = pid.getInt(1);
				statement.execute("select 1 from users where id = '" + open.student() + "' for update");
			}

			// when Anna submits a text answer to the gap-fill item and waits for the response
			CompletableFuture<Response> pendingOther = CompletableFuture.supplyAsync(
					() -> submit(anna, open.course(), open.lesson(), gap, "cat"));
			otherTypeWaited = awaitWaitOrDone(holderPid, pendingOther);
			otherTypeDone = pendingOther.isDone();
			if (otherTypeDone) {
				otherType = pendingOther.get();
			}
			// and then submits {"mediaId": "<F1>"} to the voice item and waits (no sleep) until a pg_locks query shows that submit waiting
			CompletableFuture<Response> pendingVoice = CompletableFuture.supplyAsync(
					() -> submitRaw(anna, open.course(), open.lesson(), voice, mediaBody(f1.id())));
			voiceWaited = awaitWaitOrDone(holderPid, pendingVoice);
			// and the test transaction then commits
			holder.commit();
			if (!otherTypeDone) {
				otherType = pendingOther.get(15, TimeUnit.SECONDS);
			}
			voiceResponse = pendingVoice.get(15, TimeUnit.SECONDS);
		}

		// then the gap-fill submit is 200 while the lock is held, and no pg_stat_activity row of it waits on a lock
		assertTrue(otherTypeDone, "the submit to the item of another type did not complete while the lock was held");
		assertFalse(otherTypeWaited, "the submit to the item of another type waited on a lock");
		otherType.then().statusCode(200);
		// and the voice submit was seen waiting and is then 200 unchecked
		assertTrue(voiceWaited, "the voice submit was not seen waiting on the student's row");
		voiceResponse.then().statusCode(200).body("result", equalTo("unchecked"));
	}
}
