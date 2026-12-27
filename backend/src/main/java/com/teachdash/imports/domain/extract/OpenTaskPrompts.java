package com.teachdash.imports.domain.extract;

/**
 * What the prompts of the two open tasks, free-text and voice-recording, share. {@link ExerciseAnswers#EXERCISE_RULES}
 * is no part of it: a printed sample answer belongs to an open task.
 */
final class OpenTaskPrompts {

	/** From the task line to what is no blank and no choice. */
	private static final String COPYING = "Begin \"prompt\" with the task line, when one is printed, as plain text with "
			+ "no Markdown mark and without the exercise number. Copy an example answer or a model text whole and keep "
			+ "it marked as an example: a printed sample is part of the task. Copy only what is printed: never write an "
			+ "answer of your own, and never solve, shorten or sum up anything. Where the page prints separate lines, "
			+ "such as questions, notes or an address, write a list or leave an empty line between them. Write a table "
			+ "as a Markdown table and leave its empty cells empty. Write formulas between $...$. Apart from the task "
			+ "line, write bold and italic print as Markdown bold and italics. Leave out lines and empty space that are "
			+ "only there to write an answer on, and a picture that is only decoration. Answer \"other_type\" when the "
			+ "task needs a picture, that is, it speaks about, points to or cannot be done without a printed photo, "
			+ "drawing, map, diagram, chart or graph, also when that picture is not in the region; when in doubt about "
			+ "this, answer \"other_type\". Answer \"other_type\" when the task needs a recording, also one to listen to "
			+ "and repeat. Answer \"other_type\" when the exercise has blanks inside sentences, or choices, pairs or "
			+ "statements to mark, also when it then asks to write or speak about them. Lines for a whole answer and "
			+ "the empty cells of a table to fill in own words are not such blanks, and choosing a topic, a question or "
			+ "a title to write or speak about is not such a choice.";

	/** What Markdown cannot keep. */
	private static final String REFUSE_UNWRITABLE = "Answer \"other_type\" when a part of the task that is not left out "
			+ "above cannot be written as Markdown. Answer \"other_type\" when the task speaks about underlined, "
			+ "coloured, highlighted or crossed-out words or another mark that Markdown cannot show.";

	private OpenTaskPrompts() {
	}

	/** The prompt of one type: what it copies, the shared rules and which of speaking and writing it refuses. */
	static String of(String whatToCopy, String refusal) {
		return String.join(" ", whatToCopy, COPYING, refusal, REFUSE_UNWRITABLE);
	}
}
