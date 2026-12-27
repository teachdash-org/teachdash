package com.teachdash.imports.support;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.awt.Color;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Future;
import java.util.stream.Stream;

import com.teachdash.imports.domain.CropRect;
import com.teachdash.imports.domain.extract.PageAnalysis;

import io.restassured.response.Response;
import tools.jackson.databind.json.JsonMapper;

/**
 * Helpers of the saving tests (content-import R15): invented extraction answers, coloured pages, built analyses, and
 * what was saved read back. No annotation here, so the context stays that of {@link ImportDraftTestBase}.
 */
public abstract class ImportDraftSaveTestBase extends ImportDraftTestBase {

	/** One colour for each horizontal band of a banded page, from the top. */
	protected static final List<Color> BAND_COLOURS = List.of(Color.RED, Color.GREEN, Color.BLUE, Color.BLACK,
			Color.YELLOW, Color.MAGENTA, Color.CYAN, Color.WHITE);

	protected static final String EMPTY_ANSWER = "{\"status\":\"empty\"}";

	protected static final String OTHER_TYPE_ANSWER = "{\"status\":\"other_type\"}";

	private static final JsonMapper JSON = JsonMapper.builder().build();

	// ----- items of an invented bakery, as the model answers them and as they are stored

	protected static final Map<String, Object> BAKERY_THEORY = Map.of("text", "The bakery opens at seven.");

	protected static final Map<String, Object> BAKERY_GAPS = Map.of("pieces", List.of(
			Map.of("text", "The baker bakes "),
			Map.of("answers", List.of("bread")),
			Map.of("text", " every morning.")));

	protected static final Map<String, Object> BAKERY_GAPS_STORED = Map.of("segments", List.of(
			Map.of("type", "text", "text", "The baker bakes "),
			Map.of("type", "gap", "answers", List.of("bread")),
			Map.of("type", "text", "text", " every morning.")));

	protected static final Map<String, Object> BAKERY_STATEMENTS = Map.of("allowNotStated", false, "statements",
			List.of(Map.of("text", "The bakery sells shoes.", "answer", "false"),
					Map.of("text", "The baker gets up early.", "answer", "true")));

	/** As stored: {@code allowNotStated} is left out unless true. */
	protected static final Map<String, Object> BAKERY_STATEMENTS_STORED = Map.of("statements",
			BAKERY_STATEMENTS.get("statements"));

	protected static final Map<String, Object> RUSSIAN_THEORY = Map.of("text",
			"Пекарь встаёт рано и ме\u0301сит тесто.");

	protected static final Map<String, Object> RUSSIAN_PAIRS = Map.of("pairs", List.of(
			Map.of("left", "мука\u0301", "right", "тесто"),
			Map.of("left", "печь", "right", "ещё горячая")));

	// ----- pages

	/** A JPEG page of horizontal bands of this height, coloured as {@link #BAND_COLOURS}. */
	protected static byte[] bandedPage(int width, int bandHeight, int bands) {
		return stripes(width, bandHeight, BAND_COLOURS.subList(0, bands).toArray(Color[]::new));
	}

	/** A JPEG page of horizontal stripes of this height in these colours. */
	protected static byte[] stripes(int width, int stripeHeight, Color... colours) {
		BufferedImage image = CropFixtures.solid(width, stripeHeight * colours.length, Color.WHITE);
		for (int i = 0; i < colours.length; i++) {
			CropFixtures.fill(image, colours[i], 0, i * stripeHeight, width, stripeHeight);
		}
		return CropFixtures.jpegOf(image);
	}

	/** A desk whose one import has these pages. */
	protected Desk deskWithPages(String email, byte[]... pages) {
		Desk desk = desk(email, 1);
		return new Desk(desk.teacher(), desk.client(), desk.course(), desk.lesson(),
				readyImport(desk.teacher(), pages));
	}

	// ----- continued entries of a layout answer

	protected static String withContinues(String entry, String continuesJson) {
		return PageAnalysisTestBase.withContinues(entry, continuesJson);
	}

	protected static String rectJson(String rect) {
		return PageAnalysisTestBase.rectJson(rect);
	}

	// ----- built analyses

	protected static CropRect cropRect(double y, double height) {
		return new CropRect(0, y, 1, height);
	}

	protected static PageAnalysis.Block extractedBlock(int index, CropRect rect, String type,
			Map<String, Object> payload) {
		return new PageAnalysis.Block(index, rect, null, type, PageAnalysis.Status.EXTRACTED, payload, "page", null);
	}

	protected static PageAnalysis.Block failedBlock(int index, CropRect rect, String type, String code) {
		return new PageAnalysis.Block(index, rect, null, type, PageAnalysis.Status.FAILED, null, null, code);
	}

	protected static PageAnalysis analysisOf(PageAnalysis.Block... blocks) {
		return new PageAnalysis(List.of(blocks), null, null, null);
	}

	// ----- a draft through the endpoints

	/** Posts the pages into the lesson, requires the 202 and gives the draft id. */
	protected String draftPages(Desk desk, UUID lesson, Integer... pages) {
		Response posted = postDraft(desk, lesson, pages);
		assertEquals("202", status(posted), posted.asString());
		return posted.jsonPath().getString("draftId");
	}

	/** As {@link #draftPages}, then runs the due jobs. */
	protected String draftAndRun(Desk desk, UUID lesson, Integer... pages) {
		String id = draftPages(desk, lesson, pages);
		runJobs();
		return id;
	}

	/** The GET of a draft as {@link #bodyOf} gives it. */
	protected static Object read(Desk desk, String draftId) {
		return bodyOf(desk.client().get(draftPath(desk.importId(), draftId)));
	}

	protected static Map<String, Object> donePage(int n, UUID part, int saved) {
		return pageView(n, "done", part, saved, 0, 0, List.of(), null);
	}

	protected static Map<String, Object> failedPage(int n, String code) {
		return pageView(n, "failed", null, 0, 0, 0, List.of(), code);
	}

	// ----- a held run

	/** Starts the due jobs in the background with the next provider call held. */
	protected Future<?> startHeldRun() {
		provider.hold(1);
		return runInBackground(worker);
	}

	/**
	 * Waits until the provider got this many requests and the last one is held; false when the run ended first, so a
	 * test goes on to its THEN and shows there what is missing.
	 */
	protected boolean awaitHeldRequest(Future<?> run, int requests) {
		awaitDoneOr(run, () -> provider.requests().size() >= requests);
		return provider.requests().size() >= requests && provider.awaitHeld(1);
	}

	// ----- what was saved

	protected List<String> partTitles(UUID lesson) {
		return partsOf(lesson).stream().map(PartRow::title).toList();
	}

	/** The one part of the lesson with this title. */
	protected UUID partTitled(UUID lesson, String title) {
		List<UUID> ids = partsOf(lesson).stream().filter(part -> title.equals(part.title())).map(PartRow::id).toList();
		assertEquals(1, ids.size(), "parts titled " + title + " among " + partTitles(lesson));
		return ids.get(0);
	}

	/** An item without its id: what a scenario says about it. */
	public record Seen(
			String type,
			String title,
			Map<?, ?> payload,
			boolean teacherOnly) {
	}

	/** An "ok" answer with this item and this {@code instruction}. */
	protected void willExtract(Map<String, ?> item, String answerSource, String instruction) {
		llm.willAnswer(ImportExtractApiTest.instructed(item, answerSource, instruction), 10, 5);
	}

	/** A visible item with this title. */
	protected static Seen titled(String type, String title, Map<String, Object> payload) {
		return new Seen(type, title, payload, false);
	}

	/** A visible item without a title. */
	protected static Seen visible(String type, Map<String, Object> payload) {
		return new Seen(type, null, payload, false);
	}

	protected static Map<?, ?> payloadOf(ItemRow item) {
		return JSON.readValue(item.payload(), Map.class);
	}

	protected List<Seen> seen(UUID part) {
		return itemsOf(part).stream()
				.map(item -> new Seen(item.type(), item.title(), payloadOf(item), item.teacherOnly()))
				.toList();
	}

	protected List<String> typesOf(UUID part) {
		return itemsOf(part).stream().map(ItemRow::type).toList();
	}

	/**
	 * The item is a visible, untitled image with a payload of the media id only, linked to a JPEG library file of the
	 * teacher of this size whose pixels have the colour. Gives the media id.
	 */
	protected UUID assertImage(ItemRow item, UUID teacher, int width, int height, Color colour) {
		assertEquals("image", item.type());
		assertEquals(null, item.title(), "title");
		assertEquals(false, item.teacherOnly(), "teacherOnly");
		assertEquals(Set.of("mediaId"), payloadOf(item).keySet(), "no alt and no caption: " + item.payload());
		UUID mediaId = UUID.fromString((String) payloadOf(item).get("mediaId"));
		assertEquals(List.of(mediaId), jdbc.sql("select media_id from item_media where item_id = :item")
				.param("item", item.id())
				.query(UUID.class)
				.list(), "media of the item");
		MediaRow file = mediaRows().stream().filter(row -> row.id().equals(mediaId)).findFirst().orElseThrow();
		assertEquals(teacher + " image image/jpeg", file.teacherId() + " " + file.kind() + " " + file.contentType());
		byte[] bytes = mediaBytes(file.storageKey());
		assertEquals((long) bytes.length, file.sizeBytes(), "size");
		assertColour(width, height, colour, bytes);
		return mediaId;
	}

	/** The image has this size and the colour near both ends and in the middle. */
	protected static void assertColour(int width, int height, Color colour, byte[] jpeg) {
		assertTrue(CropFixtures.isJpeg(jpeg), "a JPEG");
		BufferedImage image = CropFixtures.decode(jpeg);
		assertEquals(width + "x" + height, image.getWidth() + "x" + image.getHeight());
		for (int[] at : new int[][] { { 12, 12 }, { width / 2, height / 2 }, { width - 13, height - 13 } }) {
			Color found = new Color(image.getRGB(at[0], at[1]));
			assertTrue(near(found, colour), "pixel " + Arrays.toString(at) + " is " + found + ", not " + colour);
		}
	}

	private static boolean near(Color a, Color b) {
		return Math.abs(a.getRed() - b.getRed()) < 60 && Math.abs(a.getGreen() - b.getGreen()) < 60
				&& Math.abs(a.getBlue() - b.getBlue()) < 60;
	}

	/** The stored image of an image item as {@link CropFixtures#picture}; the type of an item that is none. */
	protected String storedPicture(ItemRow item, int[]... points) {
		if (!"image".equals(item.type())) {
			return item.type();
		}
		UUID mediaId = UUID.fromString((String) payloadOf(item).get("mediaId"));
		MediaRow file = mediaRows().stream().filter(row -> row.id().equals(mediaId)).findFirst().orElseThrow();
		return CropFixtures.picture(mediaBytes(file.storageKey()), points);
	}

	/** A media_files row as stored. */
	public record MediaRow(
			UUID id,
			UUID teacherId,
			String kind,
			String contentType,
			long sizeBytes,
			String storageKey) {
	}

	/** The library files with stored bytes: the row that only fills the quota is left out. */
	protected List<MediaRow> mediaRows() {
		return jdbc.sql("""
				select id, teacher_id, kind, content_type, size_bytes, storage_key from media_files
				where storage_key not like 'filler/%' order by created_at, id
				""")
				.query((rs, i) -> new MediaRow(
						rs.getObject("id", UUID.class),
						rs.getObject("teacher_id", UUID.class),
						rs.getString("kind"),
						rs.getString("content_type"),
						rs.getLong("size_bytes"),
						rs.getString("storage_key")))
				.list();
	}

	/** Every file under the media root, temp files too, sorted. */
	protected List<String> mediaFiles() {
		try (Stream<Path> paths = Files.walk(mediaRoot())) {
			return paths.filter(Files::isRegularFile)
					.map(path -> mediaRoot().relativize(path).toString())
					.sorted()
					.toList();
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	protected byte[] mediaBytes(String key) {
		try {
			return Files.readAllBytes(mediaRoot().resolve(key));
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	/** The bytes of the teacher's media library. */
	protected long libraryBytes(UUID teacher) {
		return jdbc.sql("select coalesce(sum(size_bytes), 0) from media_files where teacher_id = :teacher")
				.param("teacher", teacher)
				.query(Long.class)
				.single();
	}
}
