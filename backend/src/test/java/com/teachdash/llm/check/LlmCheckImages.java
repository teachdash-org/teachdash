package com.teachdash.llm.check;

import java.awt.BasicStroke;
import java.awt.Color;
import java.awt.Font;
import java.awt.FontMetrics;
import java.awt.Graphics2D;
import java.awt.Polygon;
import java.awt.Rectangle;
import java.awt.RenderingHints;
import java.awt.Shape;
import java.awt.font.TextLayout;
import java.awt.geom.AffineTransform;
import java.awt.geom.Ellipse2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

import javax.imageio.ImageIO;

/** The invented textbook pages of {@code llmCheck}, drawn here so that no real book is in the repository. */
final class LlmCheckImages {

	static final int WIDTH = 1240;
	static final int HEIGHT = 1754;

	private static final int LEFT = 80;
	private static final int RIGHT = 660;

	// What pages 10 to 26 print and their rules expect, fixed before a model answer was seen.
	static final String WRITING_TASK = "Write about your weekend at the lake.";
	static final List<String> WRITING_QUESTIONS = List.of(
			"Where did you go?", "Who went with you?", "What did you like best?");
	static final List<String> WRITING_PHRASES = List.of("at the weekend", "we decided to", "the best part was");
	static final String WRITING_BOX = "Useful phrases";
	static final String WRITING_EXAMPLE_LABEL = "Example";
	static final String WRITING_EXAMPLE = "Last Saturday we took the early boat to the island.";

	static final String DISCUSS_TASK = "Discuss these questions with your partner.";
	static final List<String> DISCUSS_QUESTIONS = List.of(
			"Which season do you like best?", "What do you usually do on a rainy day?");
	static final String ALOUD_TASK = "Read the text aloud.";
	static final String ALOUD_START = "The baker gets up before the birds";
	static final String ALOUD_END = "while the first loaves rise";
	private static final String ALOUD_SECOND = "He lights the oven, weighs the flour";
	private static final String ALOUD_SECOND_END = "and hums an old song " + ALOUD_END;
	static final List<String> ALOUD_SENTENCES = List.of(ALOUD_START, ALOUD_SECOND + " " + ALOUD_SECOND_END);

	static final String LETTER_TASK = "Напишите письмо другу о вашем городе.";
	static final List<String> LETTER_QUESTIONS = List.of("Что в нём красивого?", "Куда вы советуете сходить?");
	static final String HOLIDAY_TASK = "Расскажите однокласснику о своём любимом празднике.";
	static final List<String> HOLIDAY_QUESTIONS = List.of("Когда его отмечают?", "Что вы делаете в этот день?");

	static final String TABLE_TASK = "Fill in the table about two animals in your own words.";
	static final List<String> TABLE_HEADINGS = List.of("Where it lives", "What it eats", "Why you like it");
	static final List<String> TABLE_ANIMALS = List.of("Hedgehog", "Heron");

	static final String GARDEN_TASK = "Answer the questions in full sentences.";
	static final List<String> GARDEN_QUESTIONS = List.of(
			"What grows in your garden?", "Who looks after it?", "What would you plant next?");

	static final String LIGHTHOUSE_START = "The lighthouse on Gull Rock has no keeper now";
	static final String LIGHTHOUSE_END = "wait for her on the steps";
	private static final String LIGHTHOUSE_FRIDAY = "Every Friday a woman";
	private static final String LIGHTHOUSE_GLASS = "called Ines rows out to clean the glass";
	private static final String LIGHTHOUSE_GULLS = "She says the gulls know her";
	private static final String LIGHTHOUSE_BOAT = "boat and " + LIGHTHOUSE_END;
	static final List<String> LIGHTHOUSE_SENTENCES = List.of(LIGHTHOUSE_START,
			LIGHTHOUSE_FRIDAY + " " + LIGHTHOUSE_GLASS, LIGHTHOUSE_GULLS + " " + LIGHTHOUSE_BOAT);
	static final String LIGHTHOUSE_TASK = "Answer the questions about the text.";
	static final List<String> LIGHTHOUSE_QUESTIONS = List.of(
			"Why does Ines row to the rock?", "How do the gulls greet her?", "Would you like her job? Why?");

	static final String TOPIC_TASK = "Choose one of these topics and write about it.";
	static final List<String> TOPICS = List.of("A meal you like", "A rainy afternoon", "Your street");
	static final String QUESTION_TASK = "Choose one of these questions and talk about it.";
	static final List<String> CHOSEN_QUESTIONS = List.of(
			"What would you grow on a balcony?", "Where would you go by train?");

	static final String PHOTOS_TASK = "Describe the photos to your partner.";
	static final String STORY_TASK = "Write a story about the picture.";

	static final String MARKET_TASK = "Describe the market in the picture to your partner.";
	static final String NEXT_TASK = "Write what happens next in the picture.";
	private static final String COMPLETE_TASK = "Complete the sentences.";
	static final List<String> MARKET_SENTENCES = List.of(
			"Ana ______ (sell) plums.", "Her son ______ (count) the coins.", "A dog ______ (sleep) under the table.");

	private static final String HOUSE_TASK = "Complete the sentences about the house.";
	static final List<String> HOUSE_SENTENCES = List.of("The cat ______ (sit) on the wall.",
			"A girl ______ (water) the flowers.", "Two birds ______ (fly) over the roof.");

	static final List<String> DOG_SENTENCES = List.of("Nils has a dog called Pepper.",
			"Every morning she waits by the door.", "She likes to run along the river.",
			"At night she sleeps in the hall.");
	private static final String MARK_TASK = "Mark the statements true or false.";
	static final List<String> DOG_STATEMENTS = List.of("Pepper is a cat.", "Pepper sleeps in the hall.");

	private static final String DECORATION_HEADER = "Unit 4  Around the town";
	private static final String DECORATION_LOGO = "TD";
	static final List<String> TOWN_SENTENCES = List.of(
			"I ______ (live) near the station.", "We ______ (walk) to school.", "The bus ______ (stop) here.");
	private static final String QUIZ_TASK = "True or false?";
	static final List<String> QUIZ_STATEMENTS = List.of("A week has seven days.", "Ice is hot.");

	private static final String ROW_TASK = "Complete the sentences under the drawings.";
	static final List<String> ROW_SENTENCES = List.of("The boat ______ (sail) away.",
			"The dog ______ (bark) at night.", "The tree ______ (lose) its leaves.", "The kite ______ (fly) high.");

	static final String MAP_TASK = "Напишите, как пройти от школы до библиотеки по карте.";
	static final List<String> MAP_LABELS = List.of("Школа", "Парк", "Библиотека");
	static final String PHOTO_CAPTION = "Старый дом у реки.";
	static final List<String> TOWN_TEXT = List.of("Город Сосновск стоит на реке Тихой.",
			"Весной река разливается и подходит к домам.", "Летом по ней ходят маленькие лодки.");

	/**
	 * A drawn page: the PNG, the printed strings in reading order without the exercise numbers, the rectangles, in
	 * pixels, of the lines and drawings that its rule wants inside a block, and the boxes of the drawings that its rule
	 * wants as pictures.
	 */
	record Drawn(
			byte[] png,
			List<String> printed,
			List<Rectangle> wanted,
			List<Rectangle> drawings) {
	}

	private final List<String> printed = new ArrayList<>();
	private final List<Rectangle> wanted = new ArrayList<>();
	private final List<Rectangle> drawings = new ArrayList<>();
	private final BufferedImage image = new BufferedImage(WIDTH, HEIGHT, BufferedImage.TYPE_INT_RGB);
	private final Graphics2D graphics = image.createGraphics();

	private LlmCheckImages() {
		graphics.setColor(Color.WHITE);
		graphics.fillRect(0, 0, WIDTH, HEIGHT);
		graphics.setColor(Color.BLACK);
		graphics.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
	}

	/** Two columns whose blocks stand side by side: the order is down the left column, then down the right one. */
	static byte[] twoColumns(Path file) {
		LlmCheckImages page = new LlmCheckImages();
		page.heading(LEFT, 150, "The Present Simple");
		page.lines(LEFT, 215,
				"We use the Present Simple for habits and",
				"facts. With he, she and it the verb takes",
				"the ending -s or -es.",
				"",
				"I play.   She plays.",
				"We go.    He goes.");
		page.heading(LEFT, 850, "1  Complete the sentences.");
		page.lines(LEFT, 920,
				"1. My sister ______ (read) every night.",
				"",
				"2. The shops ______ (open) at nine.",
				"",
				"3. Ben ______ (watch) the news.",
				"",
				"4. We ______ (live) near a park.");
		page.heading(RIGHT, 150, "2  True or false?");
		page.lines(RIGHT, 215,
				"Write T (true) or F (false).",
				"",
				"1. A week has seven days.      ___",
				"",
				"2. The sun rises in the west.   ___",
				"",
				"3. Ice is colder than steam.    ___");
		page.heading(RIGHT, 850, "3  Choose the correct answer.");
		page.lines(RIGHT, 920,
				"1. What do bees make?",
				"    a) milk    b) honey    c) bread",
				"",
				"2. Which animal can fly?",
				"    a) a cow   b) a horse  c) an owl",
				"",
				"3. Where do fish live?",
				"    a) in water   b) in trees");
		return page.saved(file);
	}

	/** A gap with six printed answers, and a word box with eleven words that fill no gap. */
	static byte[] beyondTheLimits(Path file) {
		LlmCheckImages page = new LlmCheckImages();
		page.heading(LEFT, 150, "1  Write a verb of movement.");
		page.lines(LEFT, 230,
				"1. Every morning Tom ______ to school.",
				"",
				"Answer key, all six are correct:",
				"goes / walks / runs / cycles / rides / hurries");
		page.heading(LEFT, 700, "2  Complete the sentences with words from the box.");
		page.graphics.drawRect(LEFT, 750, 1080, 150);
		page.lines(LEFT + 30, 805,
				"apple   river   window   pencil   garden   mountain   bottle",
				"candle   bridge   pillow   ladder   button   feather   island");
		page.lines(LEFT, 990,
				"1. She ate a red ______ after lunch.",
				"",
				"2. Please open the ______, it is hot in here.",
				"",
				"3. We crossed the ______ in a small boat.");
		return page.saved(file);
	}

	/**
	 * An exercise that starts at the foot of the left column and goes on at the top of the right one. Each part is over
	 * half of the page high, so the two stacked are taller than the page.
	 */
	static byte[] continued(Path file) {
		LlmCheckImages page = new LlmCheckImages();
		page.heading(LEFT, 150, "Правило");
		page.lines(LEFT, 220,
				"Глаголы в настоящем времени",
				"изменяются по лицам и числам:",
				"я читаю, ты читаешь, он читает,",
				"мы читаем, вы читаете, они читают.");
		page.heading(LEFT, 620, "1. Вставьте глагол.");
		page.sentence(LEFT, 710, "1) Мама ______ (готовить) обед.");
		page.sentence(LEFT, 1055, "2) Дети ______ (играть) во дворе.");
		page.sentence(LEFT, 1400, "3) Я ______ (писать) письмо.");
		page.sentence(RIGHT, 160, "4) Мы ______ (гулять) в парке.");
		page.sentence(RIGHT, 505, "5) Ты ______ (рисовать) дом.");
		page.sentence(RIGHT, 850, "6) Птицы ______ (петь) утром.");
		page.heading(RIGHT, 1320, "2. Верно или неверно?");
		page.lines(RIGHT, 1400,
				"Напишите В (верно) или Н (неверно).",
				"",
				"1) Зимой идёт снег.          ___",
				"",
				"2) Рыбы живут на деревьях.   ___",
				"",
				"3) Солнце светит днём.       ___");
		return page.saved(file);
	}

	/** A sentence with ruled lines under it to write on. */
	private void sentence(int x, int y, String text) {
		lines(x, y, text);
		for (int i = 1; i <= 5; i++) {
			graphics.drawLine(x, y + i * 55, x + 480, y + i * 55);
		}
	}

	/**
	 * Two columns with two blocks each, a block over the whole width, and one more in each column below it. The blocks of
	 * the two columns stand side by side, so an order by rows differs from the order by columns.
	 */
	static byte[] columnBands(Path file) {
		LlmCheckImages page = new LlmCheckImages();
		page.heading(LEFT, 150, "Имя существительное");
		page.lines(LEFT, 215,
				"Существительное называет предмет",
				"и отвечает на вопросы кто? что?",
				"Примеры: кот, река, школа.");
		page.heading(LEFT, 530, "1. Вставьте слово.");
		page.lines(LEFT, 600,
				"1) Утром ______ (солнце) встаёт.",
				"",
				"2) В саду растёт ______ (яблоня).",
				"",
				"3) Мы кормим ______ (белка).");
		page.heading(RIGHT, 150, "2. Верно или неверно?");
		page.lines(RIGHT, 215,
				"Напишите В (верно) или Н (неверно).",
				"",
				"1) Лёд тяжелее камня.        ___",
				"",
				"2) В году четыре сезона.     ___",
				"",
				"3) Кошки умеют летать.       ___");
		page.heading(RIGHT, 660, "3. Выберите правильный ответ.");
		page.lines(RIGHT, 730,
				"1) Кто даёт молоко?",
				"    а) корова    б) щука    в) дятел",
				"",
				"2) Где живёт рыба?",
				"    а) в реке    б) в гнезде",
				"",
				"3) Что светит ночью?",
				"    а) луна      б) трава");
		page.heading(LEFT, 1180, "Запомните: имена собственные пишутся с большой буквы");
		page.lines(LEFT, 1245,
				"Имена людей, клички животных, названия городов и рек всегда пишут",
				"с заглавной буквы. Например: Маша, пёс Барсик, город Тверь, река Волга.");
		page.heading(LEFT, 1450, "4. Вставьте глагол.");
		page.lines(LEFT, 1520,
				"1) Лодка ______ (плыть) по реке.",
				"",
				"2) Мой кот ______ (спать) весь день.",
				"",
				"3) Я ______ (жить) в Твери.");
		page.heading(RIGHT, 1450, "5. Что пишется с большой буквы?");
		page.lines(RIGHT, 1520,
				"1) Какое слово — имя?",
				"    а) Вера      б) стол",
				"",
				"2) Какое слово — город?",
				"    а) дорога    б) Казань");
		return page.saved(file);
	}

	/** A listening test with one solved example and no other solution, then an exercise that needs no recording. */
	static byte[] listening(Path file) {
		LlmCheckImages page = new LlmCheckImages();
		page.heading(LEFT, 150, "1  Listen to Nora and choose the correct answer.");
		page.lines(LEFT, 230,
				"Example:  0. Nora spent the weekend ...",
				"     a) at home     b) by a lake     c) in a city",
				"",
				"1. She travelled there by ...",
				"     a) train       b) bus           c) bicycle",
				"",
				"2. The weather on Saturday was ...",
				"     a) rainy       b) windy         c) sunny",
				"",
				"3. In the evening she cooked ...",
				"     a) soup        b) fish          c) pancakes",
				"",
				"4. On Sunday she met ...",
				"     a) her aunt    b) a neighbour   c) her teacher");
		// the example is solved: its answer is circled
		page.graphics.drawOval(LEFT + 210, 248, 180, 40);
		page.heading(LEFT, 1100, "2  Write the verb in brackets in the past simple.");
		page.lines(LEFT, 1180,
				"1. Yesterday we ______ (walk) to the old mill.",
				"",
				"2. My uncle ______ (paint) the gate last week.",
				"",
				"3. The children ______ (play) chess after dinner.");
		return page.saved(file);
	}

	/** One gap-fill exercise of 27 sentences, more than the 25 gaps of the item type. */
	static byte[] tooManyGaps(Path file) {
		LlmCheckImages page = new LlmCheckImages();
		page.heading(LEFT, 150, "1  Write the verb in brackets in the present simple.");
		page.lines(LEFT, 230,
				"1. Lena ______ (drink) tea in the morning.",
				"2. Her brother ______ (ride) a red bicycle.",
				"3. The baker ______ (open) his shop at six.",
				"4. Our cat ______ (sleep) on the warm step.",
				"5. Mrs Hill ______ (teach) music on Fridays.",
				"6. The bus ______ (stop) near the library.",
				"7. Oleg ______ (carry) water to the garden.",
				"8. The river ______ (turn) left at the bridge.",
				"9. My aunt ______ (bake) bread on Sundays.",
				"10. The shop ______ (close) late in summer.",
				"11. A gardener ______ (cut) the grass here.",
				"12. The clock ______ (ring) every hour.",
				"13. Vera ______ (write) letters to her friend.",
				"14. The dog ______ (bark) at the postman.",
				"15. Grandpa ______ (read) the paper slowly.",
				"16. The sun ______ (rise) behind the hill.",
				"17. Nina ______ (sing) while she cooks.",
				"18. The train ______ (leave) from platform two.",
				"19. A nurse ______ (work) at night.",
				"20. The wind ______ (blow) from the sea.",
				"21. Pavel ______ (wash) the car on Saturday.",
				"22. The owl ______ (hunt) after dark.",
				"23. My cousin ______ (study) maps.",
				"24. The farmer ______ (feed) the geese.",
				"25. Ira ______ (draw) horses very well.",
				"26. The museum ______ (show) old coins.",
				"27. Uncle Max ______ (fix) broken chairs.");
		return page.saved(file);
	}

	/** A numbered task line above a gap fill, and far below it an exercise that no task line, heading or number has. */
	static byte[] taskLine(Path file) {
		LlmCheckImages page = new LlmCheckImages();
		page.heading(LEFT, 150, "4  Put the verbs into the past simple.");
		page.lines(LEFT, 225,
				"1. Yesterday Mila ______ (clean) her bicycle.",
				"",
				"2. Then she ______ (ride) to the lake.",
				"",
				"3. Her friends ______ (wait) on the shore.",
				"",
				"4. They all ______ (enjoy) the picnic.");
		page.lines(LEFT, 1000,
				"1. Which animal gives us wool?",
				"     a) a sheep      b) a frog       c) a hen",
				"",
				"2. How many legs does a spider have?",
				"     a) six          b) eight        c) ten",
				"",
				"3. Where does a camel usually live?",
				"     a) in a desert     b) in the sea     c) in a nest");
		return page.saved(file);
	}

	/** A numbered task line in Russian above a true or false exercise. */
	static byte[] russianTaskLine(Path file) {
		LlmCheckImages page = new LlmCheckImages();
		page.heading(LEFT, 150, "3. Отметьте, какие утверждения верны, а какие нет.");
		page.lines(LEFT, 225,
				"1) Ежи зимой спят.               ___",
				"",
				"2) Реки текут в гору.            ___",
				"",
				"3) Суп обычно едят ложкой.       ___",
				"",
				"4) Ночью на небе видно луну.     ___");
		return page.saved(file);
	}

	/** A task line, the passage it is about under it, and the true or false statements under the passage. */
	static byte[] passageUnderTaskLine(Path file) {
		LlmCheckImages page = new LlmCheckImages();
		page.heading(LEFT, 150, "2  Read the text and mark the statements true or false.");
		page.lines(LEFT, 225,
				"Olga keeps bees on the roof of an old bakery. Each spring she",
				"paints the hives yellow, so that her neighbours can see them.",
				"The bees fly to the lime trees by the station, and their honey",
				"smells of lime flowers. In autumn Olga gives a jar of it to every",
				"family in the house.");
		page.lines(LEFT, 540,
				"1. Olga keeps her bees in a field.              ___",
				"",
				"2. The hives are painted yellow.                ___",
				"",
				"3. The lime trees grow near the station.        ___");
		return page.saved(file);
	}

	/** A writing task with its questions, a box of phrases, an example, ruled lines and a small decoration. */
	static Drawn writingTask(Path file) {
		LlmCheckImages page = new LlmCheckImages();
		page.task(LEFT, 150, "3", WRITING_TASK);
		for (int i = 0; i < WRITING_QUESTIONS.size(); i++) {
			page.line(LEFT, 225 + i * 50, (i + 1) + ". " + WRITING_QUESTIONS.get(i));
		}
		page.graphics.drawRect(LEFT, 400, 800, 150);
		page.line(LEFT + 30, 450, WRITING_BOX);
		page.line(LEFT + 30, 515, String.join("      ", WRITING_PHRASES));
		page.line(LEFT, 630, WRITING_EXAMPLE_LABEL + ": " + WRITING_EXAMPLE);
		page.ruled(LEFT, 720, 1000, 5);
		page.smallBoat(880, 215);
		return page.drawn(file);
	}

	/** A task to discuss two questions and a task to read a passage aloud. */
	static Drawn speakingTasks(Path file) {
		LlmCheckImages page = new LlmCheckImages();
		page.task(LEFT, 150, "1", DISCUSS_TASK);
		page.line(LEFT, 225, DISCUSS_QUESTIONS.get(0));
		page.line(LEFT, 275, DISCUSS_QUESTIONS.get(1));
		page.task(LEFT, 500, "2", ALOUD_TASK);
		page.line(LEFT, 575, ALOUD_START + ". " + ALOUD_SECOND);
		page.line(LEFT, 620, ALOUD_SECOND_END + ".");
		return page.drawn(file);
	}

	/** A writing task and a speaking task in Russian. */
	static Drawn russianOpenTasks(Path file) {
		LlmCheckImages page = new LlmCheckImages();
		page.task(LEFT, 150, "4.", LETTER_TASK);
		page.line(LEFT, 225, LETTER_QUESTIONS.get(0));
		page.line(LEFT, 275, LETTER_QUESTIONS.get(1));
		page.task(LEFT, 500, "5.", HOLIDAY_TASK);
		page.line(LEFT, 575, HOLIDAY_QUESTIONS.get(0));
		page.line(LEFT, 625, HOLIDAY_QUESTIONS.get(1));
		return page.drawn(file);
	}

	/** Two tasks that cannot be done without the framed drawings under them. */
	static Drawn pictureTasks(Path file) {
		LlmCheckImages page = new LlmCheckImages();
		page.wanted.add(page.task(LEFT, 150, "1", PHOTOS_TASK));
		Rectangle left = page.frame(LEFT, 200, 500, 360);
		page.house(left);
		Rectangle right = page.frame(660, 200, 500, 360);
		page.boat(right);
		page.wanted.add(page.task(LEFT, 800, "2", STORY_TASK));
		Rectangle below = page.frame(LEFT, 850, 700, 500);
		page.kite(below);
		page.drawings.addAll(List.of(left, right, below));
		return page.drawn(file);
	}

	/** A table to fill in own words, with a ruled grid and empty cells. */
	static Drawn tableTask(Path file) {
		LlmCheckImages page = new LlmCheckImages();
		page.task(LEFT, 150, "6", TABLE_TASK);
		int[] columns = { LEFT, 290, 580, 870, 1160 };
		int[] rows = { 220, 290, 390, 490 };
		for (int x : columns) {
			page.graphics.drawLine(x, rows[0], x, rows[rows.length - 1]);
		}
		for (int y : rows) {
			page.graphics.drawLine(columns[0], y, columns[columns.length - 1], y);
		}
		for (int i = 0; i < TABLE_HEADINGS.size(); i++) {
			page.line(columns[i + 1] + 20, 265, TABLE_HEADINGS.get(i));
		}
		for (int i = 0; i < TABLE_ANIMALS.size(); i++) {
			page.line(columns[0] + 20, rows[i + 1] + 60, TABLE_ANIMALS.get(i));
		}
		return page.drawn(file);
	}

	/** Two columns: sentences with gaps on the left, open questions with ruled lines on the right. */
	static Drawn gapsBesideQuestions(Path file) {
		LlmCheckImages page = new LlmCheckImages();
		page.task(LEFT, 150, "1", "Complete the sentences.");
		page.line(LEFT, 225, "1. My uncle ______ (grow) beans.");
		page.line(LEFT, 285, "2. We ______ (visit) him in June.");
		page.line(LEFT, 345, "3. The goat ______ (eat) the paper.");
		page.line(LEFT, 405, "4. I ______ (carry) the basket.");
		int right = 630;
		page.task(right, 150, "2", GARDEN_TASK, 26);
		for (int i = 0; i < GARDEN_QUESTIONS.size(); i++) {
			page.line(right, 225 + i * 180, GARDEN_QUESTIONS.get(i));
			page.ruled(right, 280 + i * 180, 540, 2);
		}
		return page.drawn(file);
	}

	/** A passage and, under it, open questions about it. */
	static Drawn passageWithQuestions(Path file) {
		LlmCheckImages page = new LlmCheckImages();
		page.line(LEFT, 150, LIGHTHOUSE_START + ". " + LIGHTHOUSE_FRIDAY);
		page.line(LEFT, 195, LIGHTHOUSE_GLASS + ". " + LIGHTHOUSE_GULLS);
		page.line(LEFT, 240, LIGHTHOUSE_BOAT + ".");
		page.task(LEFT, 420, "7", LIGHTHOUSE_TASK);
		for (int i = 0; i < LIGHTHOUSE_QUESTIONS.size(); i++) {
			page.line(LEFT, 495 + i * 50, LIGHTHOUSE_QUESTIONS.get(i));
		}
		return page.drawn(file);
	}

	/** A choice of topics to write about and a choice of questions to talk about. */
	static Drawn choiceOfTopics(Path file) {
		LlmCheckImages page = new LlmCheckImages();
		page.task(LEFT, 150, "8", TOPIC_TASK);
		page.line(LEFT, 225, "a) " + TOPICS.get(0));
		page.line(LEFT, 275, "b) " + TOPICS.get(1));
		page.line(LEFT, 325, "c) " + TOPICS.get(2));
		page.task(LEFT, 550, "9", QUESTION_TASK);
		page.line(LEFT, 625, "a) " + CHOSEN_QUESTIONS.get(0));
		page.line(LEFT, 675, "b) " + CHOSEN_QUESTIONS.get(1));
		return page.drawn(file);
	}

	/** Two tasks that need a recording and one that speaks about underlined words. */
	static Drawn tasksThatStayImages(Path file) {
		LlmCheckImages page = new LlmCheckImages();
		page.wanted.add(page.task(LEFT, 150, "1", "Listen and repeat."));
		page.wanted.add(page.line(LEFT, 225, "ship      sheep      chip      cheap"));
		page.wanted.add(page.task(LEFT, 450, "2", "Listen to Sam and answer in your own words."));
		page.wanted.add(page.line(LEFT, 525, "Where does Sam work?"));
		page.wanted.add(page.line(LEFT, 575, "What does he like about it?"));
		page.wanted.add(page.task(LEFT, 800, "3",
				"Write the sentences again with other words for the underlined ones."));
		page.wanted.add(page.underlined(LEFT, 875, "The soup was ", "very nice", "."));
		page.wanted.add(page.underlined(LEFT, 935, "Our walk was ", "very long", "."));
		return page.drawn(file);
	}

	/** A test and a true or false exercise that each also ask to write or speak afterwards. */
	static Drawn exercisesWithFollowUp(Path file) {
		LlmCheckImages page = new LlmCheckImages();
		page.task(LEFT, 150, "1", "Choose the correct answer. Then write why.");
		page.line(LEFT, 225, "1. Which one can you wear?");
		page.line(LEFT, 275, "     a) a scarf     b) a spoon     c) a ladder");
		page.task(LEFT, 500, "2", "True or false? Then tell your partner why.");
		page.line(LEFT, 575, "1. A year has twelve months.");
		page.line(700, 575, "___");
		page.line(LEFT, 635, "2. Snow is warm.");
		page.line(700, 635, "___");
		return page.drawn(file);
	}

	/**
	 * A drawing beside a gap exercise that a task above and a task below it need, so that a rectangle from either task
	 * line to the drawing covers the exercise.
	 */
	static Drawn sharedPicture(Path file) {
		LlmCheckImages page = new LlmCheckImages();
		page.wanted.add(page.task(LEFT, 200, "1", MARKET_TASK));
		page.task(LEFT, 600, "2", COMPLETE_TASK);
		page.numbered(LEFT, 675, 60, MARKET_SENTENCES);
		Rectangle market = page.frame(700, 500, 480, 400);
		page.market(market);
		page.drawings.add(market);
		page.wanted.add(page.task(LEFT, 1250, "3", NEXT_TASK));
		return page.drawn(file);
	}

	/** A wide gap exercise with a framed house beside its lower half. */
	static Drawn drawingBesideExercise(Path file) {
		LlmCheckImages page = new LlmCheckImages();
		page.task(LEFT, 140, "1", HOUSE_TASK);
		page.numbered(LEFT, 240, 180, HOUSE_SENTENCES);
		Rectangle frame = page.frame(700, 420, 500, 180);
		page.scaled(800, 396, 0.6, () -> page.house(new Rectangle()));
		page.drawings.add(frame);
		return page.drawn(file);
	}

	/** A passage in lines of their own with a framed dog beside them, and statements about it below. */
	static Drawn passageWithDrawing(Path file) {
		LlmCheckImages page = new LlmCheckImages();
		for (int i = 0; i < DOG_SENTENCES.size(); i++) {
			page.line(LEFT, 180 + i * 100, DOG_SENTENCES.get(i));
		}
		Rectangle frame = page.frame(760, 150, 380, 260);
		page.scaled(793, 198, 1.5, () -> page.dog(0, 0));
		page.graphics.drawLine(785, 364, 1115, 364);
		page.drawings.add(frame);
		page.task(LEFT, 700, "1", MARK_TASK);
		page.statements(LEFT, 780, DOG_STATEMENTS);
		return page.drawn(file);
	}

	/** Two exercises on a page with a band, a logo, ornaments and icons, none of which the reader needs. */
	static Drawn pageDecoration(Path file) {
		LlmCheckImages page = new LlmCheckImages();
		page.graphics.setColor(new Color(40, 90, 160));
		page.graphics.fillRect(0, 0, WIDTH, 110);
		page.graphics.setColor(Color.WHITE);
		page.graphics.fillOval(1120, 15, 80, 80);
		page.graphics.setFont(new Font(Font.SANS_SERIF, Font.BOLD, 36));
		page.graphics.drawString(DECORATION_HEADER, LEFT, 70);
		page.graphics.setColor(new Color(40, 90, 160));
		page.graphics.drawString(DECORATION_LOGO, 1136, 68);
		page.graphics.setColor(Color.BLACK);
		page.pencil(45, 232);
		page.task(100, 260, "1", COMPLETE_TASK);
		page.numbered(100, 340, 60, TOWN_SENTENCES);
		page.pencil(45, 672);
		page.task(100, 700, "2", QUIZ_TASK);
		page.statements(100, 780, QUIZ_STATEMENTS);
		for (int x = 100; x <= 1140; x += 80) {
			page.filled(new Color(230, 150, 40),
					polygon(x, 1668, x + 12, 1680, x, 1692, x - 12, 1680));
		}
		page.printed.add(DECORATION_HEADER);
		page.printed.add(DECORATION_LOGO);
		return page.drawn(file);
	}

	/** A framed drawing of a house, a boat and a kite over the whole page, without any text. */
	static Drawn oneLargeDrawing(Path file) {
		LlmCheckImages page = new LlmCheckImages();
		page.frame(20, 20, 1200, 1714);
		page.scaled(220, -6, 1.6, () -> page.house(new Rectangle()));
		page.scaled(220, 544, 1.6, () -> page.boat(new Rectangle()));
		page.scaled(95, 1050, 1.5, () -> page.kite(new Rectangle()));
		// one band for each drawing, inside the lines of the frame
		page.drawings.addAll(List.of(page.ink(new Rectangle(40, 40, 1160, 490)),
				page.ink(new Rectangle(40, 530, 1160, 570)),
				page.ink(new Rectangle(40, 1100, 1160, 628))));
		return page.drawn(file);
	}

	/** A row of four small unframed drawings between the task line and the sentences about them. */
	static Drawn rowOfDrawings(Path file) {
		LlmCheckImages page = new LlmCheckImages();
		page.task(LEFT, 140, "1", ROW_TASK);
		page.graphics.setStroke(new BasicStroke(3));
		page.scaled(110, 270, 1.2, () -> page.smallBoat(0, 0));
		page.scaled(350, 270, 1.2, () -> page.dog(0, 0));
		page.tree(680, 260);
		page.smallKite(900, 260);
		// one column for each drawing
		for (int[] column : new int[][] { { 0, 320 }, { 320, 320 }, { 640, 220 }, { 860, WIDTH - 860 } }) {
			page.drawings.add(page.ink(new Rectangle(column[0], 220, column[1], 240)));
		}
		page.numbered(LEFT, 540, 60, ROW_SENTENCES);
		return page.drawn(file);
	}

	/** A writing task with a map, a captioned picture of a house and a short text, in Russian. */
	static Drawn russianPictures(Path file) {
		LlmCheckImages page = new LlmCheckImages();
		page.task(LEFT, 140, "1.", MAP_TASK);
		Rectangle map = page.frame(LEFT, 200, 700, 450);
		page.map(map);
		Rectangle photo = page.frame(LEFT, 720, 500, 330);
		page.house(photo);
		Rectangle caption = page.line(LEFT, 1092, PHOTO_CAPTION);
		for (int i = 0; i < TOWN_TEXT.size(); i++) {
			page.line(LEFT, 1220 + i * 50, TOWN_TEXT.get(i));
		}
		page.drawings.addAll(List.of(map, photo, caption));
		return page.drawn(file);
	}

	private void numbered(int x, int y, int step, List<String> sentences) {
		for (int i = 0; i < sentences.size(); i++) {
			line(x, y + i * step, (i + 1) + ". " + sentences.get(i));
		}
	}

	/** Numbered statements, each with a blank to mark. */
	private void statements(int x, int y, List<String> statements) {
		for (int i = 0; i < statements.size(); i++) {
			line(x, y + i * 60, (i + 1) + ". " + statements.get(i));
			line(x + 620, y + i * 60, "___");
		}
	}

	/** Draws with {@code factor} times the size, the origin moved to x and y. */
	private void scaled(int x, int y, double factor, Runnable drawing) {
		AffineTransform before = graphics.getTransform();
		graphics.translate(x, y);
		graphics.scale(factor, factor);
		drawing.run();
		graphics.setTransform(before);
	}

	/** The box of everything drawn in the region. */
	private Rectangle ink(Rectangle region) {
		Rectangle box = null;
		for (int y = region.y; y < region.y + region.height; y++) {
			for (int x = region.x; x < region.x + region.width; x++) {
				if ((image.getRGB(x, y) & 0xFFFFFF) != 0xFFFFFF) {
					Rectangle pixel = new Rectangle(x, y, 1, 1);
					box = box == null ? pixel : box.union(pixel);
				}
			}
		}
		return box;
	}

	private void tree(int x, int y) {
		filled(new Color(130, 80, 40), new Rectangle(x + 45, y + 85, 25, 65));
		filled(new Color(80, 160, 70), new Ellipse2D.Double(x, y, 115, 105));
	}

	private void smallKite(int x, int y) {
		filled(new Color(230, 70, 60), polygon(x + 60, y, x + 115, y + 55, x + 60, y + 120, x + 5, y + 55));
		graphics.drawLine(x + 60, y, x + 60, y + 120);
		graphics.drawLine(x + 5, y + 55, x + 115, y + 55);
		graphics.drawLine(x + 60, y + 120, x + 95, y + 140);
		graphics.drawLine(x + 95, y + 140, x + 75, y + 165);
		filled(new Color(250, 200, 40), polygon(x + 82, y + 130, x + 108, y + 150, x + 108, y + 130, x + 82, y + 150));
	}

	private void pencil(int x, int y) {
		filled(new Color(250, 200, 40), polygon(x, y + 24, x + 22, y + 2, x + 30, y + 10, x + 8, y + 32));
		filled(new Color(250, 210, 170), polygon(x, y + 24, x + 8, y + 32, x - 6, y + 38));
	}

	/** Roads with a school, a park and a library, each named. */
	private void map(Rectangle frame) {
		int x = frame.x;
		int y = frame.y;
		graphics.setColor(new Color(190, 190, 190));
		graphics.setStroke(new BasicStroke(30));
		graphics.drawLine(x + 25, y + 230, x + 675, y + 230);
		graphics.drawLine(x + 340, y + 30, x + 340, y + 420);
		graphics.setColor(Color.BLACK);
		graphics.setStroke(new BasicStroke(4));
		filled(new Color(220, 110, 90), new Rectangle(x + 80, y + 70, 150, 90));
		filled(new Color(190, 60, 50), polygon(x + 70, y + 70, x + 155, y + 25, x + 240, y + 70));
		for (int i = 0; i < 3; i++) {
			filled(new Color(80, 160, 70), new Ellipse2D.Double(x + 440 + i * 65, y + 60 + (i % 2) * 30, 60, 60));
		}
		filled(new Color(120, 160, 220), new Rectangle(x + 450, y + 290, 180, 90));
		for (int i = 0; i < 4; i++) {
			filled(Color.WHITE, new Rectangle(x + 468 + i * 40, y + 315, 24, 65));
		}
		graphics.setFont(new Font(Font.SANS_SERIF, Font.BOLD, 26));
		graphics.drawString(MAP_LABELS.get(0), x + 115, y + 195);
		graphics.drawString(MAP_LABELS.get(1), x + 505, y + 185);
		graphics.drawString(MAP_LABELS.get(2), x + 460, y + 415);
	}

	/** A task line with its exercise number, which is not among the printed words. The box around the line. */
	private Rectangle task(int x, int y, String number, String text) {
		return task(x, y, number, text, 28);
	}

	private Rectangle task(int x, int y, String number, String text, int size) {
		graphics.setFont(new Font(Font.SANS_SERIF, Font.BOLD, size));
		printed.add(text);
		return written(x, y, number + "  " + text);
	}

	private Rectangle line(int x, int y, String text) {
		graphics.setFont(new Font(Font.SANS_SERIF, Font.PLAIN, 27));
		printed.add(text);
		return written(x, y, text);
	}

	private Rectangle underlined(int x, int y, String before, String marked, String after) {
		Rectangle box = line(x, y, before + marked + after);
		FontMetrics metrics = graphics.getFontMetrics();
		Rectangle underline = new Rectangle(
				x + metrics.stringWidth(before), y + 4, metrics.stringWidth(marked), 2);
		graphics.fill(underline);
		return box.union(underline);
	}

	/** The line is drawn and the box around its ink returned: a rectangle tight round what is seen holds it. */
	private Rectangle written(int x, int y, String text) {
		graphics.drawString(text, x, y);
		Rectangle box = new TextLayout(text, graphics.getFont(), graphics.getFontRenderContext())
				.getPixelBounds(null, x, y);
		if (box.x + box.width > WIDTH) {
			throw new IllegalStateException("wider than the page: " + text);
		}
		return box;
	}

	/** Lines to write on, the first at {@code y}. */
	private void ruled(int x, int y, int width, int count) {
		for (int i = 0; i < count; i++) {
			graphics.drawLine(x, y + i * 55, x + width, y + i * 55);
		}
	}

	/** The frame of a drawing, which its rule wants inside a block. */
	private Rectangle frame(int x, int y, int width, int height) {
		Rectangle frame = new Rectangle(x, y, width, height);
		graphics.setStroke(new BasicStroke(4));
		graphics.drawRect(x, y, width, height);
		wanted.add(frame);
		return frame;
	}

	private void filled(Color color, Shape shape) {
		graphics.setColor(color);
		graphics.fill(shape);
		graphics.setColor(Color.BLACK);
		graphics.draw(shape);
	}

	private static Polygon polygon(int... points) {
		Polygon polygon = new Polygon();
		for (int i = 0; i < points.length; i += 2) {
			polygon.addPoint(points[i], points[i + 1]);
		}
		return polygon;
	}

	private void house(Rectangle frame) {
		int x = frame.x;
		int y = frame.y;
		filled(new Color(245, 215, 140), new Rectangle(x + 50, y + 170, 220, 150));
		filled(new Color(190, 60, 50), polygon(x + 30, y + 170, x + 160, y + 60, x + 290, y + 170));
		filled(new Color(130, 80, 40), new Rectangle(x + 135, y + 235, 55, 85));
		filled(new Color(150, 205, 240), new Rectangle(x + 70, y + 200, 45, 45));
		filled(new Color(150, 205, 240), new Rectangle(x + 210, y + 200, 45, 45));
		filled(new Color(130, 80, 40), new Rectangle(x + 385, y + 220, 30, 100));
		filled(new Color(80, 160, 70), new Ellipse2D.Double(x + 335, y + 90, 130, 150));
		graphics.drawLine(x + 20, y + 320, x + 480, y + 320);
	}

	private void boat(Rectangle frame) {
		int x = frame.x;
		int y = frame.y;
		filled(new Color(250, 200, 40), new Ellipse2D.Double(x + 370, y + 40, 80, 80));
		for (int i = 0; i < 8; i++) {
			double angle = i * Math.PI / 4;
			graphics.drawLine((int) (x + 410 + 50 * Math.cos(angle)), (int) (y + 80 + 50 * Math.sin(angle)),
					(int) (x + 410 + 70 * Math.cos(angle)), (int) (y + 80 + 70 * Math.sin(angle)));
		}
		graphics.drawLine(x + 220, y + 60, x + 220, y + 240);
		filled(new Color(230, 230, 230), polygon(x + 230, y + 70, x + 330, y + 220, x + 230, y + 220));
		filled(new Color(230, 230, 230), polygon(x + 210, y + 90, x + 130, y + 220, x + 210, y + 220));
		filled(new Color(170, 90, 40), polygon(x + 100, y + 240, x + 360, y + 240, x + 310, y + 295, x + 150, y + 295));
		graphics.setColor(new Color(30, 110, 200));
		for (int row = 0; row < 2; row++) {
			for (int i = 0; i < 9; i++) {
				graphics.drawArc(x + 20 + i * 51, y + 290 + row * 28, 51, 24, 0, row == 0 ? -180 : 180);
			}
		}
		graphics.setColor(Color.BLACK);
	}

	private void kite(Rectangle frame) {
		int x = frame.x;
		int y = frame.y;
		graphics.drawLine(x + 30, y + 440, x + 670, y + 440);
		// the child, its hand up with the string of the kite
		filled(new Color(250, 210, 170), new Ellipse2D.Double(x + 150, y + 190, 70, 70));
		graphics.fillOval(x + 170, y + 212, 7, 7);
		graphics.fillOval(x + 195, y + 212, 7, 7);
		graphics.drawArc(x + 170, y + 222, 32, 22, 200, 140);
		filled(new Color(60, 110, 200), polygon(x + 185, y + 260, x + 140, y + 370, x + 230, y + 370));
		graphics.drawLine(x + 165, y + 370, x + 150, y + 440);
		graphics.drawLine(x + 205, y + 370, x + 220, y + 440);
		graphics.drawLine(x + 172, y + 290, x + 110, y + 340);
		graphics.drawLine(x + 198, y + 290, x + 270, y + 250);
		graphics.drawLine(x + 270, y + 250, x + 470, y + 160);
		filled(new Color(230, 70, 60), polygon(x + 470, y + 40, x + 550, y + 110, x + 470, y + 210, x + 400, y + 110));
		graphics.drawLine(x + 470, y + 40, x + 470, y + 210);
		graphics.drawLine(x + 400, y + 110, x + 550, y + 110);
		graphics.drawLine(x + 470, y + 210, x + 530, y + 250);
		graphics.drawLine(x + 530, y + 250, x + 540, y + 310);
		filled(new Color(250, 200, 40),
				polygon(x + 515, y + 235, x + 545, y + 265, x + 545, y + 235, x + 515, y + 265));
		filled(new Color(250, 200, 40),
				polygon(x + 525, y + 295, x + 555, y + 325, x + 555, y + 295, x + 525, y + 325));
		dog(x + 390, y + 330);
	}

	/** A dog that looks to the right, about 190 wide and 110 high, its feet at {@code y + 110}. */
	private void dog(int x, int y) {
		Color fur = new Color(180, 125, 70);
		for (int leg : new int[] { 30, 55, 105, 130 }) {
			filled(fur, new Rectangle(x + leg, y + 65, 15, 45));
		}
		graphics.drawLine(x + 25, y + 50, x, y + 10);
		filled(fur, new Ellipse2D.Double(x + 20, y + 35, 135, 55));
		filled(fur, new Ellipse2D.Double(x + 125, y, 60, 60));
		filled(fur, new Ellipse2D.Double(x + 170, y + 25, 38, 26));
		filled(new Color(110, 70, 35), new Ellipse2D.Double(x + 130, y + 2, 20, 45));
		graphics.fillOval(x + 163, y + 18, 8, 8);
		graphics.fillOval(x + 198, y + 30, 11, 11);
	}

	private void smallBoat(int x, int y) {
		filled(new Color(230, 230, 230), polygon(x + 68, y, x + 115, y + 60, x + 68, y + 60));
		graphics.drawLine(x + 62, y, x + 62, y + 70);
		filled(new Color(170, 90, 40), polygon(x, y + 70, x + 140, y + 70, x + 112, y + 100, x + 28, y + 100));
		graphics.drawArc(x, y + 100, 46, 14, 0, -180);
		graphics.drawArc(x + 46, y + 100, 46, 14, 0, -180);
		graphics.drawArc(x + 92, y + 100, 46, 14, 0, -180);
	}

	/** A stall with fruit under an awning, the seller behind it, a buyer beside it and a dog. */
	private void market(Rectangle frame) {
		int x = frame.x;
		int y = frame.y;
		for (int i = 0; i < 6; i++) {
			filled(i % 2 == 0 ? new Color(220, 60, 50) : Color.WHITE,
					polygon(x + 30 + i * 45, y + 40, x + 75 + i * 45, y + 40, x + 75 + i * 45, y + 95,
							x + 52 + i * 45, y + 110, x + 30 + i * 45, y + 95));
		}
		graphics.drawLine(x + 40, y + 100, x + 40, y + 355);
		graphics.drawLine(x + 290, y + 100, x + 290, y + 355);
		person(x + 165, y + 125, new Color(60, 140, 80));
		filled(new Color(190, 140, 90), new Rectangle(x + 25, y + 240, 280, 30));
		filled(new Color(150, 100, 60), new Rectangle(x + 45, y + 270, 240, 60));
		Color[] fruit = { new Color(230, 40, 40), new Color(250, 150, 20), new Color(130, 60, 150) };
		for (int heap = 0; heap < 3; heap++) {
			int left = x + 40 + heap * 90;
			for (int[] at : new int[][] { { 0, 0 }, { 24, 0 }, { 48, 0 }, { 12, -21 }, { 36, -21 }, { 24, -42 } }) {
				filled(fruit[heap], new Ellipse2D.Double(left + at[0], y + 216 + at[1], 24, 24));
			}
		}
		person(x + 390, y + 130, new Color(60, 110, 200));
		graphics.drawLine(x + 375, y + 285, x + 370, y + 355);
		graphics.drawLine(x + 405, y + 285, x + 410, y + 355);
		graphics.drawLine(x + 15, y + 355, x + 465, y + 355);
		dog(x + 90, y + 245);
	}

	/** A head, a body and two arms; the head at {@code y}, the body down to {@code y + 155}. */
	private void person(int middle, int y, Color clothes) {
		filled(new Color(250, 210, 170), new Ellipse2D.Double(middle - 28, y, 56, 56));
		graphics.fillOval(middle - 13, y + 20, 6, 6);
		graphics.fillOval(middle + 8, y + 20, 6, 6);
		graphics.drawArc(middle - 13, y + 27, 27, 18, 200, 140);
		filled(clothes, polygon(middle - 20, y + 58, middle + 20, y + 58, middle + 35, y + 155, middle - 35, y + 155));
		graphics.drawLine(middle - 22, y + 75, middle - 60, y + 115);
		graphics.drawLine(middle + 22, y + 75, middle + 60, y + 115);
	}

	private Drawn drawn(Path file) {
		return new Drawn(saved(file), List.copyOf(printed), List.copyOf(wanted), List.copyOf(drawings));
	}

	private void heading(int x, int y, String text) {
		graphics.setFont(new Font(Font.SANS_SERIF, Font.BOLD, 32));
		graphics.drawString(text, x, y);
	}

	private void lines(int x, int y, String... lines) {
		graphics.setFont(new Font(Font.SANS_SERIF, Font.PLAIN, 27));
		for (int i = 0; i < lines.length; i++) {
			graphics.drawString(lines[i], x, y + i * 45);
		}
	}

	private byte[] saved(Path file) {
		graphics.dispose();
		try {
			ByteArrayOutputStream bytes = new ByteArrayOutputStream();
			ImageIO.write(image, "png", bytes);
			Files.write(file, bytes.toByteArray());
			return bytes.toByteArray();
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}
}
