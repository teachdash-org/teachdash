package com.teachdash.answers.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import io.restassured.response.Response;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import com.teachdash.answers.support.AnswerUnitApiTest;
import com.teachdash.answers.support.UnfinishedAnswers;
import com.teachdash.answers.support.UnfinishedAnswers.Row;
import com.teachdash.items.support.ChoicePayloads;
import com.teachdash.items.support.SortPayloads;
import com.teachdash.items.support.UncheckedTestPayloads;
import com.teachdash.support.EchoCheck;
import com.teachdash.support.TestClient;

/** answers R25: the save and the delete of an unfinished answer. */
class UnfinishedAnswerSaveTest extends AnswerUnitApiTest {

	private static final String FREE_TEXT_PAYLOAD = "{\"prompt\":\"Write about your day\"}";

	private UnfinishedAnswers unfinished() {
		return new UnfinishedAnswers(jdbc, clock);
	}

	private static Response save(TestClient client, Open open, UUID item, String answerJson) {
		return saveRaw(client, open.course(), open.lesson(), item, body(answerJson));
	}

	private static Response saveRaw(TestClient client, Object course, Object lesson, Object item, String bodyText) {
		return client.put(UnfinishedAnswers.itemPath(course, lesson, item), bodyText);
	}

	private static Response deleteUnfinished(TestClient client, Object course, Object lesson, Object item) {
		return client.delete(UnfinishedAnswers.itemPath(course, lesson, item));
	}

	private static void assertSaved(Response response) {
		assertEquals(204, response.statusCode(), response.asString());
		assertEquals("", response.asString());
	}

	private static void assertRefused(Response response, String code) {
		assertEquals(409, response.statusCode(), response.asString());
		response.then().body("code", org.hamcrest.Matchers.equalTo(code))
				.body("$", org.hamcrest.Matchers.not(org.hamcrest.Matchers.hasKey("errors")));
	}

	private UUID gapItem(Open open, int position, String[]... gaps) {
		return createGapFillItem(open.teacher(), open.part(), "Item " + position, position, 1, gaps);
	}

	private UUID item(Open open, String type, String payloadJson, int position) {
		return createItem(open.teacher(), open.part(), type, "Item " + position, payloadJson, position, 1);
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

	private String gapFill(String[]... gaps) {
		return com.teachdash.items.support.GapFillPayloads.json(gapFillPayload(gaps));
	}

	/** The row holds exactly the value, with the version and the payload that the item has now. */
	private void assertRow(UUID student, UUID item, String answerJson) {
		Row row = unfinished().row(student, item);
		assertNotNull(row, "no unfinished row of item " + item);
		assertEquals(json(answerJson), json(row.answer()));
		assertEquals(readItem(item).version(), row.itemVersion());
		assertEquals(storedPayload(item), json(row.itemPayload()));
	}

	@Test
	@DisplayName("[answers/R25-S1] A save stores the value as sent and a second save replaces it")
	void aSaveStoresTheValueAsSentAndASecondSaveReplacesIt() {
		// given a logged-in student "Анна Иванова" with an open Russian lesson holding a gap-fill item with two gaps and no answer, and the injected clock fixed
		Open open = openRussian("gap-fill", "Кот", gapFill(gap("кот"), gap("дом")));
		editTitle(open.item());
		TestClient anna = loggedInAs("anna.i@example.com");

		// when she sends PUT of {"answer": ["ко", ""]}, and after the clock is moved on {"answer": ["кот 🙂", "до"]}
		Response first = save(anna, open, open.item(), "[\"ко\", \"\"]");
		testClock().advance(Duration.ofSeconds(5));
		Instant secondSave = Instant.now(clock);
		Response second = save(anna, open, open.item(), "[\"кот 🙂\", \"до\"]");

		// then both responses are 204 with no body
		assertSaved(first);
		assertSaved(second);
		// and one unfinished row holds ["кот 🙂", "до"] with the item's version, payload and the time of the second save
		List<Row> rows = unfinished().all();
		assertEquals(1, rows.size());
		assertEquals(open.student(), rows.get(0).studentId());
		assertEquals(open.course(), rows.get(0).courseId());
		assertRow(open.student(), open.item(), "[\"кот 🙂\", \"до\"]");
		assertEquals(secondSave, rows.get(0).savedAt());
		// and answers has no row, so the item's attempts are not counted
		assertEquals(0, countAnswers());
	}

	@Test
	@DisplayName("[answers/R25-S2] A value of any shape is stored without a check")
	void aValueOfAnyShapeIsStoredWithoutACheck() {
		// given a student with an open English lesson holding a gap-fill item with two gaps, a numeric item with two questions, a dropdown item and a free-text item with minLength 20
		Open open = openItem("gap-fill", "Fill", gapFill(gap("cat"), gap("dog")));
		UUID numeric = item(open, "numeric", "{\"questions\":[{\"text\":\"One?\",\"answer\":\"1\"},"
				+ "{\"text\":\"Two?\",\"answer\":\"2\"}]}", 2);
		UUID dropdown = item(open, "dropdown", allTypePayloads().get("dropdown"), 3);
		UUID freeText = item(open, "free-text", "{\"prompt\":\"Write\",\"minLength\":20,\"maxLength\":100}", 4);
		TestClient student = loggedInAs("anna@example.com");

		// when the student saves ["a"], ["5", "-"], {"x": 5} and "Hi" to the four items
		List<Response> responses = List.of(
				save(student, open, open.item(), "[\"a\"]"),
				save(student, open, numeric, "[\"5\", \"-\"]"),
				save(student, open, dropdown, "{\"x\": 5}"),
				save(student, open, freeText, "\"Hi\""));

		// then all are 204
		responses.forEach(UnfinishedAnswerSaveTest::assertSaved);
		// and each row holds exactly the sent value
		assertEquals(4, unfinished().all().size());
		assertRow(open.student(), open.item(), "[\"a\"]");
		assertRow(open.student(), numeric, "[\"5\", \"-\"]");
		assertRow(open.student(), dropdown, "{\"x\": 5}");
		assertRow(open.student(), freeText, "\"Hi\"");
	}

	@Test
	@DisplayName("[answers/R25-S3] A missing or null answer is a validation error and a broken body is malformed")
	void aMissingOrNullAnswerIsAValidationErrorAndABrokenBodyIsMalformed() {
		// given a student with an open lesson holding a gap-fill item with a stored unfinished answer
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		unfinished().insert(open.student(), open.item(), "[\"ca\"]");
		List<Row> before = unfinished().all();
		TestClient student = loggedInAs("anna@example.com");

		// when the student sends PUT with {}, {"answer": null}, an empty body, the JSON null, [], {"answer": and {"answer": ["a"]} xyz
		List<Response> invalid = new ArrayList<>();
		for (String sent : List.of("{}", "{\"answer\": null}", "", "null", "[]")) {
			invalid.add(saveRaw(student, open.course(), open.lesson(), open.item(), sent));
		}
		List<Response> malformed = new ArrayList<>();
		for (String sent : List.of("{\"answer\":", "{\"answer\": [\"a\"]} xyz")) {
			malformed.add(saveRaw(student, open.course(), open.lesson(), open.item(), sent));
		}

		// then the first five are 400 VALIDATION_FAILED with errors exactly answer REQUIRED
		for (Response response : invalid) {
			assertErrors(response, List.of(error("answer", "REQUIRED")));
		}
		// and the last two are 400 MALFORMED_REQUEST with no errors property
		for (Response response : malformed) {
			response.then().statusCode(400)
					.body("code", org.hamcrest.Matchers.equalTo("MALFORMED_REQUEST"))
					.body("$", org.hamcrest.Matchers.not(org.hamcrest.Matchers.hasKey("errors")));
		}
		// and the unfinished row is unchanged
		assertEquals(before, unfinished().all());
	}

	@Test
	@DisplayName("[answers/R25-S4] What cannot be stored is refused and never echoed")
	void whatCannotBeStoredIsRefusedAndNeverEchoed() {
		// given a student with an open lesson holding a gap-fill item, and the log output being captured
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		TestClient student = loggedInAs("anna@example.com");
		String[] sent = {
				"\"zqsecretnul\\u0000\"",
				"\"zqsecretsurrogate\\ud800\"",
				"{\"a\": [{\"b\": {\"zqnamenul\\u0000\": 1}}]}",
				"{\"zqnamesurrogate\\udc00\": 1}",
				"1e400",
				"[1e1000000]" };
		String[] absent = { "zqsecret", "zqname", "1e400", "1E400", "1E+400", "1e1000000", "1E+1000000", "Infinity" };

		try (LogCapture capture = new LogCapture()) {
			// when the student sends PUT with each in answer
			List<Response> responses = new ArrayList<>();
			for (String value : sent) {
				responses.add(save(student, open, open.item(), value));
			}

			// then every response is 400 VALIDATION_FAILED with errors exactly answer INVALID_FORMAT, with no echo
			for (Response response : responses) {
				assertErrors(response, List.of(error("answer", "INVALID_FORMAT")), absent);
			}
			// and no unfinished row exists
			assertEquals(List.of(), unfinished().all());
			// and the log holds none of the sent text and no database error
			String log = capture.text();
			for (String text : List.of("zqsecret", "zqname", "1e400", "1E+400", "1e1000000", "1E+1000000",
					"PSQLException", "SQLException", "DataIntegrityViolation", "BadSqlGrammar")) {
				assertEquals(false, log.contains(text), "the log holds " + text);
			}
		}
	}

	@Test
	@DisplayName("[answers/R25-S5] The lookup comes first and a miss is one 404")
	void theLookupComesFirstAndAMissIsOne404() {
		// given a student "Anna" with a lesson "Open" holding a gap-fill item and a theory item and a closed lesson "Shut" holding a gap-fill item
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID theory = item(open, "theory", "{\"text\":\"Rule\"}", 2);
		UUID shutLesson = createLesson(open.teacher(), open.course(), "Shut", 2);
		UUID shut = createGapFillItem(open.teacher(), createPart(open.teacher(), shutLesson, "Shut part", 1), "Shut",
				1, 1, gap("cat"));
		// and a teacher-only item and an item of a hidden part in "Open"
		UUID teacherOnly = gapItem(open, 3, gap("cat"));
		hideItem(teacherOnly);
		UUID hiddenPart = createPart(open.teacher(), open.lesson(), "Hidden", 2);
		UUID hidden = createGapFillItem(open.teacher(), hiddenPart, "Hidden", 1, 1, gap("cat"));
		hidePart(hiddenPart);
		Placed other = openLesson(open, "Other", 3);
		// and a student "Вера" assigned to no course
		teacherStudent(open.teacher(), "Вера", "vera@example.com");
		// and teacher B's student "Борис" with an item
		Open b = openGapFillFor(createTeacher("b@example.com", TEACHER_PASSWORD), "Грамматика", "ru", null, "Борис",
				"boris@example.com", "Глагол", gap("идти"));
		// and a student removed by their teacher
		UUID removed = anotherOpenStudent(open, "Gleb", "gleb@example.com");
		unfinished().insert(open.student(), theory, "[\"a\"]");
		unfinished().insert(open.student(), shut, "[\"b\"]");
		unfinished().insert(open.student(), teacherOnly, "[\"c\"]");
		unfinished().insert(open.student(), hidden, "[\"d\"]");
		unfinished().insert(open.student(), other.item(), "[\"e\"]");
		unfinished().insert(b.student(), b.item(), "[\"f\"]");
		TestClient anna = loggedInAs("anna@example.com");
		TestClient vera = loggedInAs("vera@example.com");
		TestClient boris = loggedInAs("boris@example.com");
		TestClient gleb = loggedInAs("gleb@example.com");
		loggedInAs("a@example.com").delete("/api/teacher/students/" + removed).then().statusCode(204);
		List<Row> before = unfinished().all();
		UUID unknown = UUID.randomUUID();
		record Target(
				TestClient client,
				Object course,
				Object lesson,
				Object item) {
		}
		List<Target> targets = new ArrayList<>(List.of(
				new Target(anna, open.course(), shutLesson, shut),
				new Target(anna, open.course(), open.lesson(), theory),
				new Target(anna, open.course(), open.lesson(), teacherOnly),
				new Target(anna, open.course(), open.lesson(), hidden),
				new Target(anna, open.course(), open.lesson(), other.item()),
				new Target(anna, open.course(), open.lesson(), b.item()),
				new Target(anna, b.course(), b.lesson(), b.item()),
				new Target(anna, open.course(), open.lesson(), unknown),
				new Target(anna, open.course(), unknown, open.item()),
				new Target(anna, unknown, open.lesson(), open.item()),
				new Target(anna, open.course(), open.lesson(), "abc"),
				new Target(anna, open.course(), "abc", open.item()),
				new Target(anna, "abc", open.lesson(), open.item()),
				new Target(vera, open.course(), open.lesson(), open.item()),
				new Target(gleb, open.course(), open.lesson(), open.item()),
				new Target(boris, open.course(), open.lesson(), open.item())));
		String valid = body("[\"cat\"]");
		String over = valid + " ".repeat(65537 - valid.length());

		// when each sends PUT with a valid body and with 65537 bytes, and DELETE
		List<Response> responses = new ArrayList<>();
		for (Target target : targets) {
			responses.add(saveRaw(target.client(), target.course(), target.lesson(), target.item(), valid));
			responses.add(saveRaw(target.client(), target.course(), target.lesson(), target.item(), over));
			responses.add(deleteUnfinished(target.client(), target.course(), target.lesson(), target.item()));
		}

		// then every response is 404 NOT_FOUND with no errors property and equal bodies
		for (Response response : responses) {
			assertNotFoundResponse(response);
		}
		JsonNode first = bodyOf(responses.get(0));
		for (Response response : responses) {
			assertEquals(first, bodyOf(response));
		}
		// and no unfinished row exists or has changed
		assertEquals(before, unfinished().all());
	}

	@Test
	@DisplayName("[answers/R25-S6] A teacher, an admin and a visitor are refused")
	void aTeacherAnAdminAndAVisitorAreRefused() {
		// given teacher A, an admin, a client with no session and a student's item with a stored unfinished answer
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		unfinished().insert(open.student(), open.item(), "[\"ca\"]");
		List<Row> before = unfinished().all();
		TestClient teacher = loggedInAs("a@example.com");
		TestClient admin = loggedInAdmin();
		TestClient visitor = newClient();
		List<Object> items = List.of(open.item(), UUID.randomUUID());

		// when each sends PUT and DELETE for the item and for an unknown item id
		List<Response> forbidden = new ArrayList<>();
		List<Response> unauthenticated = new ArrayList<>();
		for (Object item : items) {
			for (TestClient client : List.of(teacher, admin)) {
				forbidden.add(saveRaw(client, open.course(), open.lesson(), item, body("[\"x\"]")));
				forbidden.add(deleteUnfinished(client, open.course(), open.lesson(), item));
			}
			unauthenticated.add(saveRaw(visitor, open.course(), open.lesson(), item, body("[\"x\"]")));
			unauthenticated.add(deleteUnfinished(visitor, open.course(), open.lesson(), item));
		}

		// then teacher A and the admin get 403 FORBIDDEN, the client 401 UNAUTHENTICATED
		forbidden.forEach(UnfinishedAnswerSaveTest::assertForbidden);
		unauthenticated.forEach(UnfinishedAnswerSaveTest::assertUnauthenticated);
		// and the row is unchanged
		assertEquals(before, unfinished().all());
	}

	@Test
	@DisplayName("[answers/R25-S7] A voice or photo item has no unfinished answer")
	void aVoiceOrPhotoItemHasNoUnfinishedAnswer() {
		// given a student with an open lesson holding a voice-recording item and a photo-answer item
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID voice = voiceItem(open.teacher(), open.part(), 2);
		UUID photo = photoItem(open.teacher(), open.part(), 3, 2);
		TestClient student = loggedInAs("anna@example.com");

		// when the student sends PUT of {"answer": ["x"]} and DELETE to each
		List<Response> responses = new ArrayList<>();
		for (UUID item : List.of(voice, photo)) {
			responses.add(save(student, open, item, "[\"x\"]"));
			responses.add(deleteUnfinished(student, open.course(), open.lesson(), item));
		}

		// then all four are 404 NOT_FOUND with no errors property
		assertEquals(4, responses.size());
		responses.forEach(UnfinishedAnswerSaveTest::assertNotFoundResponse);
		// and no unfinished row exists
		assertEquals(List.of(), unfinished().all());
	}

	@Test
	@DisplayName("[answers/R25-S8] The refusals come in the order of 413, 400 and the homework lock")
	void theRefusalsComeInTheOrderOf413400AndTheHomeworkLock() {
		// given a gap-fill item in an "on review" homework of a student with a stored answer ["cat"] and an unfinished row ["do"] created directly
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		createAnswer(open.student(), open.item(), "correct", "[\"cat\"]");
		unfinished().insert(open.student(), open.item(), "[\"do\"]");
		createHomework(open.teacher(), open.course(), open.student(), null, null, null, "on review",
				Instant.now(clock), open.item());
		List<Row> rows = unfinished().all();
		List<String> answers = wholeAnswerRows();
		TestClient student = loggedInAs("anna@example.com");
		String opening = "{\"answer\": [";
		String broken = opening + " ".repeat(65537 - opening.length());

		// when the student sends 65537 bytes of broken JSON, a value with U+0000, the stored answer and DELETE
		Response tooLarge = saveRaw(student, open.course(), open.lesson(), open.item(), broken);
		Response unstorable = save(student, open, open.item(), "[\"a\\u0000\"]");
		Response same = save(student, open, open.item(), "[\"cat\"]");
		Response deleted = deleteUnfinished(student, open.course(), open.lesson(), open.item());

		// then the responses are 413 FILE_TOO_LARGE with limitBytes 65536, 400 INVALID_FORMAT, 409 and 409 HOMEWORK_LOCKED
		assertEquals(65537, broken.length());
		tooLarge.then().statusCode(413)
				.body("code", org.hamcrest.Matchers.equalTo("FILE_TOO_LARGE"))
				.body("limitBytes", org.hamcrest.Matchers.equalTo(65536));
		assertErrors(unstorable, List.of(error("answer", "INVALID_FORMAT")));
		assertLocked(same);
		assertLocked(deleted);
		// and the unfinished row and the answer are unchanged
		assertEquals(rows, unfinished().all());
		assertEquals(answers, wholeAnswerRows());
	}

	@Test
	@DisplayName("[answers/R25-S9] A value equal to the stored answer deletes the row")
	void aValueEqualToTheStoredAnswerDeletesTheRow() {
		// given a gap-fill item and a free-text item with a stored answer and an unfinished row each
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID freeText = item(open, "free-text", FREE_TEXT_PAYLOAD, 2);
		createAnswer(open.student(), open.item(), "wrong", "[\"dog\"]");
		createAnswer(open.student(), freeText, "unchecked", "\"A house\"");
		unfinished().insert(open.student(), open.item(), "[\"do\"]");
		unfinished().insert(open.student(), freeText, "\"A ho\"");
		// and the gap-fill item then edited in its title only and the free-text item in its payload
		editTitle(open.item());
		editPayload(freeText, "{\"prompt\":\"Write about your week\"}");
		List<String> answers = wholeAnswerRows();
		TestClient student = loggedInAs("anna@example.com");

		// when the student saves to each a value equal to its stored answer, and repeats it
		List<Response> responses = List.of(
				save(student, open, open.item(), "[\"dog\"]"),
				save(student, open, freeText, "\"A house\""),
				save(student, open, open.item(), "[\"dog\"]"),
				save(student, open, freeText, "\"A house\""));

		// then all are 204, no unfinished row remains and both answers are unchanged
		responses.forEach(UnfinishedAnswerSaveTest::assertSaved);
		assertEquals(List.of(), unfinished().all());
		assertEquals(answers, wholeAnswerRows());
	}

	@Test
	@DisplayName("[answers/R25-S10] A value with nothing filled deletes the row")
	void aValueWithNothingFilledDeletesTheRow() {
		// given stored unfinished rows of a student for a gap-fill, a dropdown, a reorder, a sort, a test and a free-text item, with no stored answer
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"), gap("dog"));
		UUID dropdown = item(open, "dropdown", allTypePayloads().get("dropdown"), 2);
		UUID reorder = item(open, "reorder", allTypePayloads().get("reorder"), 3);
		UUID sort = item(open, "sort", allTypePayloads().get("sort"), 4);
		UUID test = item(open, "test", allTypePayloads().get("test"), 5);
		UUID freeText = item(open, "free-text", FREE_TEXT_PAYLOAD, 6);
		UUID without = item(open, "free-text", FREE_TEXT_PAYLOAD, 7);
		unfinished().insert(open.student(), open.item(), "[\"ca\", \"\"]");
		unfinished().insert(open.student(), dropdown, "[1]");
		unfinished().insert(open.student(), reorder, "[[\"one\"]]");
		unfinished().insert(open.student(), sort, "[[\"apple\"], []]");
		unfinished().insert(open.student(), test, "[[0]]");
		unfinished().insert(open.student(), freeText, "\"A\"");
		TestClient student = loggedInAs("anna@example.com");

		// when the student saves ["", "  "], [null], [[], ["", ""]], [[], []], [null] and "" in that order, and one more "" to an item with no row
		List<Response> responses = List.of(
				save(student, open, open.item(), "[\"\", \"  \"]"),
				save(student, open, dropdown, "[null]"),
				save(student, open, reorder, "[[], [\"\", \"\"]]"),
				save(student, open, sort, "[[], []]"),
				save(student, open, test, "[null]"),
				save(student, open, freeText, "\"\""),
				save(student, open, without, "\"\""));

		// then all are 204 and no unfinished row remains
		responses.forEach(UnfinishedAnswerSaveTest::assertSaved);
		assertEquals(List.of(), unfinished().all());
	}

	@Test
	@DisplayName("[answers/R25-S11] A value whose filled units all equal the stored ones deletes the row")
	void aValueWhoseFilledUnitsAllEqualTheStoredOnesDeletesTheRow() {
		// given a three-gap gap-fill item with a stored answer ["кот", "дым", ""]
		Open open = openRussian("gap-fill", "Кот", gapFill(gap("кот"), gap("дом"), gap("лес")));
		createUnitAnswer(open.student(), open.item(), "wrong", "[\"кот\", \"дым\", \"\"]",
				"{\"0\": {\"n\": 1, \"ok\": true}, \"1\": {\"n\": 1, \"ok\": false}}", false, 1);
		// and a sort item with a stored answer that holds two of its three words
		UUID sort = item(open, "sort", "{\"columns\":[{\"title\":\"Фрукты\",\"words\":[\"груша\",\"слива\"]},"
				+ "{\"title\":\"Цвета\",\"words\":[\"синий\"]}]}", 2);
		createAnswer(open.student(), sort, "wrong", "[[\"груша\"], [\"слива\"]]");
		// each with an unfinished row
		unfinished().insert(open.student(), open.item(), "[\"\", \"до\", \"\"]");
		unfinished().insert(open.student(), sort, "[[], [\"синий\"]]");
		List<String> answers = wholeAnswerRows();
		TestClient student = loggedInAs("anna.i@example.com");

		// when the student saves ["кот", "", ""] to the gap-fill item and to the sort item one placed word in its stored column with the others left out
		Response gaps = save(student, open, open.item(), "[\"кот\", \"\", \"\"]");
		Response sorted = save(student, open, sort, "[[], [\"слива\"]]");

		// then both are 204, both rows are gone and the answers and their attempts are unchanged
		assertSaved(gaps);
		assertSaved(sorted);
		assertEquals(List.of(), unfinished().all());
		assertEquals(answers, wholeAnswerRows());
	}

	@Test
	@DisplayName("[answers/R25-S12] One filled unit that differs keeps the whole value")
	void oneFilledUnitThatDiffersKeepsTheWholeValue() {
		// given two two-gap items with stored answers, one with ["кот", "дым"] then edited in its payload and one with ["кот", ""] then edited in its title only
		Open open = openRussian("gap-fill", "Кот", gapFill(gap("кот"), gap("дом")));
		UUID titleEdited = gapItem(open, 2, gap("кот"), gap("дом"));
		createAnswer(open.student(), open.item(), "wrong", "[\"кот\", \"дым\"]");
		createAnswer(open.student(), titleEdited, "wrong", "[\"кот\", \"\"]");
		editPayload(open.item(), gapFill(gap("кот"), gap("лес")));
		editTitle(titleEdited);
		// and a free-text item with a stored answer "A house"
		UUID freeText = item(open, "free-text", FREE_TEXT_PAYLOAD, 3);
		createAnswer(open.student(), freeText, "unchecked", "\"A house\"");
		List<String> answers = wholeAnswerRows();
		TestClient student = loggedInAs("anna.i@example.com");

		// when the student saves ["кот", "дом"] to the title-edited item, ["кот", ""] to the payload-edited item and "A house." to the free-text item
		List<Response> responses = List.of(
				save(student, open, titleEdited, "[\"кот\", \"дом\"]"),
				save(student, open, open.item(), "[\"кот\", \"\"]"),
				save(student, open, freeText, "\"A house.\""));

		// then all are 204 and each unfinished row holds the sent value
		responses.forEach(UnfinishedAnswerSaveTest::assertSaved);
		assertEquals(3, unfinished().all().size());
		assertRow(open.student(), titleEdited, "[\"кот\", \"дом\"]");
		assertRow(open.student(), open.item(), "[\"кот\", \"\"]");
		assertRow(open.student(), freeText, "\"A house.\"");
		assertEquals(answers, wholeAnswerRows());
	}

	@Test
	@DisplayName("[answers/R25-S13] A save when every unit is finished is refused")
	void aSaveWhenEveryUnitIsFinishedIsRefused() {
		// given one-gap and two-gap gap-fill items: one with maxAttempts 1 and a wrong answer of 1 attempt
		Open open = openRussian("gap-fill", "Кот", gapFill(gap("кот")));
		setMaxAttempts(open.item(), 1);
		createUnitAnswer(open.student(), open.item(), "wrong", "[\"кит\"]", "{\"0\": {\"n\": 1, \"ok\": false}}",
				true, 1);
		// and one with no limit and both gaps right
		UUID right = gapItem(open, 2, gap("кот"), gap("пёс"));
		createUnitAnswer(open.student(), right, "correct", "[\"кот\", \"пёс\"]",
				"{\"0\": {\"n\": 1, \"ok\": true}, \"1\": {\"n\": 1, \"ok\": true}}", true, 1);
		// and one with maxAttempts 1 whose answer was stored before unit counts existed with attempts 1
		UUID old = gapItem(open, 3, gap("дом"));
		setMaxAttempts(old, 1);
		createOldAnswer(open.student(), old, "correct", "[\"дом\"]", 1);
		TestClient student = loggedInAs("anna.i@example.com");

		// when the student saves a different value to each
		List<Response> responses = List.of(
				save(student, open, open.item(), "[\"кот\"]"),
				save(student, open, right, "[\"кит\", \"пёс\"]"),
				save(student, open, old, "[\"дым\"]"));

		// then each response is 409 NO_ATTEMPTS_LEFT with no errors property and no unfinished row exists
		for (Response response : responses) {
			assertRefused(response, "NO_ATTEMPTS_LEFT");
		}
		assertEquals(List.of(), unfinished().all());
	}

	@Test
	@DisplayName("[answers/R25-S14] An open unit, a redo item, an edited item and no stored answer allow a save")
	void anOpenUnitARedoItemAnEditedItemAndNoStoredAnswerAllowASave() {
		// given a two-gap item with maxAttempts 1 with one gap used up and one not sent
		Open open = openRussian("gap-fill", "Кот", gapFill(gap("кот"), gap("пёс")));
		setMaxAttempts(open.item(), 1);
		createUnitAnswer(open.student(), open.item(), "wrong", "[\"кит\", \"\"]", "{\"0\": {\"n\": 1, \"ok\": false}}",
				false, 1);
		// and a used-up item with the state redo in a returned homework
		UUID redo = gapItem(open, 2, gap("дом"));
		setMaxAttempts(redo, 1);
		createUnitAnswer(open.student(), redo, "wrong", "[\"дым\"]", "{\"0\": {\"n\": 1, \"ok\": false}}", true, 1);
		UUID homework = createHomework(open.teacher(), open.course(), open.student(), null, null, null, "returned",
				Instant.now(clock), redo);
		setItemState(homework, redo, "redo");
		// and a used-up item then edited in its payload
		UUID edited = gapItem(open, 3, gap("лес"));
		setMaxAttempts(edited, 1);
		createUnitAnswer(open.student(), edited, "wrong", "[\"лис\"]", "{\"0\": {\"n\": 1, \"ok\": false}}", true, 1);
		editPayload(edited, gapFill(gap("луг")));
		// and a limited item with no stored answer
		UUID fresh = gapItem(open, 4, gap("сад"));
		setMaxAttempts(fresh, 1);
		// and an answered free-text item and unchecked test
		UUID freeText = item(open, "free-text", FREE_TEXT_PAYLOAD, 5);
		createAnswer(open.student(), freeText, "unchecked", "\"Дом\"");
		UUID unchecked = item(open, "test",
				ChoicePayloads.json(UncheckedTestPayloads.unchecked(UncheckedTestPayloads.freeDayRussian())), 6);
		createAnswer(open.student(), unchecked, "unchecked", "[[0]]");
		TestClient student = loggedInAs("anna.i@example.com");

		// when the student saves a different value to each
		List<Response> responses = List.of(
				save(student, open, open.item(), "[\"кит\", \"пёс\"]"),
				save(student, open, redo, "[\"дом\"]"),
				save(student, open, edited, "[\"луг\"]"),
				save(student, open, fresh, "[\"сад\"]"),
				save(student, open, freeText, "\"Сад\""),
				save(student, open, unchecked, "[[1]]"));

		// then all are 204 and each has an unfinished row
		responses.forEach(UnfinishedAnswerSaveTest::assertSaved);
		assertEquals(6, unfinished().all().size());
		assertRow(open.student(), open.item(), "[\"кит\", \"пёс\"]");
		assertRow(open.student(), redo, "[\"дом\"]");
		assertRow(open.student(), edited, "[\"луг\"]");
		assertRow(open.student(), fresh, "[\"сад\"]");
		assertRow(open.student(), freeText, "\"Сад\"");
		assertRow(open.student(), unchecked, "[[1]]");
	}

	@Test
	@DisplayName("[answers/R25-S15] A save of the stored value after the last attempt is not an error")
	void aSaveOfTheStoredValueAfterTheLastAttemptIsNotAnError() {
		// given a one-gap item with maxAttempts 1 with a wrong answer ["кит"] and its attempt used, and an unfinished row ["ки"] created directly
		Open open = openRussian("gap-fill", "Кот", gapFill(gap("кот")));
		setMaxAttempts(open.item(), 1);
		createUnitAnswer(open.student(), open.item(), "wrong", "[\"кит\"]", "{\"0\": {\"n\": 1, \"ok\": false}}",
				true, 1);
		unfinished().insert(open.student(), open.item(), "[\"ки\"]");
		List<String> answers = wholeAnswerRows();
		TestClient student = loggedInAs("anna.i@example.com");

		// when the student saves ["кит"]
		Response response = save(student, open, open.item(), "[\"кит\"]");

		// then the response is 204 and the unfinished row is gone
		assertSaved(response);
		assertNull(unfinished().row(open.student(), open.item()));
		assertEquals(answers, wholeAnswerRows());
	}

	@Test
	@DisplayName("[answers/R25-S16] A delete removes the row and a repeat is 204")
	void aDeleteRemovesTheRowAndARepeatIs204() {
		// given a student with an unfinished row and a stored answer for an item, and another student with a row for the same item
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		createAnswer(open.student(), open.item(), "wrong", "[\"dog\"]");
		unfinished().insert(open.student(), open.item(), "[\"ca\"]");
		UUID other = anotherOpenStudent(open, "Ivan", "ivan@example.com");
		unfinished().insert(other, open.item(), "[\"c\"]");
		Row othersRow = unfinished().row(other, open.item());
		List<String> answers = wholeAnswerRows();
		TestClient student = loggedInAs("anna@example.com");

		// when the first student sends DELETE twice
		Response first = deleteUnfinished(student, open.course(), open.lesson(), open.item());
		Response second = deleteUnfinished(student, open.course(), open.lesson(), open.item());

		// then both are 204 with no body, the first row is gone
		assertSaved(first);
		assertSaved(second);
		assertNull(unfinished().row(open.student(), open.item()));
		// and the stored answer and the other student's row are unchanged
		assertEquals(answers, wholeAnswerRows());
		assertEquals(List.of(othersRow), unfinished().all());
	}

	@Test
	@DisplayName("[answers/R25-S17] A save that arrives after a newer submit is kept")
	void aSaveThatArrivesAfterANewerSubmitIsKept() {
		// given a free-text item to which the student has submitted "new text"
		Open open = openItem("free-text", "Day", FREE_TEXT_PAYLOAD);
		TestClient student = loggedInAs("anna@example.com");
		submitRaw(student, open.course(), open.lesson(), open.item(), body("\"new text\"")).then().statusCode(200);
		List<String> answers = wholeAnswerRows();

		// when a save of "old text" then arrives
		Response response = save(student, open, open.item(), "\"old text\"");

		// then it is 204, the unfinished row holds "old text" and the stored answer stays "new text"
		assertSaved(response);
		assertRow(open.student(), open.item(), "\"old text\"");
		assertEquals(answers, wholeAnswerRows());
		assertEquals(json("\"new text\""), answerOf(readAnswer(open.student(), open.item())));
	}

	@Test
	@DisplayName("[answers/R25-S27] An empty test selection is a value to a save")
	void anEmptyTestSelectionIsAValueToASave() {
		// given a test item with two questions, the first with one right option and the second with none, and no answer
		String payload = ChoicePayloads.json(ChoicePayloads.payload(
				ChoicePayloads.question("First?", ChoicePayloads.option("A", true), ChoicePayloads.option("B", false)),
				ChoicePayloads.question("Second?", ChoicePayloads.option("C", false),
						ChoicePayloads.option("D", false))));
		Open open = openItem("test", "Quiz", payload);
		// and another such item with a stored answer [[1], [0]]
		UUID answered = item(open, "test", payload, 2);
		createAnswer(open.student(), answered, "wrong", "[[1], [0]]");
		List<String> answers = wholeAnswerRows();
		TestClient student = loggedInAs("anna@example.com");
		List<Executable> rows = new ArrayList<>();

		// when the student saves [[], null] to the first and [[1], []] to the second, and [null, []] to the first
		Response first = save(student, open, open.item(), "[[], null]");
		Row afterFirst = unfinished().row(open.student(), open.item());
		Response second = save(student, open, answered, "[[1], []]");
		Row afterSecond = unfinished().row(open.student(), answered);
		Response third = save(student, open, open.item(), "[null, []]");
		Row afterThird = unfinished().row(open.student(), open.item());

		// then all are 204
		assertSaved(first);
		assertSaved(second);
		assertSaved(third);
		// and each row holds the sent value after each save
		rows.add(() -> assertEquals(json("[[], null]"), json(afterFirst.answer())));
		rows.add(() -> assertEquals(json("[[1], []]"), json(afterSecond.answer())));
		rows.add(() -> assertEquals(json("[null, []]"), json(afterThird.answer())));
		assertAll(rows);
		assertEquals(answers, wholeAnswerRows());
	}

	@Test
	@DisplayName("[answers/R25-S28] A value retyped after the answer key was corrected is kept")
	void aValueRetypedAfterTheAnswerKeyWasCorrectedIsKept() {
		// given a one-gap item with no limit and a stored wrong answer ["A"], then corrected by the teacher so that "A" is accepted
		Open open = openGapFill("Anna", "anna@example.com", gap("B"));
		createUnitAnswer(open.student(), open.item(), "wrong", "[\"A\"]", "{\"0\": {\"n\": 1, \"ok\": false}}",
				true, 1);
		editPayload(open.item(), gapFill(gap("A")));
		List<String> answers = wholeAnswerRows();
		TestClient student = loggedInAs("anna@example.com");

		// when the student saves ["A"]
		Response response = save(student, open, open.item(), "[\"A\"]");

		// then it is 204, the unfinished row holds ["A"] with the corrected payload, and the stored answer is unchanged
		assertSaved(response);
		assertRow(open.student(), open.item(), "[\"A\"]");
		assertEquals(answers, wholeAnswerRows());
	}

	@Test
	@DisplayName("[answers/R25-S29] A number or a depth that could not be read back is refused, a long fraction is kept")
	void aNumberOrADepthThatCouldNotBeReadBackIsRefusedALongFractionIsKept() {
		// given a student with an open lesson holding a gap-fill item, and the log output being captured
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		TestClient anna = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");
		String studentRead = UnfinishedAnswers.studentReadPath(open.course(), open.lesson());
		String teacherRead = UnfinishedAnswers.teacherReadPath(open.course(), open.student(), open.lesson());
		String digits = "1234567890".repeat(50);
		String fraction = "0." + digits;
		String deepest = "[".repeat(32) + "\"a\"" + "]".repeat(32);
		String tooDeep = "[" + deepest + "]";

		try (LogCapture capture = new LogCapture()) {
			// when the student saves [1e-1000000], [1e-99999999999] and a text nested in 33 lists, then a text nested in 32 lists, and then the long fraction, the unfinished answers being read after each of the last two
			List<Response> refused = new ArrayList<>();
			for (String value : List.of("[1e-1000000]", "[1e-99999999999]", tooDeep)) {
				refused.add(save(anna, open, open.item(), value));
			}
			List<Row> rowsAfterRefused = unfinished().all();
			Response deep = save(anna, open, open.item(), deepest);
			Response deepOfStudent = anna.get(studentRead);
			Response deepOfTeacher = teacher.get(teacherRead);
			Response longFraction = save(anna, open, open.item(), "[" + fraction + "]");
			Response fractionOfStudent = anna.get(studentRead);
			Response fractionOfTeacher = teacher.get(teacherRead);

			// then the first three are 400 INVALID_FORMAT and leave no row, the last two are 204 and both reads give the equal value
			String log = capture.text();
			List<Executable> checks = new ArrayList<>();
			for (Response response : refused) {
				checks.add(() -> assertErrors(response, List.of(error("answer", "INVALID_FORMAT"))));
			}
			checks.add(() -> assertEquals(List.of(), rowsAfterRefused, "rows after the refused saves"));
			checks.add(() -> assertSaved(deep));
			checks.add(() -> assertSaved(longFraction));
			for (Response read : List.of(deepOfStudent, deepOfTeacher)) {
				checks.add(() -> {
					assertEquals(200, read.statusCode(), read.asString());
					assertEquals(json(deepest), tree(read).get(0).get("answer"));
				});
			}
			for (Response read : List.of(fractionOfStudent, fractionOfTeacher)) {
				checks.add(() -> {
					assertEquals(200, read.statusCode(), read.asString());
					JsonNode answer = exact(read.asString()).get(0).get("answer");
					assertEquals(1, answer.size(), read.asString());
					assertEquals(0, new BigDecimal(fraction).compareTo(answer.get(0).decimalValue()), read.asString());
				});
			}
			// and the log holds none of the numbers and no database error
			for (String text : List.of("1e-1000000", "1E-1000000", "1e-99999999999", "1E-99999999999", "-99999999999",
					digits.substring(0, 40), "PSQLException", "SQLException", "DataIntegrityViolation",
					"BadSqlGrammar")) {
				checks.add(() -> assertEquals(false, log.contains(text), "the log holds " + text));
			}
			assertAll(checks);
		}
	}

	/** The body read with its fractions as exact decimals, not as doubles. */
	private static JsonNode exact(String body) {
		return JsonMapper.builder()
				.enable(DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS)
				.build()
				.readTree(body);
	}

	@Test
	@DisplayName("[answers/R25-S30] A value that only in part equals the stored answer is kept")
	void aValueThatOnlyInPartEqualsTheStoredAnswerIsKept() {
		// given an unchecked test with a stored answer [[0], [1]], a two-gap item with a stored answer ["кот", ""] and a sort item with "apple" in its first column, each with an unfinished row
		Open open = openGapFill("Anna", "anna@example.com", gap("кот"), gap("дом"));
		UUID test = item(open, "test", ChoicePayloads.json(UncheckedTestPayloads.unchecked(ChoicePayloads.payload(
				ChoicePayloads.question("One?", ChoicePayloads.optionsOf("a", "b")),
				ChoicePayloads.question("Two?", ChoicePayloads.optionsOf("c", "d"))))), 2);
		UUID sort = item(open, "sort", SortPayloads.json(SortPayloads.payload(
				SortPayloads.column("Fruit", "apple", "pear"), SortPayloads.column("Colour", "red", "blue"))), 3);
		TestClient anna = loggedInAs("anna@example.com");
		put(anna, open, open.item(), "[\"кот\", \"\"]").then().statusCode(200);
		put(anna, open, test, "[[0], [1]]").then().statusCode(200);
		put(anna, open, sort, "[[\"apple\"], []]").then().statusCode(200);
		unfinished().insert(open.student(), open.item(), "[\"ко\", \"\"]");
		unfinished().insert(open.student(), test, "[[1], null]");
		unfinished().insert(open.student(), sort, "[[\"pear\"], []]");
		List<String> answers = wholeAnswerRows();

		// when the student saves [[0], null] to the test, ["кот"] to the gap-fill item and [["apple"], "pear"] to the sort item
		Response toTest = save(anna, open, test, "[[0], null]");
		Response toGaps = save(anna, open, open.item(), "[\"кот\"]");
		Response toSort = save(anna, open, sort, "[[\"apple\"], \"pear\"]");

		// then all are 204, each row holds the sent value and the stored answers are unchanged
		assertAll(
				() -> assertSaved(toTest),
				() -> assertSaved(toGaps),
				() -> assertSaved(toSort),
				() -> assertRow(open.student(), test, "[[0], null]"),
				() -> assertRow(open.student(), open.item(), "[\"кот\"]"),
				() -> assertRow(open.student(), sort, "[[\"apple\"], \"pear\"]"),
				() -> assertEquals(3, answers.size()),
				() -> assertEquals(answers, wholeAnswerRows()));
	}

	@Test
	@DisplayName("[answers/R25-S31] Many small numbers that are long when written out are refused together")
	void manySmallNumbersThatAreLongWhenWrittenOutAreRefusedTogether() {
		// given a student with an open lesson holding a gap-fill item
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		TestClient anna = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");

		// when the student saves a list of 67 times 1e-980, and then a list of 66 times 1e-980
		Response tooMany = save(anna, open, open.item(),
				"[" + String.join(",", Collections.nCopies(67, "1e-980")) + "]");
		List<Row> rowsAfterRefused = unfinished().all();
		Response most = save(anna, open, open.item(), "[" + String.join(",", Collections.nCopies(66, "1e-980")) + "]");
		Response ofStudent = anna.get(UnfinishedAnswers.studentReadPath(open.course(), open.lesson()));
		Response ofTeacher = teacher
				.get(UnfinishedAnswers.teacherReadPath(open.course(), open.student(), open.lesson()));

		// then the first is 400 INVALID_FORMAT and leaves no row, the second is 204 and both read the equal value
		List<Executable> checks = new ArrayList<>();
		checks.add(() -> assertErrors(tooMany, List.of(error("answer", "INVALID_FORMAT"))));
		checks.add(() -> assertEquals(List.of(), rowsAfterRefused, "rows after the refused save"));
		checks.add(() -> assertSaved(most));
		for (Response read : List.of(ofStudent, ofTeacher)) {
			checks.add(() -> {
				assertEquals(200, read.statusCode(), read.asString());
				JsonNode answer = exact(read.asString()).get(0).get("answer");
				assertEquals(66, answer.size(), read.asString());
				for (JsonNode number : answer.values()) {
					assertEquals(0, new BigDecimal("1e-980").compareTo(number.decimalValue()), read.asString());
				}
			});
		}
		assertAll(checks);
	}
}
