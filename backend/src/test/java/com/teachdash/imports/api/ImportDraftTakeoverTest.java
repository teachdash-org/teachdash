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

import com.teachdash.imports.support.ImportDraftRaceTestBase;

/** content-import R16: a run that was taken over, or whose page was already ended, saves nothing. */
@Timeout(value = 5, unit = TimeUnit.MINUTES)
class ImportDraftTakeoverTest extends ImportDraftRaceTestBase {

	private static final String INTERRUPTED = "IMPORT_DRAFT_FAILED";

	@Test
	@DisplayName("[content-import/R16-S5] A run that was taken over saves nothing")
	void aRunThatWasTakenOverSavesNothing() {
		// given a run of a one-page draft of two blocks held in the call of its first block, its lease expired
		Desk a = desk("a@example.com", 1);
		Draft draft = draft(a).pages(PageSpec.pending(1)).insert();
		// answers go out in the order the calls end: the first layout, the whole second run, then the held call
		willLayOut(block("theory", "0,0,1,0.5"), block("theory", "0,0.5,1,0.5"));
		willLayOut(block("theory", "0,0,1,0.5"), block("theory", "0,0.5,1,0.5"));
		willExtractTheory("The second baker bakes bread.");
		willExtractTheory("Второй пекарь печёт хлеб.");
		willExtractTheory("The first baker bakes rolls.");
		willExtractTheory("Первый пекарь печёт булки.");
		Future<?> first = startHeldRun();
		boolean held = holdRequest(first, 2);
		expireLease();

		// when a second worker runs the page to the end, and the first call is then released
		runJobsOnAnotherWorker();
		List<String> savedBySecond = saved(a.lesson());
		DraftRow draftBySecond = draftRow(draft.id());
		List<PageSpec> pagesBySecond = draftPages(draft.id());
		int requestsOfBoth = provider.requests().size();
		provider.release();
		join(first);

		// then
		assertEquals(List.of("Page 1 [The second baker bakes bread., Второй пекарь печёт хлеб.]"), saved(a.lesson()));
		assertTrue(held, "the first run was held in a call");
		assertEquals(savedBySecond, saved(a.lesson()), "saved by the second run");
		assertEquals(5, requestsOfBoth, "requests: two of the first run, three of the second");
		assertEquals(5, provider.requests().size(), "no further request of the first run");
		assertEquals(draftBySecond, draftRow(draft.id()), "the draft");
		assertEquals(pagesBySecond, draftPages(draft.id()), "its pages");
		assertEquals("done", draftRow(draft.id()).status());
		assertEquals(2, draftRow(draft.id()).jobAttempt());
		UUID part = partTitled(a.lesson(), "Page 1");
		assertEquals(List.of(PageSpec.done(1, part, 2)), draftPages(draft.id()));
		assertEquals(List.of("done 2"), jobStates());
		assertEquals(2, countRows("items"), "items");
	}

	@Test
	@DisplayName("[content-import/R16-S15] A run whose page was already ended saves nothing")
	void aRunWhosePageWasAlreadyEndedSavesNothing() {
		// given one-page drafts of teachers A and B, each held in a provider call by a run whose lease expired: A's
		// held run is the second attempt of its job, and B's job is then failed
		Desk a = desk("a@example.com", 1);
		Desk b = desk("b@example.com", 1);
		Draft ofA = draft(a).status("running").jobAttempt(1).job(lostLease(1)).pages(PageSpec.running(1)).insert();
		willDraftTheoryPage("The bakery opens at seven.");
		willDraftTheoryPage("Пекарня открывается в семь.");
		willExtractTheory("The bakery closes at six.");
		Future<?> runOfA = startHeldRun();
		boolean heldA = awaitHeldRequest(runOfA, 1);
		Draft ofB = draft(b).pages(PageSpec.pending(1)).insert();
		provider.holdMore(1);
		Future<?> runOfB = runInBackground(newWorker());
		boolean heldB = awaitHeldRequest(runOfB, 2);
		expireLease();
		failJobStored(ofB);

		// when a further worker runs the due jobs, B reads B's draft, and the held calls are released
		runJobsOnAnotherWorker();
		Object readByB = read(b, ofB.id().toString());
		provider.release();
		join(runOfA);
		join(runOfB);

		// then
		assertEquals(draftView("failed", failedPage(1, INTERRUPTED)), readByB);
		assertTrue(heldA && heldB, "both runs were held in a call: " + heldA + " " + heldB);
		assertEquals("done", draftRow(ofA.id()).status(), "A's draft");
		assertEquals("failed", draftRow(ofB.id()).status(), "B's draft");
		assertEquals(List.of(PageSpec.failed(1, INTERRUPTED)), draftPages(ofA.id()));
		assertEquals(List.of(PageSpec.failed(1, INTERRUPTED)), draftPages(ofB.id()));
		assertEquals(List.of(), partsOf(a.lesson()), "A's lesson");
		assertEquals(List.of(), partsOf(b.lesson()), "B's lesson");
		assertEquals(0, countRows("items"), "items");
		assertEquals(List.of(), mediaRows());
		assertEquals(2, provider.requests().size(), "no further provider request");
		assertEquals("done 3", jobState(ofA));
		assertEquals("failed 1", jobState(ofB));
		assertEquals(2, draftJobs().size(), "no further job");
	}
}
