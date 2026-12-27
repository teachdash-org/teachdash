package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.imports.support.ImportExtractDraftTest;
import com.teachdash.llm.LlmRequest;

import io.restassured.response.Response;

/** content-import R26: drafts and prompts of the open task types, {@code free-text} and {@code voice-recording}. */
class ImportExtractOpenTypesTest extends ImportExtractDraftTest {

	private static final String FREE = "free-text";

	private static final String VOICE = "voice-recording";

	// The sentences of design.md "The exact texts" that both prompts share.

	private static final List<String> SHARED = List.of(
			"Only what is named below is left out.",
			"Begin \"prompt\" with the task line, when one is printed, as plain text with no Markdown mark and without "
					+ "the exercise number.",
			"Copy an example answer or a model text whole and keep it marked as an example: a printed sample is part "
					+ "of the task.",
			"Copy only what is printed: never write an answer of your own, and never solve, shorten or sum up "
					+ "anything.",
			"Where the page prints separate lines, such as questions, notes or an address, write a list or leave an "
					+ "empty line between them.",
			"Write a table as a Markdown table and leave its empty cells empty.",
			"Write formulas between $...$.",
			"Apart from the task line, write bold and italic print as Markdown bold and italics.",
			"Leave out lines and empty space that are only there to write an answer on, and a picture that is only "
					+ "decoration.",
			"Answer \"other_type\" when the task needs a picture, that is, it speaks about, points to or cannot be "
					+ "done without a printed photo, drawing, map, diagram, chart or graph, also when that picture is "
					+ "not in the region; when in doubt about this, answer \"other_type\".",
			"Answer \"other_type\" when the task needs a recording, also one to listen to and repeat.",
			"Answer \"other_type\" when the exercise has blanks inside sentences, or choices, pairs or statements to "
					+ "mark, also when it then asks to write or speak about them.",
			"Lines for a whole answer and the empty cells of a table to fill in own words are not such blanks, and "
					+ "choosing a topic, a question or a title to write or speak about is not such a choice.",
			"Answer \"other_type\" when a part of the task that is not left out above cannot be written as Markdown.",
			"Answer \"other_type\" when the task speaks about underlined, coloured, highlighted or crossed-out words "
					+ "or another mark that Markdown cannot show.");

	private static final String REFUSES_SPEAKING = "Answer \"other_type\" when the task only asks to speak.";

	private static final String REFUSES_WRITING = "Answer \"other_type\" when the task asks to write, also when it asks to speak too.";

	private static final List<String> FREE_ONLY = List.of(
			"This type is a task the student answers in own writing: open questions, writing, rewriting or giving an "
					+ "opinion.",
			"Copy into \"prompt\", as Markdown, everything printed for the task: the task line, its questions and "
					+ "points, notes, tables, a box of words or phrases, an example answer or model text and a reading "
					+ "passage.",
			REFUSES_SPEAKING,
			"A task that asks both to speak and to write is of this type.");

	private static final List<String> VOICE_ONLY = List.of(
			"This type is a task the student answers by speaking: to speak, discuss or describe aloud, alone or with "
					+ "a partner, or to read aloud.",
			"\"text\" is only the passage the student has to read aloud, copied whole as Markdown; leave \"text\" out "
					+ "when the task has none.",
			"Put everything else printed for the task into \"prompt\" as Markdown: the task line, its questions and "
					+ "points, notes, tables, a box of words or phrases, an example answer or model text and a passage "
					+ "that is only to be read or talked about.",
			"Do not repeat the passage of \"text\" in \"prompt\".",
			REFUSES_WRITING);

	/** The whole answer body of an extraction, with what came with it, and the status of the item create. */
	private record Answered(
			String outcome,
			Map<String, Object> body,
			String cacheControl,
			int requests,
			int created) {
	}

	private Answered answered(Scene a, String items, UUID course, String type, String answer) {
		Response response = extract(a, course, type, answer);
		int requests = llm.requests().size();
		Map<String, Object> body = response.jsonPath().getMap("$");
		Object payload = body.get("payload");
		int created = a.client()
				.post(items, Map.of("type", type, "payload", payload == null ? Map.of() : payload))
				.statusCode();
		return new Answered(outcome(response), body, response.header("Cache-Control"), requests, created);
	}

	/** A 200 with exactly these four keys, after one provider request, whose payload is saved as an item. */
	private static Answered accepted(String type, Map<String, Object> payload, String cacheControl) {
		Map<String, Object> body = new LinkedHashMap<>();
		body.put("type", type);
		body.put("payload", payload);
		body.put("answerSource", null);
		body.put("title", null);
		return new Answered("200", body, cacheControl, 1, 201);
	}

	/** A map with one value that may be null. */
	private static Map<String, Object> with(Map<String, ?> map, String key, Object value) {
		Map<String, Object> copy = new LinkedHashMap<>(map);
		copy.put(key, value);
		return copy;
	}

	@Test
	@DisplayName("[content-import/R26-S1] A teacher reads both types in the list of extractable types")
	void aTeacherReadsBothTypesInTheListOfExtractableTypes() {
		// given a logged-in teacher A
		Scene a = scene("a@example.com");

		// when
		Response listed = a.client().get(EXTRACTORS);

		// then
		assertEquals("200", outcome(listed), listed.asString());
		List<String> types = listed.jsonPath().getList("types", String.class);
		assertEquals(types.stream().sorted().toList(), types);
		assertEquals(List.of(FREE, VOICE), types.stream().filter(List.of(FREE, VOICE)::contains).toList(),
				types.toString());
	}

	@Test
	@DisplayName("[content-import/R26-S2] A free-text draft in English and Russian holds the prompt only")
	void aFreeTextDraftInEnglishAndRussianHoldsThePromptOnly() {
		// given teacher A with an en course with target en, a ru course and two answers with more than a prompt
		Scene a = scene("a@example.com");
		UUID en = createCourse(a.teacherId(), "Writing", "en", "en");
		UUID ru = createCourse(a.teacherId(), "Письмо", "ru", null);
		String english = "Write an email to your new neighbour Pia.\n\n- Where is the bakery?\n- When does it open?";
		String russian = "Напишите письмо другу о вашей ярмарке.\n\n- Где она проходит?\n- Что там продают?";
		Map<String, Object> extra = Map.of("minLength", 50, "maxLength", 500, "wordLimit", 80);
		String englishAnswer = instructed(with(extra, "prompt", english), "suggested", "Write an email.");
		String russianAnswer = instructed(with(extra, "prompt", russian), null, "Write an email.");
		String englishItems = itemsPath(a, en);
		String russianItems = itemsPath(a, ru);

		// when
		Answered first = answered(a, englishItems, en, FREE, englishAnswer);
		Answered second = answered(a, russianItems, ru, FREE, russianAnswer);

		// then
		assertAll(
				() -> assertEquals(accepted(FREE, Map.of("prompt", english), "no-store"), first, "en"),
				() -> assertEquals(accepted(FREE, Map.of("prompt", russian), "no-store"), second, "ru"));
	}

	@Test
	@DisplayName("[content-import/R26-S3] A voice-recording draft has the passage only when there is one, and always "
			+ "120 seconds")
	void aVoiceRecordingDraftHasThePassageOnlyWhenThereIsOneAndAlways120Seconds() {
		// given teacher A with an en course, a ru course and the answers (a) to (f)
		Scene a = scene("a@example.com");
		UUID ru = createCourse(a.teacherId(), "Чтение", "ru", null);
		String englishItems = itemsPath(a, a.course());
		String russianItems = itemsPath(a, ru);
		String yard = "Расскажите о вашем дворе.";
		Map<String, Object> noText = Map.of("prompt", yard);
		Map<String, String> answers = new LinkedHashMap<>();
		answers.put("a", instructed(Map.of("prompt", "Read the text aloud.", "text",
				"The old mill stands by the river.", "timeLimitSeconds", 600), "suggested", "Read aloud."));
		answers.put("b", answer(Map.of("prompt", "Прочитайте текст вслух.", "text", "Ёлка стоит у окна.",
				"speaker", "Mila"), null));
		answers.put("c", answer(with(noText, "timeLimitSeconds", 5), null));
		answers.put("d", answer(with(with(noText, "text", null), "timeLimitSeconds", "soon"), null));
		answers.put("e", answer(with(noText, "text", ""), null));
		answers.put("f", answer(with(noText, "text", "   "), null));

		// when
		Map<String, Answered> actual = new LinkedHashMap<>();
		answers.forEach((label, answer) -> actual.put(label, label.equals("a")
				? answered(a, englishItems, a.course(), VOICE, answer)
				: answered(a, russianItems, ru, VOICE, answer)));

		// then
		Map<String, Answered> expected = new LinkedHashMap<>();
		expected.put("a", accepted(VOICE, Map.of("prompt", "Read the text aloud.", "text",
				"The old mill stands by the river.", "timeLimitSeconds", 120), "no-store"));
		expected.put("b", accepted(VOICE, Map.of("prompt", "Прочитайте текст вслух.", "text", "Ёлка стоит у окна.",
				"timeLimitSeconds", 120), "no-store"));
		for (String label : List.of("c", "d", "e", "f")) {
			expected.put(label, accepted(VOICE, Map.of("prompt", yard, "timeLimitSeconds", 120),
					"no-store"));
		}
		assertEquals(expected, actual);
	}

	@Test
	@DisplayName("[content-import/R26-S4] A wrong shape, a cut answer or a text over the limit gives no draft")
	void aWrongShapeACutAnswerOrATextOverTheLimitGivesNoDraft() {
		// given teacher A with an import and a course, and the answers (a) to (e)
		Scene a = scene("a@example.com");
		Map<String, Case> refused = new LinkedHashMap<>();
		String prompt = "Talk about your garden.";
		for (String type : List.of(FREE, VOICE)) {
			// (a)
			refused.put(type + " no prompt", new Case(type, raw(Map.of("note", prompt)), INVALID_TWICE));
			Map<String, Object> wrong = new LinkedHashMap<>();
			wrong.put("null", null);
			wrong.put("a number", 5);
			wrong.put("an array", List.of(prompt));
			wrong.put("an object", Map.of("text", prompt));
			wrong.forEach((label, value) -> refused.put(type + " prompt " + label,
					new Case(type, raw(with(Map.of(), "prompt", value)), INVALID_TWICE)));
			String valid = raw(Map.of("prompt", prompt));
			refused.put(type + " half an answer",
					new Case(type, valid.substring(0, valid.length() / 2), INVALID_TWICE));
			// (c) and (d)
			refused.put(type + " prompt empty", new Case(type, raw(Map.of("prompt", "")), INVALID_ONCE));
			refused.put(type + " prompt blank", new Case(type, raw(Map.of("prompt", "   ")), INVALID_ONCE));
			refused.put(type + " prompt of 20001",
					new Case(type, raw(Map.of("prompt", "я".repeat(20001))), INVALID_ONCE));
		}
		// (b)
		Map<String, Object> wrongText = new LinkedHashMap<>();
		wrongText.put("a number", 5);
		wrongText.put("a boolean", true);
		wrongText.put("an array", List.of(prompt));
		wrongText.put("an object", Map.of("text", prompt));
		wrongText.forEach((label, value) -> refused.put(VOICE + " text " + label,
				new Case(VOICE, raw(Map.of("prompt", prompt, "text", value)), INVALID_TWICE)));
		refused.put(VOICE + " text of 20001",
				new Case(VOICE, raw(Map.of("prompt", prompt, "text", "я".repeat(20001))), INVALID_ONCE));
		// (e)
		String longest = "я".repeat(20000);
		Map<String, Map.Entry<String, Map<String, Object>>> taken = new LinkedHashMap<>();
		taken.put(FREE + " prompt of 20000", Map.entry(FREE, Map.of("prompt", longest)));
		taken.put(VOICE + " prompt of 20000",
				Map.entry(VOICE, Map.of("prompt", longest, "timeLimitSeconds", 120)));
		taken.put(VOICE + " text of 20000",
				Map.entry(VOICE, Map.of("prompt", prompt, "text", longest, "timeLimitSeconds", 120)));

		// when
		Map<String, String> expected = new LinkedHashMap<>();
		Map<String, String> actual = new LinkedHashMap<>();
		refused.forEach((label, c) -> {
			Response response = extract(a, a.course(), c.type(), c.answer(), c.answer());
			expected.put(label, c.expected());
			actual.put(label, outcome(response) + " after " + llm.requests().size());
		});
		taken.forEach((label, sent) -> {
			Map<String, Object> item = new LinkedHashMap<>(sent.getValue());
			item.remove("timeLimitSeconds");
			Response response = extract(a, a.course(), sent.getKey(), raw(item), raw(item));
			boolean whole = response.statusCode() == 200
					&& sent.getValue().equals(response.jsonPath().getMap("payload"));
			expected.put(label, OK_ONCE + ", whole payload true");
			actual.put(label, outcome(response) + " after " + llm.requests().size() + ", whole payload " + whole);
		});

		// then
		assertAll(
				() -> assertEquals(expected, actual),
				() -> assertEquals(0, countRows("items"), "items"),
				() -> assertEquals(0, countRows("media_files"), "media files"),
				() -> assertEquals(List.of(), mediaFiles()));
	}

	@Test
	@DisplayName("[content-import/R26-S5] The free-text prompt asks for the whole printed task and refuses what it "
			+ "cannot keep")
	void theFreeTextPromptAsksForTheWholePrintedTaskAndRefusesWhatItCannotKeep() {
		assertPrompt(FREE, "{\"prompt\": \"<the task as Markdown>\"}", Map.of("prompt", "Write about your street."),
				FREE_ONLY, REFUSES_WRITING);
	}

	@Test
	@DisplayName("[content-import/R26-S6] The voice-recording prompt separates the passage and refuses a writing task")
	void theVoiceRecordingPromptSeparatesThePassageAndRefusesAWritingTask() {
		assertPrompt(VOICE, "{\"prompt\": \"<the task as Markdown>\", \"text\": \"<the passage to read aloud>\"}",
				Map.of("prompt", "Talk about your street."), VOICE_ONLY, REFUSES_SPEAKING);
	}

	/**
	 * Extracts the type for an en course with target ru and for a ru course, and compares what each request lacks: the
	 * type, the shape, the shared sentences and those of the type, and that the refusal of the other type is not there.
	 */
	private void assertPrompt(String type, String shape, Map<String, Object> valid, List<String> own,
			String otherRefusal) {
		// given teacher A with an import, an en course with target ru and a ru course
		Scene a = scene("a@example.com");
		Map<String, UUID> courses = new LinkedHashMap<>();
		courses.put("en", createCourse(a.teacherId(), "Writing", "en", "ru"));
		courses.put("ru", createCourse(a.teacherId(), "Письмо", "ru", null));
		List<String> wanted = new ArrayList<>(List.of("Item type: " + type, "\"item\" must have the shape " + shape));
		wanted.addAll(own);
		wanted.addAll(SHARED);

		// when
		Map<String, String> outcomes = new LinkedHashMap<>();
		Map<String, List<LlmRequest>> requests = new LinkedHashMap<>();
		courses.forEach((language, course) -> {
			Response response = extract(a, course, type, raw(valid));
			outcomes.put(language, outcome(response));
			requests.put(language, llm.requests());
		});

		// then
		Map<String, String> expected = new LinkedHashMap<>();
		Map<String, String> actual = new LinkedHashMap<>();
		courses.keySet().forEach(language -> {
			List<LlmRequest> sent = requests.get(language);
			String user = sent.isEmpty() ? "" : sent.get(0).userText().replaceAll("\\s+", " ");
			String system = sent.isEmpty() ? "" : sent.get(0).systemText();
			expected.put(language, "200 after 1, \"instruction\" false, other refusal false, missing []");
			actual.put(language, outcomes.get(language) + " after " + sent.size() + ", \"instruction\" "
					+ (system + user).contains("\"instruction\"") + ", other refusal " + user.contains(otherRefusal)
					+ ", missing "
					+ wanted.stream().filter(sentence -> !user.contains(sentence)).toList());
		});
		assertEquals(expected, actual);
	}
}
