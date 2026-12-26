package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.awt.Color;
import java.awt.image.BufferedImage;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Future;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import com.teachdash.common.ApiException;
import com.teachdash.imports.support.CropFixtures;
import com.teachdash.imports.support.ImportDraftSaveTestBase;

import io.restassured.response.Response;

/** content-import R15: what a drafted page saves when the provider or a limit fails it. */
class ImportDraftLimitTest extends ImportDraftSaveTestBase {

	private static final String TEXT = "The bakery opens at seven.";

	/** 19 of the 20 parts a lesson takes. */
	private void fillLesson(Desk desk) {
		for (int i = 1; i <= 19; i++) {
			createPart(desk.teacher(), desk.lesson(), "Part " + i, i);
		}
	}

	private void assertNoMedia() {
		assertEquals(List.of(), mediaRows());
		assertEquals(List.of(), mediaFiles());
	}

	@Test
	@DisplayName("[content-import/R15-S5] A layout call lost to an outage saves nothing and the draft goes on")
	void aLayoutCallLostToAnOutageSavesNothingAndTheDraftGoesOn() {
		// given a three-page import: the layout call of page 1 times out, of page 2 ends with a provider error
		Desk a = desk("a@example.com", 3);
		willFail("LLM_TIMEOUT");
		willFail("LLM_PROVIDER_ERROR");
		willDraftTheoryPage(TEXT);

		// when
		String draft = draftAndRun(a, a.lesson(), 1, 2, 3);
		Object read = read(a, draft);
		Response again = postDraft(a, a.lesson(), 1, 2);

		// then
		assertEquals(List.of("Page 3"), partTitles(a.lesson()));
		UUID part = partTitled(a.lesson(), "Page 3");
		assertEquals(draftView("done", failedPage(1, "LLM_TIMEOUT"), failedPage(2, "LLM_PROVIDER_ERROR"),
				donePage(3, part, 1)), read);
		assertEquals(1, countRows("items"), "items");
		assertNoMedia();
		assertEquals(4, provider.requests().size(), "provider requests");
		assertEquals("202", status(again), again.asString());
	}

	@Test
	@DisplayName("[content-import/R15-S6] Only a page whose every sent block met an outage fails")
	void onlyAPageWhoseEverySentBlockMetAnOutageFails() {
		// given 3 calls a page; page 1 has no sent block without an outage, page 2 has one
		maxCallsPerPage(3);
		Desk a = desk("a@example.com", 2);
		willLayOut(block("unknown", "0,0,1,0.25"), block("theory", "0,0.25,1,0.25"),
				block("theory", "0,0.5,1,0.25"), block("theory", "0,0.75,1,0.25"));
		willFail("LLM_PROVIDER_ERROR");
		willFail("LLM_TIMEOUT");
		willLayOut(block("theory", "0,0,1,0.5"), block("theory", "0,0.5,1,0.5"));
		willAnswer(EMPTY_ANSWER);
		willFail("LLM_PROVIDER_ERROR");

		// when
		String draft = draftAndRun(a, a.lesson(), 1, 2);

		// then
		assertEquals(List.of("Page 2"), partTitles(a.lesson()));
		UUID part = partTitled(a.lesson(), "Page 2");
		assertEquals(List.of("image", "image"), typesOf(part));
		assertEquals(draftView("done", failedPage(1, "LLM_PROVIDER_ERROR"),
				pageView(2, "done", part, 0, 2, 0, itemsOf(part).stream().map(ItemRow::id).toList(), null)),
				read(a, draft));
		assertEquals(2, countRows("items"), "items");
		assertEquals(2, mediaRows().size(), "library files: of page 2 only");
		assertEquals(6, provider.requests().size(), "provider requests");
	}

	@Test
	@DisplayName("[content-import/R15-S7] A stop code saves nothing of its page and ends the draft")
	void aStopCodeSavesNothingOfItsPageAndEndsTheDraft() {
		// given two three-page imports into two lessons: page 2 is stopped at the layout call in one,
		// and at the second block call in the other
		Desk one = desk("a@example.com", 3);
		Desk two = new Desk(one.teacher(), one.client(), one.course(), newLesson(one.teacher(), one.course()),
				readyImport(one.teacher(), 3));
		willDraftTheoryPage(TEXT);
		llm.willFail(new ApiException(HttpStatus.TOO_MANY_REQUESTS, "LLM_LIMIT_REACHED"));

		// when, one draft after the other, so that the answers meet their pages
		String first = threePageDraft(one);
		runJobs();
		willDraftTheoryPage(TEXT);
		willLayOut(block("theory", "0,0,1,0.5"), block("theory", "0,0.5,1,0.5"));
		willExtractTheory("The oven is hot.");
		llm.willFail(new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "LLM_BUDGET_EXHAUSTED"));
		String second = threePageDraft(two);
		runJobs();

		// then
		assertStopped(one, first, "LLM_LIMIT_REACHED");
		assertStopped(two, second, "LLM_BUDGET_EXHAUSTED");
		assertEquals(2, countRows("items"), "items: of the two first pages");
		assertNoMedia();
		assertEquals(8, provider.requests().size(), "provider requests: none for a page 3");
		assertEquals("202", status(postDraft(one, one.lesson(), 2, 3)), "pages 2 and 3 of the first again");
		assertEquals("202", status(postDraft(two, two.lesson(), 2, 3)), "pages 2 and 3 of the second again");
	}

	/** A queued draft of pages 1 to 3, written directly; gives its id. */
	private String threePageDraft(Desk desk) {
		return draft(desk).pages(PageSpec.pending(1), PageSpec.pending(2), PageSpec.pending(3))
				.insert()
				.id()
				.toString();
	}

	private void assertStopped(Desk desk, String draft, String code) {
		assertEquals(List.of("Page 1"), partTitles(desk.lesson()));
		UUID part = partTitled(desk.lesson(), "Page 1");
		assertEquals(List.of("theory"), typesOf(part));
		assertEquals(draftView("failed", donePage(1, part, 1), failedPage(2, code), failedPage(3, code)),
				read(desk, draft));
	}

	@Test
	@DisplayName("[content-import/R15-S8] A lesson takes pages up to its last free part only")
	void aLessonTakesPagesUpToItsLastFreePartOnly() {
		// given a lesson with 19 of 20 parts and a four-page import
		Desk a = desk("a@example.com", 4);
		fillLesson(a);
		String draft = draft(a).pages(PageSpec.pending(1), PageSpec.pending(2), PageSpec.pending(3))
				.insert()
				.id()
				.toString();
		willDraftTheoryPage(TEXT);

		// when
		runJobs();
		Object read = read(a, draft);
		int requests = provider.requests().size();
		Response intoFull = postDraft(a, a.lesson(), 4);
		runJobs();

		// then
		assertEquals(20, partsOf(a.lesson()).size(), "parts");
		UUID part = partTitled(a.lesson(), "Page 1");
		assertEquals(20, partsOf(a.lesson()).stream().filter(row -> row.id().equals(part)).findFirst()
				.orElseThrow().position(), "Page 1 is the 20th part");
		assertEquals(draftView("failed", donePage(1, part, 1), failedPage(2, "LESSON_FULL"),
				failedPage(3, "LESSON_FULL")), read);
		assertEquals(2, requests, "provider requests: of page 1 only");
		assertEquals("202", status(intoFull), intoFull.asString());
		assertEquals(draftView("failed", failedPage(4, "LESSON_FULL")),
				read(a, intoFull.jsonPath().getString("draftId")));
		assertEquals(2, provider.requests().size(), "provider requests: none for page 4");
		Response deleted = a.client()
				.deleteWithoutUrlEncoding("/api/teacher/courses/" + a.course() + "/lessons/" + a.lesson() + "/parts/"
						+ part);
		assertEquals("204", status(deleted), deleted.asString());
		assertEquals("202", status(postDraft(a, a.lesson(), 2, 3)), "pages 2 and 3 again");
	}

	@Test
	@DisplayName("[content-import/R15-S9] A lesson filled during the analysis gets nothing of the page")
	void aLessonFilledDuringTheAnalysisGetsNothingOfThePage() {
		// given a lesson with 19 parts and a two-page draft whose first provider call is held
		Desk a = desk("a@example.com", 2);
		fillLesson(a);
		willLayOut(block("theory", "0,0,1,0.5"), block("theory", "0,0.5,1,0.5"));
		willExtractTheory(TEXT);
		willAnswer(EMPTY_ANSWER);
		String draft = draft(a).pages(PageSpec.pending(1), PageSpec.pending(2)).insert().id().toString();
		Future<?> run = startHeldRun();
		boolean held = awaitHeldRequest(run, 1);

		// when
		Response added = a.client()
				.post("/api/teacher/courses/" + a.course() + "/lessons/" + a.lesson() + "/parts",
						"{\"title\":\"The twentieth\"}");
		provider.release();
		join(run);

		// then
		assertEquals("201", status(added), added.asString());
		assertEquals(20, partsOf(a.lesson()).size(), "parts");
		assertTrue(partTitles(a.lesson()).contains("The twentieth"));
		assertEquals(0, countRows("items"), "items");
		assertNoMedia();
		assertEquals(draftView("failed", failedPage(1, "LESSON_FULL"), failedPage(2, "LESSON_FULL")),
				read(a, draft));
		assertTrue(held, "the lesson was filled during a provider call");
		assertEquals(3, provider.requests().size(), "provider requests: none for page 2");
	}

	@Test
	@DisplayName("[content-import/R15-S10] A full library saves what fits and claims the page")
	void aFullLibrarySavesWhatFitsAndClaimsThePage() {
		// given page 1 with a large failed block (noise), an extracted one and a small failed one (one colour),
		// room for the small crop only, and a page 2 with extracted blocks only
		BufferedImage page = CropFixtures.noise(400, 800);
		CropFixtures.fill(page, Color.WHITE, 0, 400, 400, 200);
		CropFixtures.fill(page, Color.GREEN, 0, 600, 400, 200);
		Desk a = deskWithPages("a@example.com", CropFixtures.jpegOf(page), bandedPage(400, 400, 1));
		long free = 20_000;
		fillLibraryLeaving(a.teacher(), free);
		long before = libraryBytes(a.teacher());
		willLayOut(block("theory", "0,0,1,0.5"), block("theory", "0,0.5,1,0.25"), block("theory", "0,0.75,1,0.25"));
		willAnswer(EMPTY_ANSWER);
		willExtractTheory(TEXT);
		willAnswer(EMPTY_ANSWER);
		willDraftTheoryPage("The oven is hot.", "The bread is warm.");

		// when
		String draft = draftAndRun(a, a.lesson(), 1, 2);
		Object read = read(a, draft);
		Response again = postDraft(a, a.lesson(), 1);

		// then
		assertEquals(List.of("Page 1", "Page 2"), partTitles(a.lesson()));
		UUID first = partTitled(a.lesson(), "Page 1");
		UUID second = partTitled(a.lesson(), "Page 2");
		List<ItemRow> items = itemsOf(first);
		assertEquals(List.of("theory", "image"), typesOf(first));
		assertImage(items.get(1), a.teacher(), 400, 200, Color.GREEN);
		assertEquals(1, mediaFiles().size(), "stored files: the small crop only");
		assertTrue(libraryBytes(a.teacher()) <= before + free, "within the quota");
		assertEquals(draftView("done",
				pageView(1, "failed", first, 1, 1, 1, List.of(items.get(1).id()), "LIBRARY_FULL"),
				donePage(2, second, 2)), read);
		assertEquals("409 PAGE_ALREADY_DRAFTED", status(again));
	}

	@Test
	@DisplayName("[content-import/R15-S11] A page of which nothing fits makes no part")
	void aPageOfWhichNothingFitsMakesNoPart() {
		// given a library with no free byte, a page 1 with two failed blocks and a page 2 with an extracted one
		Desk a = desk("a@example.com", 2);
		fillLibraryLeaving(a.teacher(), 0);
		long before = libraryBytes(a.teacher());
		willLayOut(block("theory", "0,0,1,0.5"), block("theory", "0,0.5,1,0.5"));
		willAnswer(EMPTY_ANSWER);
		willAnswer(EMPTY_ANSWER);
		willDraftTheoryPage(TEXT);

		// when
		String draft = draftAndRun(a, a.lesson(), 1, 2);
		Object read = read(a, draft);
		Response again = postDraft(a, a.lesson(), 1);

		// then
		assertEquals(List.of("Page 2"), partTitles(a.lesson()));
		UUID part = partTitled(a.lesson(), "Page 2");
		assertEquals(draftView("done", failedPage(1, "LIBRARY_FULL"), donePage(2, part, 1)), read);
		assertEquals(before, libraryBytes(a.teacher()));
		assertEquals(List.of(), mediaFiles());
		assertEquals("202", status(again), again.asString());
	}
}
