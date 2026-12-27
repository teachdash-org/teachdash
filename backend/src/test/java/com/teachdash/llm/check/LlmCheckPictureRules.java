package com.teachdash.llm.check;

import java.awt.Rectangle;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import com.teachdash.imports.domain.CropRect;
import com.teachdash.imports.domain.extract.PageAnalysis;

/**
 * What a right analysis of the pages of {@code llmCheck} with pictures holds, written before any answer of a model was
 * seen.
 */
final class LlmCheckPictureRules {

	private LlmCheckPictureRules() {
	}

	/**
	 * The two frames of the first task as one picture or two, the speaking task, the kite and the writing task, each
	 * task drafted behind its pictures.
	 */
	static boolean pictureTasks(LlmCheckImages.Drawn page, List<PageAnalysis.Block> blocks) {
		int first = blocks.size() - 3;
		if (first != 1 && first != 2) {
			return false;
		}
		Rectangle left = page.drawings().get(0);
		Rectangle right = page.drawings().get(1);
		boolean photos = first == 1
				? found(blocks.get(0), left.union(right)) && holdsEach(blocks.get(0), List.of(left, right))
				: found(blocks.get(0), left) && found(blocks.get(1), right)
						|| found(blocks.get(0), right) && found(blocks.get(1), left);
		return photos
				&& openTask(blocks.get(first), "voice-recording", LlmCheckImages.PHOTOS_TASK)
				&& found(blocks.get(first + 1), page.drawings().get(2))
				&& openTask(blocks.get(first + 2), "free-text", LlmCheckImages.STORY_TASK)
				&& LlmCheckOpenRules.printedOnly(page, blocks);
	}

	/**
	 * The market as one picture and the gap exercise drafted. Each of the two tasks that need the picture is in a block
	 * that is not drafted, or is drafted directly behind the picture that lies on it. Nothing else is drafted.
	 */
	static boolean sharedPicture(LlmCheckImages.Drawn page, List<PageAnalysis.Block> blocks) {
		List<PageAnalysis.Block> pictures = blocks.stream().filter(LlmCheckPictureRules::isPicture).toList();
		List<PageAnalysis.Block> gapFills = blocks.stream()
				.filter(block -> LlmCheckTest.extracted(block, "gap-fill"))
				.toList();
		if (pictures.size() != 1 || !found(pictures.get(0), page.drawings().get(0)) || gapFills.size() != 1
				|| !gapExercise(page, gapFills.get(0), LlmCheckImages.MARKET_SENTENCES)) {
			return false;
		}
		PageAnalysis.Block picture = pictures.get(0);
		List<PageAnalysis.Block> tasks = IntStream.range(0, blocks.size())
				.filter(i -> i > 0 && blocks.get(i - 1) == picture
						&& CropRect.mostlyOn(picture.rect(), blocks.get(i).rect()))
				.mapToObj(blocks::get)
				.filter(block -> LlmCheckTest.extracted(block, "free-text")
						|| LlmCheckTest.extracted(block, "voice-recording"))
				.toList();
		boolean nothingElse = blocks.stream()
				.filter(block -> block.status() == PageAnalysis.Status.EXTRACTED)
				.allMatch(block -> block == gapFills.get(0) || tasks.contains(block));
		// the wanted rectangles are the two task lines around the frame of the market
		List<Rectangle> lines = page.wanted().stream().filter(box -> !page.drawings().contains(box)).toList();
		List<String> texts = List.of(LlmCheckImages.MARKET_TASK, LlmCheckImages.NEXT_TASK);
		boolean kept = IntStream.range(0, texts.size())
				.allMatch(i -> blocks.stream()
						.filter(block -> !isPicture(block) && lies(lines.get(i), block))
						.anyMatch(block -> block.status() != PageAnalysis.Status.EXTRACTED
								|| tasks.contains(block)
										&& holds(LlmCheckOpenRules.value(block, "prompt"), texts.get(i))));
		return nothingElse && kept && LlmCheckOpenRules.printedOnly(page, tasks);
	}

	static boolean drawingBesideExercise(LlmCheckImages.Drawn page, List<PageAnalysis.Block> blocks) {
		return blocks.size() == 2
				&& found(blocks.get(0), page.drawings().get(0))
				&& gapExercise(page, blocks.get(1), LlmCheckImages.HOUSE_SENTENCES);
	}

	static boolean passageWithDrawing(LlmCheckImages.Drawn page, List<PageAnalysis.Block> blocks) {
		return blocks.size() == 3
				&& found(blocks.get(0), page.drawings().get(0))
				&& theory(page, blocks.get(1), LlmCheckImages.DOG_SENTENCES)
				&& trueFalse(blocks.get(2), LlmCheckImages.DOG_STATEMENTS);
	}

	/** No picture, one gap exercise and one true or false exercise; other blocks are not judged. */
	static boolean pageDecoration(LlmCheckImages.Drawn page, List<PageAnalysis.Block> blocks) {
		List<PageAnalysis.Block> gapFills = blocks.stream()
				.filter(block -> "gap-fill".equals(block.type()))
				.toList();
		List<PageAnalysis.Block> statements = blocks.stream()
				.filter(block -> "true-false".equals(block.type()))
				.toList();
		return blocks.stream().noneMatch(LlmCheckPictureRules::isPicture)
				&& gapFills.size() == 1
				&& gapExercise(page, gapFills.get(0), LlmCheckImages.TOWN_SENTENCES)
				&& statements.size() == 1
				&& trueFalse(statements.get(0), LlmCheckImages.QUIZ_STATEMENTS);
	}

	/**
	 * Pictures alone, one of them over 90% of the page with each of the three drawings in it. A page with no block at all
	 * is judged before the rule.
	 */
	static boolean oneLargeDrawing(LlmCheckImages.Drawn page, List<PageAnalysis.Block> blocks) {
		return blocks.stream().allMatch(LlmCheckPictureRules::isPicture)
				&& blocks.stream()
						.anyMatch(block -> 10 * area(pixels(block)) > 9 * (long) LlmCheckImages.WIDTH
								* LlmCheckImages.HEIGHT && holdsEach(block, page.drawings()));
	}

	/** The row as one picture with each of its drawings in it, then the gap exercise. */
	static boolean rowOfDrawings(LlmCheckImages.Drawn page, List<PageAnalysis.Block> blocks) {
		Rectangle row = page.drawings().stream().reduce(Rectangle::union).orElseThrow();
		return blocks.size() == 2
				&& found(blocks.get(0), row)
				&& holdsEach(blocks.get(0), page.drawings())
				&& gapExercise(page, blocks.get(1), LlmCheckImages.ROW_SENTENCES);
	}

	/** The map, the writing task without its labels, the captioned house and the text below it. */
	static boolean russianPictures(LlmCheckImages.Drawn page, List<PageAnalysis.Block> blocks) {
		if (blocks.size() != 4) {
			return false;
		}
		PageAnalysis.Block task = blocks.get(1);
		PageAnalysis.Block text = blocks.get(3);
		Rectangle photo = page.drawings().get(1);
		Rectangle caption = page.drawings().get(2);
		// the caption may be in the picture, in the text, or both
		return found(blocks.get(0), page.drawings().get(0))
				&& openTask(task, "free-text", LlmCheckImages.MAP_TASK)
				&& LlmCheckImages.MAP_LABELS.stream()
						.noneMatch(label -> holds(LlmCheckOpenRules.value(task, "prompt"), label))
				&& isPicture(blocks.get(2))
				&& holdsMost(blocks.get(2), photo)
				&& area(pixels(blocks.get(2))) <= 2 * area(photo.union(caption))
				&& theory(page, text, LlmCheckImages.TOWN_TEXT)
				&& (holdsMost(blocks.get(2), caption)
						|| holds(LlmCheckOpenRules.value(text, "text") + "\n" + text.title(),
								LlmCheckImages.PHOTO_CAPTION))
				&& LlmCheckOpenRules.printedOnly(page, blocks);
	}

	private static boolean isPicture(PageAnalysis.Block block) {
		return block.status() == PageAnalysis.Status.PICTURE;
	}

	/** A picture that holds the drawing and is at most twice as large as its box. */
	private static boolean found(PageAnalysis.Block block, Rectangle box) {
		return isPicture(block) && holdsMost(block, box) && area(pixels(block)) <= 2 * area(box);
	}

	/** At least 90% of the box lies in the rectangle of the block. */
	private static boolean holdsMost(PageAnalysis.Block block, Rectangle box) {
		return LlmCheckOpenRules.liesIn(box, block.rect());
	}

	/** A box round a group may lose a whole drawing at its edge, so each drawing is judged by itself too. */
	private static boolean holdsEach(PageAnalysis.Block block, List<Rectangle> drawings) {
		return drawings.stream().allMatch(drawing -> holdsMost(block, drawing));
	}

	private static boolean lies(Rectangle line, PageAnalysis.Block block) {
		return holdsMost(block, line)
				|| block.continues() != null && LlmCheckOpenRules.liesIn(line, block.continues());
	}

	private static Rectangle pixels(PageAnalysis.Block block) {
		return block.rect().pixels(LlmCheckImages.WIDTH, LlmCheckImages.HEIGHT);
	}

	private static long area(Rectangle box) {
		return (long) box.width * box.height;
	}

	/** Whether the words of the printed text stand in a row in the text, whatever its marks and lines. */
	private static boolean holds(String text, String printed) {
		String words = " " + LlmCheckOpenRules.words(text.replace("\n", " ")) + " ";
		return words.contains(" " + LlmCheckOpenRules.words(printed) + " ");
	}

	/** A drafted open task whose prompt begins with its task line. */
	private static boolean openTask(PageAnalysis.Block block, String type, String task) {
		return LlmCheckTest.extracted(block, type)
				&& (LlmCheckOpenRules.words(LlmCheckOpenRules.value(block, "prompt")) + " ")
						.startsWith(LlmCheckOpenRules.words(task) + " ");
	}

	/** A drafted gap exercise with one gap per sentence, each sentence and no other line. */
	private static boolean gapExercise(LlmCheckImages.Drawn page, PageAnalysis.Block block, List<String> sentences) {
		if (!LlmCheckTest.extracted(block, "gap-fill") || LlmCheckTest.gaps(List.of(block)) != sentences.size()) {
			return false;
		}
		String text = ((List<?>) block.payload().get("segments")).stream()
				.map(segment -> (Map<?, ?>) segment)
				.map(segment -> "gap".equals(segment.get("type")) ? " " : (String) segment.get("text"))
				.collect(Collectors.joining());
		return sentences.stream().allMatch(sentence -> holds(text, sentence))
				&& LlmCheckOpenRules.allPrinted(page, text.lines());
	}

	private static boolean theory(LlmCheckImages.Drawn page, PageAnalysis.Block block, List<String> sentences) {
		if (!LlmCheckTest.extracted(block, "theory")) {
			return false;
		}
		String text = LlmCheckOpenRules.value(block, "text");
		return sentences.stream().allMatch(sentence -> holds(text, sentence))
				&& LlmCheckOpenRules.allPrinted(page, text.lines());
	}

	/** A drafted true or false exercise with exactly the printed statements. Which are true is not printed. */
	private static boolean trueFalse(PageAnalysis.Block block, List<String> statements) {
		return LlmCheckTest.extracted(block, "true-false")
				&& ((List<?>) block.payload().get("statements")).stream()
						.map(statement -> (String) ((Map<?, ?>) statement).get("text"))
						.map(LlmCheckOpenRules::words)
						.toList()
						.equals(statements.stream().map(LlmCheckOpenRules::words).toList());
	}
}
