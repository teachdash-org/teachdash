package com.teachdash.answers.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;

import com.teachdash.answers.support.AnswersApiTest;
import com.teachdash.support.TestClient;

/** answers R4: the gap-fill check. */
class GapFillCheckTest extends AnswersApiTest {

	private static String resultOf(Response response) {
		response.then().statusCode(200);
		return response.jsonPath().getString("result");
	}

	@Test
	@DisplayName("[answers/R4-S1] Every gap matched by any of its accepted answers is correct")
	void everyGapMatchedByAnyOfItsAcceptedAnswersIsCorrect() {
		// given a logged-in student with an open lesson holding an English gap-fill item "The ___ sat on the ___." with the gaps ("cat", "kitty") and ("mat", "rug", "carpet")
		Open open = openGapFillFor(createTeacher("a@example.com", TEACHER_PASSWORD), "English B1", "en", "en",
				"Anna", "anna@example.com", "The ___ sat on the ___.", gap("cat", "kitty"),
				gap("mat", "rug", "carpet"));
		TestClient student = loggedInAs("anna@example.com");

		// when the student submits ["cat", "mat"], ["kitty", "carpet"], and ["kitty", "rug"], each as a first answer
		List<Response> responses = List.of(
				submitFirstAnswer(student, open, "cat", "mat"),
				submitFirstAnswer(student, open, "kitty", "carpet"),
				submitFirstAnswer(student, open, "kitty", "rug"));

		// then all three responses are 200 with the result "correct"
		for (Response response : responses) {
			assertEquals("correct", resultOf(response));
		}
	}

	@Test
	@DisplayName("[answers/R4-S2] One wrong gap, a swapped order or a blank string is wrong")
	void oneWrongGapASwappedOrderOrABlankStringIsWrong() {
		// given a logged-in student with an open lesson holding the English gap-fill item with the gaps ("cat", "kitty") and ("mat", "rug")
		Open open = openGapFillFor(createTeacher("a@example.com", TEACHER_PASSWORD), "English B1", "en", "en",
				"Anna", "anna@example.com", "The ___ sat on the ___.", gap("cat", "kitty"), gap("mat", "rug"));
		TestClient student = loggedInAs("anna@example.com");

		// when the student submits ["cat", "dog"], ["mat", "cat"], ["cat", ""], ["", ""] and ["cat", "   "], each as a first answer
		Response oneWrong = submitFirstAnswer(student, open, "cat", "dog");
		Response swapped = submitFirstAnswer(student, open, "mat", "cat");
		Response oneEmpty = submitFirstAnswer(student, open, "cat", "");
		Response allEmpty = submitFirstAnswer(student, open, "", "");
		AnswerRow afterAllEmpty = readAnswer(open.student(), open.item());
		Response oneBlank = submitFirstAnswer(student, open, "cat", "   ");

		// then the responses to ["cat", "dog"], ["mat", "cat"], ["cat", ""] and ["cat", "   "] are 200 with the result "wrong"
		for (Response response : List.of(oneWrong, swapped, oneEmpty, oneBlank)) {
			assertEquals("wrong", resultOf(response));
		}
		// and the response to ["", ""] is 200 with the result null and leaves no row
		assertNothingStored(allEmpty);
		assertNull(afterAllEmpty);
		// and the stored answer of the last submit is ["cat", "   "] with the result wrong
		AnswerRow row = readAnswer(open.student(), open.item());
		assertEquals(json("[\"cat\", \"   \"]"), answerOf(row));
		assertEquals("wrong", row.result());
	}

	@Test
	@DisplayName("[answers/R4-S3] Case and outer spaces are ignored, a split word is not")
	void caseAndOuterSpacesAreIgnoredASplitWordIsNot() {
		// given a logged-in student with an open lesson holding an English gap-fill item with the single gap ("cat")
		Open open = openGapFill("Anna", "anna@example.com", gap("cat"));
		TestClient student = loggedInAs("anna@example.com");

		// when the student submits ["Cat"], ["CAT"], [" cat"], ["cat "], ["c at"] and ["cat"], each as a first answer
		List<Response> responses = new ArrayList<>();
		for (String text : List.of("Cat", "CAT", " cat", "cat ", "c at", "cat")) {
			responses.add(submitFirstAnswer(student, open, text));
		}

		// then the responses to the first four and to the last are 200 with the result "correct" and the response to ["c at"] is 200 with the result "wrong"
		List<String> expected = List.of("correct", "correct", "correct", "correct", "wrong", "correct");
		for (int i = 0; i < expected.size(); i++) {
			assertEquals(expected.get(i), resultOf(responses.get(i)));
		}
	}

	@Test
	@DisplayName("[answers/R4-S4] A Russian item ignores ё against е and case, and still tells different words apart")
	void aRussianItemIgnoresYoAgainstYeAndCaseAndStillTellsDifferentWordsApart() {
		// given a logged-in student "Анна Иванова" assigned to a course with the instruction language "ru" and no target language, with an open lesson holding a gap-fill item "В лесу выросла ___ и ___" with the gaps ("ёлка") and ("Ёж", "ёж")
		Open open = openGapFillFor(createTeacher("a@example.com", TEACHER_PASSWORD), "Литература 9 класс", "ru", null,
				"Анна Иванова", "anna@example.com", "В лесу выросла ___ и ___", gap("ёлка"), gap("Ёж", "ёж"));
		TestClient student = loggedInAs("anna@example.com");

		// when "Анна Иванова" submits ["ёлка", "ёж"], ["елка", "ёж"], ["Ёлка", "еж"], ["ёлка ", "Ёж"], ["ЕЛКА", "ЕЖ"] and ["ёлки", "ёж"], each as a first answer
		List<Response> responses = List.of(
				submitFirstAnswer(student, open, "ёлка", "ёж"),
				submitFirstAnswer(student, open, "елка", "ёж"),
				submitFirstAnswer(student, open, "Ёлка", "еж"),
				submitFirstAnswer(student, open, "ёлка ", "Ёж"),
				submitFirstAnswer(student, open, "ЕЛКА", "ЕЖ"),
				submitFirstAnswer(student, open, "ёлки", "ёж"));

		// then the first five responses are 200 with the result "correct" and the last is 200 with the result "wrong"
		List<String> expected = List.of("correct", "correct", "correct", "correct", "correct", "wrong");
		for (int i = 0; i < expected.size(); i++) {
			assertEquals(expected.get(i), resultOf(responses.get(i)));
		}
	}
}
