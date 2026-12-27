package com.teachdash.answers.api;

import java.util.List;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

import io.restassured.response.Response;

import com.teachdash.answers.support.GapFillNormalisationApiTest;
import com.teachdash.support.TestClient;

/** answers R5-S6 and R5-S7: the locale tr for en and the rule yo-fold for fr. */
@TestPropertySource(properties = {
		"teachdash.answers.normalisation.languages.en.locale=tr",
		"teachdash.answers.normalisation.languages.fr.rules=yo-fold" })
class GapFillLocaleConfigTest extends GapFillNormalisationApiTest {

	@Test
	@DisplayName("[answers/R5-S6] The locale of the target language folds the case, else the locale of the instruction language")
	void theLocaleOfTheTargetLanguageFoldsTheCaseElseTheLocaleOfTheInstructionLanguage() {
		// given the locale tr for en and the shipped locale ru for ru, and three open lessons: ru with target en and the gap ("ısı"), ru with no target and the gap ("ısı"), en with target de and the gaps ("ısı") and ("Ada")
		Open ruEn = courseItem("ru", "en", gap("ısı"));
		Open ruOnly = anotherCourseItem(ruEn, "ru", null, gap("ısı"));
		Open enDe = anotherCourseItem(ruEn, "en", "de", gap("ısı"), gap("Ada"));
		TestClient student = loggedInAs(ANNA);

		// when the student submits ["isi"] to each of the first two items, and ["isi", "ada"] and ["ısı", "ada"] to the third, the second of the third as a first answer
		List<Response> responses = List.of(
				submit(student, ruEn.course(), ruEn.lesson(), ruEn.item(), "isi"),
				submit(student, ruOnly.course(), ruOnly.lesson(), ruOnly.item(), "isi"),
				submit(student, enDe.course(), enDe.lesson(), enDe.item(), "isi", "ada"),
				submitFirstAnswer(student, enDe, "ısı", "ada"));

		// then the results are "wrong", "correct", "wrong" and "correct"
		assertResults(responses, "wrong", "correct", "wrong", "correct");
	}

	@Test
	@DisplayName("[answers/R5-S7] With no locale configured the root locale folds the case, and an entry with rules and no locale gives its rules only")
	void withNoLocaleConfiguredTheRootLocaleFoldsTheCaseAndAnEntryWithRulesAndNoLocaleGivesItsRulesOnly() {
		// given an open lesson in a course de with target it holding the gap ("ısı"), and an open lesson in a course en with target fr holding the gaps ("елка") and ("ısı")
		Open deIt = courseItem("de", "it", gap("ısı"));
		Open enFr = anotherCourseItem(deIt, "en", "fr", gap("елка"), gap("ısı"));
		TestClient student = loggedInAs(ANNA);

		// when the student submits ["isi"] to the first item, and ["ёлка", "ısı"] and ["елка", "isi"] to the second, restarting the second item between its two submits
		List<Response> responses = List.of(
				submit(student, deIt.course(), deIt.lesson(), deIt.item(), "isi"),
				submit(student, enFr.course(), enFr.lesson(), enFr.item(), "ёлка", "ısı"),
				submitFirstAnswer(student, enFr, "елка", "isi"));

		// then the results are "correct", "correct" and "wrong"
		assertResults(responses, "correct", "correct", "wrong");
	}
}
