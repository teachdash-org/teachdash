package com.teachdash.answers.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

import com.teachdash.answers.support.GapFillNormalisationApiTest;
import com.teachdash.items.support.GapFillPayloads;
import com.teachdash.items.support.WordBoxPayloads;
import com.teachdash.support.TestClient;

/** item-gap-fill R3: check and marks of a gap-fill item that ignores punctuation. */
class GapFillPunctuationTest extends GapFillNormalisationApiTest {

	/** A course of a teacher with one lesson and part, open for one student. */
	private record Room(
			UUID teacher,
			UUID course,
			UUID lesson,
			UUID part,
			UUID student) {
	}

	/** One submit: the response and what was sent, for the failure message. */
	private record Sent(
			Response response,
			String input) {
	}

	private Room room(String instruction, String target) {
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "Course", instruction, target);
		UUID lesson = createLesson(teacher, course, "Dictation", 1);
		UUID part = createPart(teacher, lesson, "Part", 1);
		UUID student = assignedStudent(teacher, course, "Anna", ANNA);
		createAccess(course, student, lesson);
		return new Room(teacher, course, lesson, part, student);
	}

	private Room anotherRoom(Room first, String instruction, String target) {
		UUID course = createCourse(first.teacher(), "Other course", instruction, target);
		UUID lesson = createLesson(first.teacher(), course, "Dictation", 1);
		UUID part = createPart(first.teacher(), lesson, "Part", 1);
		assignCourse(course, first.student());
		createAccess(course, first.student(), lesson);
		return new Room(first.teacher(), course, lesson, part, first.student());
	}

	/** Inserts a gap-fill item; a null flag leaves the property out. */
	private UUID insert(Room room, int position, Boolean flag, String[]... gaps) {
		Map<String, Object> payload = new LinkedHashMap<>(gapFillPayload(gaps));
		if (flag != null) {
			payload.put("ignorePunctuation", flag);
		}
		return createItem(room.teacher(), room.part(), "gap-fill", GapFillPayloads.json(payload), position);
	}

	private static Sent send(TestClient student, Room room, String itemName, UUID item, String... answers) {
		return new Sent(submit(student, room.course(), room.lesson(), item, answers),
				itemName + " <- " + Arrays.toString(answers));
	}

	private Sent sendFirst(TestClient student, Room room, String itemName, UUID item, String... answers) {
		removeAnswer(room.student(), item);
		return send(student, room, itemName, item, answers);
	}

	private static Executable is(String result, Sent sent) {
		return () -> {
			assertEquals(200, sent.response().statusCode(), sent.input());
			assertEquals(result, sent.response().jsonPath().getString("result"), sent.input());
		};
	}

	private static List<Executable> all(String result, List<Sent> sent) {
		return sent.stream().map(one -> is(result, one)).toList();
	}

	private static String[] changed(String[] answers, int index, String value) {
		String[] copy = answers.clone();
		copy[index] = value;
		return copy;
	}

	@Test
	@DisplayName("[item-gap-fill/R3-S3] An English dictation is correct without its punctuation, only on a flagged item")
	void anEnglishDictationIsCorrectWithoutItsPunctuationOnlyOnAFlaggedItem() {
		// given a student with three gap-fill items, the flag true, absent and false
		Room room = room("en", null);
		String[][] gaps = { gap("If it rains, we stay in."), gap("we stay in") };
		UUID flagged = insert(room, 1, true, gaps);
		UUID absent = insert(room, 2, null, gaps);
		UUID off = insert(room, 3, false, gaps);
		TestClient student = loggedInAs(ANNA);
		String[] plain = answer("if it rains we stay in", "We stay, in.");

		// when the student submits to the three items and then two more answers to the first, each as a first answer
		Sent first = sendFirst(student, room, "flagged", flagged, plain);
		Sent onAbsent = sendFirst(student, room, "no flag", absent, plain);
		Sent onOff = sendFirst(student, room, "flag false", off, plain);
		Sent second = sendFirst(student, room, "flagged", flagged, "If it rains — we stay in!", "(we stay in)");
		Sent third = sendFirst(student, room, "flagged", flagged, "if it rains we stay out", "we stay in");

		// then the flagged item is correct, correct and wrong, and the other two are wrong
		assertAll(
				is("correct", first),
				is("correct", second),
				is("wrong", third),
				is("wrong", onAbsent),
				is("wrong", onOff));
	}

	@Test
	@DisplayName("[item-gap-fill/R3-S4] A Russian dictation ignores commas, guillemets, a dash between words and ё")
	void aRussianDictationIgnoresCommasGuillemetsADashAndYo() {
		// given a course with the instruction language "ru" with a flagged item and one without the flag
		Room room = room("ru", null);
		String[] gap = gap("Он сказал: «Москва — наша ёлка», и ушёл.");
		UUID flagged = insert(room, 1, true, gap);
		UUID plain = insert(room, 2, null, gap);
		TestClient student = loggedInAs(ANNA);
		String bare = "он сказал москва наша елка и ушел";
		String marked = "Он сказал, Москва – наша ёлка! И ушёл?";

		// when the student submits both answers to both items and a different word to the flagged one, each as a first answer
		Sent bareFlagged = sendFirst(student, room, "flagged", flagged, bare);
		Sent markedFlagged = sendFirst(student, room, "flagged", flagged, marked);
		Sent barePlain = sendFirst(student, room, "no flag", plain, bare);
		Sent markedPlain = sendFirst(student, room, "no flag", plain, marked);
		Sent otherWord = sendFirst(student, room, "flagged", flagged, "он сказал москва ваша елка и ушел");

		// then the first two are correct on the flagged item and wrong without it, and the other word is wrong
		assertAll(
				is("correct", bareFlagged),
				is("correct", markedFlagged),
				is("wrong", barePlain),
				is("wrong", markedPlain),
				is("wrong", otherWord));
	}

	@Test
	@DisplayName("[item-gap-fill/R3-S5] Apostrophes and hyphens count inside a word and are ignored elsewhere")
	void apostrophesAndHyphensCountInsideAWordAndAreIgnoredElsewhere() {
		// given a flagged item in an English course and one in a Russian course
		Room english = room("en", null);
		UUID en = insert(english, 1, true, gap("don't"), gap("well-known"), gap("dogs'"), gap("'s"), gap("'yes'"),
				gap("rock 'n' roll"), gap("q\u0301-tip"), gap("-ing"), gap("well-"));
		Room russian = anotherRoom(english, "ru", null);
		UUID ru = insert(russian, 1, true, gap("из-за"), gap("Москва — столица"), gap("5-10"));
		TestClient student = loggedInAs(ANNA);
		String[] enAnswer = answer("don’t", "well–known", "dogs", "s", "yes", "rock n roll", "q\u0301-tip", "ing",
				"well");
		String[] ruAnswer = answer("из-за", "москва столица", "5-10");

		// when the student submits both, then each with one gap changed, each as a first answer
		Sent enRight = sendFirst(student, english, "en", en, enAnswer);
		Sent ruRight = sendFirst(student, russian, "ru", ru, ruAnswer);
		List<Sent> wrong = List.of(
				sendFirst(student, english, "en", en, changed(enAnswer, 0, "dont")),
				sendFirst(student, english, "en", en, changed(enAnswer, 1, "well known")),
				sendFirst(student, english, "en", en, changed(enAnswer, 6, "q\u0301 tip")),
				sendFirst(student, russian, "ru", ru, changed(ruAnswer, 0, "из за")),
				sendFirst(student, russian, "ru", ru, changed(ruAnswer, 1, "москва-столица")),
				sendFirst(student, russian, "ru", ru, changed(ruAnswer, 2, "5 10")));

		// then the first two are correct and the six others are wrong
		List<Executable> checks = new ArrayList<>(List.of(is("correct", enRight), is("correct", ruRight)));
		checks.addAll(all("wrong", wrong));
		assertAll(checks);
	}

	@Test
	@DisplayName("[item-gap-fill/R3-S6] Numbers keep their signs and separators, and symbols still count")
	void numbersKeepTheirSignsAndSeparatorsAndSymbolsStillCount() {
		// given flagged items: numbers and symbols in an "en" course, and numbers in a "ru" course
		Room english = room("en", null);
		UUID numbers = insert(english, 1, true, gap("-5"), gap(".5"), gap("-.5"), gap("0.5"), gap("1,000"),
				gap("10:30"), gap("wait 5"), gap("p. 5"));
		List<String> symbols = List.of("%", "/", "\\", "@", "+", "№", "#", "&", "*", "=", "$", "~");
		String[] symbolAnswers = symbols.stream().map(s -> "x" + s + "y").toArray(String[]::new);
		UUID symbolItem = insert(english, 2, true,
				symbols.stream().map(s -> gap("x" + s + "y")).toArray(String[][]::new));
		Room russian = anotherRoom(english, "ru", null);
		UUID ru = insert(russian, 1, true, gap("-5"), gap("0,5"), gap("№ 5"), gap("стр. 5"));
		TestClient student = loggedInAs(ANNA);
		String[] numberAnswer = answer("(-5).", "(.5)", "(-.5)", "(0,5),", "1,000!", "«10:30»", "wait...5", "p.5");
		String[] ruAnswer = answer("\u22125.", "0.5;", "(№ 5)", "стр.5");

		// when the student submits the first answers, then the answers with one gap changed, each as a first answer
		Sent numbersRight = sendFirst(student, english, "numbers", numbers, numberAnswer);
		Sent symbolsRight = sendFirst(student, english, "symbols", symbolItem, symbolAnswers);
		Sent ruRight = sendFirst(student, russian, "ru numbers", ru, ruAnswer);
		List<Sent> wrong = new ArrayList<>();
		for (int i = 0; i < symbols.size(); i++) {
			wrong.add(sendFirst(student, english, "symbol " + symbols.get(i), symbolItem,
					changed(symbolAnswers, i, "x y")));
		}
		String[] numberChanges = { "5", "5", "-5", "05", "1000", "10 30" };
		for (int i = 0; i < numberChanges.length; i++) {
			wrong.add(sendFirst(student, english, "numbers", numbers, changed(numberAnswer, i, numberChanges[i])));
		}
		String[] ruChanges = { "5", "05", "5" };
		for (int i = 0; i < ruChanges.length; i++) {
			wrong.add(sendFirst(student, russian, "ru numbers", ru, changed(ruAnswer, i, ruChanges[i])));
		}
		wrong.add(sendFirst(student, english, "numbers", numbers, changed(numberAnswer, 3, "0 5")));
		wrong.add(sendFirst(student, english, "numbers", numbers, changed(numberAnswer, 4, "1 000")));
		wrong.add(sendFirst(student, russian, "ru numbers", ru, changed(ruAnswer, 1, "0 5")));

		// then the first submit to each item is correct and every submit with a changed gap is wrong
		List<Executable> checks = new ArrayList<>(
				List.of(is("correct", numbersRight), is("correct", symbolsRight), is("correct", ruRight)));
		checks.addAll(all("wrong", wrong));
		assertAll(checks);
	}

	@Test
	@DisplayName("[item-gap-fill/R3-S7] Each ignored character is a space, and a text is never emptied")
	void eachIgnoredCharacterIsASpaceAndATextIsNeverEmptied() {
		// given flagged items in an open English lesson
		Room room = room("en", null);
		UUID oneTwo = insert(room, 1, true, gap("one two"));
		UUID yesNo = insert(room, 2, true, gap("yes,no"));
		UUID eg = insert(room, 3, true, gap("e.g."));
		UUID in = insert(room, 4, true, gap("in"));
		UUID marks = insert(room, 5, true, gap("!"), gap("?"), gap("«»"));
		TestClient student = loggedInAs(ANNA);

		// when the student submits each character, the spacing variants, and then the four wrong answers, each as a first answer
		List<Sent> right = new ArrayList<>();
		for (char c : ".,;:!?…¿¡\"()[]{}‚‹›‒―«»“”„".toCharArray()) {
			right.add(sendFirst(student, room, "one two with U+" + Integer.toHexString(c), oneTwo, "one" + c + "two"));
		}
		right.add(sendFirst(student, room, "yes,no", yesNo, "yes no"));
		right.add(sendFirst(student, room, "yes,no", yesNo, "yes , no"));
		right.add(sendFirst(student, room, "e.g.", eg, "e g"));
		right.add(sendFirst(student, room, "in", in, "in ."));
		right.add(sendFirst(student, room, "in", in, "( in )"));
		right.add(sendFirst(student, room, "! ? «»", marks, "!", "?", "\"\""));
		List<Sent> wrong = List.of(
				sendFirst(student, room, "yes,no", yesNo, "yesno"),
				sendFirst(student, room, "e.g.", eg, "eg"),
				sendFirst(student, room, "! ? «»", marks, "?", "?", "«»"),
				sendFirst(student, room, "! ? «»", marks, "!", "?", ""));

		// then every submit before "yesno" is correct and the last four are wrong
		List<Executable> checks = new ArrayList<>(all("correct", right));
		checks.addAll(all("wrong", wrong));
		assertAll(checks);
	}

	@Test
	@DisplayName("[item-gap-fill/R3-S9] The student does not see the flag, and a flag edit keeps the stored result until the next submit")
	void theStudentDoesNotSeeTheFlagAndAFlagEditKeepsTheStoredResult() {
		// given teacher A and a student with an open lesson holding a flagged item with two gaps
		Room room = room("en", null);
		String[][] gaps = { gap("Yes, sir."), gap("cat") };
		UUID item = insert(room, 1, true, gaps);
		TestClient student = loggedInAs(ANNA);
		TestClient teacher = loggedInAs("a@example.com");
		String answers = "/api/student/courses/" + room.course() + "/lessons/" + room.lesson() + "/answers";

		// when the student reads, submits, the teacher turns the flag off, both read and the student submits again
		Response lesson = read(student, room.course(), room.lesson());
		Sent wrongSubmit = send(student, room, "flagged", item, "yes sir", "dog");
		Response firstRead = student.get(answers);
		Sent rightSubmit = send(student, room, "flagged", item, "yes sir", "cat");
		Map<String, Object> off = new LinkedHashMap<>(gapFillPayload(gaps));
		off.put("ignorePunctuation", false);
		Response edit = teacher.patch(itemUrl(room.course(), room.lesson(), room.part(), item),
				Map.of("version", 1, "payload", off));
		Response afterEdit = student.get(answers);
		Response teacherRead = teacher.get("/api/teacher/courses/" + room.course() + "/students/" + room.student()
				+ "/lessons/" + room.lesson() + "/answers");
		Sent resubmit = send(student, room, "flag turned off", item, "yes sir", "cat");
		Response lastRead = student.get(answers);

		// then the view hides the flag, and each read follows the flag the answer was checked with
		JsonNode view = json("{\"segments\": [{\"type\": \"text\", \"text\": \"Fill: \"}, {\"type\": \"gap\"}, "
				+ "{\"type\": \"text\", \"text\": \" /1/ \"}, {\"type\": \"gap\"}, "
				+ "{\"type\": \"text\", \"text\": \" /2/ \"}]}");
		assertAll(
				() -> assertEquals(view, tree(lesson).get("parts").get(0).get("items").get(0).get("content"),
						"lesson item payload"),
				is("wrong", wrongSubmit),
				() -> assertEquals("wrong", entry(firstRead).get("result").asString(), "first read: result"),
				() -> assertEquals(json("[\"correct\", \"wrong\"]"), entry(firstRead).get("marks"),
						"first read: marks"),
				() -> assertEquals(json("[[\"Yes, sir.\"], [\"cat\"]]"), entry(firstRead).get("acceptedAnswers"),
						"first read: acceptedAnswers"),
				is("correct", rightSubmit),
				() -> assertEquals(200, edit.statusCode(), "edit of the flag to false"),
				() -> assertKept(entry(afterEdit), "student read after the edit"),
				() -> assertKept(entry(teacherRead), "teacher read after the edit"),
				() -> assertEquals(json("true"),
						entry(teacherRead).get("item").get("payload").get("ignorePunctuation"),
						"teacher read: item.payload.ignorePunctuation"),
				is("wrong", resubmit),
				() -> assertEquals("wrong", entry(lastRead).get("result").asString(), "last read: result"),
				() -> assertEquals(json("[\"wrong\", \"correct\"]"), entry(lastRead).get("marks"),
						"last read: marks"));
	}

	private static JsonNode entry(Response response) {
		assertEquals(200, response.statusCode());
		JsonNode entries = tree(response);
		assertEquals(1, entries.size());
		return entries.get(0);
	}

	private static void assertKept(JsonNode entry, String read) {
		assertAll(read,
				() -> assertEquals("correct", entry.get("result").asString(), read + ": result"),
				() -> assertEquals(json("[\"correct\", \"correct\"]"), entry.get("marks"), read + ": marks"),
				() -> assertEquals(true, entry.get("itemChanged").asBoolean(), read + ": itemChanged"));
	}

	@Test
	@DisplayName("[item-gap-fill/R3-S10] The flag of one item changes no other item's check")
	void theFlagOfOneItemChangesNoOtherItemsCheck() {
		// given an open English lesson with a flagged gap-fill item, one without the flag and a word-box item
		Room room = room("en", null);
		UUID flagged = insert(room, 1, true, gap("wait, stop"));
		UUID plain = insert(room, 2, null, gap("wait, stop"));
		UUID box = createItem(room.teacher(), room.part(), "gap-fill-word-box", WordBoxPayloads.json(WordBoxPayloads
				.payload(WordBoxPayloads.text("Fill: "), WordBoxPayloads.gap("wait, stop"))), 3);
		TestClient student = loggedInAs(ANNA);

		// when the student submits ["wait stop"] to all three
		Sent onFlagged = send(student, room, "flagged gap-fill", flagged, "wait stop");
		Sent onPlain = send(student, room, "gap-fill without the flag", plain, "wait stop");
		Sent onBox = send(student, room, "word box", box, "wait stop");

		// then only the flagged item is correct
		assertAll(
				is("correct", onFlagged),
				is("wrong", onPlain),
				is("wrong", onBox));
	}
}
