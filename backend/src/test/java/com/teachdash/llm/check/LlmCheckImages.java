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

	/** An exercise that starts at the foot of the left column and goes on at the top of the right one. */
	static byte[] continued(Path file) {
		LlmCheckImages page = new LlmCheckImages();
		page.heading(LEFT, 150, "Правило");
		page.lines(LEFT, 220,
				"Глаголы в настоящем времени",
				"изменяются по лицам и числам:",
				"я читаю, ты читаешь, он читает,",
				"мы читаем, вы читаете, они читают.");
		page.heading(LEFT, 1180, "1. Вставьте глагол.");
		page.lines(LEFT, 1260,
				"1) Мама ______ (готовить) обед.",
				"",
				"2) Дети ______ (играть) во дворе.",
				"",
				"3) Я ______ (писать) письмо.");
		page.lines(RIGHT, 160,
				"4) Мы ______ (гулять) в парке.",
				"",
				"5) Ты ______ (рисовать) дом.",
				"",
				"6) Птицы ______ (петь) утром.");
		page.heading(RIGHT, 700, "2. Верно или неверно?");
		page.lines(RIGHT, 780,
				"Напишите В (верно) или Н (неверно).",
				"",
				"1) Зимой идёт снег.          ___",
				"",
				"2) Рыбы живут на деревьях.   ___",
				"",
				"3) Солнце светит днём.       ___");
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
