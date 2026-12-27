package com.teachdash.answers.api;

import java.util.List;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import io.restassured.response.Response;

import com.teachdash.answers.support.GapFillNormalisationApiTest;
import com.teachdash.support.TestClient;

/** answers R5-S4: the shipped configuration, no property overrides. */
class GapFillShippedConfigTest extends GapFillNormalisationApiTest {

	@Test
	@DisplayName("[answers/R5-S4] A language with no entry gets the base rules only")
	void aLanguageWithNoEntryGetsTheBaseRulesOnly() {
		// given the shipped configuration (no entry for de), and an open lesson in a course with the instruction language "de" and no target language, holding an item with the gaps ("елка") and ("Moskau")
		Open open = courseItem("de", null, gap("елка"), gap("Moskau"));
		TestClient student = loggedInAs(ANNA);

		// when the student submits ["ЕЛКА", "moskau"] and ["ёлка", "moskau"], each as a first answer
		List<Response> responses = submitAll(student, open,
				answer("ЕЛКА", "moskau"),
				answer("ёлка", "moskau"));

		// then the first response is "correct" and the second is "wrong"
		assertResults(responses, "correct", "wrong");
	}
}
