package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.doReturn;

import java.awt.Color;
import java.awt.image.BufferedImage;
import java.nio.file.Files;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Future;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.teachdash.imports.domain.CropRect;
import com.teachdash.imports.domain.ImportCropService;
import com.teachdash.imports.domain.extract.PageAnalysis;
import com.teachdash.imports.support.CropFixtures;
import com.teachdash.imports.support.ImportDraftSaveTestBase;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** content-import R15: a drafted page is saved as a new part of the lesson. */
class ImportDraftSaveTest extends ImportDraftSaveTestBase {

	@Autowired
	private ImportCropService crops;

	@Test
	@DisplayName("[content-import/R15-S1] Pages become parts after the existing ones, with items in reading order")
	void pagesBecomePartsAfterTheExistingOnesWithItemsInReadingOrder() {
		// given a lesson with the part "Warm-up" and a two-page import about an invented bakery
		Desk a = desk("a@example.com", 2);
		UUID warmUp = createPart(a.teacher(), a.lesson(), "Warm-up", 1);
		createItem(a.teacher(), warmUp, "theory", "{\"text\":\"Say hello to the baker.\"}", 1);
		List<PartRow> partsBefore = partsOf(a.lesson());
		List<ItemRow> warmUpBefore = itemsOf(warmUp);
		// the gap fill comes first in the answer and stands lower on the page
		willLayOut(block("gap-fill", "0,0.5,1,0.5"), block("theory", "0,0,1,0.5"));
		willExtract(BAKERY_THEORY, "page");
		String gapTask = "Complete the sentence about the baker.";
		String statementTask = "Mark the statements about the bakery true or false.";
		willExtract(BAKERY_GAPS, "page", gapTask);
		willLayOut(block("true-false", "0,0,1,1"));
		willExtract(BAKERY_STATEMENTS, "page", statementTask);

		// when
		String draft = draftAndRun(a, a.lesson(), 2, 1);

		// then
		assertEquals(List.of("Warm-up", "Page 1", "Page 2"), partTitles(a.lesson()));
		assertEquals(List.of(1, 2, 3), partPositions(a.lesson()));
		UUID first = partTitled(a.lesson(), "Page 1");
		UUID second = partTitled(a.lesson(), "Page 2");
		assertEquals(List.of(visible("theory", BAKERY_THEORY), titled("gap-fill", gapTask, BAKERY_GAPS_STORED)),
				seen(first));
		assertEquals(List.of(titled("true-false", statementTask, BAKERY_STATEMENTS_STORED)), seen(second));
		assertTrue(isPartHidden(first), "Page 1 is hidden");
		assertTrue(isPartHidden(second), "Page 2 is hidden");
		assertFalse(isPartHidden(warmUp), "Warm-up is not hidden");
		assertEquals(partsBefore.get(0), partsOf(a.lesson()).get(0));
		assertEquals(warmUpBefore, itemsOf(warmUp));
		assertEquals(draftView("done", donePage(1, first, 2), donePage(2, second, 1)), read(a, draft));
		assertEquals(5, provider.requests().size(), "provider requests");
	}

	@Test
	@DisplayName("[items/R14-S3] A page saved from an import follows the same rule")
	void aPageSavedFromAnImportFollowsTheSameRule() {
		// given an import whose drafted page holds a gap-fill exercise and a theory block
		Desk a = desk("a@example.com", 1);
		willLayOut(block("gap-fill", "0,0.5,1,0.5"), block("theory", "0,0,1,0.5"));
		willExtract(BAKERY_THEORY, "page");
		willExtract(BAKERY_GAPS, "page");

		// when the draft run saves the page and teacher A lists its items
		draftAndRun(a, a.lesson(), 1);
		UUID part = partTitled(a.lesson(), "Page 1");
		Response listed = a.client()
				.get("/api/teacher/courses/" + a.course() + "/lessons/" + a.lesson() + "/parts/" + part + "/items");

		// then the gap fill has the limit 3 and the theory item none
		assertEquals("200", status(listed), listed.asString());
		assertEquals(List.of("theory", "gap-fill"), listed.jsonPath().getList("type"));
		assertEquals(Arrays.asList(null, 3), listed.jsonPath().getList("maxAttempts"), listed.asString());
	}

	@Test
	@DisplayName("[content-import/R15-S2] Russian content is saved unchanged")
	void russianContentIsSavedUnchanged() {
		// given a course of instruction ru, a lesson and a page scripted to a theory and a matching block
		Desk en = desk("a@example.com", 1);
		UUID course = createCourse(en.teacher(), "Пекарня", "ru", null);
		Desk a = new Desk(en.teacher(), en.client(), course, newLesson(en.teacher(), course), en.importId());
		willLayOut(block("theory", "0,0,1,0.5"), block("matching", "0,0.5,1,0.5"));
		willExtract(RUSSIAN_THEORY, "page");
		willExtract(RUSSIAN_PAIRS, "page");

		// when
		String draft = draftAndRun(a, a.lesson(), 1);

		// then
		assertEquals(List.of("Page 1"), partTitles(a.lesson()));
		UUID part = partTitled(a.lesson(), "Page 1");
		assertEquals(List.of(visible("theory", RUSSIAN_THEORY), visible("matching", RUSSIAN_PAIRS)), seen(part));
		assertEquals(draftView("done", donePage(1, part, 2)), read(a, draft));
	}

	@Test
	@DisplayName("[content-import/R15-S3] Every failed block becomes an image item of its rectangle")
	void everyFailedBlockBecomesAnImageItemOfItsRectangle() {
		// given 7 calls a page and a page of eight bands: one extracted block and one for each way to fail
		maxCallsPerPage(7);
		Desk a = deskWithPages("a@example.com", bandedPage(400, 100, 8));
		List<String> types = List.of("theory", "theory", "theory", "theory", "theory", "theory", "unknown", "theory");
		String[] entries = new String[types.size()];
		for (int i = 0; i < entries.length; i++) {
			entries[i] = block(types.get(i), "0," + i * 0.125 + ",1,0.125");
		}
		willLayOut(entries);
		willExtract(BAKERY_THEORY, "page");
		willAnswer(EMPTY_ANSWER);
		willAnswer(OTHER_TYPE_ANSWER);
		willAnswer("not an answer");
		willAnswer("not an answer");
		willFail("LLM_TIMEOUT");
		willFail("LLM_PROVIDER_ERROR");

		// when
		String draft = draftAndRun(a, a.lesson(), 1);

		// then
		assertEquals(List.of("Page 1"), partTitles(a.lesson()));
		UUID part = partTitled(a.lesson(), "Page 1");
		List<ItemRow> items = itemsOf(part);
		assertEquals(List.of("theory", "image", "image", "image", "image", "image", "image", "image"), typesOf(part));
		assertEquals(visible("theory", BAKERY_THEORY), seen(part).get(0));
		List<UUID> images = new ArrayList<>();
		for (int band = 1; band < 8; band++) {
			assertImage(items.get(band), a.teacher(), 400, 100, BAND_COLOURS.get(band));
			images.add(items.get(band).id());
		}
		assertTrue(isPartHidden(part), "the part is hidden");
		assertEquals(7, mediaRows().size(), "library files");
		assertEquals(draftView("done", pageView(1, "done", part, 1, 7, 0, images, null)), read(a, draft));
		assertEquals(7, provider.requests().size(), "provider requests");
	}

	@Test
	@DisplayName("[content-import/R15-S4] A page without usable blocks is one image, a tiny one fails")
	void aPageWithoutUsableBlocksIsOneImageATinyOneFails() {
		// given a 400 by 600 page 1 with an empty layout and a 400 by 31 page 2
		Desk a = deskWithPages("a@example.com", stripes(400, 300, Color.RED, Color.BLUE),
				stripes(400, 31, Color.GREEN));
		willLayOut();

		// when
		String draft = draftAndRun(a, a.lesson(), 1, 2);

		// then
		assertEquals(List.of("Page 1"), partTitles(a.lesson()));
		UUID part = partTitled(a.lesson(), "Page 1");
		List<ItemRow> items = itemsOf(part);
		assertEquals(List.of("image"), typesOf(part));
		UUID media = UUID.fromString((String) payloadOf(items.get(0)).get("mediaId"));
		assertEquals(List.of(media), mediaRows().stream().map(MediaRow::id).toList());
		byte[] bytes = mediaBytes(mediaRows().get(0).storageKey());
		BufferedImage image = CropFixtures.decode(bytes);
		assertEquals("400x600", image.getWidth() + "x" + image.getHeight());
		Color top = new Color(image.getRGB(200, 100));
		Color bottom = new Color(image.getRGB(200, 500));
		assertTrue(top.getRed() > 200 && top.getBlue() < 60, "top " + top);
		assertTrue(bottom.getBlue() > 200 && bottom.getRed() < 60, "bottom " + bottom);
		assertEquals(draftView("done", pageView(1, "done", part, 0, 1, 0, List.of(items.get(0).id()), null),
				failedPage(2, "LAYOUT_INVALID")), read(a, draft));
		assertEquals(1, provider.requests().size(), "provider requests: none for page 2");
		assertEquals("202", status(postDraft(a, a.lesson(), 2)), "page 2 again");
	}

	@Test
	@DisplayName("[content-import/R15-S12] A page that cannot be read fails alone")
	void aPageThatCannotBeReadFailsAlone() throws Exception {
		// given page 1 with a valid header and cut pixels, page 2 without its stored bytes, page 3 good
		Desk a = desk("a@example.com", 3);
		List<PageRow> pages = pageRows().stream().filter(row -> row.importId().equals(a.importId())).toList();
		Files.write(importRoot().resolve(pages.get(0).storageKey()),
				CropFixtures.cutPng(com.teachdash.imports.support.CropFixtures
						.pngOf(CropFixtures.noise(400, 400))));
		Files.delete(importRoot().resolve(pages.get(1).storageKey()));
		willDraftTheoryPage("The bakery closes at six.");

		// when
		String draft = draftAndRun(a, a.lesson(), 1, 2, 3);

		// then
		assertEquals(List.of("Page 3"), partTitles(a.lesson()));
		UUID part = partTitled(a.lesson(), "Page 3");
		assertEquals(draftView("done", failedPage(1, "PAGE_UNREADABLE"), failedPage(2, "PAGE_UNREADABLE"),
				donePage(3, part, 1)), read(a, draft));
		assertEquals(1, countRows("items"), "items");
		assertEquals(List.of(), mediaRows());
		assertEquals(List.of(), mediaFiles());
		assertEquals(2, provider.requests().size(), "provider requests: of page 3 only");
	}

	@Test
	@DisplayName("[content-import/R15-S13] A payload the item rules refuse becomes an image")
	void aPayloadTheItemRulesRefuseBecomesAnImage() {
		// given an analysis with an extracted block of a refused payload (blank text) and a valid one
		Desk a = deskWithPages("a@example.com", stripes(400, 200, Color.RED, Color.BLUE));
		willAnalyse(analysisOf(
				extractedBlock(0, cropRect(0, 0.5), "theory", Map.of("text", "")),
				extractedBlock(1, cropRect(0.5, 0.5), "theory", BAKERY_THEORY)));

		// when
		String draft = draftAndRun(a, a.lesson(), 1);

		// then
		UUID part = partTitled(a.lesson(), "Page 1");
		List<ItemRow> items = itemsOf(part);
		assertEquals(List.of("image", "theory"), typesOf(part));
		assertImage(items.get(0), a.teacher(), 400, 200, Color.RED);
		assertEquals(visible("theory", BAKERY_THEORY), seen(part).get(1));
		assertEquals(draftView("done", pageView(1, "done", part, 1, 1, 0, List.of(items.get(0).id()), null)),
				read(a, draft));
	}

	@Test
	@DisplayName("[content-import/R15-S14] No student sees the page after the save, also during a live session, until it is shown")
	void noStudentSeesThePageAfterTheSaveAlsoDuringALiveSessionUntilItIsShown() {
		// given a lesson open for a student, a live session of it with a stored state, and a held provider
		Desk a = desk("a@example.com", 1);
		UUID warmUp = createPart(a.teacher(), a.lesson(), "Warm-up", 1);
		UUID hello = createItem(a.teacher(), warmUp, "theory", "{\"text\":\"Say hello to the baker.\"}", 1);
		UUID student = createStudent("s@example.com", "student-pass-1");
		assignStudent(a.teacher(), student);
		assignCourse(a.course(), student);
		openLesson(a, student);
		liveSession(a, student, warmUp, hello);
		TestClient reader = loggedInAs("s@example.com");
		String lesson = "/api/student/courses/" + a.course() + "/lessons/" + a.lesson();
		String sessionBefore = sessions();
		Draft draft = draft(a).pages(PageSpec.pending(1)).insert();
		willDraftTheoryPage("The bakery closes at six.");

		// when
		Future<?> run = startHeldRun();
		boolean held = awaitHeldRequest(run, 1);
		Response during = reader.get(lesson);
		provider.release();
		join(run);
		Response after = reader.get(lesson);
		// and after teacher A shows the part the student reads it once more
		showPart(partTitled(a.lesson(), "Page 1"));
		Response shown = reader.get(lesson);

		// then
		assertEquals("200", status(during), during.asString());
		assertEquals(List.of("Warm-up"), during.jsonPath().getList("parts.title"));
		assertEquals("200", status(after), after.asString());
		assertEquals(List.of("Warm-up"), after.jsonPath().getList("parts.title"));
		assertEquals("200", status(shown), shown.asString());
		assertEquals(List.of("Warm-up", "Page 1"), shown.jsonPath().getList("parts.title"));
		assertEquals(List.of("theory"), shown.jsonPath().getList("parts[1].items.type"));
		assertEquals("The bakery closes at six.", shown.jsonPath().getString("parts[1].items[0].content.text"));
		assertTrue(held, "the first read was made during a provider call");
		assertEquals(sessionBefore, sessions());
		assertEquals("done",
				a.client().get(draftPath(a.importId(), draft.id())).jsonPath().getString("status"));
	}

	/** Near both sides of each half of a stacked image of 200 by 200 pixels, and near the border of the halves. */
	private static final int[][] HALVES = { { 12, 50 }, { 100, 88 }, { 188, 50 }, { 12, 150 }, { 100, 112 },
			{ 188, 150 } };

	private static String halves(String upper, String lower) {
		return "200x200 " + String.join(" ", upper, upper, upper, lower, lower, lower);
	}

	@Test
	@DisplayName("[content-import/R15-S16] A failed continued block is one image of both parts")
	void aFailedContinuedBlockIsOneImageOfBothParts() {
		// given a page of eight bands, three continued blocks that fail and a theory block under them
		Desk a = deskWithPages("a@example.com", bandedPage(400, 100, 8));
		willLayOut(
				withContinues(block("theory", "0,0,0.5,0.125"), rectJson("0.5,0.375,0.5,0.125")),
				withContinues(block("unknown", "0,0.125,0.5,0.125"), rectJson("0.5,0.5,0.5,0.125")),
				withContinues(block("theory", "0,0.25,0.5,0.125"), rectJson("0.5,0.625,0.5,0.125")),
				block("theory", "0,0.75,1,0.25"));
		willAnswer(EMPTY_ANSWER);
		willFail("LLM_TIMEOUT");
		willExtract(BAKERY_THEORY, "page");

		// when
		String draft = draftAndRun(a, a.lesson(), 1);

		// then
		UUID part = partTitled(a.lesson(), "Page 1");
		List<ItemRow> items = itemsOf(part);
		assertEquals(List.of("image", "image", "image", "theory"), typesOf(part));
		assertEquals(List.of(halves("RED", "BLACK"), halves("GREEN", "YELLOW"), halves("BLUE", "MAGENTA")),
				items.subList(0, 3).stream().map(item -> storedPicture(item, HALVES)).toList());
		assertEquals(visible("theory", BAKERY_THEORY), seen(part).get(3));
		assertEquals(draftView("done", pageView(1, "done", part, 1, 3, 0,
				items.subList(0, 3).stream().map(ItemRow::id).toList(), null)), read(a, draft));
	}

	@Test
	@DisplayName("[content-import/R15-S17] A refused or unsent continued block keeps both parts")
	void aRefusedOrUnsentContinuedBlockKeepsBothParts() {
		// given an analysis with two continued blocks: a refused payload and one that was never sent
		Desk a = deskWithPages("a@example.com", bandedPage(400, 100, 8));
		willAnalyse(analysisOf(
				new PageAnalysis.Block(0, new CropRect(0, 0, 0.5, 0.125), new CropRect(0.5, 0.375, 0.5, 0.125),
						"theory", PageAnalysis.Status.EXTRACTED, Map.of("text", ""), "page", null),
				new PageAnalysis.Block(1, new CropRect(0, 0.125, 0.5, 0.125), new CropRect(0.5, 0.5, 0.5, 0.125),
						"theory", PageAnalysis.Status.FAILED, null, null, "CALL_LIMIT")));

		// when
		String draft = draftAndRun(a, a.lesson(), 1);

		// then
		UUID part = partTitled(a.lesson(), "Page 1");
		List<ItemRow> items = itemsOf(part);
		assertEquals(List.of("image", "image"), typesOf(part));
		assertEquals(List.of(halves("RED", "BLACK"), halves("GREEN", "YELLOW")),
				items.stream().map(item -> storedPicture(item, HALVES)).toList());
		assertEquals(draftView("done", pageView(1, "done", part, 0, 2, 0,
				items.stream().map(ItemRow::id).toList(), null)), read(a, draft));
	}

	@Test
	@DisplayName("[content-import/R15-S18] A library with no room for a stacked image claims the page")
	void aLibraryWithNoRoomForAStackedImageClaimsThePage() {
		// given a white block continued by noise, and room for the crop of its rectangle but not for both parts
		BufferedImage page = CropFixtures.solid(400, 800, Color.WHITE);
		page.getRaster().setRect(200, 0, CropFixtures.noise(200, 100).getRaster());
		Desk a = deskWithPages("a@example.com", CropFixtures.jpegOf(page));
		int ofRect = crops.cut(a.teacher(), a.importId(), 1, new CropRect(0, 0, 0.5, 0.125)).length;
		int ofContinuation = crops.cut(a.teacher(), a.importId(), 1, new CropRect(0.5, 0, 0.5, 0.125)).length;
		long room = ofRect + 1000;
		assertTrue(ofContinuation > room, "the continuation alone does not fit: " + ofContinuation + " " + room);
		fillLibraryLeaving(a.teacher(), room);
		willLayOut(
				withContinues(block("theory", "0,0,0.5,0.125"), rectJson("0.5,0,0.5,0.125")),
				block("theory", "0,0.5,1,0.25"));
		willAnswer(EMPTY_ANSWER);
		willExtract(BAKERY_THEORY, "page");

		// when
		String draft = draftAndRun(a, a.lesson(), 1);

		// then
		UUID part = partTitled(a.lesson(), "Page 1");
		assertEquals(List.of("theory"), typesOf(part));
		assertEquals(visible("theory", BAKERY_THEORY), seen(part).get(0));
		assertEquals(List.of(), mediaRows(), "library files");
		assertEquals(List.of(), mediaFiles(), "stored files");
		assertEquals(draftView("done", pageView(1, "failed", part, 1, 0, 1, List.of(), "LIBRARY_FULL")),
				read(a, draft));
	}

	@Test
	@DisplayName("[content-import/R15-S19] Only an extracted exercise gets a title, an image item gets none")
	void onlyAnExtractedExerciseGetsATitleAnImageItemGetsNone() {
		// given an analysis of page 1 with titled, untitled, refused and failed blocks, and page 2 with no block
		Desk a = desk("a@example.com", 2);
		String gapTitle = "Complete the sentences.";
		String matchingTitle = "Соедините слова с переводом.";
		PageAnalysis first = analysisOf(
				titledBlock(0, cropRect(0, 0.2), "gap-fill", BAKERY_GAPS_STORED, gapTitle),
				titledBlock(1, cropRect(0.2, 0.2), "matching", RUSSIAN_PAIRS, matchingTitle),
				titledBlock(2, cropRect(0.4, 0.2), "theory", BAKERY_THEORY, null),
				titledBlock(3, cropRect(0.6, 0.2), "gap-fill", Map.of("segments", List.of()), "Fill the empty gaps."),
				failedBlock(4, cropRect(0.8, 0.2), "theory", "CALL_LIMIT"));
		doReturn(first).doCallRealMethod().when(analyser).analyse(any(), any(), anyInt(), any(), any());
		willLayOut();

		// when
		String draft = draftAndRun(a, a.lesson(), 1, 2);

		// then
		assertEquals(List.of("Page 1", "Page 2"), partTitles(a.lesson()), read(a, draft).toString());
		assertEquals(
				List.of(Arrays.asList("gap-fill", gapTitle), Arrays.asList("matching", matchingTitle),
						Arrays.asList("theory", null), Arrays.asList("image", null), Arrays.asList("image", null)),
				typesAndTitles(partTitled(a.lesson(), "Page 1")));
		assertEquals(List.of(Arrays.asList("image", null)), typesAndTitles(partTitled(a.lesson(), "Page 2")));
	}

	private static PageAnalysis.Block titledBlock(int index, CropRect rect, String type, Map<String, Object> payload,
			String title) {
		return new PageAnalysis.Block(index, rect, null, type, PageAnalysis.Status.EXTRACTED, payload, "page", null,
				title);
	}

	/** A pair of each item, so that no title and the text "null" differ. */
	private List<List<String>> typesAndTitles(UUID part) {
		return itemsOf(part).stream().map(item -> Arrays.asList(item.type(), item.title())).toList();
	}

	private void openLesson(Desk desk, UUID student) {
		jdbc.sql("""
				insert into lesson_access (course_id, student_id, lesson_id, opened_at)
				values (:course, :student, :lesson, :now)
				""")
				.param("course", desk.course())
				.param("student", student)
				.param("lesson", desk.lesson())
				.param("now", Timestamp.from(Instant.now(clock)))
				.update();
	}

	private void liveSession(Desk desk, UUID student, UUID part, UUID item) {
		UUID id = UUID.randomUUID();
		jdbc.sql("""
				insert into live_sessions (id, teacher_id, course_id, lesson_id, started_at, follow_part_id,
				                           focus_item_id, state_updated_at)
				values (:id, :teacher, :course, :lesson, :now, :part, :item, :now)
				""")
				.param("id", id)
				.param("teacher", desk.teacher())
				.param("course", desk.course())
				.param("lesson", desk.lesson())
				.param("now", Timestamp.from(Instant.now(clock)))
				.param("part", part)
				.param("item", item)
				.update();
		jdbc.sql("""
				insert into live_session_participants (session_id, course_id, student_id, lesson_id)
				values (:session, :course, :student, :lesson)
				""")
				.param("session", id)
				.param("course", desk.course())
				.param("student", student)
				.param("lesson", desk.lesson())
				.update();
	}

	/** Every live session with its stored state. */
	private String sessions() {
		return jdbc.sql("""
				select concat_ws('|', id, ended_at is null, follow_part_id, focus_item_id, state_updated_at)
				from live_sessions order by id
				""")
				.query(String.class)
				.list()
				.toString();
	}
}
