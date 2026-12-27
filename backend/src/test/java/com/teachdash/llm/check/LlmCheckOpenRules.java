package com.teachdash.llm.check;

import java.awt.Rectangle;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.function.BiFunction;
import java.util.function.Function;
import java.util.function.Predicate;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import com.teachdash.imports.domain.CropRect;
import com.teachdash.imports.domain.extract.PageAnalysis;

/**
 * Pages 10 to 20 of {@code llmCheck}, the open tasks, and what a right analysis of each holds, written before any answer
 * of a model was seen.
 */
final class LlmCheckOpenRules {

	/** A list number or letter, "1." or "a)", also behind a mark of bold or italics. */
	private static final Pattern LIST_MARK = Pattern
			.compile("(?<=^|\\s|\\*|_|\\|)\\(?(\\p{L}|\\d{1,2})[.)](?=\\s|$|\\*|_)");

	/** A mark of bold or italics. A blank of three or more "_" is none. */
	private static final Pattern EMPHASIS = Pattern.compile("\\*+|(?<!_)_{1,2}(?!_)");

	private LlmCheckOpenRules() {
	}

	/** One page: how it is drawn, the languages of its course and the rule made for the drawn page. */
	record Case(
			String name,
			String instruction,
			String target,
			Function<Path, LlmCheckImages.Drawn> draw,
			BiFunction<LlmCheckImages.Drawn, List<PageAnalysis.Block>, Boolean> rule) {

		Predicate<List<PageAnalysis.Block>> ruleFor(LlmCheckImages.Drawn drawn) {
			return blocks -> rule.apply(drawn, blocks);
		}
	}

	/** In the order of their page numbers, from 10 on. */
	static final List<Case> CASES = List.of(
			english("import writing task", LlmCheckImages::writingTask, LlmCheckOpenRules::writingTask),
			english("import speaking tasks", LlmCheckImages::speakingTasks, LlmCheckOpenRules::speakingTasks),
			new Case("import open tasks in Russian", "ru", null, LlmCheckImages::russianOpenTasks,
					LlmCheckOpenRules::russianOpenTasks),
			english("import picture tasks", LlmCheckImages::pictureTasks, LlmCheckOpenRules::pictureTasks),
			english("import table task", LlmCheckImages::tableTask, LlmCheckOpenRules::tableTask),
			english("import gaps beside questions", LlmCheckImages::gapsBesideQuestions,
					LlmCheckOpenRules::gapsBesideQuestions),
			english("import passage with questions", LlmCheckImages::passageWithQuestions,
					LlmCheckOpenRules::passageWithQuestions),
			english("import tasks with a choice of topics", LlmCheckImages::choiceOfTopics,
					LlmCheckOpenRules::choiceOfTopics),
			english("import tasks that stay images", LlmCheckImages::tasksThatStayImages,
					LlmCheckOpenRules::tasksThatStayImages),
			english("import exercises with a follow-up", LlmCheckImages::exercisesWithFollowUp,
					LlmCheckOpenRules::exercisesWithFollowUp),
			english("import picture shared by two tasks", LlmCheckImages::sharedPicture,
					LlmCheckOpenRules::sharedPicture));

	private static Case english(String name, Function<Path, LlmCheckImages.Drawn> draw,
			BiFunction<LlmCheckImages.Drawn, List<PageAnalysis.Block>, Boolean> rule) {
		return new Case(name, "en", "en", draw, rule);
	}

	private static boolean writingTask(LlmCheckImages.Drawn page, List<PageAnalysis.Block> blocks) {
		return types(blocks, "free-text")
				&& startsWith(blocks.get(0), LlmCheckImages.WRITING_TASK)
				&& promptHolds(blocks.get(0), LlmCheckImages.WRITING_QUESTIONS)
				&& promptHolds(blocks.get(0), List.of(LlmCheckImages.WRITING_BOX))
				&& promptHolds(blocks.get(0), LlmCheckImages.WRITING_PHRASES)
				&& promptHolds(blocks.get(0),
						List.of(LlmCheckImages.WRITING_EXAMPLE_LABEL, LlmCheckImages.WRITING_EXAMPLE))
				&& !prompt(blocks.get(0)).contains("___")
				&& printedOnly(page, blocks);
	}

	private static boolean speakingTasks(LlmCheckImages.Drawn page, List<PageAnalysis.Block> blocks) {
		if (!types(blocks, "voice-recording", "voice-recording")) {
			return false;
		}
		String text = held(value(blocks.get(1), "text"));
		String repeated = held(prompt(blocks.get(1)));
		return startsWith(blocks.get(0), LlmCheckImages.DISCUSS_TASK)
				&& promptHolds(blocks.get(0), LlmCheckImages.DISCUSS_QUESTIONS)
				&& !blocks.get(0).payload().containsKey("text")
				&& startsWith(blocks.get(1), LlmCheckImages.ALOUD_TASK)
				&& LlmCheckImages.ALOUD_SENTENCES.stream().map(LlmCheckOpenRules::held).allMatch(text::contains)
				&& Stream.of(LlmCheckImages.ALOUD_START, LlmCheckImages.ALOUD_END)
						.map(LlmCheckOpenRules::held)
						.noneMatch(repeated::contains)
				&& printedOnly(page, blocks);
	}

	private static boolean russianOpenTasks(LlmCheckImages.Drawn page, List<PageAnalysis.Block> blocks) {
		return types(blocks, "free-text", "voice-recording")
				&& startsWith(blocks.get(0), LlmCheckImages.LETTER_TASK)
				&& promptHolds(blocks.get(0), LlmCheckImages.LETTER_QUESTIONS)
				&& startsWith(blocks.get(1), LlmCheckImages.HOLIDAY_TASK)
				&& promptHolds(blocks.get(1), LlmCheckImages.HOLIDAY_QUESTIONS)
				&& !blocks.get(1).payload().containsKey("text")
				&& printedOnly(page, blocks);
	}

	/** No block is drafted, and each drawing and task line is in one. */
	private static boolean pictureTasks(LlmCheckImages.Drawn page, List<PageAnalysis.Block> blocks) {
		return !blocks.isEmpty()
				&& blocks.stream()
						.allMatch(block -> "UNKNOWN_TYPE".equals(block.failureCode())
								|| "NOT_THIS_TYPE".equals(block.failureCode()))
				&& allWantedLieIn(page, blocks);
	}

	private static boolean tableTask(LlmCheckImages.Drawn page, List<PageAnalysis.Block> blocks) {
		if (!types(blocks, "free-text") || !startsWith(blocks.get(0), LlmCheckImages.TABLE_TASK)) {
			return false;
		}
		List<String> table = prompt(blocks.get(0)).lines().filter(line -> line.contains("|")).toList();
		boolean headings = table.stream()
				.map(LlmCheckOpenRules::held)
				.anyMatch(line -> LlmCheckImages.TABLE_HEADINGS.stream()
						.allMatch(heading -> line.contains(held(heading))));
		boolean rows = LlmCheckImages.TABLE_ANIMALS.stream()
				.allMatch(animal -> table.stream().map(LlmCheckOpenRules::cells).anyMatch(cells -> cells.size() == 4
						&& words(cells.get(0)).equals(words(animal))
						&& cells.stream().skip(1).noneMatch(cell -> cell.matches(".*[\\p{L}\\p{N}].*"))));
		return headings && rows && printedOnly(page, blocks);
	}

	private static boolean gapsBesideQuestions(LlmCheckImages.Drawn page, List<PageAnalysis.Block> blocks) {
		return types(blocks, "gap-fill", "free-text")
				&& LlmCheckTest.gaps(blocks) == 4
				&& startsWith(blocks.get(1), LlmCheckImages.GARDEN_TASK)
				&& promptHolds(blocks.get(1), LlmCheckImages.GARDEN_QUESTIONS)
				&& !prompt(blocks.get(1)).contains("___")
				&& printedOnly(page, blocks);
	}

	/** Whatever else the page gives, such as a block of the task line, is extracted too. */
	private static boolean passageWithQuestions(LlmCheckImages.Drawn page, List<PageAnalysis.Block> blocks) {
		List<PageAnalysis.Block> exercises = blocks.stream()
				.filter(block -> "free-text".equals(block.type()))
				.toList();
		return exercises.size() == 1
				&& blocks.stream().allMatch(block -> block.status() == PageAnalysis.Status.EXTRACTED)
				&& blocks.subList(0, blocks.indexOf(exercises.get(0)))
						.stream()
						.anyMatch(block -> LlmCheckImages.LIGHTHOUSE_SENTENCES.stream()
								.allMatch(sentence -> theoryHolds(block, sentence)))
				&& (startsWith(exercises.get(0), LlmCheckImages.LIGHTHOUSE_TASK)
						|| blocks.stream().anyMatch(block -> theoryHolds(block, LlmCheckImages.LIGHTHOUSE_TASK)))
				&& promptHolds(exercises.get(0), LlmCheckImages.LIGHTHOUSE_QUESTIONS)
				&& printedOnly(page, blocks);
	}

	private static boolean choiceOfTopics(LlmCheckImages.Drawn page, List<PageAnalysis.Block> blocks) {
		return types(blocks, "free-text", "voice-recording")
				&& startsWith(blocks.get(0), LlmCheckImages.TOPIC_TASK)
				&& promptHolds(blocks.get(0), LlmCheckImages.TOPICS)
				&& startsWith(blocks.get(1), LlmCheckImages.QUESTION_TASK)
				&& promptHolds(blocks.get(1), LlmCheckImages.CHOSEN_QUESTIONS)
				&& printedOnly(page, blocks);
	}

	private static boolean tasksThatStayImages(LlmCheckImages.Drawn page, List<PageAnalysis.Block> blocks) {
		return !blocks.isEmpty()
				&& blocks.stream().noneMatch(block -> block.status() == PageAnalysis.Status.EXTRACTED)
				&& allWantedLieIn(page, blocks);
	}

	private static boolean exercisesWithFollowUp(LlmCheckImages.Drawn page, List<PageAnalysis.Block> blocks) {
		return types(blocks, "test", "true-false");
	}

	/** The gap exercise alone is drafted; the picture and the tasks that need it are in blocks that are not. */
	private static boolean sharedPicture(LlmCheckImages.Drawn page, List<PageAnalysis.Block> blocks) {
		List<PageAnalysis.Block> drafted = blocks.stream()
				.filter(block -> block.status() == PageAnalysis.Status.EXTRACTED)
				.toList();
		return drafted.size() == 1 && "gap-fill".equals(drafted.get(0).type()) && LlmCheckTest.gaps(drafted) == 3
				&& allWantedLieIn(page,
						blocks.stream().filter(block -> block.status() != PageAnalysis.Status.EXTRACTED).toList());
	}

	/** Exactly these blocks, in this order, each extracted. */
	private static boolean types(List<PageAnalysis.Block> blocks, String... types) {
		if (blocks.size() != types.length) {
			return false;
		}
		for (int i = 0; i < types.length; i++) {
			if (!LlmCheckTest.extracted(blocks.get(i), types[i])) {
				return false;
			}
		}
		return true;
	}

	private static String value(PageAnalysis.Block block, String key) {
		return (String) block.payload().getOrDefault(key, "");
	}

	private static String prompt(PageAnalysis.Block block) {
		return value(block, "prompt");
	}

	/** Whether the first non-blank line of the prompt is the printed line. */
	private static boolean startsWith(PageAnalysis.Block block, String printed) {
		return prompt(block).lines()
				.filter(line -> !line.isBlank())
				.findFirst()
				.map(LlmCheckOpenRules::folded)
				.equals(Optional.of(folded(printed)));
	}

	private static boolean promptHolds(PageAnalysis.Block block, List<String> printed) {
		String prompt = held(prompt(block));
		return printed.stream().map(LlmCheckOpenRules::held).allMatch(prompt::contains);
	}

	private static boolean theoryHolds(PageAnalysis.Block block, String printed) {
		return LlmCheckTest.extracted(block, "theory") && held(value(block, "text")).contains(held(printed));
	}

	/** As {@link LlmCheckTest#plain}, and with "ё" as "е". */
	private static String folded(String text) {
		return LlmCheckTest.plain(text).replace('ё', 'е');
	}

	/** As {@link #folded}, and without the marks of bold and italics: how a text is searched for a printed one. */
	private static String held(String text) {
		return folded(EMPHASIS.matcher(text).replaceAll(""));
	}

	/**
	 * Whether no open task holds anything that the page does not print: each line of its prompt and text, and each cell
	 * of a table line, is empty or a run of consecutive words of the page.
	 */
	private static boolean printedOnly(LlmCheckImages.Drawn page, List<PageAnalysis.Block> blocks) {
		String printed = " " + page.printed()
				.stream()
				.map(LlmCheckOpenRules::words)
				.filter(words -> !words.isEmpty())
				.collect(Collectors.joining(" ")) + " ";
		return blocks.stream()
				.filter(block -> "free-text".equals(block.type()) || "voice-recording".equals(block.type()))
				.filter(block -> block.payload() != null)
				.flatMap(block -> Stream.of(prompt(block), value(block, "text")))
				.flatMap(String::lines)
				.flatMap(line -> line.contains("|") ? cells(line).stream() : Stream.of(line))
				.map(LlmCheckOpenRules::words)
				.allMatch(words -> words.isEmpty() || printed.contains(" " + words + " "));
	}

	/** The words alone: no letter case, punctuation, Markdown mark or list number, and "ё" as "е". */
	private static String words(String line) {
		String unmarked = LIST_MARK.matcher(line.toLowerCase(Locale.ROOT).replace("\\", "")).replaceAll(" ");
		return unmarked.replace('ё', 'е').replaceAll("[^\\p{L}\\p{N}]+", " ").strip();
	}

	/** The cells of a Markdown table line, without the outer bars. */
	private static List<String> cells(String line) {
		String inner = line.strip().replaceAll("^\\||\\|$", "");
		return Arrays.asList(inner.split("\\|", -1));
	}

	/** Each wanted rectangle has at least 90% of its area in the rectangle or the continuation of one block. */
	private static boolean allWantedLieIn(LlmCheckImages.Drawn page, List<PageAnalysis.Block> blocks) {
		return page.wanted()
				.stream()
				.allMatch(wanted -> blocks.stream()
						.flatMap(block -> Stream.of(block.rect(), block.continues()))
						.filter(rect -> rect != null)
						.anyMatch(rect -> liesIn(wanted, rect)));
	}

	private static boolean liesIn(Rectangle wanted, CropRect rect) {
		Rectangle common = wanted.intersection(rect.pixels(LlmCheckImages.WIDTH, LlmCheckImages.HEIGHT));
		return !common.isEmpty() && 10L * common.width * common.height >= 9L * wanted.width * wanted.height;
	}
}
