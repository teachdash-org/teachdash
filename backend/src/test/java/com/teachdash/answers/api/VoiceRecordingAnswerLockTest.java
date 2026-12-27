package com.teachdash.answers.api;

import static org.hamcrest.Matchers.equalTo;

import java.sql.SQLException;
import java.util.UUID;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeoutException;

import javax.sql.DataSource;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.teachdash.answers.support.HeldRace;
import com.teachdash.answers.support.VoiceAnswersApiTest;
import com.teachdash.media.support.AnswerFiles.Row;
import com.teachdash.media.support.RecordingFixtures;
import com.teachdash.support.TestClient;

/** item-voice-recording R2-S11: every submit takes the student's row lock, whatever the type of the item. */
class VoiceRecordingAnswerLockTest extends VoiceAnswersApiTest {

	@Autowired
	private DataSource dataSource;

	@Test
	@DisplayName("[item-voice-recording/R2-S11] A submit to an item of another type waits for the student row too")
	void aSubmitToAnItemOfAnotherTypeWaitsForTheStudentRowToo()
			throws SQLException, InterruptedException, ExecutionException, TimeoutException {
		// given a logged-in student Anna of teacher A with a voice-recording item (with a free answer file F1 of hers) and a gap-fill item (an answerable item of another type) in an open lesson, and a test transaction holding Anna's user row FOR UPDATE
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		VoiceOpen open = openVoiceLesson(teacher, "English B1", "en", "en", "Anna", "anna@example.com");
		UUID voice = voiceItem(teacher, open.part(), 1);
		UUID gap = createGapFillItem(teacher, open.part(), "Gaps", 2, 1, gap("cat"));
		Row f1 = files().create(open.student(), teacher, RecordingFixtures.webm(300));
		TestClient anna = loggedInAs("anna@example.com");

		// when Anna submits a text answer to the gap-fill item, then {"mediaId": "<F1>"} to the voice item, both seen waiting, and the test transaction then ends
		HeldRace.Held held = HeldRace.behind(dataSource, jdbc, "gap-fill then voice",
				"select 1 from users where id = ? for update", open.student(),
				() -> submit(anna, open.course(), open.lesson(), gap, "cat"),
				() -> submitRaw(anna, open.course(), open.lesson(), voice, mediaBody(f1.id())));

		// then both submits wait on the row, neither is answered before the release, and the gap-fill submit is then 200
		held.assertQueued();
		held.first().then().statusCode(200);
		// and the voice submit is then 200 unchecked
		held.second().then().statusCode(200).body("result", equalTo("unchecked"));
	}
}
