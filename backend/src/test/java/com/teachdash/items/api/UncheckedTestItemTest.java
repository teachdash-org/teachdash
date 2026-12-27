package com.teachdash.items.api;

import static com.teachdash.items.support.ChoicePayloads.option;
import static com.teachdash.items.support.ChoicePayloads.payload;
import static com.teachdash.items.support.ChoicePayloads.question;
import static com.teachdash.items.support.ChoicePayloads.questionWith;
import static com.teachdash.items.support.ChoicePayloads.rawQuestion;
import static com.teachdash.items.support.ChoicePayloads.rawQuestions;
import static com.teachdash.items.support.UncheckedTestPayloads.freeDayEnglish;
import static com.teachdash.items.support.UncheckedTestPayloads.freeDayRussian;
import static com.teachdash.items.support.UncheckedTestPayloads.unchecked;
import static com.teachdash.items.support.UncheckedTestPayloads.withUnchecked;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasKey;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.items.support.ChoicePayloads;
import com.teachdash.answers.support.ChoiceAnswersApiTest;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** item-test R5: adding, editing and refusing an unchecked test item, and the limits of its answer. */
class UncheckedTestItemTest extends ChoiceAnswersApiTest {

	/** A valid question with no correct option, as raw JSON. */
	private static final String UNMARKED = rawQuestion("\"Q\"",
			"[{\"text\": \"A\", \"correct\": false}, {\"text\": \"B\", \"correct\": false}]");

	/** Teacher A, logged in, with a part of an English course. */
	private record Part(
			UUID teacher,
			UUID course,
			UUID lesson,
			UUID part,
			TestClient client) {

		String items() {
			return ItemApiTest.items(course, lesson, part);
		}

		String item(UUID itemId) {
			return ItemApiTest.item(course, lesson, part, itemId);
		}
	}

	private Part teacherWithPart() {
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		return partOf(teacher, loggedInAs("a@example.com"), "English B1", "en", "en");
	}

	private Part partOf(UUID teacher, TestClient client, String title, String instruction, String target) {
		UUID course = createCourse(teacher, title, instruction, target);
		UUID lesson = createLesson(teacher, course, "Lesson", 1);
		UUID part = createPart(teacher, lesson, "Part", 1);
		return new Part(teacher, course, lesson, part, client);
	}

	private static Response add(Part part, Object payload) {
		return part.client().post(part.items(), ItemApiTest.body("test", payload));
	}

	private static Response addRaw(Part part, String payloadJson) {
		return part.client().post(part.items(), ItemApiTest.rawBody("test", payloadJson));
	}

	private static Response edit(Part part, UUID item, int version, Object payload) {
		return part.client().patch(part.item(item), ItemApiTest.editBody(version, ChoicePayloads.json(payload)));
	}

	/** The raw payload with one valid unmarked question and the extra members after the questions. */
	private static String unmarkedWith(String members) {
		String questions = rawQuestions(UNMARKED);
		return questions.substring(0, questions.length() - 1) + ", " + members + "}";
	}

	private static List<Map<String, String>> errorsOf(Response response) {
		return response.jsonPath().getList("errors");
	}

	/** A 400 VALIDATION_FAILED with exactly the given field and code pairs, in order. */
	private static void assertInvalid(String name, Response response, String... fieldsAndCodes) {
		assertAll(name,
				() -> assertEquals(400, response.statusCode(), response.asString()),
				() -> assertEquals("VALIDATION_FAILED", response.jsonPath().getString("code")),
				() -> assertEquals(errors(fieldsAndCodes), errorsOf(response)));
	}

	@Test
	@DisplayName("[item-test/R5-S1] An unchecked item is added and edited, in English and Russian, and stored as sent")
	void anUncheckedItemIsAddedAndEditedAndStoredAsSent() {
		// given a logged-in teacher A with a part of an English course and a part of a Russian course
		Part english = teacherWithPart();
		Part russian = partOf(english.teacher(), english.client(), "Русский язык", "ru", null);
		Map<String, Object> englishSent = unchecked(freeDayEnglish());
		Map<String, Object> russianSent = unchecked(freeDayRussian());

		// when teacher A adds the two items, then edits the English one with "unchecked": false and then with null
		Response englishAdd = add(english, englishSent);
		Response russianAdd = add(russian, russianSent);

		// then the adds are 201 with exactly the sent payloads, stored and listed the same
		englishAdd.then().statusCode(201).body("payload", equalTo(englishSent));
		russianAdd.then().statusCode(201).body("payload", equalTo(russianSent));
		UUID englishItem = UUID.fromString(englishAdd.path("id"));
		assertStored(englishItem, englishSent);
		assertStored(UUID.fromString(russianAdd.path("id")), russianSent);
		english.client().get(english.items()).then().statusCode(200).body("[0].payload", equalTo(englishSent));
		russian.client().get(russian.items()).then().statusCode(200).body("[0].payload", equalTo(russianSent));

		// and the first edit is 200 with "unchecked": false kept
		Map<String, Object> falseSent = withUnchecked(freeDayEnglish(), false);
		edit(english, englishItem, 1, falseSent).then().statusCode(200)
				.body("version", equalTo(2))
				.body("payload", equalTo(falseSent));
		assertStored(englishItem, falseSent);

		// and the second is 200 with version 3 and no unchecked property, stored or returned
		Response second = edit(english, englishItem, 2, withUnchecked(freeDayEnglish(), null));
		second.then().statusCode(200)
				.body("version", equalTo(3))
				.body("payload", not(hasKey("unchecked")))
				.body("payload", equalTo(freeDayEnglish()));
		assertStored(englishItem, freeDayEnglish());
		english.client().get(english.items()).then().statusCode(200).body("[0].payload", equalTo(freeDayEnglish()));
	}

	private void assertStored(UUID item, Map<String, Object> expected) {
		assertEquals(json(ChoicePayloads.json(expected)), storedPayload(item));
	}

	@Test
	@DisplayName("[item-test/R5-S2] `unchecked` accepts only a JSON boolean, and only at the payload level")
	void uncheckedAcceptsOnlyAJsonBooleanAndOnlyAtThePayloadLevel() {
		// given a logged-in teacher A with a part
		Part part = teacherWithPart();
		List<String> wrongTypes = List.of("\"true\"", "\"false\"", "\"\"", "1", "0", "1.0", "[]", "{}");

		// when teacher A adds items with the wrong values, then with the flag in a question and in an option, then valid
		List<Response> refused = new ArrayList<>();
		for (String value : wrongTypes) {
			refused.add(addRaw(part, unmarkedWith("\"unchecked\": " + value)));
		}
		Response inQuestion = addRaw(part,
				rawQuestions(UNMARKED.substring(0, UNMARKED.length() - 1) + ", \"unchecked\": true}"));
		Response inOption = addRaw(part, rawQuestions(rawQuestion("\"Q\"",
				"[{\"text\": \"A\", \"correct\": false, \"unchecked\": true}, {\"text\": \"B\", \"correct\": false}]")));
		Response valid = addRaw(part, unmarkedWith("\"unchecked\": true"));

		// then the first eight are INVALID_TYPE at payload.unchecked, the next two UNKNOWN_FIELD, the last 201
		assertAll(
				() -> assertAll(refused.stream().map(response -> () -> assertInvalid(
						wrongTypes.get(refused.indexOf(response)), response, "payload.unchecked", "INVALID_TYPE"))),
				() -> assertInvalid("in a question", inQuestion, "payload", "UNKNOWN_FIELD"),
				() -> assertInvalid("in an option", inOption, "payload", "UNKNOWN_FIELD"),
				() -> assertEquals(201, valid.statusCode(), valid.asString()),
				// and the part has only that item
				() -> assertEquals(1, countItems(part.part())));
	}

	@Test
	@DisplayName("[item-test/R5-S3] For a repeated `unchecked` key the last value counts")
	void forARepeatedUncheckedKeyTheLastValueCounts() {
		// given a logged-in teacher A with a part
		Part part = teacherWithPart();

		// when teacher A adds items with the two values "x" then true, true then "x", and true then null
		Response lastTrue = addRaw(part, unmarkedWith("\"unchecked\": \"x\", \"unchecked\": true"));
		Response lastText = addRaw(part, unmarkedWith("\"unchecked\": true, \"unchecked\": \"x\""));
		Response lastNull = addRaw(part, unmarkedWith("\"unchecked\": true, \"unchecked\": null"));

		// then the first is 201 with true, the second INVALID_TYPE, the third 201 without the property
		assertAll(
				() -> assertEquals(201, lastTrue.statusCode(), lastTrue.asString()),
				() -> assertEquals(Boolean.TRUE, lastTrue.jsonPath().get("payload.unchecked"), lastTrue.asString()),
				() -> assertInvalid("true then \"x\"", lastText, "payload.unchecked", "INVALID_TYPE"),
				() -> assertEquals(201, lastNull.statusCode(), lastNull.asString()),
				() -> lastNull.then().body("payload", not(hasKey("unchecked"))));
	}

	@Test
	@DisplayName("[item-test/R5-S4] A marked option in an unchecked item is refused at each mark, on add and on edit")
	void aMarkedOptionInAnUncheckedItemIsRefusedAtEachMark() {
		// given a logged-in teacher A with a part holding an unchecked test item with version 1
		Part part = teacherWithPart();
		String stored = ChoicePayloads.json(unchecked(freeDayEnglish()));
		UUID item = createItem(part.teacher(), part.part(), "test", stored, 1);
		Map<String, Object> a = unchecked(payload(
				question("Q", option("read", true), option("cook", true), option("walk", false))));
		Object marked = option("читаю", true);
		Map<String, Object> b = unchecked(payload(Arrays.asList(question("Q", marked, marked, null), null)));
		Map<String, Object> c = unchecked(payload(
				question("Q", Map.of("text", "read"), option("cook", false))));

		// when teacher A adds, and edits the item with, (a), (b) and (c), then adds (a) with "unchecked": false and "multiple": true
		Response addA = add(part, a);
		Response editA = edit(part, item, 1, a);
		Response addB = add(part, b);
		Response editB = edit(part, item, 1, b);
		Response addC = add(part, c);
		Response editC = edit(part, item, 1, c);
		Response checked = add(part, withUnchecked(payload(questionWith("Q", true,
				option("read", true), option("cook", true), option("walk", false))), false));

		// then each is refused with exactly the errors, the last add is 201 and the item is unchanged
		String first = "payload.questions[0].options[0].";
		String second = "payload.questions[0].options[1].";
		String[] errorsA = { first + "correct", "INVALID_FORMAT", second + "correct", "INVALID_FORMAT" };
		String[] errorsB = { first + "correct", "INVALID_FORMAT", second + "correct", "INVALID_FORMAT",
				second + "text", "INVALID_FORMAT", "payload.questions[0].options[2]", "REQUIRED",
				"payload.questions[1]", "REQUIRED" };
		String[] errorsC = { first + "correct", "REQUIRED" };
		assertAll(
				() -> assertInvalid("add (a)", addA, errorsA),
				() -> assertInvalid("edit (a)", editA, errorsA),
				() -> assertInvalid("add (b)", addB, errorsB),
				() -> assertInvalid("edit (b)", editB, errorsB),
				() -> assertInvalid("add (c)", addC, errorsC),
				() -> assertInvalid("edit (c)", editC, errorsC),
				() -> assertEquals(201, checked.statusCode(), checked.asString()),
				() -> assertStored(item, unchecked(freeDayEnglish())),
				() -> assertEquals(1, readItem(item).version()));
	}

	@Test
	@DisplayName("[item-test/R5-S7] The limits and the answer's shape rules are unchanged, and an empty selection is not wrong")
	void theLimitsAndTheShapeRulesAreUnchanged() {
		// given teacher A with a part, and a student with an open lesson holding an unchecked item with "Q1" and "Q2"
		Open open = openItem("test", "Quiz", ChoicePayloads.json(unchecked(payload(
				questionWith("Q1", true, option("a", false), option("b", false), option("c", false),
						option("d", false), option("e", false)),
				question("Q2", option("a", false), option("b", false))))));
		Part part = new Part(open.teacher(), open.course(), open.lesson(), open.part(), loggedInAs("a@example.com"));
		TestClient student = loggedInAs("anna@example.com");

		// when teacher A adds unchecked items with 25 and 26 questions and the student submits the answers
		Response twentyFive = add(part, unchecked(payload(unmarkedQuestions(25))));
		Response twentySix = add(part, unchecked(payload(unmarkedQuestions(26))));
		List<Response> refused = submitAnswers(student, open, "[[5], [0]]", "[[0, 0], [0]]", "[[0], [0, 1]]", "[[0]]");
		List<Response> accepted = submitAnswers(student, open, "[null, []]", "[[], null]");

		// then 25 are 201 and 26 TOO_LONG, the four submits are refused and the last two are unchecked
		assertAll(
				() -> assertEquals(201, twentyFive.statusCode(), twentyFive.asString()),
				() -> assertInvalid("26 questions", twentySix, "payload.questions", "TOO_LONG"),
				() -> assertInvalid("[[5], [0]]", refused.get(0), "answer[0]", "INVALID_FORMAT"),
				() -> assertInvalid("[[0, 0], [0]]", refused.get(1), "answer[0]", "INVALID_FORMAT"),
				() -> assertInvalid("[[0], [0, 1]]", refused.get(2), "answer[1]", "INVALID_FORMAT"),
				() -> assertInvalid("[[0]]", refused.get(3), "answer", "TOO_SHORT"),
				() -> assertSubmitted(accepted.get(0), open.item(), "unchecked", NOT_CHECKED),
				() -> assertSubmitted(accepted.get(1), open.item(), "unchecked", NOT_CHECKED));
	}

	/** Questions "Q" of ten options, none correct. */
	private static List<Object> unmarkedQuestions(int count) {
		List<Object> questions = new ArrayList<>();
		for (int i = 0; i < count; i++) {
			List<Object> options = new ArrayList<>();
			for (int j = 1; j <= 10; j++) {
				options.add(option("o" + j, false));
			}
			questions.add(question("Q", options));
		}
		return questions;
	}
}
