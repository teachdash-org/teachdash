package com.teachdash.answers.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

import com.teachdash.homework.support.HomeworkReviewApiTest;
import com.teachdash.items.support.ChoicePayloads;
import com.teachdash.items.support.FreeTextPayloads;
import com.teachdash.items.support.UncheckedTestPayloads;
import com.teachdash.support.TestClient;

/** answers R24: a repeat of the same answer is not counted and writes nothing. */
class AnswerRepeatTest extends HomeworkReviewApiTest {

	private static final Duration LATER = Duration.ofMinutes(1);

	private static final Set<String> SUBMIT_PROPERTIES = Set.of("itemId", "result", "submittedAt", "complete",
			"units");

	/** A stored answer to repeat: where it is and what is stored. */
	private record Stored(
			UUID course,
			UUID lesson,
			UUID item,
			String answer,
			String result) {
	}

	private static Executable status(Response response, int status) {
		return () -> assertEquals(status, response.statusCode(), response.asString());
	}

	private static Executable refused(Response response, int status, String code) {
		return () -> {
			assertEquals(status, response.statusCode(), response.asString());
			assertEquals(code, tree(response).get("code").asString(), response.asString());
		};
	}

	/** A 200 submit response of exactly the five properties, complete, with the given result and time. */
	private static Executable stored(Response response, UUID item, String result, Instant submittedAt) {
		return () -> {
			assertEquals(200, response.statusCode(), response.asString());
			assertEquals(SUBMIT_PROPERTIES, names(tree(response)), response.asString());
			assertEquals(item.toString(), response.jsonPath().getString("itemId"));
			assertEquals(result, response.jsonPath().getString("result"), response.asString());
			assertEquals(submittedAt, timeOf(response), response.asString());
			assertEquals(json("true"), tree(response).get("complete"), response.asString());
		};
	}

	private String previousComment(UUID student, UUID item) {
		return jdbc.sql("select previous_comment from answers where student_id = :student and item_id = :item")
				.param("student", student)
				.param("item", item)
				.query((rs, i) -> String.valueOf(rs.getString("previous_comment")))
				.single();
	}

	private String currentComment(UUID student, UUID item) {
		return jdbc.sql("select comment_text from answers where student_id = :student and item_id = :item")
				.param("student", student)
				.param("item", item)
				.query((rs, i) -> String.valueOf(rs.getString("comment_text")))
				.single();
	}

	@Test
	@DisplayName("[answers/R24-S1] A repeat of a wrong and of a correct answer writes nothing")
	void aRepeatOfAWrongAndOfACorrectAnswerWritesNothing() {
		// given English and Russian items, limited and unlimited, answered wrong and correct, one reviewed twice
		Open english = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID russian = createCourse(english.teacher(), "Русский язык", "ru", null);
		assignCourse(russian, english.student());
		UUID lesson = createLesson(english.teacher(), russian, "Падежи", 1);
		createAccess(russian, english.student(), lesson);
		UUID part = createPart(english.teacher(), lesson, "Лес", 1);
		List<Stored> answers = new ArrayList<>();
		int position = 1;
		for (boolean limited : List.of(true, false)) {
			for (String result : List.of("wrong", "correct")) {
				position++;
				boolean correct = result.equals("correct");
				UUID en = createGapFillItem(english.teacher(), english.part(), "Cat " + position, position, 1,
						gap("cat"));
				UUID ru = createGapFillItem(english.teacher(), part, "Кот " + position, position, 1, gap("кот"));
				if (limited) {
					setMaxAttempts(en, 3);
					setMaxAttempts(ru, 3);
				}
				answers.add(new Stored(english.course(), english.lesson(), en, correct ? "cat" : "dog", result));
				answers.add(new Stored(russian, lesson, ru, correct ? "кот" : "пёс", result));
			}
		}
		answers.forEach(answer -> createAnswer(english.student(), answer.item(), answer.result(),
				"[\"" + answer.answer() + "\"]"));
		UUID reviewed = answers.get(0).item();
		setComment(english.student(), reviewed, "Ещё раз", Instant.now(clock));
		storePrevious(english.student(), reviewed, "wrong", Instant.now(clock), "Подумай", Instant.now(clock),
				Instant.now(clock));
		Instant submittedAt = readAnswer(english.student(), reviewed).submittedAt();
		testClock().advance(LATER);
		TestClient student = loggedInAs("anna@example.com");
		List<String> rows = wholeAnswerRows();

		// when the student submits the stored answer to each again
		List<Response> responses = answers.stream()
				.map(answer -> submit(student, answer.course(), answer.lesson(), answer.item(), answer.answer()))
				.toList();

		// then each response is the stored result and time, and every row is unchanged
		List<Executable> checks = new ArrayList<>();
		for (int i = 0; i < answers.size(); i++) {
			checks.add(stored(responses.get(i), answers.get(i).item(), answers.get(i).result(), submittedAt));
		}
		checks.add(() -> assertEquals(rows, wholeAnswerRows()));
		assertAll(checks);
	}

	@Test
	@DisplayName("[answers/R24-S2] A repeat on the last attempt is not refused")
	void aRepeatOnTheLastAttemptIsNotRefused() {
		// given a wrong answer with 3 attempts to an item with a limit of 3
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		setMaxAttempts(open.item(), 3);
		usedUnit(open.student(), open.item(), 3);
		Instant submittedAt = readAnswer(open.student(), open.item()).submittedAt();
		testClock().advance(LATER);
		TestClient student = loggedInAs("anna@example.com");
		List<String> rows = wholeAnswerRows();

		// when the student submits the stored answer, then another one
		Response repeat = submit(student, open.course(), open.lesson(), open.item(), "dog");
		Response other = submit(student, open.course(), open.lesson(), open.item(), "cow");

		// then both are 200 wrong and the row is unchanged
		assertAll(
				stored(repeat, open.item(), "wrong", submittedAt),
				stored(other, open.item(), "wrong", submittedAt),
				() -> assertEquals(rows, wholeAnswerRows()));
	}

	@Test
	@DisplayName("[answers/R24-S3] A new item version makes the same answer a new submit")
	void aNewItemVersionMakesTheSameAnswerANewSubmit() {
		// given a wrong answer with 2 attempts and a correct answer to items with a limit of 3
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID second = createGapFillItem(open.teacher(), open.part(), "Dogs", 2, 1, gap("dog"));
		setMaxAttempts(open.item(), 3);
		setMaxAttempts(second, 3);
		usedUnit(open.student(), open.item(), 2);
		createUnitAnswer(open.student(), second, "correct", "[\"dog\"]", "{\"0\": {\"n\": 1, \"ok\": true}}", true, 1);
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");
		JsonNode firstPayload = storedPayload(open.item());
		JsonNode secondPayload = storedPayload(second);
		teacher.patch(itemUrl(open.course(), open.lesson(), open.part(), open.item()),
				Map.of("version", 1, "title", "New cats", "payload", gapFillPayload(gap("cat"))))
				.then().statusCode(200);
		teacher.patch(itemUrl(open.course(), open.lesson(), open.part(), second),
				Map.of("version", 1, "title", "New dogs", "payload", gapFillPayload(gap("dog"))))
				.then().statusCode(200);
		assertEquals(firstPayload, storedPayload(open.item()));
		assertEquals(secondPayload, storedPayload(second));
		testClock().advance(LATER);
		List<String> rows = wholeAnswerRows();

		// when the student submits the stored answers, then teacher A changes both payloads and they submit again
		Response titleFirst = submit(student, open.course(), open.lesson(), open.item(), "dog");
		Response titleSecond = submit(student, open.course(), open.lesson(), second, "dog");
		List<String> afterTitle = wholeAnswerRows();
		editGapFill(teacher, open, 2, gap("cat", "kitten")).then().statusCode(200);
		teacher.patch(itemUrl(open.course(), open.lesson(), open.part(), second),
				Map.of("version", 2, "payload", gapFillPayload(gap("dog", "hound")))).then().statusCode(200);
		testClock().advance(LATER);
		Instant later = Instant.now(clock).truncatedTo(ChronoUnit.MILLIS);
		Response payloadFirst = submit(student, open.course(), open.lesson(), open.item(), "dog");
		Response payloadSecond = submit(student, open.course(), open.lesson(), second, "dog");

		// then after the title the rows are unchanged, after the payload each is written anew with one attempt
		assertAll(
				status(titleFirst, 200),
				status(titleSecond, 200),
				() -> assertEquals(rows, afterTitle),
				stored(payloadFirst, open.item(), "wrong", later),
				stored(payloadSecond, second, "correct", later),
				() -> assertEquals(1, storedAttempts(open.student(), open.item())),
				() -> assertEquals(1, storedAttempts(open.student(), second)),
				() -> assertEquals(3, readAnswer(open.student(), open.item()).itemVersion()),
				() -> assertEquals(3, readAnswer(open.student(), second).itemVersion()),
				() -> assertEquals(later,
						readAnswer(open.student(), open.item()).submittedAt().truncatedTo(ChronoUnit.MILLIS)),
				() -> assertEquals(later,
						readAnswer(open.student(), second).submittedAt().truncatedTo(ChronoUnit.MILLIS)));
	}

	@Test
	@DisplayName("[answers/R24-S4] On a redo item the same answer is counted")
	void onARedoItemTheSameAnswerIsCounted() {
		// given a returned homework with redo items, one with a limit of 3 and one with none, answered and commented
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID unlimited = createGapFillItem(open.teacher(), open.part(), "Dogs", 2, 1, gap("cat"));
		setMaxAttempts(open.item(), 3);
		List<UUID> items = List.of(open.item(), unlimited);
		items.forEach(item -> {
			used(open.student(), item, 1);
			setComment(open.student(), item, "Ещё раз", Instant.now(clock));
		});
		UUID homework = homeworkOf(open.teacher(), open.course(), open.student(), "returned", open.item(), unlimited);
		items.forEach(item -> setItemState(homework, item, "redo"));
		Instant before = readAnswer(open.student(), open.item()).submittedAt();
		testClock().advance(LATER);
		TestClient student = loggedInAs("anna@example.com");

		// when the student submits the stored answers
		List<Response> responses = items.stream()
				.map(item -> submit(student, open.course(), open.lesson(), item, "dog"))
				.toList();

		// then both are 200, not counted, with a new time and the comment moved to previous
		List<Executable> checks = new ArrayList<>();
		for (int i = 0; i < items.size(); i++) {
			UUID item = items.get(i);
			checks.add(stored(responses.get(i), item, "wrong", before.plus(LATER)));
			checks.add(() -> assertEquals(1, storedAttempts(open.student(), item)));
			checks.add(() -> assertEquals(before.plus(LATER), readAnswer(open.student(), item).submittedAt()));
			checks.add(() -> assertEquals("Ещё раз", previousComment(open.student(), item)));
			checks.add(() -> assertEquals("null", currentComment(open.student(), item)));
		}
		assertAll(checks);
	}

	@Test
	@DisplayName("[answers/R24-S5] A stored result that the check no longer gives is stored again, and correct stays correct")
	void anOutdatedResultIsStoredAgainAndCorrectStaysCorrect() {
		// given stored wrong and unchecked results for right answers, and a correct result for a wrong one
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID unchecked = createGapFillItem(open.teacher(), open.part(), "Unchecked", 2, 1, gap("cat"));
		UUID correct = createGapFillItem(open.teacher(), open.part(), "Correct", 3, 1, gap("cat"));
		List.of(open.item(), unchecked, correct).forEach(item -> setMaxAttempts(item, 3));
		createAnswer(open.student(), open.item(), "wrong", "[\"cat\"]");
		createAnswer(open.student(), unchecked, "unchecked", "[\"cat\"]");
		createAnswer(open.student(), correct, "correct", "[\"dog\"]");
		Instant before = readAnswer(open.student(), correct).submittedAt();
		List<String> correctRow = answerRowOf(open.student(), correct);
		testClock().advance(LATER);
		TestClient student = loggedInAs("anna@example.com");

		// when the student submits each stored answer again
		Response first = submit(student, open.course(), open.lesson(), open.item(), "cat");
		Response second = submit(student, open.course(), open.lesson(), unchecked, "cat");
		Response third = submit(student, open.course(), open.lesson(), correct, "dog");

		// then the first two are stored as correct with 1 attempt, the third is correct and unchanged
		assertAll(
				stored(first, open.item(), "correct", before.plus(LATER)),
				stored(second, unchecked, "correct", before.plus(LATER)),
				() -> assertEquals("correct", readAnswer(open.student(), open.item()).result()),
				() -> assertEquals("correct", readAnswer(open.student(), unchecked).result()),
				() -> assertEquals(1, storedAttempts(open.student(), open.item())),
				() -> assertEquals(1, storedAttempts(open.student(), unchecked)),
				stored(third, correct, "correct", before),
				() -> assertEquals(correctRow, answerRowOf(open.student(), correct)));
	}

	@Test
	@DisplayName("[answers/R24-S6] An item that is not checked automatically counts every submit")
	void anItemNotCheckedAutomaticallyCountsEverySubmit() {
		// given a free-text item and an unchecked test item, each answered once
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID text = createItem(open.teacher(), open.part(), "free-text",
				FreeTextPayloads.json(FreeTextPayloads.payload("Опиши лес.")), 2);
		UUID test = createItem(open.teacher(), open.part(), "test", "Quiz",
				ChoicePayloads.json(UncheckedTestPayloads.unchecked(UncheckedTestPayloads.freeDayEnglish())), 3, 1);
		createAnswer(open.student(), text, "unchecked", "\"Тёмный лес\"");
		createAnswer(open.student(), test, "unchecked", "[[0, 2]]");
		Instant before = readAnswer(open.student(), text).submittedAt();
		testClock().advance(LATER);
		TestClient student = loggedInAs("anna@example.com");

		// when the student submits the same answers
		Response textAgain = submitRaw(student, open.course(), open.lesson(), text, "{\"answer\": \"Тёмный лес\"}");
		Response testAgain = submitRaw(student, open.course(), open.lesson(), test, "{\"answer\": [[0, 2]]}");

		// then both are 200, counted again, with a new time
		assertAll(
				stored(textAgain, text, "unchecked", before.plus(LATER)),
				stored(testAgain, test, "unchecked", before.plus(LATER)),
				() -> assertEquals(json("null"), tree(textAgain).get("units"), textAgain.asString()),
				() -> assertEquals(json("null"), tree(testAgain).get("units"), testAgain.asString()),
				() -> assertEquals(2, storedAttempts(open.student(), text)),
				() -> assertEquals(2, storedAttempts(open.student(), test)),
				() -> assertEquals(before.plus(LATER), readAnswer(open.student(), text).submittedAt()),
				() -> assertEquals(before.plus(LATER), readAnswer(open.student(), test).submittedAt()));
	}

	@Test
	@DisplayName("[answers/R24-S7] The earlier refusals come before the repeat")
	void theEarlierRefusalsComeBeforeTheRepeat() {
		// given stored answers to an item in an on review homework, a teacher-only one and one in a closed lesson
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		Placed closed = openLesson(open, "Shut", 2);
		UUID hidden = createGapFillItem(open.teacher(), open.part(), "Hidden", 2, 1, gap("cat"));
		List.of(open.item(), hidden, closed.item()).forEach(item -> used(open.student(), item, 1));
		homeworkOf(open.teacher(), open.course(), open.student(), "on review", open.item());
		hideItem(hidden);
		closeLesson(open.course(), open.student(), closed.lesson());
		testClock().advance(LATER);
		TestClient student = loggedInAs("anna@example.com");
		List<String> rows = wholeAnswerRows();

		// when the student submits the stored answer to each
		Response locked = submit(student, open.course(), open.lesson(), open.item(), "dog");
		Response teacherOnly = submit(student, open.course(), open.lesson(), hidden, "dog");
		Response shut = submit(student, open.course(), closed.lesson(), closed.item(), "dog");

		// then each is refused as before and every row is unchanged
		assertAll(
				refused(locked, 409, "HOMEWORK_LOCKED"),
				refused(teacherOnly, 404, "NOT_FOUND"),
				refused(shut, 404, "NOT_FOUND"),
				() -> assertEquals(rows, wholeAnswerRows()));
	}

	@Test
	@DisplayName("[answers/R24-S8] A repeat does not show the accepted answers while attempts are left")
	void aRepeatDoesNotShowTheAcceptedAnswersWhileAttemptsAreLeft() {
		// given a Russian item with a limit of 3 and a wrong answer, in a new homework
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		Open open = openGapFillFor(teacher, "Русский язык", "ru", null, "Анна", "anna@example.com", "Ёлка",
				gap("ёлка"));
		setMaxAttempts(open.item(), 3);
		createUnitAnswer(open.student(), open.item(), "wrong", "[\"пень\"]", "{\"0\": {\"n\": 1, \"ok\": false}}", true,
				1);
		UUID homework = homeworkOf(teacher, open.course(), open.student(), "new", open.item());
		testClock().advance(LATER);
		TestClient student = loggedInAs("anna@example.com");

		// when the student submits the stored answer and reads the answers and the homework
		Response repeat = submit(student, open.course(), open.lesson(), open.item(), "пень");
		Response answers = studentReads(student, open.course(), open.lesson());
		Response read = readHomework(student, homework);

		// then nothing shows the accepted answers and the attempt is not counted
		JsonNode entry = okEntries(answers, 1).get(0);
		JsonNode homeworkAnswer = okHomework(read).get("items").get(0).get("answer");
		List<Executable> checks = new ArrayList<>();
		checks.add(status(repeat, 200));
		checks.add(() -> assertEquals(SUBMIT_PROPERTIES, names(tree(repeat))));
		checks.add(() -> assertUnit(tree(repeat), "0", "wrong", 1, 3, false, null));
		for (JsonNode seen : List.of(entry, homeworkAnswer)) {
			checks.add(() -> assertEquals(json("null"), seen.get("acceptedAnswers")));
			checks.add(() -> assertEquals(json("null"), seen.get("marks")));
			checks.add(() -> assertEquals(json("1"), seen.get("attempts")));
		}
		for (Response response : List.of(repeat, answers, read)) {
			checks.add(() -> {
				String body = new String(response.asByteArray(), StandardCharsets.UTF_8);
				assertFalse(body.contains("ёлка"), body);
			});
		}
		assertAll(checks);
	}

	private List<String> answerRowOf(UUID student, UUID item) {
		return jdbc.sql(
				"select row_to_json(a)::text from answers a where student_id = :student and item_id = :item")
				.param("student", student)
				.param("item", item)
				.query(String.class)
				.list();
	}
}
