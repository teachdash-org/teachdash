package com.teachdash.items.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** item-gap-fill R3: the flag {@code ignorePunctuation} of a gap-fill payload. */
class GapFillPunctuationItemTest extends ItemApiTest {

	private static final JsonMapper MAPPER = JsonMapper.builder().build();

	private static final String SEGMENTS = "\"segments\": [{\"type\": \"gap\", \"answers\": [\"go\"]}]";

	/** The payload with one gap "go" and, when the flag text is not null, the flag with that JSON value. */
	private static String flagged(String flagJson) {
		return flagJson == null ? "{" + SEGMENTS + "}"
				: "{" + SEGMENTS + ", \"ignorePunctuation\": " + flagJson + "}";
	}

	private static JsonNode json(String text) {
		return MAPPER.readTree(text);
	}

	private static Response add(Setup setup, String payloadJson) {
		return setup.client().post(setup.items(), rawBody("gap-fill", payloadJson));
	}

	private static Executable status(int expected, Response response, String input) {
		return () -> assertEquals(expected, response.statusCode(), input);
	}

	private static Executable payloadOf(String expectedJson, Response response, String input) {
		return () -> assertEquals(json(expectedJson), json(response.asString()).get("payload"), input);
	}

	private List<String> storedPayloads(UUID part) {
		return jdbc.sql("select payload::text from items where part_id = :part order by position")
				.param("part", part)
				.query(String.class)
				.list();
	}

	/** The stored payload at the index, or null when the part holds fewer items. */
	private static JsonNode stored(List<String> payloads, int index) {
		return index < payloads.size() ? json(payloads.get(index)) : null;
	}

	@Test
	@DisplayName("[item-gap-fill/R3-S1] The flag is added, listed and edited as sent, and null or absent leaves no property")
	void theFlagIsAddedListedAndEditedAsSent() {
		// given a logged-in teacher A with the course "English B1" (en, en) with a part
		var setup = teacherWithPart();
		List<String> sent = new ArrayList<>(List.of("true", "false", "null"));
		sent.add(null);

		// when teacher A adds four items, lists them, edits the fourth to true and the first to no property, and lists again
		List<Response> adds = sent.stream().map(flag -> add(setup, flagged(flag))).toList();
		Response firstList = setup.client().get(setup.items());
		List<String> storedAfterAdds = storedPayloads(setup.part());
		Response editFourth = setup.client().patch(
				item(setup.course(), setup.lesson(), setup.part(), adds.get(3).path("id")),
				editBody(1, flagged("true")));
		Response editFirst = setup.client().patch(
				item(setup.course(), setup.lesson(), setup.part(), adds.get(0).path("id")),
				editBody(1, flagged(null)));
		Response secondList = setup.client().get(setup.items());
		List<String> storedAfterEdits = storedPayloads(setup.part());

		// then the adds are 201 and the lists, responses and stored payloads have the flag as described
		List<String> listedFirst = List.of(flagged("true"), flagged("false"), flagged(null), flagged(null));
		List<String> listedSecond = List.of(flagged(null), flagged("false"), flagged(null), flagged("true"));
		List<Executable> checks = new ArrayList<>();
		for (int i = 0; i < sent.size(); i++) {
			String input = "add with ignorePunctuation " + (sent.get(i) == null ? "absent" : sent.get(i));
			checks.add(status(201, adds.get(i), input));
			checks.add(payloadOf(listedFirst.get(i), adds.get(i), input + ": response"));
		}
		checks.add(status(200, firstList, "first list"));
		checks.add(status(200, editFourth, "edit of the fourth item to true"));
		checks.add(status(200, editFirst, "edit of the first item to no property"));
		checks.add(() -> assertEquals(json("2"), json(editFourth.asString()).path("version"),
				"edit of the fourth item: version"));
		checks.add(() -> assertEquals(json("2"), json(editFirst.asString()).path("version"),
				"edit of the first item: version"));
		checks.add(payloadOf(flagged("true"), editFourth, "edit of the fourth item: response"));
		checks.add(payloadOf(flagged(null), editFirst, "edit of the first item: response"));
		checks.add(status(200, secondList, "second list"));
		for (int i = 0; i < sent.size(); i++) {
			int index = i;
			checks.add(() -> assertEquals(json(listedFirst.get(index)),
					json(firstList.asString()).path(index).path("payload"), "first list, item " + (index + 1)));
			checks.add(() -> assertEquals(json(listedFirst.get(index)), stored(storedAfterAdds, index),
					"stored after the adds, item " + (index + 1)));
			checks.add(() -> assertEquals(json(listedSecond.get(index)),
					json(secondList.asString()).path(index).path("payload"), "second list, item " + (index + 1)));
			checks.add(() -> assertEquals(json(listedSecond.get(index)), stored(storedAfterEdits, index),
					"stored after the edits, item " + (index + 1)));
		}
		assertAll(checks);
	}

	@Test
	@DisplayName("[item-gap-fill/R3-S2] A flag that is not a boolean, or inside a segment, is rejected, and the limits stay")
	void aFlagThatIsNotABooleanIsRejected() {
		// given a logged-in teacher A with a part
		var setup = teacherWithPart();

		// when teacher A adds the eight items
		List<String> notBooleans = List.of("\"true\"", "1", "\"\"", "[]", "{}");
		List<Response> wrongType = notBooleans.stream().map(value -> add(setup, flagged(value))).toList();
		Response inSegment = add(setup,
				"{\"segments\": [{\"type\": \"gap\", \"answers\": [\"go\"], \"ignorePunctuation\": true}]}");
		Response tooLong = add(setup, "{\"segments\": [{\"type\": \"gap\", \"answers\": [\"" + "a".repeat(101)
				+ "\"]}], \"ignorePunctuation\": true}");
		String repeated = "{\"segments\": [{\"type\": \"gap\", \"answers\": [\"go.\", \"go\"]}], "
				+ "\"ignorePunctuation\": true}";
		Response accepted = add(setup, repeated);

		// then the first seven responses are the listed errors, the eighth is 201 and it is the only item
		List<Executable> checks = new ArrayList<>();
		for (int i = 0; i < notBooleans.size(); i++) {
			checks.add(errors(wrongType.get(i), error("payload.ignorePunctuation", "INVALID_TYPE"),
					"ignorePunctuation " + notBooleans.get(i)));
		}
		checks.add(errors(inSegment, error("payload", "UNKNOWN_FIELD"), "ignorePunctuation inside a segment"));
		checks.add(errors(tooLong, error("payload.segments[0].answers[0]", "TOO_LONG"), "101 letters with the flag"));
		checks.add(status(201, accepted, "accepted answers go. and go with the flag"));
		checks.add(() -> assertEquals(1, countItems(setup.part()), "items in the part"));
		checks.add(() -> assertEquals(List.of(json(repeated)),
				storedPayloads(setup.part()).stream().map(GapFillPunctuationItemTest::json).toList(),
				"the stored item"));
		assertAll(checks);
	}

	private static Executable errors(Response response, Map<String, String> expected, String input) {
		return () -> assertAll(input,
				() -> assertEquals(400, response.statusCode(), input),
				() -> assertEquals("VALIDATION_FAILED", response.jsonPath().getString("code"), input),
				() -> assertEquals(List.of(expected), response.jsonPath().getList("errors"), input));
	}

	@Test
	@DisplayName("[item-gap-fill/R3-S8] Another teacher cannot add or edit an item with the flag")
	void anotherTeacherCannotAddOrEditAnItemWithTheFlag() {
		// given teacher A with a part holding a gap-fill item without the flag, and a logged-in teacher B
		var setup = teacherWithPart();
		UUID item = createItem(setup.teacher(), setup.part(), "gap-fill", flagged(null), 1);
		createTeacher("b@example.com", "teacher-pass-1");
		TestClient teacherB = loggedInAs("b@example.com");
		String itemPath = item(setup.course(), setup.lesson(), setup.part(), item);

		// when teacher B adds and edits with the flag, and then teacher A sends the same two requests
		Response addByB = teacherB.post(setup.items(), rawBody("gap-fill", flagged("true")));
		Response editByB = teacherB.patch(itemPath, editBody(1, flagged("true")));
		long itemsAfterB = countItems(setup.part());
		var storedAfterB = readItem(item);
		Response addByA = add(setup, flagged("true"));
		Response editByA = setup.client().patch(itemPath, editBody(1, flagged("true")));

		// then teacher B gets 404 and changes nothing, and teacher A gets 201 and 200, both with the flag
		assertAll(
				() -> assertAll("add by teacher B", () -> expectNotFound(addByB)),
				() -> assertAll("edit by teacher B", () -> expectNotFound(editByB)),
				() -> assertEquals(1, itemsAfterB, "items in the part after teacher B"),
				() -> assertEquals(json(flagged(null)), json(storedAfterB.payload()), "payload after teacher B"),
				() -> assertEquals(1, storedAfterB.version(), "version after teacher B"),
				status(201, addByA, "add by teacher A"),
				status(200, editByA, "edit by teacher A"),
				payloadOf(flagged("true"), addByA, "add by teacher A"),
				payloadOf(flagged("true"), editByA, "edit by teacher A"));
	}
}
