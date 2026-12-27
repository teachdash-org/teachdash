package com.teachdash.imports.domain.extract;

/**
 * What the prompts of the two open tasks, free-text and voice-recording, share. {@link ExerciseAnswers#EXERCISE_RULES}
 * is no part of it: a printed sample answer belongs to an open task.
 */
final class OpenTaskPrompts {

	/** From the task line to what is left out of the copy. */
	private static final String COPYING = "Begin \"prompt\" with the task line, when one is printed, as plain text with "
			+ "no Markdown mark and without the exercise number. Copy an example answer or a model text whole and keep "
			+ "it marked as an example: a printed sample is part of the task. Copy only what is printed: never write an "
			+ "answer of your own, and never solve, shorten or sum up anything. Where the page prints separate lines, "
			+ "such as questions, notes or an address, write a list or leave an empty line between them. Write a table "
			+ "as a Markdown table and leave its empty cells empty. Write formulas between $...$. Apart from the task "
			+ "line, write bold and italic print as Markdown bold and italics. Leave out lines and empty space that are "
			+ "only there to write an answer on, and a picture that is only decoration.";

	private static final String REFUSE_PICTURE = "Answer \"other_type\" when the task needs a picture, that is, it "
			+ "speaks about, points to or cannot be done without a printed photo, drawing, map, diagram, chart or graph, "
			+ "also when that picture is not in the region; when in doubt about this, answer \"other_type\".";

	/** Instead of {@link #REFUSE_PICTURE} where pictures of the page are kept on the region. */
	private static final String KEPT_PICTURES = "Pictures of the page lie at these places of the region, given in "
			+ "fractions of its width and height from the top left corner: <places>. They are already kept and are shown "
			+ "directly before the task. Leave them out of your answer: do not describe them and do not copy their labels "
			+ "or captions; text of the task that is printed over them is still copied. Answer \"other_type\" when the "
			+ "task needs a printed photo, drawing, map, diagram, chart or graph that lies in none of these places, also "
			+ "one that is not in the region; when in doubt about this, answer \"other_type\".";

	/** From a recording to what is no blank and no choice. */
	private static final String REFUSE_OTHERS = "Answer \"other_type\" when the task needs a recording, also one to "
			+ "listen to and repeat. Answer \"other_type\" when the exercise has blanks inside sentences, or choices, pairs or "
			+ "statements to mark, also when it then asks to write or speak about them. Lines for a whole answer and "
			+ "the empty cells of a table to fill in own words are not such blanks, and choosing a topic, a question or "
			+ "a title to write or speak about is not such a choice.";

	/** What Markdown cannot keep. */
	private static final String REFUSE_UNWRITABLE = "Answer \"other_type\" when a part of the task that is not left out "
			+ "above cannot be written as Markdown. Answer \"other_type\" when the task speaks about underlined, "
			+ "coloured, highlighted or crossed-out words or another mark that Markdown cannot show.";

	private OpenTaskPrompts() {
	}

	/**
	 * The prompt of one type: what it copies, the shared rules and which of speaking and writing it refuses.
	 * {@code places} says where kept pictures lie on the region; empty for none, and a needed picture is then refused.
	 */
	static String of(String whatToCopy, String refusal, String places) {
		String picture = places.isEmpty() ? REFUSE_PICTURE : KEPT_PICTURES.replace("<places>", places);
		return String.join(" ", whatToCopy, COPYING, picture, REFUSE_OTHERS, refusal, REFUSE_UNWRITABLE);
	}
}
