package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.UUID;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.springframework.http.HttpStatus;

import com.teachdash.common.ApiException;
import com.teachdash.imports.support.ImportDraftRaceTestBase;

import io.restassured.response.Response;

/** content-import R16: a draft cancelled while a run of it is held in a provider call. */
@Timeout(value = 5, unit = TimeUnit.MINUTES)
class ImportDraftCancelRaceTest extends ImportDraftRaceTestBase {

	private static final String TEXT_ONE = "The bakery opens at seven.";

	private static final String TEXT_TWO = "Пекарня открывается в семь.";

	/** The draftedPages of the list, or the refusal that came instead. */
	private static Object draftedPages(Desk desk) {
		Response list = desk.client().get(draftsPath(desk.importId()));
		return list.statusCode() == 200 ? list.jsonPath().getList("draftedPages") : status(list);
	}

	private static Object pageInStatus(int n, String status) {
		return pageView(n, status, null, 0, 0, 0, List.of(), null);
	}

	@Test
	@DisplayName("[content-import/R16-S8] Cancelling during a page lets that page finish")
	void cancellingDuringAPageLetsThatPageFinish() {
		// given a two-page draft whose page 1 provider call is held
		Desk a = desk("a@example.com", 2);
		Draft draft = draft(a).pages(PageSpec.pending(1), PageSpec.pending(2)).insert();
		willDraftTheoryPage(TEXT_ONE);
		willDraftTheoryPage(TEXT_TWO);
		Future<?> run = startHeldRun();
		boolean held = awaitHeldRequest(run, 1);

		// when A reads the draft, deletes it and the call is released
		Object readWhileHeld = read(a, draft.id().toString());
		String deleted = status(a.client().deleteWithoutUrlEncoding(draftPath(a.importId(), draft.id())));
		provider.release();
		join(run);
		runJobs();

		// then
		assertEquals(draftView("running", pageView(1, "running", null, 0, 0, 0, List.of(), null),
				pageView(2, "pending", null, 0, 0, 0, List.of(), null)), readWhileHeld);
		assertTrue(held, "the run was held in a call");
		assertEquals("204", deleted);
		assertEquals(List.of("Page 1 [" + TEXT_ONE + "]"), saved(a.lesson()));
		UUID part = partTitled(a.lesson(), "Page 1");
		assertEquals(List.of(PageSpec.done(1, part, 1), PageSpec.released(2)), draftPages(draft.id()));
		assertEquals("cancelled", draftRow(draft.id()).status());
		assertEquals(List.of("done 1"), jobStates(), "no job for page 2");
		assertEquals(List.of(1), draftedPages(a));
		assertEquals(2, provider.requests().size(), "provider requests: of page 1 only");
	}

	@Test
	@DisplayName("[content-import/R16-S9] After a cancel the lesson is free but the running page is not")
	void afterACancelTheLessonIsFreeButTheRunningPageIsNot() {
		// given a two-page draft whose page 1 provider call is held, then cancelled
		Desk a = desk("a@example.com", 2);
		Draft draft = draft(a).pages(PageSpec.pending(1), PageSpec.pending(2)).insert();
		willDraftTheoryPage(TEXT_ONE);
		willDraftTheoryPage(TEXT_TWO);
		Future<?> run = startHeldRun();
		boolean held = awaitHeldRequest(run, 1);
		cancelStored(draft);

		// when A posts page 1 and then page 2 into the same lesson
		String pageOne = status(postDraft(a, a.lesson(), 1));
		Response pageTwo = postDraft(a, a.lesson(), 2);
		provider.release();
		join(run);
		runJobs();

		// then
		assertEquals("409 PAGE_ALREADY_DRAFTED", pageOne);
		assertEquals("202", status(pageTwo), pageTwo.asString());
		assertTrue(held, "the run was held in a call");
		assertEquals(List.of("Page 1 [" + TEXT_ONE + "]", "Page 2 [" + TEXT_TWO + "]"), saved(a.lesson()));
		assertEquals(2, draftRows().size(), "drafts: the refused post made none");
		assertEquals("cancelled", draftRow(draft.id()).status());
		assertEquals("done", draftRow(UUID.fromString(pageTwo.jsonPath().getString("draftId"))).status());
		assertEquals(List.of("done 1", "done 1"), jobStates());
		assertEquals(4, provider.requests().size(), "provider requests");
	}

	@Test
	@DisplayName("[content-import/R16-S14] A cancelled page that was taken over is not saved by the old run")
	void aCancelledPageThatWasTakenOverIsNotSavedByTheOldRun() {
		// given a two-page draft whose page 1 run is held in the call of its first block, then cancelled, and the
		// lease of that run expired
		Desk a = desk("a@example.com", 2);
		Draft draft = draft(a).pages(PageSpec.pending(1), PageSpec.pending(2)).insert();
		willDraftTheoryPage(TEXT_ONE, TEXT_TWO);
		Future<?> run = startHeldRun();
		boolean held = holdRequest(run, 2);
		cancelStored(draft);
		expireLease();

		// when a second worker runs the due jobs, then the held call is released
		runJobsOnAnotherWorker();
		int afterSecond = provider.requests().size();
		provider.release();
		join(run);

		// then
		assertEquals(2, afterSecond, "the second run makes no request");
		assertEquals(2, provider.requests().size(), "the first run makes no further request");
		assertTrue(held, "the first run was held in a call");
		assertEquals(List.of(), partsOf(a.lesson()), "parts");
		assertEquals(0, countRows("items"), "items");
		assertEquals(List.of(), mediaRows());
		assertEquals("cancelled", draftRow(draft.id()).status());
		assertEquals(List.of(PageSpec.released(1), PageSpec.released(2)), draftPages(draft.id()));
		assertEquals(null, draftRow(draft.id()).jobAttempt(), "the run is fenced off");
		assertEquals(List.of("done 2"), jobStates(), "no job for page 2");
		assertEquals(List.of(), draftedPages(a));
		assertEquals("202", status(postDraft(a, a.lesson(), 1)), "page 1 again");
	}

	@Test
	@DisplayName("[content-import/R16-S16] A cancelled page that fails leaves the draft cancelled")
	void aCancelledPageThatFailsLeavesTheDraftCancelled() {
		// given two-page drafts of teachers A and B, each held in the layout call of page 1 and then cancelled
		Desk a = desk("a@example.com", 2);
		Desk b = desk("b@example.com", 2);
		Draft ofA = draft(a).pages(PageSpec.pending(1), PageSpec.pending(2)).insert();
		Future<?> runOfA = startHeldRun();
		boolean heldA = awaitHeldRequest(runOfA, 1);
		Draft ofB = draft(b).pages(PageSpec.pending(1), PageSpec.pending(2)).insert();
		// B's call has its own release
		provider.hold(1);
		Future<?> runOfB = runInBackground(newWorker());
		boolean heldB = awaitHeldRequest(runOfB, 2);
		cancelStored(ofA);
		cancelStored(ofB);

		// when A's call is refused with LLM_LIMIT_REACHED, B's lesson is deleted and B's call is released
		String deleted = status(b.client()
				.deleteWithoutUrlEncoding("/api/teacher/courses/" + b.course() + "/lessons/" + b.lesson()));
		// B's page is a layout without blocks: one call. An answer is taken when its call is released
		willLayOut();
		provider.releaseLatest();
		join(runOfB);
		llm.willFail(new ApiException(HttpStatus.TOO_MANY_REQUESTS, "LLM_LIMIT_REACHED"));
		provider.release();
		join(runOfA);
		runJobs();

		// then
		assertEquals(List.of(PageSpec.failed(1, "LLM_LIMIT_REACHED"), PageSpec.released(2)), draftPages(ofA.id()));
		assertEquals(List.of(PageSpec.failed(1, "LESSON_DELETED"), PageSpec.released(2)), draftPages(ofB.id()));
		assertTrue(heldA && heldB, "both runs were held in a call: " + heldA + " " + heldB);
		assertEquals("204", deleted);
		assertEquals("cancelled", draftRow(ofA.id()).status());
		assertEquals("cancelled", draftRow(ofB.id()).status());
		assertEquals(List.of("done 1", "done 1"), jobStates(), "no job for a page 2");
		assertEquals(List.of(), draftedPages(a));
		assertEquals(List.of(), draftedPages(b));
		assertEquals(0, countRows("parts"), "parts");
		assertEquals(0, countRows("items"), "items");
		assertEquals(List.of(), mediaRows());
		assertEquals(2, provider.requests().size(), "provider requests");
	}
}
