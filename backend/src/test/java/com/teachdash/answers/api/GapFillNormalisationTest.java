package com.teachdash.answers.api;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

import com.teachdash.answers.support.GapFillNormalisationApiTest;
import com.teachdash.items.support.GapFillPayloads;
import com.teachdash.support.TestClient;

/** answers R4: the comparison after normalisation (S5 to S20). */
class GapFillNormalisationTest extends GapFillNormalisationApiTest {

	@Test
	@DisplayName("[answers/R4-S5] NFC and zero-width characters make no difference")
	void nfcAndZeroWidthCharactersMakeNoDifference() {
		// given a logged-in student with an open lesson holding an English gap-fill item with the gaps ("café") and ("cooperate"), the "é" being U+00E9
		Open open = englishItem(gap("café"), gap("cooperate"));
		TestClient student = loggedInAs(ANNA);

		// when the student submits the five answers, each as a first answer
		List<Response> responses = submitAll(student, open,
				answer("café", "cooperate"),
				answer("café", "co­operate"),
				answer("ca​fé", "coo⁠perate"),
				answer("﻿café", "coop‌erate"),
				answer("cafe", "cooperate"));

		// then the first four responses are "correct" and the last is "wrong"
		assertResults(responses, "correct", "correct", "correct", "correct", "wrong");
	}

	@Test
	@DisplayName("[answers/R4-S6] Unicode spaces count as a space and runs of spaces collapse")
	void unicodeSpacesCountAsASpaceAndRunsOfSpacesCollapse() {
		// given a logged-in student with an open lesson holding an English gap-fill item with the single gap ("ice cream")
		Open open = englishItem(gap("ice cream"));
		TestClient student = loggedInAs(ANNA);

		// when the student submits NBSP, thin space, narrow NBSP, runs with a tab, a line break and no space, each as a first answer
		List<Response> responses = submitAll(student, open,
				answer("ice cream"),
				answer("ice cream"),
				answer("ice cream"),
				answer("  ice   cream\t"),
				answer("ice\ncream"),
				answer("icecream"));

		// then the first five responses are "correct" and the last is "wrong"
		assertResults(responses, "correct", "correct", "correct", "correct", "correct", "wrong");
	}

	@Test
	@DisplayName("[answers/R4-S7] Typographic quotes, apostrophes and dashes equal the plain ones")
	void typographicQuotesApostrophesAndDashesEqualThePlainOnes() {
		// given an English gap-fill item with the gaps ("don't"), ("\"yes\"") and ("well-known")
		Open open = englishItem(gap("don't"), gap("\"yes\""), gap("well-known"));
		TestClient student = loggedInAs(ANNA);

		// when the student submits the five variants of the table, each as a first answer
		List<Response> responses = submitAll(student, open,
				answer("don’t", "«yes»", "well–known"),
				answer("don‘t", "“yes”", "well—known"),
				answer("don't", "„yes”", "well‐known"),
				answer("don’t", "\"yes\"", "well‑known"),
				answer("don't", "\"yes\"", "well−known"));

		// then all five responses are "correct"
		assertResults(responses, "correct", "correct", "correct", "correct", "correct");
	}

	@Test
	@DisplayName("[answers/R4-S8] Trailing end-of-answer punctuation is ignored and inner punctuation is not")
	void trailingEndOfAnswerPunctuationIsIgnoredAndInnerPunctuationIsNot() {
		// given an English gap-fill item with the gaps ("cat"), ("etc.") and ("Mr. Smith")
		Open open = englishItem(gap("cat"), gap("etc."), gap("Mr. Smith"));
		TestClient student = loggedInAs(ANNA);

		// when the student submits the seven answers, each as a first answer
		List<Response> responses = submitAll(student, open,
				answer("cat.", "etc", "Mr. Smith!"),
				answer("cat!", "etc.", "mr. smith?"),
				answer("cat?!", "etc…", "Mr. Smith…"),
				answer("cat .", "etc", "Mr. Smith"),
				answer("cat,", "etc", "Mr. Smith"),
				answer("cat", "etc", "Mr Smith"),
				answer(".", "etc", "Mr. Smith"));

		// then the first four responses are "correct" and the last three are "wrong"
		assertResults(responses, "correct", "correct", "correct", "correct", "wrong", "wrong", "wrong");
	}

	@Test
	@DisplayName("[answers/R4-S9] An accepted answer made only of punctuation or invisible characters stays answerable")
	void anAcceptedAnswerMadeOnlyOfPunctuationOrInvisibleCharactersStaysAnswerable() {
		// given an English gap-fill item with the gaps ("!"), ("?"), ("…"), (a lone NBSP) and ("cat"), created directly
		Open open = englishItem(gap("!"), gap("?"), gap("…"), gap(" "), gap("cat"));
		TestClient student = loggedInAs(ANNA);

		// when the student submits the five answers, each as a first answer
		List<Response> responses = submitAll(student, open,
				answer("!", "?", "…", " ", "Cat."),
				answer("?", "!", "…", " ", "cat"),
				answer("!", "?", "", " ", "cat"),
				answer("!", "?", "…", "​", "cat"),
				answer("!", "?", "…", "   ", "cat"));

		// then the first response is "correct" and the other four are "wrong"
		assertResults(responses, "correct", "wrong", "wrong", "wrong", "wrong");
	}

	@Test
	@DisplayName("[answers/R4-S10] A decimal number is equal with a comma or a dot")
	void aDecimalNumberIsEqualWithACommaOrADot() {
		// given an English course with no target language, holding an item with the gaps ("0.5"), ("3,14"), ("pi is 2.72") and ("-0.5")
		Open open = courseItem("en", null, gap("0.5"), gap("3,14"), gap("pi is 2.72"), gap("-0.5"));
		TestClient student = loggedInAs(ANNA);

		// when the student submits the four answers, each as a first answer
		List<Response> responses = submitAll(student, open,
				answer("0,5", "3.14", "pi is 2,72", "-0,5"),
				answer("0.5", "3,14", "pi is 2.72", "−0,5"),
				answer("0,6", "3.14", "pi is 2,72", "-0,5"),
				answer("0,5", "3.14", "pi is 2,72", "0,5"));

		// then the first two responses are "correct" and the other two are "wrong"
		assertResults(responses, "correct", "correct", "wrong", "wrong");
	}

	@Test
	@DisplayName("[answers/R4-S11] In an English course a comma that looks like a thousands separator stays as written")
	void inAnEnglishCourseACommaThatLooksLikeAThousandsSeparatorStaysAsWritten() {
		// given an English course with no target language, holding an item with the gaps ("1,000"), ("12,345,678"), ("0,500") and ("-1,000")
		Open open = courseItem("en", null, gap("1,000"), gap("12,345,678"), gap("0,500"), gap("-1,000"));
		TestClient student = loggedInAs(ANNA);

		// when the student submits the five answers, each as a first answer
		List<Response> responses = submitAll(student, open,
				answer("1,000", "12,345,678", "0.500", "-1,000"),
				answer("1.000", "12,345,678", "0,500", "-1,000"),
				answer("1,000", "12.345.678", "0,500", "-1,000"),
				answer("1000", "12,345,678", "0,5", "-1,000"),
				answer("1,000", "12,345,678", "0,500", "-1.000"));

		// then the first response is "correct" and the other four are "wrong"
		assertResults(responses, "correct", "wrong", "wrong", "wrong", "wrong");
	}

	@Test
	@DisplayName("[answers/R4-S12] In a Russian course any comma between digits is a decimal separator")
	void inARussianCourseAnyCommaBetweenDigitsIsADecimalSeparator() {
		// given "Анна Иванова" in a course with the instruction language "ru" and no target language, with the gaps ("9,807"), ("1,000") and ("-1,000")
		Open open = openGapFillFor(createTeacher("a@example.com", TEACHER_PASSWORD), "Физика 9 класс", "ru", null,
				"Анна Иванова", ANNA, "Числа", gap("9,807"), gap("1,000"), gap("-1,000"));
		TestClient student = loggedInAs(ANNA);

		// when "Анна Иванова" submits the three answers, each as a first answer
		List<Response> responses = submitAll(student, open,
				answer("9.807", "1.000", "-1.000"),
				answer("9,807", "1,000", "-1,000"),
				answer("9.807", "1000", "-1.000"));

		// then the first two responses are "correct" and the third is "wrong"
		assertResults(responses, "correct", "correct", "wrong");
	}

	@Test
	@DisplayName("[answers/R4-S13] With two languages the thousands guard is off if either language has no guard")
	void withTwoLanguagesTheThousandsGuardIsOffIfEitherLanguageHasNoGuard() {
		// given three courses (en with ru, ru with en, en with en) of one student, each with an item with the single gap ("9,807")
		Open enRu = courseItem("en", "ru", gap("9,807"));
		Open ruEn = anotherCourseItem(enRu, "ru", "en", gap("9,807"));
		Open enEn = anotherCourseItem(enRu, "en", "en", gap("9,807"));
		TestClient student = loggedInAs(ANNA);

		// when the student submits ["9.807"] to each of the three items
		List<Response> responses = List.of(
				submit(student, enRu.course(), enRu.lesson(), enRu.item(), "9.807"),
				submit(student, ruEn.course(), ruEn.lesson(), ruEn.item(), "9.807"),
				submit(student, enEn.course(), enEn.lesson(), enEn.item(), "9.807"));

		// then the responses for the first two courses are "correct" and the response for the third is "wrong"
		assertResults(responses, "correct", "correct", "wrong");
	}

	@Test
	@DisplayName("[answers/R4-S14] A Russian item also ignores the stress mark")
	void aRussianItemAlsoIgnoresTheStressMark() {
		// given "Анна Иванова" in a course with the instruction language "ru" and no target language, with the gaps ("замок") and ("Всё")
		Open open = openGapFillFor(createTeacher("a@example.com", TEACHER_PASSWORD), "Русский язык", "ru", null,
				"Анна Иванова", ANNA, "Ударение", gap("замок"), gap("Всё"));
		TestClient student = loggedInAs(ANNA);

		// when "Анна Иванова" submits the three answers, each as a first answer
		List<Response> responses = submitAll(student, open,
				answer("за́мок", "все"),
				answer("замо́к", "ВСЁ"),
				answer("замок", "Всё."));

		// then all three responses are "correct"
		assertResults(responses, "correct", "correct", "correct");
	}

	@Test
	@DisplayName("[answers/R4-S15] The Russian rules apply only to a course with Russian as a language")
	void theRussianRulesApplyOnlyToACourseWithRussianAsALanguage() {
		// given an English course with no target language holding an item with the gaps ("ёлка") and ("замок")
		Open open = courseItem("en", null, gap("ёлка"), gap("замок"));
		TestClient student = loggedInAs(ANNA);

		// when the student submits the three answers, each as a first answer
		List<Response> responses = submitAll(student, open,
				answer("елка", "замок"),
				answer("ёлка", "за́мок"),
				answer("ЁЛКА", "Замок"));

		// then the first two responses are "wrong" and the third is "correct"
		assertResults(responses, "wrong", "wrong", "correct");
	}

	@Test
	@DisplayName("[answers/R4-S16] The rules of both course languages apply, whichever is the target")
	void theRulesOfBothCourseLanguagesApplyWhicheverIsTheTarget() {
		// given a course en with target ru holding the gaps ("ёлка") and ("Tree"), and a course ru with target en holding the gaps ("замок") and ("Tree")
		Open enRu = courseItem("en", "ru", gap("ёлка"), gap("Tree"));
		Open ruEn = anotherCourseItem(enRu, "ru", "en", gap("замок"), gap("Tree"));
		TestClient student = loggedInAs(ANNA);

		// when the student submits ["ЕЛКА", "tree."] to the first item and ["за́мок", "tree."] and ["замки", "tree."] to the second, restarting the second item between its two submits
		List<Response> responses = List.of(
				submit(student, enRu.course(), enRu.lesson(), enRu.item(), "ЕЛКА", "tree."),
				submit(student, ruEn.course(), ruEn.lesson(), ruEn.item(), "за́мок", "tree."),
				submitFirstAnswer(student, ruEn, "замки", "tree."));

		// then the first two responses are "correct" and the last is "wrong"
		assertResults(responses, "correct", "correct", "wrong");
	}

	@Test
	@DisplayName("[answers/R4-S17] Look-alikes, compatibility forms, hyphens and contractions stay different")
	void lookAlikesCompatibilityFormsHyphensAndContractionsStayDifferent() {
		// given an English gap-fill item with the gaps ("cat"), ("well-known") and ("don't")
		Open open = englishItem(gap("cat"), gap("well-known"), gap("don't"));
		TestClient student = loggedInAs(ANNA);

		// when the student submits the five answers, each as a first answer
		List<Response> responses = submitAll(student, open,
				answer("сat", "well-known", "don't"),
				answer("ｃａｔ", "well-known", "don't"),
				answer("cat", "well known", "don't"),
				answer("cat", "well-known", "dont"),
				answer("Cat", "well-known", "don’t"));

		// then the first four responses are "wrong" and the last is "correct"
		assertResults(responses, "wrong", "wrong", "wrong", "wrong", "correct");
	}

	@Test
	@DisplayName("[answers/R4-S18] Case folding is full: ß equals ss")
	void caseFoldingIsFullSharpSEqualsSs() {
		// given an English course with no target language, holding an item with the gaps ("Straße") and ("strasse")
		Open open = courseItem("en", null, gap("Straße"), gap("strasse"));
		TestClient student = loggedInAs(ANNA);

		// when the student submits the three answers, each as a first answer
		List<Response> responses = submitAll(student, open,
				answer("STRASSE", "Straße"),
				answer("strasse.", "Straße"),
				answer("strase", "strasse"));

		// then the first two responses are "correct" and the third is "wrong"
		assertResults(responses, "correct", "correct", "wrong");
	}

	@Test
	@DisplayName("[answers/R4-S19] Equal accepted answers are allowed, and the answer and the payload are stored raw")
	void equalAcceptedAnswersAreAllowedAndTheAnswerAndThePayloadAreStoredRaw() {
		// given a logged-in teacher with a part, and a student of that teacher with the lesson open
		UUID teacher = createTeacher("a@example.com", TEACHER_PASSWORD);
		UUID course = createCourse(teacher, "English B1", "en", "en");
		UUID lesson = createLesson(teacher, course, "Greetings", 1);
		UUID part = createPart(teacher, lesson, "Hello", 1);
		UUID student = assignedStudent(teacher, course, "Anna", ANNA);
		createAccess(course, student, lesson);
		TestClient teacherClient = loggedInAs("a@example.com");
		TestClient studentClient = loggedInAs(ANNA);
		Map<String, Object> payload = gapFillPayload(gap("cat", "Cat", "cat."));

		// when the teacher saves the item and the student submits ["  CAT. "] and then reads the results of the lesson
		Response created = teacherClient.post(
				"/api/teacher/courses/" + course + "/lessons/" + lesson + "/parts/" + part + "/items",
				Map.of("type", "gap-fill", "payload", payload));
		UUID item = UUID.fromString(created.path("id"));
		Response submitted = submit(studentClient, course, lesson, item, "  CAT. ");
		Response read = studentClient.get("/api/student/courses/" + course + "/lessons/" + lesson + "/answers");

		// then the item is saved with 201
		created.then().statusCode(201);
		// and the submit response is 200 with the result "correct"
		assertEquals("correct", resultOf(submitted));
		// and the stored answer is ["  CAT. "]
		assertEquals(json("[\"  CAT. \"]"), answerOf(readAnswer(student, item)));
		// and the results list shows the accepted answers ["cat", "Cat", "cat."] as saved
		read.then().statusCode(200);
		JsonNode entries = tree(read);
		assertEquals(1, entries.size());
		assertEquals(json(GapFillPayloads.json(List.of(List.of("cat", "Cat", "cat.")))),
				entries.get(0).get("acceptedAnswers"));
	}

	@Test
	@DisplayName("[answers/R4-S20] A stored result is not re-checked and a resubmit uses the normalisation")
	void aStoredResultIsNotReCheckedAndAResubmitUsesTheNormalisation() {
		// given a stored answer ["CAT"] with the result wrong for a gap-fill item with the gap ("cat")
		Open open = englishItem(gap("cat"));
		createAnswer(open.student(), open.item(), "wrong", "[\"CAT\"]");
		TestClient student = loggedInAs(ANNA);

		// when the student reads the results of the lesson and then submits ["CAT"] again
		Response read = student.get("/api/student/courses/" + open.course() + "/lessons/" + open.lesson() + "/answers");
		Response resubmitted = submit(student, open.course(), open.lesson(), open.item(), "CAT");

		// then the results list shows the result wrong before the submit
		read.then().statusCode(200);
		assertEquals("wrong", read.jsonPath().getString("[0].result"));
		// and the submit response is 200 with the result "correct"
		assertEquals("correct", resultOf(resubmitted));
		// and the stored result is correct
		assertEquals("correct", readAnswer(open.student(), open.item()).result());
	}
}
