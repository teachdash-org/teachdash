package com.teachdash.imports.domain.extract;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import com.teachdash.imports.support.PageAnalysisTestBase;
import com.teachdash.llm.LlmRequest;

import io.restassured.response.Response;

/** content-import R34: what the layout call says of pictures, and what the request of an open task says of them. */
class PageAnalysisPicturePromptsTest extends PageAnalysisTestBase {

	private static final String FREE = "free-text";

	private static final String VOICE = "voice-recording";

	// design.md "The layout texts, whole"

	private static final String SYSTEM_SENTENCE = "You find the exercises, text sections and pictures of a textbook "
			+ "page, each as a block.";

	private static final String TYPE_LINE = "- picture: a photo, drawing, diagram, chart, graph or map that the "
			+ "reader needs";

	private static final List<String> SENTENCES = List.of(
			"A \"picture\" is a photo, drawing, diagram, chart, graph or map that the reader needs; its "
					+ "rectangle includes its caption and labels.",
			"Do not list decoration, logos, icons, page ornaments or backgrounds that are only decoration.",
			"A text in a frame or box is not a picture, and neither is a table.",
			"Small pictures of one exercise that stand together, in a row or a grid, are one picture.",
			"List a picture also when it lies inside the rectangle of another block or behind the text of "
					+ "another block, and list it once, also when two tasks need it.",
			"A picture has no \"continues\".",
			"For every rule about covering a block or a part of one, a \"picture\" does not count: the "
					+ "rectangle of an exercise, a task or a passage may include a picture, and the picture is still "
					+ "listed.",
			"The blocks do not overlap, except that a \"picture\" may lie on, inside or behind another block.",
			"A writing or speaking task that needs a printed photo, drawing, map, diagram, chart or graph "
					+ "keeps its type, \"free-text\" or \"voice-recording\", and that photo, drawing, map, diagram, chart "
					+ "or graph is listed as a \"picture\".");

	/** What no layout text says any more. */
	private static final List<String> GONE = List.of(
			"one block for each",
			"has the type \"unknown\"; when its rectangle cannot include that picture",
			"the picture is a block of type \"unknown\"");

	// design.md "The picture variant of the open tasks"

	private static final String REFUSES_PICTURE = "Answer \"other_type\" when the task needs a picture, that is, it speaks about, points to or "
			+ "cannot be done without a printed photo, drawing, map, diagram, chart or graph, also when that "
			+ "picture is not in the region; when in doubt about this, answer \"other_type\".";

	private static final String PLACES_SENTENCE = "Pictures of the page lie at these places of the region, given in fractions of its width and "
			+ "height from the top left corner: <places>. They are already kept and are shown directly before "
			+ "the task. Leave them out of your answer: do not describe them and do not copy their labels or "
			+ "captions; text of the task that is printed over them is still copied. Answer \"other_type\" when "
			+ "the task needs a printed photo, drawing, map, diagram, chart or graph that lies in none of "
			+ "these places, also one that is not in the region; when in doubt about this, answer "
			+ "\"other_type\".";

	private static final String REFUSES_SPEAKING = "Answer \"other_type\" when the task only asks to speak.";

	private static final String REFUSES_WRITING = "Answer \"other_type\" when the task asks to write, also when it "
			+ "asks to speak too.";

	private static final String FREE_BEFORE = "This type is a task the student answers in own writing: open questions, writing, rewriting or "
			+ "giving an opinion. Copy into \"prompt\", as Markdown, everything printed for the task: the task "
			+ "line, its questions and points, notes, tables, a box of words or phrases, an example answer or "
			+ "model text and a reading passage. Only what is named below is left out. Begin \"prompt\" with the "
			+ "task line, when one is printed, as plain text with no Markdown mark and without the exercise "
			+ "number. Copy an example answer or a model text whole and keep it marked as an example: a "
			+ "printed sample is part of the task. Copy only what is printed: never write an answer of your "
			+ "own, and never solve, shorten or sum up anything. Where the page prints separate lines, such as "
			+ "questions, notes or an address, write a list or leave an empty line between them. Write a table "
			+ "as a Markdown table and leave its empty cells empty. Write formulas between $...$. Apart from "
			+ "the task line, write bold and italic print as Markdown bold and italics. Leave out lines and "
			+ "empty space that are only there to write an answer on, and a picture that is only decoration. ";

	private static final String FREE_AFTER = " Answer \"other_type\" when the task needs a recording, also one to listen to and repeat. Answer "
			+ "\"other_type\" when the exercise has blanks inside sentences, or choices, pairs or statements to "
			+ "mark, also when it then asks to write or speak about them. Lines for a whole answer and the "
			+ "empty cells of a table to fill in own words are not such blanks, and choosing a topic, a "
			+ "question or a title to write or speak about is not such a choice. Answer \"other_type\" when the "
			+ "task only asks to speak. A task that asks both to speak and to write is of this type. Answer "
			+ "\"other_type\" when a part of the task that is not left out above cannot be written as Markdown. "
			+ "Answer \"other_type\" when the task speaks about underlined, coloured, highlighted or crossed-out "
			+ "words or another mark that Markdown cannot show.";

	private static final String VOICE_BEFORE = "This type is a task the student answers by speaking: to speak, discuss or describe aloud, alone "
			+ "or with a partner, or to read aloud. \"text\" is only the passage the student has to read aloud, "
			+ "copied whole as Markdown; leave \"text\" out when the task has none. Put everything else printed "
			+ "for the task into \"prompt\" as Markdown: the task line, its questions and points, notes, tables, "
			+ "a box of words or phrases, an example answer or model text and a passage that is only to be "
			+ "read or talked about. Only what is named below is left out. Do not repeat the passage of \"text\" "
			+ "in \"prompt\". Begin \"prompt\" with the task line, when one is printed, as plain text with no "
			+ "Markdown mark and without the exercise number. Copy an example answer or a model text whole and "
			+ "keep it marked as an example: a printed sample is part of the task. Copy only what is printed: "
			+ "never write an answer of your own, and never solve, shorten or sum up anything. Where the page "
			+ "prints separate lines, such as questions, notes or an address, write a list or leave an empty "
			+ "line between them. Write a table as a Markdown table and leave its empty cells empty. Write "
			+ "formulas between $...$. Apart from the task line, write bold and italic print as Markdown bold "
			+ "and italics. Leave out lines and empty space that are only there to write an answer on, and a "
			+ "picture that is only decoration. ";

	private static final String VOICE_AFTER = " Answer \"other_type\" when the task needs a recording, also one to listen to and repeat. Answer "
			+ "\"other_type\" when the exercise has blanks inside sentences, or choices, pairs or statements to "
			+ "mark, also when it then asks to write or speak about them. Lines for a whole answer and the "
			+ "empty cells of a table to fill in own words are not such blanks, and choosing a topic, a "
			+ "question or a title to write or speak about is not such a choice. Answer \"other_type\" when the "
			+ "task asks to write, also when it asks to speak too. Answer \"other_type\" when a part of the task "
			+ "that is not left out above cannot be written as Markdown. Answer \"other_type\" when the task "
			+ "speaks about underlined, coloured, highlighted or crossed-out words or another mark that "
			+ "Markdown cannot show.";

	/** The user text of a block request of the type with this picture sentence in its prompt. */
	private static String userText(String type, String pictureSentence) {
		boolean free = type.equals(FREE);
		String schema = free ? "{\"prompt\": \"<the task as Markdown>\"}"
				: "{\"prompt\": \"<the task as Markdown>\", \"text\": \"<the passage to read aloud>\"}";
		return "Item type: " + type + "\n" + (free ? FREE_BEFORE : VOICE_BEFORE) + pictureSentence
				+ (free ? FREE_AFTER : VOICE_AFTER) + "\n\"item\" must have the shape " + schema + "\n";
	}

	private static String variant(String type, String places) {
		return userText(type, PLACES_SENTENCE.replace("<places>", places));
	}

	private static String place(String x, String y, String width, String height) {
		return "{\"x\": " + x + ", \"y\": " + y + ", \"width\": " + width + ", \"height\": " + height + "}";
	}

	@Test
	@DisplayName("[content-import/R34-S9] The layout prompt asks for pictures and lets a task keep its type")
	void theLayoutPromptAsksForPicturesAndLetsATaskKeepItsType() {
		// given teacher A with an en course and a ru course and an empty layout answer
		Scene a = scene("a@example.com");
		Map<String, UUID> courses = new LinkedHashMap<>();
		courses.put("en", a.course());
		courses.put("ru", createCourse(a.teacherId(), "Русский язык", "ru", null));

		// when the page is analysed with each course, A reads the list and posts an extract of a picture
		Map<String, Outcome> outcomes = new LinkedHashMap<>();
		Map<String, List<LlmRequest>> requests = new LinkedHashMap<>();
		courses.forEach((language, course) -> {
			llm.reset();
			willAnswer("{\"blocks\": []}");
			outcomes.put(language, analyse(a.teacherId(), a.importId(), course, new Calls()));
			requests.put(language, llm.requests());
		});
		llm.reset();
		Response listed = a.client().get(EXTRACTORS);
		Response extract = a.client().post(a.path(), extractBody(a.course(), FULL, "picture"));

		// then
		List<Executable> checks = new ArrayList<>();
		courses.keySet().forEach(language -> {
			checks.add(() -> {
				outcomes.get(language).result();
				assertEquals(1, requests.get(language).size(), language);
			});
			checks.add(() -> {
				LlmRequest request = requests.get(language).get(0);
				String system = request.systemText().replaceAll("\\s+", " ");
				assertTrue(system.contains(SYSTEM_SENTENCE), language + ": " + system);
			});
			checks.add(() -> assertTrue(requests.get(language).get(0).userText().lines().anyMatch(TYPE_LINE::equals),
					language + ": no picture line"));
			checks.add(() -> {
				String flat = requests.get(language).get(0).userText().replaceAll("\\s+", " ");
				assertEquals(List.of(), SENTENCES.stream().filter(sentence -> !flat.contains(sentence)).toList(),
						language + ": sentences missing");
			});
			checks.add(() -> {
				LlmRequest request = requests.get(language).get(0);
				String texts = (request.systemText() + " " + request.userText()).replaceAll("\\s+", " ");
				assertEquals(List.of(), GONE.stream().filter(texts::contains).toList(), language + ": old text");
			});
		});
		checks.add(() -> assertEquals("200", outcome(listed), listed.asString()));
		checks.add(() -> assertFalse(listed.jsonPath().getList("types", String.class).contains("picture"),
				listed.asString()));
		checks.add(() -> assertEquals("400 VALIDATION_FAILED [type:UNKNOWN_TYPE]", outcome(extract)));
		checks.add(() -> assertEquals(0, llm.requests().size(), "provider requests of the extract"));
		assertAll(checks);
	}

	/** The user text of the request of the block of this type, after an analysis with these entries and answers. */
	private String blockText(UUID teacher, UUID page, UUID course, String type, List<String> entries,
			List<String> answers) {
		llm.reset();
		willAnswer(layout(entries.toArray(String[]::new)));
		answers.forEach(this::willAnswer);
		Outcome outcome = analyse(teacher, page, course, new Calls());
		String found = llm.requests()
				.stream()
				.map(LlmRequest::userText)
				.filter(text -> text.startsWith("Item type: " + type + "\n"))
				.collect(Collectors.joining("\n---\n"));
		return outcome.failure() == null ? found : "analysis threw " + outcome.code() + "\n" + found;
	}

	@Test
	@DisplayName("[content-import/R34-S10] Only the request of an open task with kept pictures on it gives their "
			+ "places and lifts the refusal")
	void onlyTheRequestOfAnOpenTaskWithKeptPicturesOnItGivesTheirPlacesAndLiftsTheRefusal() {
		// given an en and a ru course, a 400 by 400 page, an open block T and the pictures of (a) to (h)
		Scene a = scene("a@example.com");
		UUID teacher = a.teacherId();
		UUID page = pageOf(teacher, 400, 400);
		UUID en = a.course();
		UUID ru = createCourse(a.teacherId(), "Русский язык", "ru", null);
		String t = "0,0,0.5,0.5";
		String lowerT = "0,0.25,0.5,0.5";
		String inside = pictureBlock("0.125,0.25,0.25,0.125");
		String ninety = pictureBlock("0.275,0.05,0.25,0.125");
		String lessThanNinety = pictureBlock("0.2775,0.05,0.25,0.125");
		String onBoth = pictureBlock("0.05,0.25,0.15,0.1");
		String above = theoryBlock("0,0.125,0.5,0.2");
		String continued = withContinues(entry(FREE, t), rectJson("0.5,0,0.5,0.25"));
		String written = answer(Map.of("prompt", "Write two sentences about the boat."), null);
		String spoken = answer(Map.of("prompt", "Расскажите, что вы видите на рисунке."), null);
		String text = theory("The harbour is small.");

		// when each is analysed, with and without its pictures, and A extracts both types in region mode
		Map<String, String> with = new LinkedHashMap<>();
		Map<String, String> without = new LinkedHashMap<>();
		with.put("a", blockText(teacher, page, en, FREE, List.of(entry(FREE, t), inside), List.of(written)));
		without.put("a", blockText(teacher, page, en, FREE, List.of(entry(FREE, t)), List.of(written)));
		with.put("b", blockText(teacher, page, ru, VOICE, List.of(entry(VOICE, t), inside, ninety), List.of(spoken)));
		without.put("b", blockText(teacher, page, ru, VOICE, List.of(entry(VOICE, t)), List.of(spoken)));
		with.put("c", blockText(teacher, page, en, FREE, List.of(entry(FREE, t), lessThanNinety), List.of(written)));
		without.put("c", without.get("a"));
		with.put("d", blockText(teacher, page, en, FREE, List.of(entry(FREE, t)), List.of(written)));
		without.put("d", without.get("a"));
		with.put("e", blockText(teacher, page, en, FREE, List.of(continued, inside), List.of(written)));
		without.put("e", blockText(teacher, page, en, FREE, List.of(continued), List.of(written)));
		with.put("f", blockText(teacher, page, en, "theory", List.of(theoryBlock(t), inside), List.of(text)));
		without.put("f", blockText(teacher, page, en, "theory", List.of(theoryBlock(t)), List.of(text)));
		with.put("g", blockText(teacher, page, en, FREE, List.of(entry(FREE, lowerT), above, onBoth),
				List.of(text, written)));
		without.put("g",
				blockText(teacher, page, en, FREE, List.of(entry(FREE, lowerT), above), List.of(text, written)));
		// T is wide and away from the corner of the page: the places are fractions of its own sides, from its own corner
		with.put("h", blockText(teacher, page, en, FREE,
				List.of(entry(FREE, "0.25,0.375,0.625,0.5"), pictureBlock("0.35,0.525,0.2,0.1")), List.of(written)));
		llm.reset();
		willAnswer(written);
		Response free = a.client().post(a.path(), extractBody(en, FULL, FREE));
		willAnswer(spoken);
		Response voice = a.client().post(a.path(), extractBody(ru, FULL, VOICE));
		List<String> region = llm.requests().stream().map(LlmRequest::userText).toList();

		// then
		String placeOfA = place("0.25", "0.50", "0.50", "0.25");
		List<Executable> checks = new ArrayList<>();
		checks.add(() -> assertEquals(userText(FREE, REFUSES_PICTURE), without.get("a"), "free-text, no picture"));
		checks.add(() -> assertEquals(userText(VOICE, REFUSES_PICTURE), without.get("b"),
				"voice-recording, no picture"));
		checks.add(() -> assertEquals(variant(FREE, placeOfA), with.get("a"), "a"));
		checks.add(() -> assertEquals(variant(VOICE, place("0.55", "0.10", "0.45", "0.25") + ", " + placeOfA),
				with.get("b"), "b"));
		checks.add(() -> assertEquals(variant(FREE, place("0.16", "0.30", "0.32", "0.20")), with.get("h"), "h"));
		checks.add(() -> assertFalse(with.get("a").contains(REFUSES_WRITING), "a: refusal of the other type"));
		checks.add(() -> assertFalse(with.get("b").contains(REFUSES_SPEAKING), "b: refusal of the other type"));
		for (String label : List.of("c", "d", "e", "g")) {
			checks.add(() -> assertEquals(userText(FREE, REFUSES_PICTURE), without.get(label), label + ", baseline"));
			checks.add(() -> assertEquals(without.get(label), with.get(label), label));
		}
		checks.add(() -> assertTrue(without.get("f").startsWith("Item type: theory\n"), without.get("f")));
		checks.add(() -> assertEquals(without.get("f"), with.get("f"), "f"));
		checks.add(() -> assertEquals("200", outcome(free), free.asString()));
		checks.add(() -> assertEquals("200", outcome(voice), voice.asString()));
		checks.add(() -> assertEquals(
				List.of(userText(FREE, REFUSES_PICTURE), userText(VOICE, REFUSES_PICTURE)), region, "region mode"));
		assertAll(checks);
	}

	@Test
	@DisplayName("[content-import/R34-S10] The request measures 90% on a task as the saver does")
	void theRequestMeasures90PercentOnATaskAsTheSaverDoes() {
		// given a picture that is 90.05% on its task in pixels of the page and 89.9% on the saver's grid
		Scene a = scene("a@example.com");
		UUID page = pageOf(a.teacherId(), 1240, 1754);

		// when the page is analysed
		String text = blockText(a.teacherId(), page, a.course(), FREE,
				List.of(entry(FREE, "0,0,0.5,0.3"), pictureBlock("0.1,0.202,0.2,0.109")),
				List.of(answer(Map.of("prompt", "Write two sentences about the boat."), null)));

		// then the task is not told of a picture that the saver does not count as on it
		assertEquals(userText(FREE, REFUSES_PICTURE), text);
	}
}
