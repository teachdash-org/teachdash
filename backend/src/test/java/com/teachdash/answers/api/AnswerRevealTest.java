package com.teachdash.answers.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

import com.teachdash.homework.support.StudentHomeworkApiTest;
import com.teachdash.items.support.TrueFalsePayloads;
import com.teachdash.support.TestClient;

/** answers R20: the accepted answers of a limited item are shown only after a correct answer or the last attempt. */
class AnswerRevealTest extends StudentHomeworkApiTest {

	/** What an entry of the item must hold, each value as JSON text. */
	private record Expected(
			UUID item,
			String acceptedAnswers,
			String marks,
			String attempts,
			String maxAttempts) {
	}

	private static Executable entry(JsonNode entry, Expected expected) {
		return () -> assertAll(
				() -> assertEquals(json(expected.acceptedAnswers()), entry.get("acceptedAnswers"), entry.toString()),
				() -> assertEquals(json(expected.marks()), entry.get("marks"), entry.toString()),
				() -> assertEquals(json(expected.attempts()), entry.get("attempts"), entry.toString()),
				() -> assertEquals(json(expected.maxAttempts()), entry.get("maxAttempts"), entry.toString()));
	}

	/** The answer of the item in the items of a homework read. */
	private static JsonNode answerIn(JsonNode homework, UUID item) {
		for (JsonNode candidate : homework.get("items")) {
			JsonNode id = candidate.has("id") ? candidate.get("id") : candidate.get("itemId");
			if (item.toString().equals(id.asString())) {
				return candidate.get("answer");
			}
		}
		throw new IllegalStateException("No homework item " + item);
	}

	private UUID trueFalseItem(Open open, int position) {
		return createItem(open.teacher(), open.part(), "true-false",
				TrueFalsePayloads.json(TrueFalsePayloads.payload(
						TrueFalsePayloads.statement("Ёж живёт в лесу.", "true"),
						TrueFalsePayloads.statement("Ёлка — это цветок.", "false"))),
				position);
	}

	@Test
	@DisplayName("[answers/R20-S2] A correct answer or the last attempt shows them, and an item without a limit shows them as before")
	void aCorrectAnswerOrTheLastAttemptShowsThem() {
		// given limited true / false and Russian gap-fill items, a correct pair, an unlimited wrong one and a partly used one
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		Open open = openGapFillFor(teacher, "Русский язык", "ru", null, "Анна", "anna@example.com", "Ёж", gap("ёж"));
		UUID gapUsed = open.item();
		UUID gapCorrect = createGapFillItem(teacher, open.part(), "Два", 2, 1, gap("ёж"));
		UUID unlimited = createGapFillItem(teacher, open.part(), "Три", 3, 1, gap("ёж"));
		UUID partly = createGapFillItem(teacher, open.part(), "Четыре", 4, 1, gap("ёж"));
		UUID factsUsed = trueFalseItem(open, 5);
		UUID factsCorrect = trueFalseItem(open, 6);
		for (UUID item : List.of(gapUsed, gapCorrect, partly, factsUsed, factsCorrect)) {
			setMaxAttempts(item, 2);
		}
		createAnswer(open.student(), gapCorrect, "correct", "[\"ёж\"]");
		createAnswer(open.student(), factsCorrect, "correct", "[\"true\", \"false\"]");
		createAnswer(open.student(), unlimited, "wrong", "[\"нет\"]");
		createAnswer(open.student(), partly, "wrong", "[\"нет\"]");
		UUID homework = homeworkOf(teacher, open.course(), open.student(), "new", gapUsed, gapCorrect, unlimited,
				partly, factsUsed, factsCorrect);
		TestClient student = loggedInAs("anna@example.com");

		// when the student answers the first two wrong twice, with two different answers, and reads, then the homework is completed and they read again
		for (String word : List.of("не", "нет")) {
			submit(student, open.course(), open.lesson(), gapUsed, word).then().statusCode(200);
		}
		submit(student, open.course(), open.lesson(), factsUsed, "false", "true").then().statusCode(200);
		submit(student, open.course(), open.lesson(), factsUsed, "true", "true").then().statusCode(200);
		List<JsonNode> entryReads = new ArrayList<>();
		List<JsonNode> homeworkReads = new ArrayList<>();
		entryReads.add(okEntries(studentReads(student, open.course(), open.lesson()), 6));
		homeworkReads.add(okHomework(readHomework(student, homework)));
		setStatus(homework, "completed");
		entryReads.add(okEntries(studentReads(student, open.course(), open.lesson()), 6));
		homeworkReads.add(okHomework(readHomework(student, homework)));

		// then all but the partly used one show the answers and marks of the snapshot, equal in both reads
		String word = "[[\"ёж\"]]";
		String facts = "[[\"true\"], [\"false\"]]";
		List<Expected> expected = List.of(
				new Expected(gapUsed, word, "[\"wrong\"]", "2", "2"),
				new Expected(factsUsed, facts, "[\"wrong\", \"wrong\"]", "1", "2"),
				new Expected(gapCorrect, word, "[\"correct\"]", "1", "2"),
				new Expected(factsCorrect, facts, "[\"correct\", \"correct\"]", "1", "2"),
				new Expected(unlimited, word, "[\"wrong\"]", "1", "null"),
				new Expected(partly, "null", "null", "1", "2"));
		List<Executable> checks = new ArrayList<>();
		for (Expected one : expected) {
			for (int i = 0; i < 2; i++) {
				checks.add(entry(entryOf(entryReads.get(i), one.item()), one));
				checks.add(entry(answerIn(homeworkReads.get(i), one.item()), one));
			}
		}
		assertAll(checks);
	}

	@Test
	@DisplayName("[answers/R20-S3] The current limit decides at every read")
	void theCurrentLimitDecidesAtEveryRead() {
		// given a Russian item with a wrong answer of 2 attempts and a limit of 3, and a neighbour with attempts left
		UUID teacherId = createTeacher("a@example.com", TEACHER_PASSWORD);
		Open open = openGapFillFor(teacherId, "Русский язык", "ru", null, "Анна", "anna@example.com", "Лес",
				gap("ёлка"));
		UUID neighbour = createGapFillItem(teacherId, open.part(), "Дом", 2, 1, gap("дом"));
		setMaxAttempts(open.item(), 3);
		setMaxAttempts(neighbour, 3);
		createAnswer(open.student(), open.item(), "wrong", "[\"пень\"]");
		setAttempts(open.student(), open.item(), 2);
		createAnswer(open.student(), neighbour, "wrong", "[\"нет\"]");
		TestClient student = loggedInAs("anna@example.com");
		TestClient teacher = loggedInAs("a@example.com");
		String path = itemUrl(open.course(), open.lesson(), open.part(), open.item()) + "/attempts";
		List<JsonNode> reads = new ArrayList<>();
		List<Response> writes = new ArrayList<>();

		// when the student reads after nothing, 2, 4, cleared, 5 with a payload edit and 2
		reads.add(okEntries(studentReads(student, open.course(), open.lesson()), 2));
		for (String step : List.of("2", "4", "clear", "5", "2")) {
			writes.add(step.equals("clear") ? teacher.delete(path)
					: teacher.put(path, "{\"maxAttempts\": " + step + "}"));
			if (step.equals("5")) {
				editGapFill(teacher, open, 1, gap("сосна")).then().statusCode(200);
			}
			reads.add(okEntries(studentReads(student, open.course(), open.lesson()), 2));
		}

		// then each read follows the limit of that moment
		String shown = "[[\"ёлка\"]]";
		String marks = "[\"wrong\"]";
		List<Expected> expected = List.of(
				new Expected(open.item(), "null", "null", "2", "3"),
				new Expected(open.item(), shown, marks, "2", "2"),
				new Expected(open.item(), "null", "null", "2", "4"),
				new Expected(open.item(), shown, marks, "2", "null"),
				new Expected(open.item(), "null", "null", "2", "5"),
				new Expected(open.item(), shown, marks, "2", "2"));
		List<Executable> checks = new ArrayList<>();
		for (int i = 0; i < expected.size(); i++) {
			checks.add(entry(entryOf(reads.get(i), open.item()), expected.get(i)));
			checks.add(entry(entryOf(reads.get(i), neighbour), new Expected(neighbour, "null", "null", "1", "3")));
		}
		checks.add(() -> assertEquals(true, entryOf(reads.get(5), open.item()).get("itemChanged").asBoolean()));
		writes.forEach(response -> checks.add(() -> assertEquals(200, response.statusCode(), response.asString())));
		assertAll(checks);
	}

	@Test
	@DisplayName("[answers/R20-S4] The teacher always sees the answer in full")
	void theTeacherAlwaysSeesTheAnswerInFull() {
		// given a wrong answer of 1 attempt to an item with a limit of 3 and an answered voice item, both in a homework
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		UUID voice = untitledVoiceItem(open.teacher(), open.part(), 2);
		setMaxAttempts(open.item(), 3);
		createAnswer(open.student(), open.item(), "wrong", "[\"dog\"]");
		createAnswer(open.student(), voice, "unchecked", "{\"mediaId\": \"" + UUID.randomUUID() + "\"}");
		UUID homework = homeworkOf(open.teacher(), open.course(), open.student(), "on review", open.item(), voice);
		TestClient teacher = loggedInAs("a@example.com");

		// when teacher A reads the results and the homework
		JsonNode results = okEntries(teacherReads(teacher, open.course(), open.student(), open.lesson()), 2);
		Response read = teacher.get(homeworkPath(open.course(), open.student(), homework));
		read.then().statusCode(200);
		JsonNode items = tree(read);

		// then the limited entry is in full, the voice entry has 1 attempt and no limit, and both reads agree
		assertAll(
				entry(entryOf(results, open.item()),
						new Expected(open.item(), "[[\"cat\"]]", "[\"wrong\"]", "1", "3")),
				entry(entryOf(results, voice), new Expected(voice, "null", "null", "1", "null")),
				() -> assertEquals(entryOf(results, open.item()), answerIn(items, open.item())),
				() -> assertEquals(entryOf(results, voice), answerIn(items, voice)));
	}
}
