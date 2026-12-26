package com.teachdash.imports.support;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.teachdash.llm.LlmRequest;

import io.restassured.response.Response;

/**
 * Base of the tests of the exercise extractors (content-import R9, R10): scripted answers, the outcome with the number of
 * provider requests, and the round trip from a draft to an item. Every call here resets the fake provider, so a request
 * count is that of one extraction.
 */
public abstract class ImportExtractDraftTest extends ImportExtractApiTest {

	protected static final String INVALID_ONCE = "422 EXTRACTION_INVALID after 1";

	protected static final String INVALID_TWICE = "422 EXTRACTION_INVALID after 2";

	protected static final String OK_ONCE = "200 after 1";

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

	/** An answer of status ok, answerSource "page", with this item. */
	protected static String raw(Map<String, ?> item) {
		return answer(item, "page");
	}

	/** A copy of the item with an unknown key {@code number} on it and on every entry in its lists. */
	protected static Map<String, Object> numbered(Map<String, ?> item) {
		Map<String, Object> copy = new LinkedHashMap<>();
		item.forEach((key, value) -> copy.put(key,
				value instanceof List<?> list ? list.stream().map(ImportExtractDraftTest::numberedEntry).toList()
						: value));
		copy.put("number", 1);
		return copy;
	}

	@SuppressWarnings("unchecked")
	private static Object numberedEntry(Object entry) {
		return entry instanceof Map<?, ?> map ? numbered((Map<String, ?>) map) : entry;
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
		return posted(a, itemsPath(a, course), course, type, answer);
	}

	/** As {@link #roundTrip}, into a lesson part that exists already: a course has one {@link #itemsPath}. */
	protected Draft posted(Scene a, String items, UUID course, String type, String answer) {
		Draft draft = draft(a, course, type, answer);
		Map<String, Object> payload = draft.payload() == null ? Map.of() : draft.payload();
		int created = a.client()
				.post(items, Map.of("type", type, "payload", payload))
				.statusCode();
		return new Draft(draft.outcome(), draft.type(), draft.answerSource(), draft.payload(), draft.requests(),
				created);
	}

	/**
	 * Reads the type list and extracts every type once with its valid answer: the list holds them and {@code theory}, each
	 * user text names its type and holds the common and its own phrases, and each system text states when
	 * {@code answerSource} is "page".
	 */
	protected void assertPrompts(Scene a, Map<String, String> valid, List<String> common,
			Map<String, List<String>> own) {
		// when
		Response listed = a.client().get(EXTRACTORS);
		Map<String, String> outcomes = new LinkedHashMap<>();
		Map<String, List<LlmRequest>> requests = new LinkedHashMap<>();
		valid.forEach((type, answer) -> {
			Response response = extract(a, a.course(), type, answer);
			outcomes.put(type, outcome(response));
			requests.put(type, llm.requests());
		});

		// then
		assertAll(
				() -> {
					assertEquals("200", outcome(listed), listed.asString());
					List<String> types = listed.jsonPath().getList("types", String.class);
					assertTrue(types.containsAll(valid.keySet()) && types.contains("theory"), types.toString());
				},
				() -> assertAll(valid.keySet().stream().map(type -> () -> {
					assertEquals("200", outcomes.get(type), type);
					assertEquals(1, requests.get(type).size(), type);
					LlmRequest request = requests.get(type).get(0);
					assertTrue(request.userText().contains("Item type: " + type + "\n"), request.userText());
					List<String> missing = new ArrayList<>();
					common.stream().filter(phrase -> !request.userText().contains(phrase)).forEach(missing::add);
					own.get(type)
							.stream()
							.filter(phrase -> !request.userText().contains(phrase))
							.forEach(missing::add);
					for (String phrase : List.of("prints the solution of every part", "are not a solution",
							"Use \"page\" only when")) {
						if (!request.systemText().contains(phrase)) {
							missing.add("system: " + phrase);
						}
					}
					assertEquals(List.of(), missing, type);
				})));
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
