package com.teachdash.answers.api;

import static com.teachdash.items.support.SortPayloads.column;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.answers.support.ChoiceAnswersApiTest;
import com.teachdash.items.domain.sort.SortItemType;
import com.teachdash.items.support.SortPayloads;
import com.teachdash.media.support.LogCapture;
import com.teachdash.support.EchoCheck;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/** item-sort R3: a student answers a sort item with the words placed in each column. */
class SortAnswerTest extends ChoiceAnswersApiTest {

	private static final String SORTING = SortPayloads.json(SortPayloads.payload(
			column("Animals", "cat", "dog", "horse"), column("Fruits", "apple", "pear", "plum")));

	private static boolean logHolds(LogCapture capture, String ascii) {
		return Pattern.compile("\\b" + Pattern.quote(ascii) + "\\b").matcher(capture.text()).find();
	}

	/** The words of the first item in the order of the student view, which is the order of its units. */
	private static List<String> studentWords(TestClient student, Open open) {
		return read(student, open.course(), open.lesson()).path("parts[0].items[0].content.words");
	}

	@Test
	@DisplayName("[item-sort/R3-S1] A correct sort answer is correct, and the student reads a mark and an accepted answer per placed word")
	void aCorrectAnswerIsCorrect() {
		// given a logged-in student "Anna Smith" assigned to the course "English B1" (en, en) with a lesson open holding the sort item "Sorting", and the injected clock fixed
		Open open = openItem("sort", "Sorting", SORTING);
		TestClient anna = loggedInAs("anna@example.com");
		List<String> words = studentWords(anna, open);

		// when Anna submits every word in its column and then reads the answers of the lesson
		String answer = "[[\"horse\", \"cat\", \"dog\"], [\"plum\", \"apple\", \"pear\"]]";
		Response submitted = submitRaw(anna, open.course(), open.lesson(), open.item(), body(answer));
		Response read = studentReads(anna, open.course(), open.lesson());

		// then the sort type is checked automatically
		assertTrue(new SortItemType().autoChecked());
		// and the submit is 200 with exactly itemId, result, submittedAt, complete and units, the result "correct" and no word or title outside the units
		assertSubmitted(submitted, open.item(), "correct", completeUnits(words));
		EchoCheck.assertAbsent(bodyOutsideUnits(submitted, "key", "acceptedAnswers"), "horse", "plum", "Fruits");
		// and the read has one entry with the exact properties, a mark and an accepted answer per placed word
		JsonNode entries = okEntries(read, 1);
		assertStudentChoiceEntry(entries.get(0), open.item(), "correct", answer, false,
				"[[\"Animals\"], [\"Animals\"], [\"Animals\"], [\"Fruits\"], [\"Fruits\"], [\"Fruits\"]]",
				"[\"correct\", \"correct\", \"correct\", \"correct\", \"correct\", \"correct\"]", completeUnits(words));
	}

	@Test
	@DisplayName("[item-sort/R3-S2] A word in the wrong column is marked wrong, and an unplaced word makes the result wrong while the placed words keep their own marks")
	void aWordInTheWrongColumnIsMarkedWrong() {
		// given a logged-in student "Anna Smith" assigned to the course "English B1" (en, en) with a lesson open holding the sort item "Sorting"
		Open open = openItem("sort", "Sorting", SORTING);
		TestClient anna = loggedInAs("anna@example.com");
		List<String> words = studentWords(anna, open);

		// when Anna submits an answer with two words swapped and reads, then an answer with "plum" unplaced and reads again
		String swapped = "[[\"cat\", \"apple\"], [\"dog\", \"pear\"]]";
		Response first = submitRaw(anna, open.course(), open.lesson(), open.item(), body(swapped));
		Response firstRead = studentReads(anna, open.course(), open.lesson());
		testClock().advance(Duration.ofMinutes(1));
		String unplaced = "[[\"cat\", \"dog\", \"horse\"], [\"apple\", \"pear\"]]";
		Response second = submitRaw(anna, open.course(), open.lesson(), open.item(), body(unplaced));
		Response secondRead = studentReads(anna, open.course(), open.lesson());

		// then both submits are 200 with the result wrong
		assertResults(List.of(first, second), open.item(), List.of(partialUnits(words), partialUnits(words)), "wrong",
				"wrong");
		// and the first read has the answer as sent, a mark and an accepted answer per placed word in sent order
		JsonNode firstEntries = okEntries(firstRead, 1);
		assertStudentChoiceEntry(firstEntries.get(0), open.item(), "wrong", swapped, false,
				"[[\"Animals\"], [\"Fruits\"], [\"Animals\"], [\"Fruits\"]]",
				"[\"correct\", \"wrong\", \"wrong\", \"correct\"]", partialUnits(words));
		// and the second read has five correct marks and a later submittedAt
		JsonNode secondEntries = okEntries(secondRead, 1);
		assertStudentChoiceEntry(secondEntries.get(0), open.item(), "wrong", unplaced, false,
				"[[\"Animals\"], [\"Animals\"], [\"Animals\"], [\"Fruits\"], [\"Fruits\"]]",
				"[\"correct\", \"correct\", \"correct\", \"correct\", \"correct\"]", partialUnits(words));
		assertTrue(submittedAt(secondEntries.get(0)).isAfter(submittedAt(firstEntries.get(0))));
	}

	@Test
	@DisplayName("[item-sort/R3-S3] Nothing placed is wrong with no marks, and a null column is a column with no words")
	void nothingPlacedIsWrongWithNoMarks() {
		// given a logged-in student "Anna Smith" assigned to the course "English B1" (en, en) with a lesson open holding the sort item "Sorting"
		Open open = openItem("sort", "Sorting", SORTING);
		TestClient anna = loggedInAs("anna@example.com");
		List<String> words = studentWords(anna, open);

		// when Anna submits [[], []] and reads, then [null, null] and reads, then [null, ["apple"]] and reads
		Response first = submitRaw(anna, open.course(), open.lesson(), open.item(), body("[[], []]"));
		Response firstRead = studentReads(anna, open.course(), open.lesson());
		Response second = submitRaw(anna, open.course(), open.lesson(), open.item(), body("[null, null]"));
		Response secondRead = studentReads(anna, open.course(), open.lesson());
		long rowsAfterTheEmptySubmits = countAnswers();
		Response third = submitRaw(anna, open.course(), open.lesson(), open.item(), body("[null, [\"apple\"]]"));
		Response thirdRead = studentReads(anna, open.course(), open.lesson());

		// then the first two submits are 200 with nothing stored, leave no row, and the reads are empty lists
		assertNothingStored(first);
		assertNothingStored(second);
		assertEquals(0, rowsAfterTheEmptySubmits);
		okEntries(firstRead, 0);
		okEntries(secondRead, 0);
		// and the third is 200 with the result wrong
		assertSubmitted(third, open.item(), "wrong", partialUnits(words));
		// and its read has the answer, one mark and one accepted answer
		assertStudentChoiceEntry(okEntries(thirdRead, 1).get(0), open.item(), "wrong", "[null, [\"apple\"]]", false,
				"[[\"Fruits\"]]", "[\"correct\"]", partialUnits(words));
	}

	@Test
	@DisplayName("[item-sort/R3-S4] In a Russian course the words are compared exactly, so \"ё\" and \"е\" are different")
	void inARussianCourseTheWordsAreComparedExactly() {
		// given a logged-in student "Анна Иванова" in the course "Литература 9 класс" (ru, no target) with the sort item "Слова"
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		Open open = openItemFor(teacher, "Литература 9 класс", "ru", null, "Анна Иванова", "anna.i@example.com",
				"sort", "Слова", SortPayloads.json(SortPayloads.payload(
						column("Деревья", "ёлка", "дуб"), column("Хвоя", "елка", "Ёж", "Еж"))));
		TestClient anna = loggedInAs("anna.i@example.com");
		List<String> words = studentWords(anna, open);

		// when "Анна Иванова" submits two answers, reads, and submits a third
		Response first = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body("[[], [\"ёлка\", \"Ёж\", \"Еж\", \"дуб\", \"елка\"]]"));
		Response second = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body("[[\"ёж\"], []]"));
		Response read = studentReads(anna, open.course(), open.lesson());
		Response third = submitRaw(anna, open.course(), open.lesson(), open.item(),
				body("[[\"ёлка\", \"дуб\"], [\"Еж\", \"Ёж\", \"елка\"]]"));

		// then the first submit is 200 wrong and the second is 400 at answer[0]
		assertSubmitted(first, open.item(), "wrong", completeUnits(words));
		assertErrors(second, errors("answer[0]", "INVALID_FORMAT"));
		// and the read has the first answer with its marks and accepted answers
		assertStudentChoiceEntry(okEntries(read, 1).get(0), open.item(), "wrong",
				"[[], [\"ёлка\", \"Ёж\", \"Еж\", \"дуб\", \"елка\"]]", false,
				"[[\"Деревья\"], [\"Хвоя\"], [\"Хвоя\"], [\"Деревья\"], [\"Хвоя\"]]",
				"[\"wrong\", \"correct\", \"correct\", \"wrong\", \"correct\"]", completeUnits(words));
		// and the last submit is 200 correct
		assertSubmitted(third, open.item(), "correct", completeUnits(words));
	}

	@Test
	@DisplayName("[item-sort/R3-S5] A wrong number of columns, a non-list and a missing answer are refused")
	void aWrongNumberOfColumnsANonListAndAMissingAnswerAreRefused() {
		// given a logged-in student with an open lesson holding a sort item with two columns
		Open open = openItem("sort", "Sorting", SORTING);
		TestClient student = loggedInAs("anna@example.com");

		// when the student submits the ten bodies
		List<Response> responses = submitAll(student, open, open.item(),
				body("[[\"cat\"]]"), body("[[\"cat\"], [\"apple\"], [\"dog\"]]"), body("[]"), body("\"cat\""),
				body("5"), body("null"), "{}", "", "null", body("[[\"bird\"], [], [\"x\"]]"));

		// then the responses are 400 VALIDATION_FAILED with the errors exactly as listed
		assertRejected(responses, List.of(
				errors("answer", "TOO_SHORT"),
				errors("answer", "TOO_LONG"),
				errors("answer", "TOO_SHORT"),
				errors("answer", "INVALID_TYPE"),
				errors("answer", "INVALID_TYPE"),
				errors("answer", "REQUIRED"),
				errors("answer", "REQUIRED"),
				errors("answer", "REQUIRED"),
				errors("answer", "REQUIRED"),
				errors("answer", "TOO_LONG", "answer[0]", "INVALID_FORMAT")));
		// and answers has no row
		assertEquals(0, countAnswers());
	}

	@Test
	@DisplayName("[item-sort/R3-S6] An inner value of the wrong type, a word not in the item and a word placed twice are refused at the column without echo")
	void anInnerValueOfTheWrongTypeAWordNotInTheItemAndAWordPlacedTwiceAreRefused() {
		// given a logged-in student with an open lesson holding a sort item with two columns, no answer yet, and the log output being captured
		Open open = openItem("sort", "Sorting", SORTING);
		TestClient student = loggedInAs("anna@example.com");

		try (LogCapture capture = new LogCapture()) {
			// when the student submits the twelve bodies
			List<Response> responses = submitAll(student, open, open.item(),
					body("[\"cat\", []]"), body("[{}, 5]"), body("[[null], [\"apple\"]]"),
					body("[[\"cat\", 4], [true]]"), body("[[\"bird\"], []]"), body("[[\"Cat\"], [\" apple\"]]"),
					body("[[\"Animals\"], [\"Fruits\"]]"), body("[[\"cat\", \"dog\"], [\"cat\"]]"),
					body("[[\"cat\", \"cat\"], []]"), body("[[\"cat\"], [\"apple\", \"cat\", \"apple\"]]"),
					body("[[\"bird\", \"fish\"], [\"apple\"]]"), body("[[4, \"cat\"], [\"cat\"]]"));

			// then every response is 400 with the errors exactly as listed, without a sent value
			assertRejected(responses, List.of(
					errors("answer[0]", "INVALID_TYPE"),
					errors("answer[0]", "INVALID_TYPE", "answer[1]", "INVALID_TYPE"),
					errors("answer[0]", "INVALID_TYPE"),
					errors("answer[0]", "INVALID_TYPE", "answer[1]", "INVALID_TYPE"),
					errors("answer[0]", "INVALID_FORMAT"),
					errors("answer[0]", "INVALID_FORMAT", "answer[1]", "INVALID_FORMAT"),
					errors("answer[0]", "INVALID_FORMAT", "answer[1]", "INVALID_FORMAT"),
					errors("answer[1]", "INVALID_FORMAT"),
					errors("answer[0]", "INVALID_FORMAT"),
					errors("answer[1]", "INVALID_FORMAT"),
					errors("answer[0]", "INVALID_FORMAT"),
					errors("answer[0]", "INVALID_TYPE", "answer[1]", "INVALID_FORMAT")), "bird", "fish", "Cat");
			// and no captured log output contains a sent value that is not a word
			assertFalse(logHolds(capture, "bird"), "The log holds bird");
			assertFalse(logHolds(capture, "fish"), "The log holds fish");
			assertFalse(logHolds(capture, "Cat"), "The log holds Cat");
			// and answers has no row
			assertEquals(0, countAnswers());
		}
	}

	@Test
	@DisplayName("[item-sort/R3-S7] The marks and accepted answers come from the item as answered, after an edit")
	void theMarksAndAcceptedAnswersComeFromTheItemAsAnswered() {
		// given teacher A with the course "English B1" (en, en), Anna assigned and the sort item "Sorting" answered with [["cat", "dog"], ["apple"]]
		Open open = openItem("sort", "Sorting", SORTING);
		String answer = "[[\"cat\", \"dog\"], [\"apple\"]]";
		List<String> words = studentWords(loggedInAs("anna@example.com"), open);
		createAnswer(open.student(), open.item(), "wrong", answer);
		// and teacher A edits the item to version 2 with the title "Sorting 2" and three columns
		TestClient teacher = loggedInAs("a@example.com");
		succeeds(teacher.patch(itemUrl(open.course(), open.lesson(), open.part(), open.item()),
				editBody(1, "Sorting 2", SortPayloads.payload(
						column("Pets", "dog", "horse"), column("Food", "cat", "apple", "pear", "plum"),
						column("Other", "rock")))));
		TestClient anna = loggedInAs("anna@example.com");

		// when teacher A reads Anna's answers of the lesson and Anna reads her own
		Response teacherRead = teacherReads(teacher, open.course(), open.student(), open.lesson());
		Response studentRead = studentReads(anna, open.course(), open.lesson());

		// then the teacher's entry has the exact properties and the item as answered
		assertTeacherChoiceEntry(okEntries(teacherRead, 1).get(0), open.item(), "wrong", answer, true,
				"[[\"Animals\"], [\"Animals\"], [\"Fruits\"]]", "[\"correct\", \"correct\", \"correct\"]", "sort",
				"Sorting", json(SORTING), completeUnits(words));
		// and Anna's entry has the same marks and accepted answers from the snapshot
		assertStudentChoiceEntry(okEntries(studentRead, 1).get(0), open.item(), "wrong", answer, true,
				"[[\"Animals\"], [\"Animals\"], [\"Fruits\"]]", "[\"correct\", \"correct\", \"correct\"]",
				completeUnits(words));
	}

	@Test
	@DisplayName("[item-sort/R3-S8] A student answers only a sort item of a lesson open for them, and only their own teacher's")
	void aStudentAnswersOnlyAnItemOfAnOpenLessonOfTheirOwnTeacher() {
		// given teacher A with Anna and the lessons "Greetings" (open) and "Food" (closed), and teacher B with "Борис" and an open lesson, each with a sort item
		Access access = accessFixture("sort", SORTING);
		TestClient anna = loggedInAs("anna@example.com");
		TestClient boris = loggedInAs("boris@example.com");
		TestClient teacher = loggedInAs("a@example.com");

		// when Anna submits a valid answer to the item of "Food", to B's item with B's ids and to the item of "Greetings", "Борис" submits to A's item and teacher A submits to the item of "Greetings"
		String answer = body("[[\"cat\", \"dog\", \"horse\"], [\"apple\", \"pear\", \"plum\"]]");
		Response closedLesson = submitRaw(anna, access.a().course(), access.foodLesson(), access.foodItem(), answer);
		Response otherTeachers = submitRaw(anna, access.b().course(), access.b().lesson(), access.b().item(), answer);
		Response own = submitRaw(anna, access.a().course(), access.a().lesson(), access.a().item(), answer);
		Response otherStudent = submitRaw(boris, access.a().course(), access.a().lesson(), access.a().item(), answer);
		Response byTeacher = submitRaw(teacher, access.a().course(), access.a().lesson(), access.a().item(), answer);

		// then the refusals are as listed and answers has only Anna's row for the item of "Greetings"
		assertAccess(access, closedLesson, otherTeachers, own, otherStudent, byTeacher);

		// and teacher B reading Anna's answers of "Greetings" gets the same 404 as the first
		TestClient teacherB = loggedInAs("b@example.com");
		Response teacherBReads = teacherReads(teacherB, access.a().course(), access.a().student(), access.a().lesson());
		teacherBReads.then().statusCode(404);
		assertEquals(bodyOf(closedLesson), bodyOf(teacherBReads));
	}
}
