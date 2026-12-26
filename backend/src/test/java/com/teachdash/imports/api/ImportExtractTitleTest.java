package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;

import tools.jackson.databind.json.JsonMapper;

import com.teachdash.imports.api.dto.ExtractResponse;
import com.teachdash.imports.domain.extract.ExtractionAnswer;
import com.teachdash.imports.support.ImportExtractDraftTest;
import com.teachdash.imports.support.TestNoteExtractorConfig;
import com.teachdash.llm.LlmRequest;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.classic.spi.ThrowableProxyUtil;
import ch.qos.logback.core.read.ListAppender;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Tag;
import io.restassured.response.Response;

/** content-import R23: the task line of an exercise becomes the title of the draft. */
@Import(TestNoteExtractorConfig.class)
class ImportExtractTitleTest extends ImportExtractDraftTest {

	private static final JsonMapper JSON = JsonMapper.builder().build();

	private static final Map<String, Object> GAPS = Map.of("pieces", List.of(
			Map.of("text", "The baker bakes "),
			Map.of("answers", List.of("bread")),
			Map.of("text", " every morning.")));

	private static final Map<String, Object> GAPS_PAYLOAD = Map.of("segments", List.of(
			Map.of("type", "text", "text", "The baker bakes "),
			Map.of("type", "gap", "answers", List.of("bread")),
			Map.of("type", "text", "text", " every morning.")));

	private static final Map<String, Object> STATEMENTS = Map.of("allowNotStated", true, "statements", List.of(
			Map.of("text", "The bakery sells shoes.", "answer", "false"),
			Map.of("text", "The baker gets up early.", "answer", "true")));

	private static final Map<String, Object> PAIRS = Map.of("pairs", List.of(
			Map.of("left", "flour", "right", "dough"),
			Map.of("left", "oven", "right", "bread")));

	@Autowired
	private MeterRegistry meters;

	/** A valid answer of each type with answers, and of theory. */
	private static Map<String, String> validAnswers() {
		Map<String, String> answers = new LinkedHashMap<>();
		answers.put("gap-fill", raw(GAPS));
		answers.put("gap-fill-word-box", raw(Map.of("extraWords", List.of(), "pieces", List.of(
				Map.of("text", "A "), Map.of("answer", "loaf")))));
		answers.put("dropdown", raw(Map.of("pieces", List.of(
				Map.of("text", "The baker "),
				Map.of("options", List.of("sleeps", "bakes"), "correct", "bakes")))));
		answers.put("test", raw(Map.of("questions", List.of(Map.of("text", "What does a baker bake?", "options",
				List.of(Map.of("text", "bread", "correct", true), Map.of("text", "shoes", "correct", false)))))));
		answers.put("true-false", raw(STATEMENTS));
		answers.put("matching", raw(PAIRS));
		answers.put("test-note", raw(Map.of("note", "Early bread.")));
		answers.put("theory", theory("The bakery opens at seven."));
		return answers;
	}

	@Test
	@DisplayName("[content-import/R23-S1] A type with answers is asked for the task line, theory is not")
	void aTypeWithAnswersIsAskedForTheTaskLineTheoryIsNot() {
		// given teacher A with an en course with target en, a ru course and a valid answer of every type
		Scene a = scene("a@example.com");
		Map<String, UUID> courses = new LinkedHashMap<>();
		courses.put("en", createCourse(a.teacherId(), "Reading", "en", "en"));
		courses.put("ru", createCourse(a.teacherId(), "Чтение", "ru", null));
		List<String> phrases = List.of(
				"the task printed above or before the exercise",
				"copied whole as plain text with no Markdown",
				"without its number, in the language it is printed in",
				"\"\" when the page prints none",
				"never one you make up",
				"never a reading passage, an example or an answer",
				"do not repeat it inside \"item\"",
				"unless a rule above makes it the \"text\" of a question");

		// when
		Map<String, String> outcomes = new LinkedHashMap<>();
		Map<String, List<LlmRequest>> requests = new LinkedHashMap<>();
		courses.forEach((language, course) -> validAnswers().forEach((type, answer) -> {
			Response response = extract(a, course, type, answer);
			outcomes.put(type + " " + language, outcome(response));
			requests.put(type + " " + language, llm.requests());
		}));

		// then
		Map<String, String> expected = new LinkedHashMap<>();
		Map<String, String> actual = new LinkedHashMap<>();
		requests.forEach((label, sent) -> {
			assertEquals("200", outcomes.get(label), label);
			assertEquals(1, sent.size(), label);
			LlmRequest request = sent.get(0);
			String texts = (request.systemText() + " " + request.userText()).replaceAll("\\s+", " ");
			if (label.startsWith("theory ")) {
				expected.put(label, "holds the key: false");
				actual.put(label, "holds the key: " + texts.contains("\"instruction\""));
				return;
			}
			String shape = request.systemText()
					.lines()
					.filter(line -> line.contains("{\"status\""))
					.findFirst()
					.orElse("no shape line");
			expected.put(label, "key in shape: true, missing []");
			actual.put(label, "key in shape: " + shape.contains("\"instruction\"") + ", missing "
					+ phrases.stream().filter(phrase -> !texts.contains(phrase)).toList());
		});
		assertEquals(16, actual.size());
		assertEquals(expected, actual);
	}

	/** What one extraction gave; the keys of the body are sorted. */
	private record Titled(
			String outcome,
			Set<String> keys,
			String cacheControl,
			String title,
			String answerSource,
			Map<String, Object> payload) {
	}

	private Titled titled(Scene a, UUID course, String type, String answer) {
		Response response = extract(a, course, type, answer);
		Map<String, Object> body = response.jsonPath().getMap("$");
		return new Titled(outcome(response), body.keySet(), response.header("Cache-Control"),
				(String) body.get("title"), (String) body.get("answerSource"), response.jsonPath().getMap("payload"));
	}

	private static Titled expected(String title, String answerSource, Map<String, Object> payload) {
		return new Titled("200", Set.of("type", "payload", "answerSource", "title"), "no-store", title,
				answerSource, payload);
	}

	@Test
	@DisplayName("[content-import/R23-S2] The draft of a region carries the task line as its title")
	void theDraftOfARegionCarriesTheTaskLineAsItsTitle() {
		// given teacher A with an en course with target en, a ru course and answers about an invented bakery
		Scene a = scene("a@example.com");
		UUID en = createCourse(a.teacherId(), "Reading", "en", "en");
		UUID ru = createCourse(a.teacherId(), "Чтение", "ru", null);
		String gaps = "Complete the sentences about the bakery.";
		String statements = "Отметьте верные утверждения.";
		String other = "Вставьте пропущенные слова.";
		String pairs = "Match $x^2$ with its **name**.";

		// when
		Map<String, Titled> actual = new LinkedHashMap<>();
		actual.put("gap fill", titled(a, en, "gap-fill", instructed(GAPS, "page", gaps)));
		actual.put("true or false", titled(a, en, "true-false", instructed(STATEMENTS, "suggested", statements)));
		actual.put("gap fill, ru course", titled(a, ru, "gap-fill", instructed(GAPS, "page", other)));
		actual.put("matching", titled(a, en, "matching", instructed(PAIRS, "page", pairs)));

		// then
		Map<String, Titled> expected = new LinkedHashMap<>();
		expected.put("gap fill", expected(gaps, "page", GAPS_PAYLOAD));
		expected.put("true or false", expected(statements, "suggested", STATEMENTS));
		expected.put("gap fill, ru course", expected(other, "page", GAPS_PAYLOAD));
		expected.put("matching", expected(pairs, "page", PAIRS));
		assertEquals(expected, actual);
	}

	/** A gap fill answer whose {@code instruction} is this JSON text, written as it is; null leaves the key out. */
	private static String gapsWith(String instructionJson) {
		return "{\"status\":\"ok\",\"answerSource\":\"page\","
				+ (instructionJson == null ? "" : "\"instruction\":" + instructionJson + ",")
				+ "\"item\":" + json(GAPS) + "}";
	}

	@Test
	@DisplayName("[content-import/R23-S3] A missing or unusable task line keeps the good answer")
	void aMissingOrUnusableTaskLineKeepsTheGoodAnswer() {
		// given gap fill answers that differ only in instruction, each written as JSON text
		Scene a = scene("a@example.com");
		Map<String, String> values = new LinkedHashMap<>();
		values.put("missing", null);
		values.put("null", "null");
		values.put("5", "5");
		values.put("true", "true");
		values.put("an array", "[\"Read the text.\"]");
		values.put("an object", "{\"text\":\"Read the text.\"}");
		values.put("\"\"", "\"\"");
		values.put("three spaces", "\"   \"");
		values.put("!!!", "\"!!!\"");
		values.put("a tab inside", "\"Read\\tthe text.\"");
		values.put("a backspace", "\"Read\\bthe text.\"");
		values.put("a CR alone", "\"Read\\rthe text.\"");
		values.put("U+0000", "\"Read\\u0000the text.\"");
		values.put("a lone surrogate", "\"Read \\ud83d the text.\"");
		values.put("a zero-width space", "\"Read\\u200bthe text.\"");
		values.put("U+2028", "\"Read\\u2028the text.\"");
		values.put("U+2029", "\"Read\\u2029the text.\"");

		// when
		Map<String, String> actual = new LinkedHashMap<>();
		values.forEach((label, value) -> {
			Response response = extract(a, a.course(), "gap-fill", gapsWith(value));
			Map<String, Object> body = response.jsonPath().getMap("$");
			actual.put(label, outcome(response) + " after " + llm.requests().size() + " title present "
					+ body.containsKey("title") + " null " + (body.get("title") == null) + " "
					+ body.get("answerSource") + " "
					+ response.jsonPath().getMap("payload").equals(GAPS_PAYLOAD));
		});

		// then
		Map<String, String> expected = new LinkedHashMap<>();
		values.keySet().forEach(label -> expected.put(label, "200 after 1 title present true null true page true"));
		assertEquals(expected, actual);
	}

	@Test
	@DisplayName("[content-import/R23-S5] Line breaks become spaces and the ends are trimmed")
	void lineBreaksBecomeSpacesAndTheEndsAreTrimmed() {
		// given gap fill answers with task lines to tidy
		Scene a = scene("a@example.com");
		Map<String, String> values = new LinkedHashMap<>();
		values.put("a", "  Read the text.  ");
		values.put("b", "Read the text\nand answer.");
		values.put("c", "Прочитайте \r\n \r\n и ответьте.");
		values.put("d", "\u200BRead.\u200B\u00A0");

		// when
		Map<String, String> actual = new LinkedHashMap<>();
		values.forEach((label, value) -> {
			Response response = extract(a, a.course(), "gap-fill", instructed(GAPS, "page", value));
			actual.put(label, outcome(response) + " " + response.jsonPath().getString("title"));
		});

		// then
		Map<String, String> expected = new LinkedHashMap<>();
		expected.put("a", "200 Read the text.");
		expected.put("b", "200 Read the text and answer.");
		expected.put("c", "200 Прочитайте и ответьте.");
		expected.put("d", "200 Read.");
		assertEquals(expected, actual);
	}

	/** One case of R23-S6: the instruction, its length in UTF-16 units and the expected title. */
	private record Long200(
			String instruction,
			int units,
			String title) {
	}

	@Test
	@DisplayName("[content-import/R23-S6] A title over 200 units is cut, visibly")
	void aTitleOver200UnitsIsCutVisibly() {
		// given gap fill answers with long instructions, and a lesson part for the items
		Scene a = scene("a@example.com");
		String items = itemsPath(a, a.course());
		String a190 = "a".repeat(190);
		Map<String, Long200> cases = new LinkedHashMap<>();
		cases.put("a", new Long200("a".repeat(200), 200, "a".repeat(200)));
		cases.put("b", new Long200(a190 + " " + "b".repeat(10), 201, a190 + "…"));
		cases.put("c", new Long200(a190 + "  " + "b".repeat(9), 201, a190 + "…"));
		cases.put("d", new Long200("a".repeat(198) + " bb", 201, "a".repeat(198) + "…"));
		cases.put("e", new Long200("a".repeat(199) + " b", 201, "a".repeat(199) + "…"));
		cases.put("f", new Long200("a".repeat(100) + "\u00A0" + "b".repeat(100), 201,
				"a".repeat(100) + "\u00A0" + "b".repeat(98) + "…"));
		cases.put("g", new Long200("a".repeat(198) + "\uD83D\uDE00" + "bb", 202, "a".repeat(198) + "…"));
		cases.put("h", new Long200("a".repeat(197) + "\uD83D\uDE00" + "bb", 201,
				"a".repeat(197) + "\uD83D\uDE00" + "…"));
		cases.put("i", new Long200("я".repeat(201), 201, "я".repeat(199) + "…"));
		cases.put("j", new Long200("— " + "a".repeat(200), 202, "— " + "a".repeat(197) + "…"));
		cases.put("k", new Long200("!".repeat(200) + " a", 202, null));
		cases.put("l", new Long200("a".repeat(100) + "\r\n" + "a".repeat(99), 201,
				"a".repeat(100) + " " + "a".repeat(99)));
		cases.forEach((label, c) -> assertEquals(c.units(), c.instruction().length(), "length of " + label));

		// when
		Map<String, String> actual = new LinkedHashMap<>();
		cases.forEach((label, c) -> {
			Response response = extract(a, a.course(), "gap-fill", instructed(GAPS, "page", c.instruction()));
			String title = response.jsonPath().getString("title");
			String result = outcome(response) + " after " + llm.requests().size() + " title " + title;
			if (title != null) {
				Response created = a.client()
						.post(items, Map.of("type", "gap-fill", "payload", response.jsonPath().getMap("payload"),
								"title", title));
				result += " created " + created.statusCode() + " " + created.jsonPath().getString("title");
			}
			actual.put(label, result);
		});

		// then
		Map<String, String> expected = new LinkedHashMap<>();
		cases.forEach((label, c) -> expected.put(label, "200 after 1 title " + c.title()
				+ (c.title() == null ? "" : " created 201 " + c.title())));
		assertEquals(expected, actual);
	}

	@Test
	@DisplayName("[content-import/R23-S7] An answer that cannot be read is still rejected as a whole")
	void anAnswerThatCannotBeReadIsStillRejectedAsAWhole() {
		// given otherwise valid gap fill answers, written as text
		Scene a = scene("a@example.com");
		Map<String, Case> cases = new LinkedHashMap<>();
		cases.put("a raw line break", new Case("gap-fill", gapsWith("\"Read\nthe text.\""), INVALID_TWICE));
		cases.put("instruction twice",
				new Case("gap-fill", gapsWith("\"Read.\",\"instruction\":\"Answer.\""), INVALID_TWICE));
		cases.put("nested 60 deep",
				new Case("gap-fill", gapsWith("[".repeat(60) + "]".repeat(60)), INVALID_TWICE));

		// when and then
		assertCases(a, cases);
	}

	/** An event as level, logger and everything it would write. */
	private static String textOf(ILoggingEvent event) {
		String text = event.getLevel() + " " + event.getLoggerName() + " " + event.getFormattedMessage() + " "
				+ event.getMDCPropertyMap() + " " + event.getKeyValuePairs();
		return event.getThrowableProxy() == null ? text
				: text + "\n" + ThrowableProxyUtil.asString(event.getThrowableProxy());
	}

	/** The request-driven code, where a line about a cut title could be written. */
	private static final List<String> REQUEST_LOGGERS = List.of("com.teachdash.imports.", "com.teachdash.llm.",
			"com.teachdash.common.");

	/** The events without what differs between two requests of the same kind: ids and durations. */
	private static List<String> comparable(List<ILoggingEvent> events) {
		Pattern volatileParts = Pattern
				.compile("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\\b\\d+ ?ms\\b");
		return events.stream()
				.filter(event -> REQUEST_LOGGERS.stream().anyMatch(event.getLoggerName()::startsWith))
				.map(event -> volatileParts.matcher(textOf(event)).replaceAll("#"))
				.sorted()
				.toList();
	}

	@Test
	@DisplayName("[content-import/R23-S8] No log, meter, error body or string form holds a region's title")
	void noLogMeterErrorBodyOrStringFormHoldsARegionsTitle() {
		// given marked task lines in a valid, a cut, a twice rejected and a refused answer, and captured logs
		Scene a = scene("a@example.com");
		String valid = "MARK-VALID-q7x";
		String cut = "MARK-CUT-q7x " + "x".repeat(250);
		String cutTitle = "MARK-CUT-q7x…";
		String rejected = "MARK-REJECTED-q7x";
		String refused = "MARK-REFUSED-q7x";
		String guessed = instructed(GAPS, "guessed", rejected);
		String textOnly = instructed(Map.of("pieces", List.of(Map.of("text", "Just text."))), "page", refused);
		Logger root = (Logger) LoggerFactory.getLogger(org.slf4j.Logger.ROOT_LOGGER_NAME);
		ListAppender<ILoggingEvent> appender = new ListAppender<>();
		appender.start();
		root.addAppender(appender);
		Response validResponse;
		Response cutResponse;
		Response rejectedResponse;
		Response refusedResponse;
		int validEnd;
		int cutEnd;
		List<ILoggingEvent> events;
		try {
			// when
			validResponse = extract(a, a.course(), "gap-fill", instructed(GAPS, "page", valid));
			validEnd = appender.list.size();
			cutResponse = extract(a, a.course(), "gap-fill", instructed(GAPS, "page", cut));
			cutEnd = appender.list.size();
			rejectedResponse = extract(a, a.course(), "gap-fill", guessed, guessed);
			refusedResponse = extract(a, a.course(), "gap-fill", textOnly);
			events = List.copyOf(appender.list);
		}
		finally {
			root.detachAppender(appender);
			appender.stop();
		}
		// string forms of records that really hold the marked titles
		List<String> forms = new ArrayList<>();
		for (String title : List.of(valid, cutTitle)) {
			forms.add(new ExtractionAnswer(ExtractionAnswer.Status.OK, "page", GAPS_PAYLOAD, 0, title).toString());
			forms.add(new ExtractResponse("gap-fill", GAPS_PAYLOAD, "page", title).toString());
		}

		// then
		List<String> places = new ArrayList<>(events.stream().map(ImportExtractTitleTest::textOf).toList());
		places.addAll(meters.getMeters()
				.stream()
				.flatMap(meter -> meter.getId().getTags().stream())
				.map(Tag::getValue)
				.toList());
		places.add(rejectedResponse.asString());
		places.add(refusedResponse.asString());
		places.addAll(forms);
		List<String> leaks = places.stream()
				.filter(place -> List.of("MARK-VALID", "MARK-CUT", "MARK-REJECTED", "MARK-REFUSED")
						.stream()
						.anyMatch(place::contains))
				.toList();
		assertAll(
				() -> assertEquals("200 " + valid,
						outcome(validResponse) + " " + validResponse.jsonPath().getString("title"), "valid"),
				() -> assertEquals("200 " + cutTitle,
						outcome(cutResponse) + " " + cutResponse.jsonPath().getString("title"), "cut"),
				() -> assertEquals("422 EXTRACTION_INVALID", outcome(rejectedResponse), "rejected"),
				() -> assertEquals("422 EXTRACTION_INVALID", outcome(refusedResponse), "refused"),
				() -> assertFalse(events.isEmpty(), "no log lines were captured"),
				() -> assertEquals(List.of(), leaks, "places that hold a marked task line"),
				// a line that records the cut would be in the second request only
				() -> assertEquals(comparable(events.subList(0, validEnd)),
						comparable(events.subList(validEnd, cutEnd)), "log lines of the cut title"));
	}
}
