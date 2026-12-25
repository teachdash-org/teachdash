package com.teachdash.imports.support;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

import io.restassured.response.Response;

/**
 * Base of the tests of the exercise extractors (content-import R9, R10): scripted answers, the outcome with the number of
 * provider requests, and the round trip from a draft to an item. Every call here resets the fake provider, so a request
 * count is that of one extraction.
 */
public abstract class ImportExtractDraftTest extends ImportExtractApiTest {

	/** What an extraction and the creation of an item from its payload gave; the outcome comes first in a failure. */
	public record Draft(
			String outcome,
			String type,
			String answerSource,
			Map<String, Object> payload,
			int requests,
			Integer created) {
	}

	/** One refusal or limit case: the only scripted answer and the expected "outcome after n". */
	public record Case(
			String type,
			String answer,
			String expected) {
	}

	/** The draft that is accepted at once and is saved as an item. */
	protected static Draft saved(String type, String answerSource, Map<String, Object> payload) {
		return new Draft("200", type, answerSource, payload, 1, 201);
	}

	/** Extracts the whole page with the given answers queued, after a reset of the provider. */
	protected Response extract(Scene a, UUID course, String type, String... answers) {
		llm.reset();
		for (String answer : answers) {
			willAnswer(answer);
		}
		return a.client().post(a.path(), extractBody(course, FULL, type));
	}

	/** A draft without the item creation; {@code created} is null. */
	protected Draft draft(Scene a, UUID course, String type, String answer) {
		Response response = extract(a, course, type, answer);
		boolean ok = response.statusCode() == 200;
		return new Draft(
				outcome(response),
				ok ? response.jsonPath().getString("type") : null,
				ok ? response.jsonPath().getString("answerSource") : null,
				ok ? response.jsonPath().getMap("payload") : null,
				llm.requests().size(),
				null);
	}

	/** The items endpoint of a new lesson part of the course. */
	protected String itemsPath(Scene a, UUID course) {
		UUID lesson = createLesson(a.teacherId(), course, "Lesson", 1);
		UUID part = createPart(a.teacherId(), lesson, "Part", 1);
		return "/api/teacher/courses/" + course + "/lessons/" + lesson + "/parts/" + part + "/items";
	}

	/** A draft, then its payload posted as an item of the type to a new lesson part of the course. */
	protected Draft roundTrip(Scene a, UUID course, String type, String answer) {
		Draft draft = draft(a, course, type, answer);
		Map<String, Object> payload = draft.payload() == null ? Map.of() : draft.payload();
		int created = a.client()
				.post(itemsPath(a, course), Map.of("type", type, "payload", payload))
				.statusCode();
		return new Draft(draft.outcome(), draft.type(), draft.answerSource(), draft.payload(), draft.requests(),
				created);
	}

	/**
	 * Runs every case, each with its answer queued twice so that a second request shows in the count, and compares all of
	 * them at once: the failure names each case that differs.
	 */
	protected void assertCases(Scene a, Map<String, Case> cases) {
		Map<String, String> expected = new LinkedHashMap<>();
		Map<String, String> actual = new LinkedHashMap<>();
		cases.forEach((label, c) -> {
			Response response = extract(a, a.course(), c.type(), c.answer(), c.answer());
			expected.put(label, c.expected());
			actual.put(label, outcome(response) + " after " + llm.requests().size());
		});
		assertEquals(expected, actual);
	}
}
