package com.teachdash.imports.domain.extract;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.imports.support.PageAnalysisTestBase;
import com.teachdash.llm.LlmRequest;

/** content-import R26: what the layout call says about writing and speaking tasks. */
class PageAnalysisOpenTasksTest extends PageAnalysisTestBase {

	/** The lines of the type list: the two new ones, then those of the other types as they were. */
	private static final List<String> TYPE_LINES = List.of(
			"- free-text: a task or questions the student answers in own writing, with no blanks to fill and nothing "
					+ "to choose",
			"- voice-recording: a task to speak, discuss, describe aloud or read aloud",
			"- theory: explanations, rules, tables or examples to read, with nothing to fill in or choose",
			"- gap-fill: sentences with blanks to write into, with no box of words to take them from",
			"- gap-fill-word-box: sentences with blanks and one box or list of words from which all the blanks are "
					+ "filled",
			"- dropdown: sentences where each gap offers its own choices to pick from, often in brackets or split by "
					+ "slashes",
			"- test: questions, each with its own numbered or lettered options to mark",
			"- true-false: statements to mark as true or false, sometimes also as not stated",
			"- matching: two lists or columns whose entries are to be paired");

	/** The sentences of the paragraph of design.md "Layout prompt". */
	private static final List<String> SENTENCES = List.of(
			"The types \"free-text\" and \"voice-recording\" are only for a task that fits no other exercise type: a "
					+ "task with blanks to fill, choices, pairs or statements to mark keeps the type of that exercise, "
					+ "also when it asks to speak or write about it afterwards.",
			"Answer lines and the empty cells of a table to fill in own words are not blanks, and choosing a topic, a "
					+ "question or a title to write or speak about is not such a choice and does not make a \"test\".",
			"A task to both speak and write is \"free-text\".",
			"The rectangle of a \"free-text\" or \"voice-recording\" task also includes its notes, tables, word list "
					+ "or box of phrases, example answer and model text.",
			"A passage that is only to be read aloud is not a reading passage in the sense above: it is part of the "
					+ "task and no \"theory\" block; when questions are also about it, it is a reading passage.",
			"Whatever type a writing or speaking task gets, its rectangle includes the pictures printed for it when "
					+ "it then covers no part of another block.",
			"A writing or speaking task that needs a printed photo, drawing, map, diagram, chart or graph has the "
					+ "type \"unknown\"; when its rectangle cannot include that picture, the picture is a block of type "
					+ "\"unknown\" of its own, listed once, also when two tasks need it, unless it lies behind the "
					+ "text of other blocks.");

	@Test
	@DisplayName("[content-import/R26-S7] The layout prompt offers both types without taking blocks of other exercises")
	void theLayoutPromptOffersBothTypesWithoutTakingBlocksOfOtherExercises() {
		// given teacher A with an en course and a ru course, a page and an empty layout answer
		UUID teacher = createTeacher("a@example.com", "teacher-pass-1");
		Map<String, UUID> courses = new LinkedHashMap<>();
		courses.put("en", createCourse(teacher, "English B1", "en", null));
		courses.put("ru", createCourse(teacher, "Русский язык", "ru", null));
		UUID page = pageOf(teacher, 400, 400);

		// when
		Map<String, Outcome> outcomes = new LinkedHashMap<>();
		Map<String, List<LlmRequest>> requests = new LinkedHashMap<>();
		courses.forEach((language, course) -> {
			llm.reset();
			willAnswer("{\"blocks\": []}");
			outcomes.put(language, analyse(teacher, page, course, new Calls()));
			requests.put(language, llm.requests());
		});

		// then
		Map<String, List<String>> missing = new LinkedHashMap<>();
		courses.keySet().forEach(language -> {
			outcomes.get(language).result();
			assertEquals(1, requests.get(language).size());
			String user = requests.get(language).get(0).userText();
			String flat = user.replaceAll("\\s+", " ");
			List<String> lines = user.lines().toList();
			List<String> absent = new ArrayList<>();
			TYPE_LINES.stream().filter(line -> !lines.contains(line)).forEach(absent::add);
			SENTENCES.stream().filter(sentence -> !flat.contains(sentence)).forEach(absent::add);
			missing.put(language, absent);
		});
		assertEquals(Map.of("en", List.of(), "ru", List.of()), missing);
	}
}
