package com.teachdash.answers.api;

import static com.teachdash.items.support.MatchingPayloads.pair;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.function.Supplier;
import java.util.regex.Pattern;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.answers.support.AnswersReadApiTest;
import com.teachdash.items.support.MatchingPayloads;
import com.teachdash.media.support.LogCapture;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.node.ObjectNode;

/** answers R8, R9: no stored value reaches the body or the log, and a snapshot that cannot be read is a 500. */
class AnswersLogTest extends AnswersReadApiTest {

	private static final String KEY = "секретныйключ";

	private static final String ANSWER = "секретныйответ";

	private static final String FAULT = "секретныйсбой";

	private static final Pattern MARKS_LIST = Pattern.compile(
			"\\[\\s*\"?(correct|wrong)\"?(\\s*,\\s*\"?(correct|wrong)\"?)*\\s*\\]", Pattern.CASE_INSENSITIVE);

	private static void assertGenericFailure(Response response) {
		response.then().statusCode(500)
				.body("code", equalTo("INTERNAL_ERROR"))
				.body(not(containsString("секретный")));
	}

	private static void assertLogHasNoStoredValue(String log) {
		for (String value : List.of(KEY, ANSWER, FAULT, "Fill: ")) {
			assertFalse(log.contains(value), "The log holds " + value);
		}
		// marks print as [WRONG], [CORRECT, WRONG] (a list of the enum) or as quoted codes, in any case
		assertFalse(MARKS_LIST.matcher(log).find(), "The log holds marks");
	}

	/** Applies the corruption, reads with the given reader, then restores. */
	private static Response readCorrupted(Supplier<Response> reader, Runnable corrupt, Runnable restore) {
		corrupt.run();
		Response response = reader.get();
		restore.run();
		return response;
	}

	@Test
	@DisplayName("[answers/R8-S13] No answer or accepted answer reaches the log, and any snapshot that cannot be projected is a 500 without it")
	void noStoredValueReachesTheLogOnTheStudentRead() {
		// given a student with an open lesson holding a gap-fill item with the gap "секретныйключ" answered with "секретныйответ"
		Open open = openGapFill("Anna", "anna@example.com", gap(KEY));
		UUID teacher = open.teacher();
		// and a voice-recording item answered with a file and a second answered gap-fill item
		UUID voice = untitledVoiceItem(teacher, open.part(), 2);
		UUID second = createGapFillItem(teacher, open.part(), "Second", 3, 1, gap("kitty"));
		TestClient client = loggedInAs("anna@example.com");
		succeeds(submit(client, open.course(), open.lesson(), open.item(), ANSWER));
		submitVoice(client, teacher, open.student(), open.course(), open.lesson(), voice);
		succeeds(submit(client, open.course(), open.lesson(), second, "kitty"));
		UUID student = open.student();
		String secondType = readAnswer(student, second).itemType();
		ObjectNode original = snapshotCopy(student, second);
		ObjectNode originalVoice = snapshotCopy(student, voice);
		Supplier<Response> reader = () -> studentReads(client, open.course(), open.lesson());
		List<Response> failures = new ArrayList<>();

		try (LogCapture capture = new LogCapture()) {
			// when the student reads after each corruption of the second item and of the voice answer
			ObjectNode gapAnswersAString = snapshotCopy(student, second);
			segmentOf(gapAnswersAString, "gap").put("answers", FAULT);
			failures.add(readCorrupted(reader, () -> storeSnapshot(student, second, gapAnswersAString),
					() -> storeSnapshot(student, second, original)));
			failures.add(readCorrupted(reader, () -> storeItemType(student, second, FAULT),
					() -> storeItemType(student, second, secondType)));
			ObjectNode withoutPayload = snapshotCopy(student, second);
			withoutPayload.remove("payload");
			failures.add(readCorrupted(reader, () -> storeSnapshot(student, second, withoutPayload),
					() -> storeSnapshot(student, second, original)));
			ObjectNode gapAnswersNull = snapshotCopy(student, second);
			segmentOf(gapAnswersNull, "gap").putNull("answers");
			failures.add(readCorrupted(reader, () -> storeSnapshot(student, second, gapAnswersNull),
					() -> storeSnapshot(student, second, original)));
			ObjectNode unknownSegment = snapshotCopy(student, second);
			segmentOf(unknownSegment, "text").put("type", FAULT);
			failures.add(readCorrupted(reader, () -> storeSnapshot(student, second, unknownSegment),
					() -> storeSnapshot(student, second, original)));
			ObjectNode voiceWithoutPayload = snapshotCopy(student, voice);
			voiceWithoutPayload.remove("payload");
			failures.add(readCorrupted(reader, () -> storeSnapshot(student, voice, voiceWithoutPayload),
					() -> storeSnapshot(student, voice, originalVoice)));
			// and again after the corrupted item is deleted
			storeSnapshot(student, second, withoutPayload);
			deleteItem(second);
			Response afterDelete = reader.get();

			// then each first response is a generic 500 with no stored value
			for (Response failure : failures) {
				assertGenericFailure(failure);
			}
			// and the last is 200 with the entries of the other items
			okEntries(afterDelete, 2);
			// and the log holds no stored value
			assertLogHasNoStoredValue(capture.text());
		}
	}

	@Test
	@DisplayName("[answers/R9-S9] No answer reaches the log, and a snapshot that cannot be read is a 500 without it")
	void noStoredValueReachesTheLogOnTheTeacherRead() {
		// given teacher A with a student with a lesson open holding a gap-fill item with the gap "секретныйключ" answered
		Open open = openGapFill("Anna", "anna@example.com", gap(KEY));
		UUID second = createGapFillItem(open.teacher(), open.part(), "Second", 2, 1, gap("kitty"));
		TestClient student = loggedInAs("anna@example.com");
		succeeds(submit(student, open.course(), open.lesson(), open.item(), ANSWER));
		// and a second answered item
		succeeds(submit(student, open.course(), open.lesson(), second, "kitty"));
		TestClient teacher = loggedInAs("a@example.com");
		UUID anna = open.student();
		ObjectNode original = snapshotCopy(anna, second);
		Supplier<Response> reader = () -> teacherReads(teacher, open.course(), anna, open.lesson());
		List<Response> failures = new ArrayList<>();

		try (LogCapture capture = new LogCapture()) {
			// when teacher A reads after each change of the stored snapshot of the second item
			failures.add(readCorrupted(reader, () -> storeSnapshot(anna, second, json("{}")),
					() -> storeSnapshot(anna, second, original)));
			ObjectNode withoutTitle = snapshotCopy(anna, second);
			withoutTitle.remove("title");
			failures.add(readCorrupted(reader, () -> storeSnapshot(anna, second, withoutTitle),
					() -> storeSnapshot(anna, second, original)));
			ObjectNode arrayTitle = snapshotCopy(anna, second);
			arrayTitle.putArray("title").add(FAULT);
			failures.add(readCorrupted(reader, () -> storeSnapshot(anna, second, arrayTitle),
					() -> storeSnapshot(anna, second, original)));
			ObjectNode numberType = snapshotCopy(anna, second);
			numberType.put("type", 5);
			failures.add(readCorrupted(reader, () -> storeSnapshot(anna, second, numberType),
					() -> storeSnapshot(anna, second, original)));
			ObjectNode stringPayload = snapshotCopy(anna, second);
			stringPayload.put("payload", FAULT);
			failures.add(readCorrupted(reader, () -> storeSnapshot(anna, second, stringPayload),
					() -> storeSnapshot(anna, second, original)));
			// and again after the second item is deleted
			storeSnapshot(anna, second, withoutTitle);
			deleteItem(second);
			Response afterDelete = reader.get();

			// then each first response is a generic 500 with no stored value
			for (Response failure : failures) {
				assertGenericFailure(failure);
			}
			// and the last is 200 with one entry
			okEntries(afterDelete, 1);
			// and the log holds no stored value
			assertLogHasNoStoredValue(capture.text());
		}
	}

	@Test
	@DisplayName("A submit on a stored row that cannot be read is a 500 that names ids only")
	void noStoredValueReachesTheLogOnASubmit() {
		// given a stored answer whose snapshot payload, one whose answer and one whose unit state cannot be read
		Open open = openGapFill("Anna", "anna@example.com", gap(KEY));
		UUID snapshot = open.item();
		UUID answer = createItem(open.teacher(), open.part(), "matching", "Pairs", MatchingPayloads.json(
				MatchingPayloads.payload(pair("Cat", KEY), pair("Dog", "hund"))), 2, 1);
		UUID units = createGapFillItem(open.teacher(), open.part(), "Second", 3, 1, gap("kitty"));
		UUID student = open.student();
		createUnitAnswer(student, snapshot, "wrong", "[\"" + ANSWER + "\"]", "{\"0\": {\"n\": 1, \"ok\": false}}",
				true, 1);
		ObjectNode corrupt = snapshotCopy(student, snapshot);
		corrupt.put("payload", FAULT);
		storeSnapshot(student, snapshot, corrupt);
		createUnitAnswer(student, answer, "wrong", "\"" + ANSWER + "\"", "{}", true, 1);
		createUnitAnswer(student, units, "wrong", "[\"" + ANSWER + "\"]",
				"{\"0\": {\"n\": \"" + FAULT + "\", \"ok\": false}}", true, 1);
		TestClient anna = loggedInAs("anna@example.com");
		List<String> rows = wholeAnswerRows();

		try (LogCapture capture = new LogCapture()) {
			// when the student submits an empty answer to the first and a value to the others
			Response onSnapshot = submit(anna, open.course(), open.lesson(), snapshot, "");
			Response onAnswer = submitRaw(anna, open.course(), open.lesson(), answer,
					"{\"answer\": [\"" + KEY + "\", null]}");
			Response onUnits = submit(anna, open.course(), open.lesson(), units, "kitty");

			// then each is a generic 500 that changes nothing
			assertAll(
					() -> assertGenericFailure(onSnapshot),
					() -> assertGenericFailure(onAnswer),
					() -> assertGenericFailure(onUnits),
					() -> assertEquals(rows, wholeAnswerRows()));
			// and the log names the item and the student, and holds no stored value
			String log = capture.text();
			assertAll(
					() -> assertLogNamesRow(log, "snapshot", snapshot, student),
					() -> assertLogNamesRow(log, "answer", answer, student),
					() -> assertLogNamesRow(log, "unit state", units, student),
					() -> assertLogHasNoStoredValue(log));
		}
	}

	private static void assertLogNamesRow(String log, String part, UUID item, UUID student) {
		assertTrue(log.contains("Corrupt answer of item " + item + " of student " + student),
				"The log does not name the row with the corrupt " + part);
	}
}
