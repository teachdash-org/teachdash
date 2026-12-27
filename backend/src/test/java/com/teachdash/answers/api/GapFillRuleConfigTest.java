package com.teachdash.answers.api;

import java.util.List;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

import io.restassured.response.Response;

import com.teachdash.answers.support.GapFillNormalisationApiTest;
import com.teachdash.support.TestClient;

/** answers R5-S5: rules added to en by configuration only. */
@TestPropertySource(properties = "teachdash.answers.normalisation.languages.en.rules=strip-stress,yo-fold")
class GapFillRuleConfigTest extends GapFillNormalisationApiTest {

	@Test
	@DisplayName("[answers/R5-S5] A rule is added to a language by configuration only")
	void aRuleIsAddedToALanguageByConfigurationOnly() {
		// given the configuration en.rules=strip-stress,yo-fold, and an open lesson in a course with the instruction language "en" and no target language, holding an item with the gap ("елка")
		Open open = courseItem("en", null, gap("елка"));
		TestClient student = loggedInAs(ANNA);

		// when the student submits ["ёлка"], ["Ёлка́"] and ["ёлки"], each as a first answer
		List<Response> responses = submitAll(student, open,
				answer("ёлка"),
				answer("Ёлка́"),
				answer("ёлки"));

		// then the first two responses are "correct" and the third is "wrong"
		assertResults(responses, "correct", "correct", "wrong");
	}
}
