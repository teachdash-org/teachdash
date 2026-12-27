package com.teachdash.homework.api;

import static com.teachdash.items.support.ChoicePayloads.questionWith;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.beans.factory.annotation.Value;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

import com.teachdash.answers.support.UnfinishedAnswers;
import com.teachdash.answers.support.UnfinishedAnswers.Row;
import com.teachdash.homework.support.StudentHomeworkApiTest;
import com.teachdash.items.support.ChoicePayloads;
import com.teachdash.items.support.DropdownPayloads;
import com.teachdash.items.support.GapFillPayloads;
import com.teachdash.items.support.MatchingPayloads;
import com.teachdash.items.support.NumericPayloads;
import com.teachdash.items.support.ReorderPayloads;
import com.teachdash.items.support.SortPayloads;
import com.teachdash.items.support.UncheckedTestPayloads;
import com.teachdash.live.support.SseStream;
import com.teachdash.live.support.SseStream.Event;
import com.teachdash.media.support.LogCapture;
import com.teachdash.support.TestClient;

/** homework R10: the send submits the unfinished answers that are valid. */
class HomeworkSendUnfinishedTest extends StudentHomeworkApiTest {

	private static final String FREE_TEXT_PAYLOAD = "{\"prompt\":\"Write\",\"minLength\":1,\"maxLength\":100}";

	private static final String LONG_TEXT_PAYLOAD = "{\"prompt\":\"Write\",\"minLength\":20,\"maxLength\":100}";

	@Value("${teachdash.live.heartbeat}")
	private Duration heartbeat;

	private final List<SseStream> streams = new ArrayList<>();

	@AfterEach
	void closeStreams() {
		streams.forEach(SseStream::close);
		streams.clear();
	}

	@AfterEach
	void dropAnswerTrigger() {
		jdbc.sql("drop trigger if exists refuse_one_answer on answers").update();
		jdbc.sql("drop function if exists refuse_one_answer()").update();
	}

	@Test
	@DisplayName("[homework/R10-S1] The send checks the unfinished answers and counts an attempt")
	void theSendChecksTheUnfinishedAnswersAndCountsAnAttempt() {
		// given an English new homework with a two-gap item (gap one stored wrong) with a row, a numeric item with a row
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"), gap("dog"));
		createUnitAnswer(open.student(), open.item(), "wrong", "[\"cow\", \"\"]",
				"{\"0\": {\"n\": 1, \"ok\": false}}", false, 1);
		unfinished().insert(open.student(), open.item(), "[\"\", \"dog\"]");
		UUID numeric = createItem(open.teacher(), open.part(), "numeric",
				NumericPayloads.json(NumericPayloads.payload(NumericPayloads.question("How many?", "5", "0"))), 2);
		unfinished().insert(open.student(), numeric, "[\"5\"]");
		// and an item with no row, and the teacher with open streams and an active session
		UUID untouched = createGapFillItem(open.teacher(), open.part(), "Untouched", 3, 1, gap("cat"));
		UUID homework = homeworkOf(open.teacher(), open.course(), open.student(), "new", open.item(), numeric,
				untouched);
		// and another student with other values in unfinished rows of the same items
		UUID boris = anotherOpenStudent(open, "Boris", "boris@example.com");
		unfinished().insert(boris, open.item(), "[\"ant\", \"bee\"]");
		unfinished().insert(boris, numeric, "[\"9\"]");
		unfinished().insert(boris, untouched, "[\"ox\"]");
		Row borisGap = unfinished().row(boris, open.item());
		Row borisNumeric = unfinished().row(boris, numeric);
		Row borisUntouched = unfinished().row(boris, untouched);
		UUID session = session(open);
		TestClient anna = loggedInAs("anna@example.com");
		SseStream teacherStream = stream(loggedInAs("a@example.com"), teacherEvents(session));
		SseStream annaStream = stream(anna, "/api/student/live-session/events");
		testClock().advance(Duration.ofMinutes(1));
		Instant sentAt = Instant.now(clock);

		// when the student sends the homework
		Response send = sendHomework(anna, homework);

		// then it is 204, each filled unit is counted once, the other stored unit stays and both rows are gone
		List<Event> teacherEvents = events(teacherStream);
		List<Event> annaEvents = events(annaStream);
		assertAll(
				() -> assertNoContentBody(send),
				checked(open.student(), open.item(), "[\"cow\", \"dog\"]", "wrong",
						"{\"0\": {\"n\": 1, \"ok\": false}, \"1\": {\"n\": 1, \"ok\": true}}", true, 1),
				checked(open.student(), numeric, "[\"5\"]", "correct", "{\"0\": {\"n\": 1, \"ok\": true}}", true, 1),
				() -> assertNull(readAnswer(open.student(), untouched)),
				noRow(open.student(), open.item()),
				noRow(open.student(), numeric),
				// and the other student's rows are unchanged
				rowUnchanged(boris, open.item(), borisGap),
				rowUnchanged(boris, numeric, borisNumeric),
				rowUnchanged(boris, untouched, borisUntouched),
				() -> assertEquals("on review", readHomework(homework).status()),
				() -> assertEquals(sentAt, readHomework(homework).sentAt()),
				() -> assertEquals(List.of("todo", "todo", "todo"),
						readHomeworkItems(homework).stream().map(HomeworkItemRow::state).toList()),
				// and the teacher gets the one HOMEWORK_SENT notification
				() -> assertEquals(List.of(open.teacher() + " HOMEWORK_SENT"), notifications()),
				// and after commit answer-saved for each of the two items and the student answer-updated
				() -> assertEquals(
						sorted("answer-saved " + open.student() + " " + open.item(),
								"answer-saved " + open.student() + " " + numeric),
						described(teacherEvents)),
				() -> assertEquals(sorted("answer-updated " + open.item(), "answer-updated " + numeric),
						described(annaEvents)));
	}

	@Test
	@DisplayName("[homework/R10-S2] A redo item of a returned homework is submitted before it locks")
	void aRedoItemOfAReturnedHomeworkIsSubmittedBeforeItLocks() {
		// given a returned Russian homework with a redo item, wrong and used up, and a done item, each with a row
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		Open open = openGapFillFor(teacher, "Литература 9 класс", "ru", null, "Анна Иванова", "anna@example.com",
				"Лес", gap("кот"));
		setMaxAttempts(open.item(), 1);
		UUID done = createGapFillItem(teacher, open.part(), "Дом", 2, 1, gap("кот"));
		createUnitAnswer(open.student(), open.item(), "wrong", "[\"кит\"]", "{\"0\": {\"n\": 1, \"ok\": false}}",
				true, 1);
		review(open.student(), open.item(), "Проверь");
		createUnitAnswer(open.student(), done, "wrong", "[\"кит\"]", "{\"0\": {\"n\": 1, \"ok\": false}}", true, 1);
		unfinished().insert(open.student(), open.item(), "[\"кот\"]");
		unfinished().insert(open.student(), done, "[\"пёс\"]");
		UUID homework = homeworkOf(teacher, open.course(), open.student(), "returned", open.item(), done);
		setItemState(homework, open.item(), "redo");
		setItemState(homework, done, "done");
		Instant submittedBefore = readAnswer(open.student(), open.item()).submittedAt();
		String doneAnswer = wholeRow(open.student(), done);
		Row doneRow = unfinished().row(open.student(), done);
		TestClient anna = loggedInAs("anna@example.com");
		testClock().advance(Duration.ofMinutes(1));
		Instant now = Instant.now(clock);

		// when the student sends the homework
		Response send = sendHomework(anna, homework);

		// then it is 204, the redo item holds "кот" submitted now with the review moved to previous and its row gone
		assertNoContentBody(send);
		assertAll(
				checked(open.student(), open.item(), "[\"кот\"]", "correct", "{\"0\": {\"n\": 2, \"ok\": true}}",
						true, 2),
				() -> assertEquals(now, readAnswer(open.student(), open.item()).submittedAt()),
				() -> assertEquals(
						"wrong|Проверь|" + submittedBefore.toEpochMilli() + "|null|null",
						reviewColumns(open.student(), open.item())),
				noRow(open.student(), open.item()),
				// and the done item's answer and row are unchanged
				() -> assertEquals(doneAnswer, wholeRow(open.student(), done)),
				rowUnchanged(open.student(), done, doneRow),
				() -> assertEquals("on review", readHomework(homework).status()));
	}

	@Test
	@DisplayName("[homework/R10-S3] A value saved for another payload is not checked")
	void aValueSavedForAnotherPayloadIsNotChecked() {
		// given a new homework with a two-gap item whose row was saved before the gaps were edited
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"), gap("dog"));
		// and one whose row was saved before a title-only edit
		UUID renamed = createGapFillItem(open.teacher(), open.part(), "Dogs", 2, 1, gap("cat"), gap("dog"));
		unfinished().insert(open.student(), open.item(), "[\"cat\", \"dog\"]");
		unfinished().insert(open.student(), renamed, "[\"cat\", \"dog\"]");
		editPayload(open.item(), gapFill(gap("cat"), gap("cow")));
		editTitle(renamed);
		UUID homework = homeworkOf(open.teacher(), open.course(), open.student(), "new", open.item(), renamed);
		Row skipped = unfinished().row(open.student(), open.item());
		TestClient anna = loggedInAs("anna@example.com");

		// when the student sends the homework
		Response send = sendHomework(anna, homework);
		Response list = listHomework(anna);

		// then it is 204, the first has no answer and keeps its row, the second is checked and its row gone
		assertNoContentBody(send);
		assertAll(
				() -> assertNull(readAnswer(open.student(), open.item())),
				rowUnchanged(open.student(), open.item(), skipped),
				checked(open.student(), renamed, "[\"cat\", \"dog\"]", "correct",
						"{\"0\": {\"n\": 1, \"ok\": true}, \"1\": {\"n\": 1, \"ok\": true}}", true, 1),
				noRow(open.student(), renamed),
				// and the first counts as not answered
				() -> assertEquals(1, okList(list, 1).get(0).get("answeredCount").asInt()));
	}

	@Test
	@DisplayName("[homework/R10-S4] A finished, empty, closed, locked or unavailable item is skipped and keeps its row")
	void aFinishedEmptyClosedLockedOrUnavailableItemIsSkippedAndKeepsItsRow() {
		// given a new homework with an item with every unit finished
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"), gap("dog"));
		setMaxAttempts(open.item(), 1);
		createUnitAnswer(open.student(), open.item(), "wrong", "[\"cat\", \"cow\"]",
				"{\"0\": {\"n\": 1, \"ok\": true}, \"1\": {\"n\": 1, \"ok\": false}}", true, 1);
		unfinished().insert(open.student(), open.item(), "[\"x\", \"dog\"]");
		// and one whose row holds only blanks, one of a lesson closed after the save
		UUID blank = createGapFillItem(open.teacher(), open.part(), "Blank", 2, 1, gap("cat"), gap("dog"));
		unfinished().insert(open.student(), blank, "[\"  \", \"\"]");
		Placed closed = openLesson(open, "Closed", 2);
		unfinished().insert(open.student(), closed.item(), "[\"cat\"]");
		closeLesson(open.course(), open.student(), closed.lesson());
		// and one that a newer completed homework locks, one then teacher-only and one of a part then hidden
		UUID locked = createGapFillItem(open.teacher(), open.part(), "Locked", 3, 1, gap("cat"));
		UUID teacherOnly = createGapFillItem(open.teacher(), open.part(), "Teacher only", 4, 1, gap("cat"));
		UUID hiddenPart = createPart(open.teacher(), open.lesson(), "Hidden", 2);
		UUID hidden = createGapFillItem(open.teacher(), hiddenPart, "Hidden item", 1, 1, gap("cat"));
		for (UUID item : List.of(locked, teacherOnly, hidden)) {
			unfinished().insert(open.student(), item, "[\"cat\"]");
		}
		hideItem(teacherOnly);
		hidePart(hiddenPart);
		// and, after them, an item that the send does check
		UUID control = createGapFillItem(open.teacher(), open.part(), "Control", 5, 1, gap("cat"));
		unfinished().insert(open.student(), control, "[\"cat\"]");
		List<UUID> skipped = List.of(open.item(), blank, closed.item(), locked, teacherOnly, hidden);
		UUID homework = homeworkOf(open.teacher(), open.course(), open.student(), "new", open.item(), blank,
				closed.item(), locked, teacherOnly, hidden, control);
		createHomework(open.teacher(), open.course(), open.student(), null, null, null, "completed",
				Instant.now(clock).plusSeconds(60), locked);
		List<String> answers = wholeAnswerRows();
		List<Row> rows = skipped.stream().map(item -> unfinished().row(open.student(), item)).toList();
		UUID session = session(open);
		TestClient anna = loggedInAs("anna@example.com");
		SseStream teacherStream = stream(loggedInAs("a@example.com"), teacherEvents(session));

		// when the student sends the homework
		Response send = sendHomework(anna, homework);

		// then it is 204 and only the last item is checked, so the skipped ones did not stop the send
		assertNoContentBody(send);
		List<Event> teacherEvents = events(teacherStream);
		List<Executable> checks = new ArrayList<>();
		checks.add(checked(open.student(), control, "[\"cat\"]", "correct", "{\"0\": {\"n\": 1, \"ok\": true}}",
				true, 1));
		checks.add(noRow(open.student(), control));
		// and no answer is written or counted for any of the others
		checks.add(() -> assertEquals(answers,
				wholeAnswerRows().stream().filter(row -> !row.contains(control.toString())).toList()));
		// and every row is unchanged
		for (int i = 0; i < skipped.size(); i++) {
			checks.add(rowUnchanged(open.student(), skipped.get(i), rows.get(i)));
		}
		// and no answer-saved is sent for any of them
		checks.add(() -> assertEquals(List.of("answer-saved " + open.student() + " " + control),
				described(teacherEvents)));
		checks.add(() -> assertEquals("on review", readHomework(homework).status()));
		assertAll(checks);
	}

	@Test
	@DisplayName("[homework/R10-S5] A value the type refuses keeps the whole row and does not stop the others")
	void aValueTheTypeRefusesKeepsTheWholeRowAndDoesNotStopTheOthers() {
		// given a new homework whose first item is a free text with minLength 20 and row "Hi"
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID text = createItem(open.teacher(), open.part(), "free-text", LONG_TEXT_PAYLOAD, 2);
		unfinished().insert(open.student(), text, "\"Hi\"");
		// and second a matching item with a row that uses one right value twice
		UUID matching = createItem(open.teacher(), open.part(), "matching", MatchingPayloads.json(
				MatchingPayloads.payload(MatchingPayloads.pair("cat", "kitten"),
						MatchingPayloads.pair("dog", "puppy"))),
				3);
		unfinished().insert(open.student(), matching, "[\"kitten\", \"kitten\"]");
		// and third a gap-fill item with a row ["cat"]
		unfinished().insert(open.student(), open.item(), "[\"cat\"]");
		UUID homework = homeworkOf(open.teacher(), open.course(), open.student(), "new", text, matching, open.item());
		Row textRow = unfinished().row(open.student(), text);
		Row matchingRow = unfinished().row(open.student(), matching);
		TestClient anna = loggedInAs("anna@example.com");

		// when the student sends the homework
		Response send = sendHomework(anna, homework);

		// then it is 204, the first two have no answer and keep their rows, the third is checked and its row gone
		assertNoContentBody(send);
		assertAll(
				() -> assertNull(readAnswer(open.student(), text)),
				() -> assertNull(readAnswer(open.student(), matching)),
				rowUnchanged(open.student(), text, textRow),
				rowUnchanged(open.student(), matching, matchingRow),
				checked(open.student(), open.item(), "[\"cat\"]", "correct", "{\"0\": {\"n\": 1, \"ok\": true}}",
						true, 1),
				noRow(open.student(), open.item()),
				() -> assertEquals("on review", readHomework(homework).status()));
	}

	@Test
	@DisplayName("[homework/R10-S6] Empty units are normalised to the form of the type")
	void emptyUnitsAreNormalisedToTheFormOfTheType() {
		// given a reorder item of two sentences with a row whose first sentence is built and the second []
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID reorder = createItem(open.teacher(), open.part(), "reorder", ReorderPayloads.json(ReorderPayloads
				.payload("words", ReorderPayloads.entry("one", "two"), ReorderPayloads.entry("three", "four"))), 2);
		unfinished().insert(open.student(), reorder, "[[\"one\", \"two\"], []]");
		// and a numeric item with a row ["5", "  "] and a dropdown item with a row [1, ""]
		UUID numeric = createItem(open.teacher(), open.part(), "numeric", NumericPayloads.json(NumericPayloads
				.payload(NumericPayloads.question("One?", "5", "0"), NumericPayloads.question("Two?", "7", "0"))), 3);
		unfinished().insert(open.student(), numeric, "[\"5\", \"  \"]");
		UUID dropdown = createItem(open.teacher(), open.part(), "dropdown", DropdownPayloads.json(DropdownPayloads
				.payload(DropdownPayloads.text("He "), DropdownPayloads.gap(0, "goes", "go"),
						DropdownPayloads.text(" and she "), DropdownPayloads.gap(1, "sit", "sits"))),
				4);
		unfinished().insert(open.student(), dropdown, "[1, \"\"]");
		// and a sort item with one of its three words placed, a blank word beside it and a blank text as its second column
		UUID sort = createItem(open.teacher(), open.part(), "sort", SortPayloads.json(SortPayloads.payload(
				SortPayloads.column("Animals", "cat", "dog"), SortPayloads.column("Fruits", "apple"))), 5);
		unfinished().insert(open.student(), sort, "[[\"cat\", \"  \"], \"  \"]");
		// and a two-gap gap-fill item with a row [null, "dog"]
		UUID gaps = createGapFillItem(open.teacher(), open.part(), "Gaps", 6, 1, gap("cat"), gap("dog"));
		unfinished().insert(open.student(), gaps, "[null, \"dog\"]");
		UUID homework = homeworkOf(open.teacher(), open.course(), open.student(), "new", reorder, numeric, dropdown,
				sort, gaps);
		TestClient anna = loggedInAs("anna@example.com");

		// when the student sends the homework
		Response send = sendHomework(anna, homework);

		// then it is 204, each built or filled unit is checked, none for an empty one, stored not complete, rows gone
		assertNoContentBody(send);
		assertAll(
				checked(open.student(), reorder, "[[\"one\", \"two\"], null]", "wrong",
						"{\"0\": {\"n\": 1, \"ok\": true}}", false, 1),
				checked(open.student(), numeric, "[\"5\", null]", "wrong", "{\"0\": {\"n\": 1, \"ok\": true}}", false,
						1),
				checked(open.student(), dropdown, "[1, null]", "wrong", "{\"0\": {\"n\": 1, \"ok\": false}}", false,
						1),
				checked(open.student(), sort, "[[\"cat\"], null]", "wrong", "{\"cat\": {\"n\": 1, \"ok\": true}}",
						false, 1),
				checked(open.student(), gaps, "[\"\", \"dog\"]", "wrong", "{\"1\": {\"n\": 1, \"ok\": true}}", false,
						1),
				noRow(open.student(), reorder),
				noRow(open.student(), numeric),
				noRow(open.student(), dropdown),
				noRow(open.student(), sort),
				noRow(open.student(), gaps));
	}

	@Test
	@DisplayName("[homework/R10-S7] A free text and an unchecked test are submitted whole")
	void aFreeTextAndAnUncheckedTestAreSubmittedWhole() {
		// given a new homework with a free-text item and an unchecked test with rows
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID text = createItem(open.teacher(), open.part(), "free-text", FREE_TEXT_PAYLOAD, 2);
		UUID test = createItem(open.teacher(), open.part(), "test", ChoicePayloads
				.json(UncheckedTestPayloads.unchecked(UncheckedTestPayloads.freeDayEnglish())), 3);
		unfinished().insert(open.student(), text, "\"My day was good\"");
		unfinished().insert(open.student(), test, "[[0, 2]]");
		UUID homework = homeworkOf(open.teacher(), open.course(), open.student(), "new", text, test);
		TestClient anna = loggedInAs("anna@example.com");

		// when the student sends the homework
		Response send = sendHomework(anna, homework);

		// then it is 204, both answers are stored as unchecked with the sent values and both rows are gone
		assertNoContentBody(send);
		assertAll(
				stored(open.student(), text, "unchecked", "\"My day was good\""),
				stored(open.student(), test, "unchecked", "[[0, 2]]"),
				noRow(open.student(), text),
				noRow(open.student(), test));
	}

	@Test
	@DisplayName("[homework/R10-S8] A corrupt stored answer skips that item only")
	void aCorruptStoredAnswerSkipsThatItemOnly() {
		// given a new homework with an item whose stored answer is damaged and an item after it, both with rows
		Open open = openGapFill("Anna", "anna@example.com", gap("эталон-кот"));
		UUID after = createGapFillItem(open.teacher(), open.part(), "After", 2, 1, gap("эталон-дом"));
		createUnitAnswer(open.student(), open.item(), "wrong", "[\"zqstored\"]",
				"{\"0\": {\"n\": 1, \"ok\": false}}", true, 1);
		damageUnitState(open.student(), open.item());
		unfinished().insert(open.student(), open.item(), "[\"zqdraft\"]");
		unfinished().insert(open.student(), after, "[\"эталон-дом\"]");
		UUID homework = homeworkOf(open.teacher(), open.course(), open.student(), "new", open.item(), after);
		String damaged = wholeRow(open.student(), open.item());
		Row damagedRow = unfinished().row(open.student(), open.item());
		TestClient anna = loggedInAs("anna@example.com");

		// when the student sends the homework with the log output being captured
		Response send;
		String log;
		try (LogCapture capture = new LogCapture()) {
			send = sendHomework(anna, homework);
			log = capture.text();
		}

		// then it is 204, the damaged answer and its row are unchanged and the other item is checked
		assertNoContentBody(send);
		assertAll(
				() -> assertEquals(damaged, wholeRow(open.student(), open.item())),
				rowUnchanged(open.student(), open.item(), damagedRow),
				checked(open.student(), after, "[\"эталон-дом\"]", "correct", "{\"0\": {\"n\": 1, \"ok\": true}}",
						true, 1),
				noRow(open.student(), after),
				() -> assertLogged(log, open.student(), open.item()),
				// and the log holds no answer or payload text
				() -> assertAbsent(log, "zqstored", "zqdraft", "zqdamaged", "эталон", "Caused by", "\tat "));
	}

	@Test
	@DisplayName("[homework/R10-S9] A corrupt stored answer of a redo item is left as it is")
	void aCorruptStoredAnswerOfARedoItemIsLeftAsItIs() {
		// given a returned homework with a redo item whose stored answer is damaged, with an unfinished row
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		createUnitAnswer(open.student(), open.item(), "wrong", "[\"cow\"]", "{\"0\": {\"n\": 1, \"ok\": false}}",
				true, 1);
		damageUnitState(open.student(), open.item());
		review(open.student(), open.item(), "Check it");
		storePrevious(open.student(), open.item(), "wrong", Instant.now(clock), "Earlier", Instant.now(clock),
				Instant.now(clock));
		unfinished().insert(open.student(), open.item(), "[\"cat\"]");
		// and a todo item after it with a row
		UUID after = createGapFillItem(open.teacher(), open.part(), "After", 2, 1, gap("cat"));
		unfinished().insert(open.student(), after, "[\"cat\"]");
		UUID homework = homeworkOf(open.teacher(), open.course(), open.student(), "returned", open.item(), after);
		setItemState(homework, open.item(), "redo");
		String damaged = wholeRow(open.student(), open.item());
		Row damagedRow = unfinished().row(open.student(), open.item());
		TestClient anna = loggedInAs("anna@example.com");
		testClock().advance(Duration.ofMinutes(1));

		// when the student sends the homework
		Response send = sendHomework(anna, homework);

		// then it is 204 and the damaged row has the same submittedAt, previous_* and answer
		assertNoContentBody(send);
		assertAll(
				() -> assertEquals(damaged, wholeRow(open.student(), open.item())),
				rowUnchanged(open.student(), open.item(), damagedRow),
				checked(open.student(), after, "[\"cat\"]", "correct", "{\"0\": {\"n\": 1, \"ok\": true}}", true, 1),
				noRow(open.student(), after));
	}

	@Test
	@DisplayName("[homework/R10-S10] A database error fails the whole send")
	void aDatabaseErrorFailsTheWholeSend() {
		// given a new homework with two items with rows, the database made to raise on the write of the second answer
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID second = createGapFillItem(open.teacher(), open.part(), "Second", 2, 1, gap("cat"));
		unfinished().insert(open.student(), open.item(), "[\"cat\"]");
		unfinished().insert(open.student(), second, "[\"cat\"]");
		UUID homework = homeworkOf(open.teacher(), open.course(), open.student(), "new", open.item(), second);
		refuseAnswersOf(second);
		Row firstRow = unfinished().row(open.student(), open.item());
		Row secondRow = unfinished().row(open.student(), second);
		UUID session = session(open);
		TestClient anna = loggedInAs("anna@example.com");
		SseStream teacherStream = stream(loggedInAs("a@example.com"), teacherEvents(session));
		SseStream annaStream = stream(anna, "/api/student/live-session/events");

		// when the student sends the homework
		Response send = sendHomework(anna, homework);

		// then it is 500, the homework is still new, neither item has an answer and both rows are unchanged
		List<Event> teacherEvents = events(teacherStream);
		List<Event> annaEvents = events(annaStream);
		assertAll(
				() -> assertEquals(500, send.statusCode(), send.asString()),
				() -> assertEquals("new", readHomework(homework).status()),
				() -> assertNull(readHomework(homework).sentAt()),
				() -> assertEquals(0, countAnswers()),
				rowUnchanged(open.student(), open.item(), firstRow),
				rowUnchanged(open.student(), second, secondRow),
				// and no notification or event is sent
				() -> assertEquals(List.of(), notifications()),
				() -> assertEquals(List.of(), described(teacherEvents)),
				() -> assertEquals(List.of(), described(annaEvents)));
	}

	@Test
	@DisplayName("[homework/R10-S11] A homework that cannot be sent submits nothing")
	void aHomeworkThatCannotBeSentSubmitsNothing() {
		// given an on review and a completed homework holding items with rows, and another student's new homework
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID second = createGapFillItem(open.teacher(), open.part(), "Second", 2, 1, gap("cat"));
		UUID third = createGapFillItem(open.teacher(), open.part(), "Third", 3, 1, gap("cat"));
		createUnitAnswer(open.student(), open.item(), "wrong", "[\"cow\"]", "{\"0\": {\"n\": 1, \"ok\": false}}",
				true, 1);
		unfinished().insert(open.student(), open.item(), "[\"cat\"]");
		unfinished().insert(open.student(), second, "[\"cat\"]");
		UUID boris = anotherOpenStudent(open, "Boris", "boris@example.com");
		unfinished().insert(boris, third, "[\"cat\"]");
		UUID onReview = homeworkOf(open.teacher(), open.course(), open.student(), "on review", open.item());
		UUID completed = homeworkOf(open.teacher(), open.course(), open.student(), "completed", second);
		UUID others = homeworkOf(open.teacher(), open.course(), boris, "new", third);
		List<String> answers = wholeAnswerRows();
		List<Row> rows = unfinished().all();
		List<HomeworkRow> homework = readAllHomework();
		TestClient anna = loggedInAs("anna@example.com");

		// when the student sends each of the three
		Response first = sendHomework(anna, onReview);
		Response done = sendHomework(anna, completed);
		Response foreign = sendHomework(anna, others);

		// then the responses are 409, 409 and 404, and no answer or row has changed
		assertAll(
				() -> assertNotSendable(first),
				() -> assertNotSendable(done),
				() -> assertNotFoundResponse(foreign),
				() -> assertEquals(answers, wholeAnswerRows()),
				() -> assertEquals(rows, unfinished().all()),
				() -> assertEquals(homework, readAllHomework()));
	}

	@Test
	@DisplayName("[homework/R10-S14] The send logs no answer text")
	void theSendLogsNoAnswerText() {
		// given a new homework with an item with a row "секретныйчерновик" and one with a refused row "badsecret"
		Open open = openGapFill("Anna", "anna@example.com", gap("эталонскрытый"));
		UUID numeric = createItem(open.teacher(), open.part(), "numeric", NumericPayloads
				.json(NumericPayloads.payload(NumericPayloads.question("эталонвопрос", "7", "0"))), 2);
		unfinished().insert(open.student(), open.item(), "[\"секретныйчерновик\"]");
		unfinished().insert(open.student(), numeric, "[\"badsecret\"]");
		UUID homework = homeworkOf(open.teacher(), open.course(), open.student(), "new", open.item(), numeric);
		Row refused = unfinished().row(open.student(), numeric);
		TestClient anna = loggedInAs("anna@example.com");

		// when the student sends it with the log output being captured
		Response send;
		String log;
		try (LogCapture capture = new LogCapture()) {
			send = sendHomework(anna, homework);
			log = capture.text();
		}

		// then it is 204, the first row is checked, the refused one kept, and the log holds neither string nor payload
		assertNoContentBody(send);
		assertAll(
				checked(open.student(), open.item(), "[\"секретныйчерновик\"]", "wrong",
						"{\"0\": {\"n\": 1, \"ok\": false}}", true, 1),
				() -> assertNull(readAnswer(open.student(), numeric)),
				rowUnchanged(open.student(), numeric, refused),
				() -> assertAbsent(log, "секретныйчерновик", "badsecret", "эталонскрытый", "эталонвопрос"));
	}

	@Test
	@DisplayName("[homework/R10-S15] A newer submit keeps the value of other content out of the send, also after a reverted edit")
	void aNewerSubmitKeepsTheValueOfOtherContentOutOfTheSend() {
		// given a new homework with two two-gap items, each with a row ["a", "b"], the gaps of both then edited
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"), gap("dog"));
		UUID second = createGapFillItem(open.teacher(), open.part(), "Second", 2, 1, gap("cat"), gap("dog"));
		unfinished().insert(open.student(), open.item(), "[\"a\", \"b\"]");
		unfinished().insert(open.student(), second, "[\"a\", \"b\"]");
		UUID homework = homeworkOf(open.teacher(), open.course(), open.student(), "new", open.item(), second);
		editPayload(open.item(), gapFill(gap("cat"), gap("cow")));
		editPayload(second, gapFill(gap("cat"), gap("cow")));
		TestClient anna = loggedInAs("anna@example.com");

		// when the student submits ["x", ""] to both, the teacher takes both edits back, and the student reads,
		// saves ["", "c"] to the second and sends
		submit(anna, open.course(), open.lesson(), open.item(), "x", "").then().statusCode(200);
		submit(anna, open.course(), open.lesson(), second, "x", "").then().statusCode(200);
		editPayload(open.item(), gapFill(gap("cat"), gap("dog")));
		editPayload(second, gapFill(gap("cat"), gap("dog")));
		String firstAnswer = wholeRow(open.student(), open.item());
		testClock().advance(Duration.ofMinutes(1));
		Response read = readHomework(anna, homework);
		Response saved = anna.put(UnfinishedAnswers.itemPath(open.course(), open.lesson(), second),
				"{\"answer\": [\"\", \"c\"]}");
		Response send = sendHomework(anna, homework);

		// then the read holds unfinished ["a", "b"] with itemChanged true for both and the send is 204
		JsonNode items = okHomework(read).get("items");
		assertAll(
				() -> assertUnfinished(items.get(0), "[\"a\", \"b\"]", true),
				() -> assertUnfinished(items.get(1), "[\"a\", \"b\"]", true),
				() -> assertEquals(204, saved.statusCode(), saved.asString()),
				() -> assertNoContentBody(send),
				// and the first keeps its row and the answer, submittedAt and attempts of the submit
				() -> assertNotNull(unfinished().row(open.student(), open.item())),
				() -> assertEquals(json("[\"a\", \"b\"]"),
						json(unfinished().row(open.student(), open.item()).answer())),
				() -> assertEquals(json("[\"x\", \"\"]"), answerOf(readAnswer(open.student(), open.item()))),
				() -> assertEquals(firstAnswer, wholeRow(open.student(), open.item())),
				// and gap two of the second is checked with "c" and its row is gone
				checked(open.student(), second, "[\"\", \"c\"]", "wrong", "{\"1\": {\"n\": 1, \"ok\": false}}", false,
						1),
				noRow(open.student(), second));
	}

	@Test
	@DisplayName("[homework/R10-S16] An empty test selection is sent as answers R31 decides")
	void anEmptyTestSelectionIsSentAsR31Decides() {
		// given a test of two questions, the first with one right option and the second with none, with a row [[], []]
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID mixed = createItem(open.teacher(), open.part(), "test", ChoicePayloads.json(ChoicePayloads.payload(
				questionWith("One?", false, ChoicePayloads.option("a", true), ChoicePayloads.option("b", false)),
				questionWith("Two?", false, ChoicePayloads.option("c", false), ChoicePayloads.option("d", false)))),
				2);
		// and a test whose questions have right options with a row [[]], and an unchecked test with a row [[], null]
		UUID right = createItem(open.teacher(), open.part(), "test", ChoicePayloads.json(ChoicePayloads.payload(
				questionWith("One?", false, ChoicePayloads.option("a", true), ChoicePayloads.option("b", false)))),
				3);
		UUID unchecked = createItem(open.teacher(), open.part(), "test",
				ChoicePayloads.json(UncheckedTestPayloads.unchecked(ChoicePayloads.payload(
						questionWith("One?", false, ChoicePayloads.option("a", false),
								ChoicePayloads.option("b", false)),
						questionWith("Two?", false, ChoicePayloads.option("c", false),
								ChoicePayloads.option("d", false))))),
				4);
		unfinished().insert(open.student(), mixed, "[[], []]");
		unfinished().insert(open.student(), right, "[[]]");
		unfinished().insert(open.student(), unchecked, "[[], null]");
		UUID homework = homeworkOf(open.teacher(), open.course(), open.student(), "new", right, unchecked, mixed);
		Row rightRow = unfinished().row(open.student(), right);
		Row uncheckedRow = unfinished().row(open.student(), unchecked);
		TestClient anna = loggedInAs("anna@example.com");

		// when the student sends the homework
		Response send = sendHomework(anna, homework);

		// then it is 204, the first item's question two is counted once, its answer holds [[], []], its row is gone
		assertNoContentBody(send);
		assertAll(
				checked(open.student(), mixed, "[[], []]", "wrong", "{\"1\": {\"n\": 1, \"ok\": true}}", false, 1),
				noRow(open.student(), mixed),
				// and the second and third have no answer and their rows are unchanged
				() -> assertNull(readAnswer(open.student(), right)),
				() -> assertNull(readAnswer(open.student(), unchecked)),
				rowUnchanged(open.student(), right, rightRow),
				rowUnchanged(open.student(), unchecked, uncheckedRow));
	}

	@Test
	@DisplayName("[homework/R10-S17] A skipped item keeps its stored answer, which counts as before")
	void aSkippedItemKeepsItsStoredAnswerWhichCountsAsBefore() {
		// given a new homework with a maxAttempts 1 item with a complete wrong answer and a row
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		setMaxAttempts(open.item(), 1);
		createUnitAnswer(open.student(), open.item(), "wrong", "[\"cow\"]", "{\"0\": {\"n\": 1, \"ok\": false}}",
				true, 1);
		unfinished().insert(open.student(), open.item(), "[\"cat\"]");
		// and an item with no answer and a row saved before a payload edit
		UUID edited = createGapFillItem(open.teacher(), open.part(), "Edited", 2, 1, gap("cat"));
		unfinished().insert(open.student(), edited, "[\"cat\"]");
		editPayload(edited, gapFill(gap("cow")));
		UUID homework = homeworkOf(open.teacher(), open.course(), open.student(), "new", open.item(), edited);
		List<String> answers = wholeAnswerRows();
		List<Row> rows = unfinished().all();
		TestClient anna = loggedInAs("anna@example.com");
		testClock().advance(Duration.ofMinutes(1));

		// when the student sends the homework and lists their homework
		Response send = sendHomework(anna, homework);
		Response list = listHomework(anna);

		// then it is 204, the first answer and both rows are unchanged, and answeredCount is 1
		assertNoContentBody(send);
		assertAll(
				() -> assertEquals(answers, wholeAnswerRows()),
				() -> assertEquals(rows, unfinished().all()),
				() -> assertEquals(1, okList(list, 1).get(0).get("answeredCount").asInt()),
				() -> assertEquals("on review", readHomework(homework).status()));
	}

	@Test
	@DisplayName("[homework/R10-S18] A corrupt stored item does not fail the send")
	void aCorruptStoredItemDoesNotFailTheSend() {
		// given a gap-fill item whose stored payload has no segments, with a row saved for that payload
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		editPayload(open.item(), "{\"zzpayload\": \"zqsecretpayload\"}");
		unfinished().insert(open.student(), open.item(), "[\"zqdraft\"]");
		// and an item whose stored type is not known, with a row
		UUID unknown = createGapFillItem(open.teacher(), open.part(), "Unknown", 2, 1, gap("cat"));
		unfinished().insert(open.student(), unknown, "[\"zqunknown\"]");
		jdbc.sql("update items set type = 'no-such-type' where id = :id").param("id", unknown).update();
		// and an item after them with a row
		UUID after = createGapFillItem(open.teacher(), open.part(), "After", 3, 1, gap("cat"));
		unfinished().insert(open.student(), after, "[\"cat\"]");
		UUID homework = homeworkOf(open.teacher(), open.course(), open.student(), "new", open.item(), unknown,
				after);
		Row damagedRow = unfinished().row(open.student(), open.item());
		Row unknownRow = unfinished().row(open.student(), unknown);
		TestClient anna = loggedInAs("anna@example.com");

		// when the student sends the homework with the log output being captured
		Response send;
		String log;
		try (LogCapture capture = new LogCapture()) {
			send = sendHomework(anna, homework);
			log = capture.text();
		}

		// then it is 204, the damaged item and the one of unknown type have no answer and keep their rows, the last item is checked
		assertNoContentBody(send);
		assertAll(
				() -> assertNull(readAnswer(open.student(), open.item())),
				rowUnchanged(open.student(), open.item(), damagedRow),
				() -> assertNull(readAnswer(open.student(), unknown)),
				rowUnchanged(open.student(), unknown, unknownRow),
				checked(open.student(), after, "[\"cat\"]", "correct", "{\"0\": {\"n\": 1, \"ok\": true}}", true, 1),
				noRow(open.student(), after),
				() -> assertLogged(log, open.student(), open.item()),
				() -> assertLogged(log, open.student(), unknown),
				// and no exception message, cause, answer or payload text
				() -> assertAbsent(log, "zqdraft", "zqunknown", "zqsecretpayload", "segments", "Cannot invoke",
						"Corrupt stored",
						"Caused by", "\tat "));
	}

	@Test
	@DisplayName("[homework/R10-S19] A value typed after a stored answer is submitted")
	void aValueTypedAfterAStoredAnswerIsSubmitted() {
		// given a new homework with a free-text item with a stored answer "old text" and a row "new text"
		Open open = openGapFill("Anna", "anna@example.com", gap("B"));
		setMaxAttempts(open.item(), 1);
		UUID text = createItem(open.teacher(), open.part(), "free-text", FREE_TEXT_PAYLOAD, 2);
		TestClient anna = loggedInAs("anna@example.com");
		submitRaw(anna, open.course(), open.lesson(), text, "{\"answer\": \"old text\"}").then().statusCode(200);
		unfinished().insert(open.student(), text, "\"new text\"");
		// and a one-gap item with maxAttempts 1 and a used-up wrong answer ["A"], corrected so that "A" is accepted, with a row saved after that
		submit(anna, open.course(), open.lesson(), open.item(), "A").then().statusCode(200);
		editPayload(open.item(), gapFill(gap("A")));
		unfinished().insert(open.student(), open.item(), "[\"A\"]");
		UUID homework = homeworkOf(open.teacher(), open.course(), open.student(), "new", text, open.item());
		testClock().advance(Duration.ofMinutes(1));

		// when the student sends the homework
		Response send = sendHomework(anna, homework);

		// then it is 204, the first answer is "new text" and unchecked, the second correct with one attempt of the present payload, and both rows are gone
		assertNoContentBody(send);
		assertAll(
				stored(open.student(), text, "unchecked", "\"new text\""),
				checked(open.student(), open.item(), "[\"A\"]", "correct", "{\"0\": {\"n\": 1, \"ok\": true}}", true,
						1),
				noRow(open.student(), text),
				noRow(open.student(), open.item()));
	}

	private UnfinishedAnswers unfinished() {
		return new UnfinishedAnswers(jdbc, clock);
	}

	private static String gapFill(String[]... gaps) {
		return GapFillPayloads.json(gapFillPayload(gaps));
	}

	private void editPayload(UUID item, String payloadJson) {
		jdbc.sql("update items set payload = cast(:payload as jsonb), version = version + 1 where id = :item")
				.param("payload", payloadJson)
				.param("item", item)
				.update();
	}

	private void editTitle(UUID item) {
		jdbc.sql("update items set title = 'Renamed', version = version + 1 where id = :item")
				.param("item", item)
				.update();
	}

	/** A verdict and a comment of the teacher on the stored answer. */
	private void review(UUID student, UUID item, String comment) {
		jdbc.sql("""
				update answers set checked_at = :at, comment_text = :comment, commented_at = :at
				where student_id = :student and item_id = :item
				""")
				.param("at", Timestamp.from(Instant.now(clock)))
				.param("comment", comment)
				.param("student", student)
				.param("item", item)
				.update();
	}

	/** previous_result, previous_comment, previous_submitted_at in millis, checked_at, comment_text. */
	private String reviewColumns(UUID student, UUID item) {
		return jdbc.sql("""
				select previous_result, previous_comment, previous_submitted_at, checked_at, comment_text
				from answers where student_id = :student and item_id = :item
				""")
				.param("student", student)
				.param("item", item)
				.query((rs, i) -> {
					Timestamp submitted = rs.getTimestamp("previous_submitted_at");
					return rs.getString("previous_result") + "|" + rs.getString("previous_comment") + "|"
							+ (submitted == null ? null : submitted.toInstant().toEpochMilli()) + "|"
							+ rs.getString("checked_at") + "|" + rs.getString("comment_text");
				})
				.single();
	}

	/** A unit state that cannot be read, so that the stored answer cannot either. */
	private void damageUnitState(UUID student, UUID item) {
		jdbc.sql("""
				update answers set unit_attempts = '{"0": "zqdamaged"}'
				where student_id = :student and item_id = :item
				""")
				.param("student", student)
				.param("item", item)
				.update();
	}

	/** Every column of the answer as the database gives it, or null. */
	private String wholeRow(UUID student, UUID item) {
		return jdbc.sql("select row_to_json(a)::text from answers a where student_id = :student and item_id = :item")
				.param("student", student)
				.param("item", item)
				.query(String.class)
				.optional()
				.orElse(null);
	}

	/** Makes the database fail every write of an answer to the item; dropped after the test. */
	private void refuseAnswersOf(UUID item) {
		jdbc.sql("""
				create function refuse_one_answer() returns trigger as $$
				begin
					if new.item_id = '%s'::uuid then
						raise exception 'this answer is refused';
					end if;
					return new;
				end $$ language plpgsql
				""".formatted(item)).update();
		jdbc.sql("""
				create trigger refuse_one_answer before insert or update on answers
				for each row execute function refuse_one_answer()
				""").update();
	}

	/** The stored result and value of the answer. */
	private Executable stored(UUID student, UUID item, String result, String answerJson) {
		return () -> {
			AnswerRow row = readAnswer(student, item);
			assertNotNull(row, "no answer of item " + item);
			assertEquals(result, row.result(), "result of item " + item);
			assertEquals(json(answerJson), answerOf(row), "answer of item " + item);
		};
	}

	/** The stored value, result, attempts per unit, completeness and counter of the answer. */
	private Executable checked(UUID student, UUID item, String answerJson, String result, String unitsJson,
			boolean complete, int attempts) {
		return () -> {
			stored(student, item, result, answerJson).execute();
			assertEquals(new UnitState(json(unitsJson), complete), readUnitState(student, item),
					"units of item " + item);
			assertEquals(attempts, storedAttempts(student, item), "attempts of item " + item);
		};
	}

	private Executable noRow(UUID student, UUID item) {
		return () -> assertNull(unfinished().row(student, item), "unfinished row of item " + item);
	}

	private Executable rowUnchanged(UUID student, UUID item, Row before) {
		return () -> {
			assertNotNull(before, "no unfinished row of item " + item + " before");
			assertEquals(before, unfinished().row(student, item), "unfinished row of item " + item);
		};
	}

	private static void assertUnfinished(JsonNode item, String answerJson, boolean itemChanged) {
		assertEquals(json(answerJson), item.path("unfinished").get("answer"), item.toString());
		assertEquals(itemChanged, item.path("unfinished").path("itemChanged").asBoolean(), item.toString());
	}

	/** One line of the log names both ids. */
	private static void assertLogged(String log, UUID student, UUID item) {
		assertTrue(log.lines().anyMatch(line -> line.contains(student.toString()) && line.contains(item.toString())),
				"no log line with the item and student ids: " + log);
	}

	private static void assertAbsent(String log, String... texts) {
		for (String text : texts) {
			assertFalse(log.contains(text), "The log holds " + text);
		}
	}

	/** The notifications as "recipient type". */
	private List<String> notifications() {
		return jdbc.sql("select recipient_id || ' ' || type from notifications order by created_at, id")
				.query(String.class)
				.list();
	}

	/** An active session of the lesson of the fixture with its student. */
	private UUID session(Open open) {
		UUID id = UUID.randomUUID();
		jdbc.sql("""
				insert into live_sessions (id, teacher_id, course_id, lesson_id, started_at)
				values (:id, :teacher, :course, :lesson, :started)
				""")
				.param("id", id)
				.param("teacher", open.teacher())
				.param("course", open.course())
				.param("lesson", open.lesson())
				.param("started", Timestamp.from(Instant.now(clock)))
				.update();
		jdbc.sql("""
				insert into live_session_participants (session_id, course_id, student_id, lesson_id)
				values (:session, :course, :student, :lesson)
				""")
				.param("session", id)
				.param("course", open.course())
				.param("student", open.student())
				.param("lesson", open.lesson())
				.update();
		return id;
	}

	private static String teacherEvents(UUID session) {
		return "/api/teacher/live-sessions/" + session + "/events";
	}

	/** Opens a stream with the login of the client and reads its first event, the state. */
	private SseStream stream(TestClient client, String path) {
		SseStream stream = SseStream.open(port, path, client.cookie("SESSION"), Map.of());
		streams.add(stream);
		stream.awaitEvent("state");
		return stream;
	}

	/** Every event that arrives in a window of a few heartbeats, at least a second. */
	private List<Event> events(SseStream stream) {
		return stream
				.readThroughComments(3, Duration.ofSeconds(1), heartbeat.multipliedBy(3).plus(SseStream.WAIT))
				.stream()
				.filter(Event.class::isInstance)
				.map(Event.class::cast)
				.toList();
	}

	/** Each event as its name, the student where it names one and the item, sorted. */
	private static List<String> described(List<Event> events) {
		return events.stream()
				.map(event -> event.name()
						+ (event.json().has("studentId") ? " " + event.json().get("studentId").asString() : "")
						+ (event.json().has("itemId") ? " " + event.json().get("itemId").asString() : ""))
				.sorted()
				.toList();
	}

	private static List<String> sorted(String... values) {
		return java.util.Arrays.stream(values).sorted().toList();
	}
}
