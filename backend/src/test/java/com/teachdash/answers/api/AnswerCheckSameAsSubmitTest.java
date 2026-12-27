package com.teachdash.answers.api;

import static com.teachdash.items.support.ChoicePayloads.option;
import static com.teachdash.items.support.ChoicePayloads.questionWith;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import com.teachdash.answers.support.AnswerCheckApiTest;
import com.teachdash.items.support.ChoicePayloads;
import com.teachdash.items.support.DropdownPayloads;
import com.teachdash.items.support.GapFillPayloads;
import com.teachdash.items.support.LabelPicturesPayloads;
import com.teachdash.items.support.MatchingPayloads;
import com.teachdash.items.support.NumericPayloads;
import com.teachdash.items.support.ReorderPayloads;
import com.teachdash.items.support.SortPayloads;
import com.teachdash.items.support.TrueFalsePayloads;
import com.teachdash.items.support.WordBoxPayloads;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/** answers R30: the check gives what a first submit gives and what the teacher's read (R9) then shows. */
class AnswerCheckSameAsSubmitTest extends AnswerCheckApiTest {

	/** One item of the lesson and the answer checked and submitted to it. */
	private record Case(
			UUID item,
			String answer) {
	}

	/** The three responses for one item: the check, then the student's submit, then the teacher's read. */
	private record Made(
			Case tried,
			Response check,
			Response submit,
			Response read) {
	}

	/** The first item is the one of the lesson of the fixture; further ones join its part. All get maxAttempts 5. */
	private final class Lesson {

		private final Open open;

		private final List<Case> cases = new ArrayList<>();

		Lesson(String type, String title, String payload, String answer) {
			open = openRussian(type, title, payload);
			setMaxAttempts(open.item(), 5);
			cases.add(new Case(open.item(), answer));
		}

		void add(String type, String title, String payload, String answer) {
			UUID item = createItem(open.teacher(), open.part(), type, title, payload, cases.size() + 1, 1);
			setMaxAttempts(item, 5);
			cases.add(new Case(item, answer));
		}

		List<Made> checkSubmitAndRead() {
			TestClient teacher = loggedInAs("a@example.com");
			TestClient student = loggedInAs("anna.i@example.com");
			List<Made> made = new ArrayList<>();
			for (Case tried : cases) {
				Response check = check(teacher, open, tried.item(), tried.answer());
				Response submit = put(student, open, tried.item(), tried.answer());
				Response read = teacherReads(teacher, open.course(), open.student(), open.lesson());
				made.add(new Made(tried, check, submit, read));
			}
			return made;
		}
	}

	/** Every request is 200 and the check agrees with the submit and with the entry of the read. */
	private static void assertSame(Made made) {
		assertEquals(200, made.check().statusCode(), made.check().asString());
		assertEquals(200, made.submit().statusCode(), made.submit().asString());
		assertEquals(200, made.read().statusCode(), made.read().asString());
		JsonNode check = tree(made.check());
		JsonNode entry = entryOf(made);
		String of = "item answered " + made.tried().answer();
		assertEquals(tree(made.submit()).get("result"), check.get("result"), "result, " + of);
		assertTrue(entry.get("marks").isArray(), "marks of the read, " + of);
		assertEquals(entry.get("marks"), check.get("marks"), "marks, " + of);
		assertTrue(entry.get("acceptedAnswers").isArray(), "acceptedAnswers of the read, " + of);
		assertEquals(entry.get("acceptedAnswers"), check.get("acceptedAnswers"), "acceptedAnswers, " + of);
		List<JsonNode> expected = new ArrayList<>();
		for (JsonNode unit : entry.get("units")) {
			ObjectNode copy = (ObjectNode) unit.deepCopy();
			copy.remove("attempts");
			copy.remove("finished");
			expected.add(copy);
		}
		assertEquals(expected, unitsOf(check), "units, " + of);
	}

	private static JsonNode entryOf(Made made) {
		for (JsonNode entry : tree(made.read())) {
			if (made.tried().item().toString().equals(entry.get("itemId").asString())) {
				return entry;
			}
		}
		throw new AssertionError("no entry of the item in " + made.read().asString());
	}

	private static List<JsonNode> unitsOf(JsonNode response) {
		List<JsonNode> units = new ArrayList<>();
		response.get("units").forEach(units::add);
		return units;
	}

	/** The value of the property of each unit of the check, in order, as a JSON array. */
	private static JsonNode unitValues(Made made, String property) {
		assertEquals(200, made.check().statusCode(), made.check().asString());
		return json(unitsOf(tree(made.check())).stream()
				.map(unit -> unit.get(property).toString())
				.collect(Collectors.joining(",", "[", "]")));
	}

	private static JsonNode checked(Made made) {
		assertEquals(200, made.check().statusCode(), made.check().asString());
		return tree(made.check());
	}

	private static String dropdownPayload() {
		return DropdownPayloads.json(DropdownPayloads.payload(
				DropdownPayloads.text("Он "), DropdownPayloads.gap(1, "был", "была", "были"),
				DropdownPayloads.text(" и "), DropdownPayloads.gap(0, "шла", "шёл")));
	}

	private static String testPayload() {
		return ChoicePayloads.json(ChoicePayloads.payload(
				questionWith("Первый", false, option("а", false), option("б", true), option("в", false)),
				questionWith("Второй", true, option("а", true), option("б", false), option("в", true)),
				questionWith("Третий", true, option("а", false), option("б", false), option("в", false))));
	}

	private static String sortPayload() {
		return SortPayloads.json(SortPayloads.payload(
				SortPayloads.column("Живое", "кот", "пёс"), SortPayloads.column("Неживое", "стол")));
	}

	private static String labelPicturesPayload() {
		Map<String, Object> cat = LabelPicturesPayloads.picture(UUID.randomUUID(), "кот");
		cat.put("caption", "Кто это?");
		cat.put("otherAnswers", List.of("котик"));
		return LabelPicturesPayloads.json(LabelPicturesPayloads.payload("type",
				LabelPicturesPayloads.pictures(cat, LabelPicturesPayloads.picture(UUID.randomUUID(), "пёс"))));
	}

	@Test
	@DisplayName("[answers/R30-S4] For every automatically checked type the check equals a first submit")
	void forEveryAutomaticallyCheckedTypeTheCheckEqualsAFirstSubmit() {
		// given a Russian course with a student and an open lesson holding one item of each type, maxAttempts 5
		Lesson lesson = new Lesson("gap-fill", "Gaps", GapFillPayloads.json(gapFillPayload(
				gap("кот"), gap("пёс"), gap("дом"))), "[\"кот\",\"кит\",\"\"]");
		lesson.add("gap-fill-word-box", "Word box", WordBoxPayloads.json(WordBoxPayloads.payloadWith(
				WordBoxPayloads.segments(WordBoxPayloads.text("Это "), WordBoxPayloads.gap("кот"),
						WordBoxPayloads.text(", "), WordBoxPayloads.gap("пёс"), WordBoxPayloads.text(" и "),
						WordBoxPayloads.gap("лес")),
				"ёж")), "[\"пёс\",null,\"лес\"]");
		lesson.add("dropdown", "Dropdown", dropdownPayload(), "[1,null]");
		lesson.add("test", "Test", testPayload(), "[[1],null,null]");
		lesson.add("true-false", "True or false", TrueFalsePayloads.json(TrueFalsePayloads.payloadWith(true,
				TrueFalsePayloads.statement("Раз", "true"), TrueFalsePayloads.statement("Два", "false"),
				TrueFalsePayloads.statement("Три", "not-stated"))), "[\"true\",\"true\",null]");
		lesson.add("matching", "Matching", MatchingPayloads.json(MatchingPayloads.payload(
				MatchingPayloads.pair("Зверь", "ёж"), MatchingPayloads.pair("Дерево", "ёлка"),
				MatchingPayloads.pair("Здание", "дом"))), "[\"ёж\",\"дом\",null]");
		lesson.add("sort", "Sort", sortPayload(), "[[\"кот\",\"стол\"],[]]");
		lesson.add("numeric", "Numeric", NumericPayloads.json(NumericPayloads.payload(
				NumericPayloads.question("Раз", "1", "0"), NumericPayloads.question("Два", "2.5", "0"))),
				"[\"1.0\",\" \"]");
		lesson.add("reorder", "Reorder", ReorderPayloads.json(ReorderPayloads.payload("words",
				ReorderPayloads.entry("я", "иду", "домой"), ReorderPayloads.entry("он", "спит"))),
				"[[\"я\",\"иду\",\"домой\"],null]");
		lesson.add("label-pictures", "Pictures", labelPicturesPayload(), "[\"котик\",null]");

		// when for each item teacher A checks, the student submits the same answer and teacher A reads (R9)
		List<Made> made = lesson.checkSubmitAndRead();

		// then every request is 200 and the check equals the submit and the R9 entry
		List<Executable> checks = new ArrayList<>();
		List<String> attemptsMax = List.of("[5,5,5]", "[3,3,3]", "[2,1]", "[2,5,5]", "[2,2,2]", "[2,2,2]", "[1,1,1]",
				"[5,5]", "[5,5]", "[5,5]");
		for (int i = 0; i < made.size(); i++) {
			Made one = made.get(i);
			String expected = attemptsMax.get(i);
			checks.add(() -> assertSame(one));
			// and the result is wrong and the limits of the units are the given ones
			checks.add(() -> assertResult(checked(one), "wrong"));
			checks.add(() -> assertEquals(json(expected), unitValues(one, "attemptsMax")));
		}
		// and the sort lists the placed words in marks and all words in units, and the pictures their answers
		Made sort = made.get(6);
		checks.add(() -> {
			assertEquals(json("[\"correct\",\"wrong\"]"), checked(sort).get("marks"));
			assertEquals(json("[[\"Живое\"],[\"Неживое\"]]"), checked(sort).get("acceptedAnswers"));
			assertEquals(3, unitsOf(checked(sort)).size());
			assertEquals(Set.of("кот", "пёс", "стол"), unitsOf(checked(sort)).stream()
					.map(unit -> unit.get("key").asString())
					.collect(Collectors.toSet()));
		});
		checks.add(() -> assertEquals(json("[[\"кот\",\"котик\"],[\"пёс\"]]"),
				checked(made.get(9)).get("acceptedAnswers")));
		assertAll(checks);
	}

	@Test
	@DisplayName("[answers/R30-S17] An all-right answer and a partly placed sort answer equal a first submit")
	void anAllRightAnswerAndAPartlyPlacedSortAnswerEqualAFirstSubmit() {
		// given a Russian course with a student and an open lesson holding a dropdown, a test and the sorts "S", "T"
		Lesson lesson = new Lesson("dropdown", "Dropdown", dropdownPayload(), "[1,0]");
		lesson.add("test", "Test", testPayload(), "[[1],[0,2],[]]");
		lesson.add("sort", "S", sortPayload(), "[[\"кот\",\"пёс\"],[\"стол\"]]");
		lesson.add("sort", "T", sortPayload(), "[[\"кот\"],[\"стол\"]]");

		// when for each item teacher A checks, the student submits the same answer and teacher A reads (R9)
		List<Made> made = lesson.checkSubmitAndRead();

		// then every request is 200 and the check equals the submit and the R9 entry
		List<String> results = List.of("correct", "correct", "correct", "wrong");
		List<String> marks = List.of("[\"correct\",\"correct\"]", "[\"correct\",\"correct\",\"correct\"]",
				"[\"correct\",\"correct\",\"correct\"]", "[\"correct\",\"correct\"]");
		List<Executable> checks = new ArrayList<>();
		for (int i = 0; i < made.size(); i++) {
			Made one = made.get(i);
			String result = results.get(i);
			String expectedMarks = marks.get(i);
			checks.add(() -> assertSame(one));
			// and the results and the marks are the given ones
			checks.add(() -> assertResult(checked(one), result));
			checks.add(() -> assertEquals(json(expectedMarks), checked(one).get("marks")));
		}
		// and every unit is correct, except the unit "пёс" of "T", which is null
		for (Made one : made.subList(0, 3)) {
			checks.add(() -> {
				List<JsonNode> units = unitsOf(checked(one));
				assertTrue(!units.isEmpty(), "units");
				units.forEach(unit -> assertEquals(json("\"correct\""), unit.get("mark"), unit.toString()));
			});
		}
		checks.add(() -> {
			Map<String, String> byKey = new LinkedHashMap<>();
			unitsOf(checked(made.get(3)))
					.forEach(unit -> byKey.put(unit.get("key").asString(), unit.get("mark").toString()));
			assertEquals(Map.of("кот", "\"correct\"", "пёс", "null", "стол", "\"correct\""), byKey);
		});
		// and the test has its third question, whose selection is empty
		checks.add(() -> assertEquals(3, unitsOf(checked(made.get(1))).size()));
		assertAll(checks);
	}
}
