package com.teachdash.llm.check;

import java.awt.Color;
import java.awt.Font;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;

import javax.imageio.ImageIO;

/** The invented textbook pages of {@code llmCheck}, drawn here so that no real book is in the repository. */
final class LlmCheckImages {

	static final int WIDTH = 1240;
	static final int HEIGHT = 1754;

	private static final int LEFT = 80;
	private static final int RIGHT = 660;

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
