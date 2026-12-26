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
