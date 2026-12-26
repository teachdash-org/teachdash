package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.awt.Color;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicBoolean;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.imports.support.ImportDraftJobTestBase;
import com.teachdash.jobs.support.JobRows;

/** content-import R16: each page of a draft runs in its own job that survives failures. */
class ImportDraftJobTest extends ImportDraftJobTestBase {

	private static final String TEXT_ONE = "The bakery opens at seven.";

	private static final String TEXT_TWO = "Пекарня открывается в семь.";

	/** Page 1: a theory block over the top half that is extracted, one over the bottom half that fails. */
	private void willAnswerPageOne() {
		willLayOut(block("theory", "0,0,1,0.5"), block("theory", "0,0.5,1,0.5"));
		willExtractTheory(TEXT_ONE);
		willAnswer(EMPTY_ANSWER);
	}

	/** Each job as "status attempts", in the order they are due. */
	private List<String> jobStates() {
		return draftJobs().stream().map(job -> job.status() + " " + job.attempts()).toList();
	}

	@Test
	@DisplayName("[content-import/R16-S1] A commit that fails leaves nothing and the page is redone once")
	void aCommitThatFailsLeavesNothingAndThePageIsRedoneOnce() {
		// given a queued two-page draft whose page 1 has an extracted and a failed block, and queuing the next job fails
		Desk a = deskWithPages("a@example.com", bandedPage(400, 200, 2), bandedPage(400, 200, 2));
		Draft draft = draft(a).pages(PageSpec.pending(1), PageSpec.pending(2)).insert();
		willAnswerPageOne();
		willAnswerPageOne();
		willDraftTheoryPage(TEXT_TWO);
		AtomicBoolean refused = failNextDraftEnqueue("enqueue refused by the test");

		// when
		runJobs();
		boolean refusedOnce = refused.get();
		List<PartRow> partsAfterFirst = partsOf(a.lesson());
		long itemsAfterFirst = countRows("items");
		List<MediaRow> rowsAfterFirst = mediaRows();
		List<String> filesAfterFirst = mediaFiles();
		List<String> jobsAfterFirst = jobStates();
		List<PageSpec> pagesAfterFirst = draftPages(draft.id());
		byte[] leftBytes = filesAfterFirst.size() == 1 ? mediaBytes(filesAfterFirst.get(0)) : new byte[0];
		advance(RETRY_DELAY);
		runJobs();

		// then
		assertTrue(refusedOnce, "the next job was queued and refused");
		assertEquals(List.of(), partsAfterFirst, "parts after the first run");
		assertEquals(0, itemsAfterFirst, "items after the first run");
		assertEquals(List.of(), rowsAfterFirst, "media rows after the first run");
		assertEquals(1, filesAfterFirst.size(), "the crop's bytes stay: " + filesAfterFirst);
		assertColour(400, 200, Color.GREEN, leftBytes);
		assertEquals(List.of("queued 1"), jobsAfterFirst, "no job for page 2");
		assertEquals(List.of(PageSpec.running(1), PageSpec.pending(2)), pagesAfterFirst);

		assertEquals(List.of("Page 1", "Page 2"), partTitles(a.lesson()));
		UUID first = partTitled(a.lesson(), "Page 1");
		UUID second = partTitled(a.lesson(), "Page 2");
		assertEquals(List.of("theory", "image"), typesOf(first));
		assertImage(itemsOf(first).get(1), a.teacher(), 400, 200, Color.GREEN);
		assertEquals(List.of("theory"), typesOf(second));
		assertEquals(1, mediaRows().size(), "media rows");
		assertEquals(List.of("done 2", "done 1"), jobStates(), "one job for each page");
		assertEquals(List.of(a.teacher().toString(), a.teacher().toString()),
				draftJobs().stream().map(JobRows.Row::concurrencyKey).toList(), "keys");
		assertEquals("done", draftRow(draft.id()).status());
		assertEquals(
				List.of(new PageSpec(1, "done", true, first, 1, 1, 0, List.of(itemsOf(first).get(1).id()), null),
						PageSpec.done(2, second, 1)),
				draftPages(draft.id()));
		assertEquals(8, provider.requests().size(), "provider requests: page 1 twice, page 2 once");
	}

	@Test
	@DisplayName("[content-import/R16-S2] One page job per teacher and two in all run at once")
	void onePageJobPerTeacherAndTwoInAllRunAtOnce() {
		// given drafts queued one minute apart, two of teacher A, one of B and one of C, and a held provider
		Desk a = desk("a@example.com", 1);
		Desk secondOfA = another(a, 1);
		Desk b = desk("b@example.com", 1);
		Desk c = desk("c@example.com", 1);
		List<Draft> drafts = List.of(
				draft(a).pages(PageSpec.pending(1)).job(queuedSince(Duration.ofMinutes(3))).insert(),
				draft(secondOfA).pages(PageSpec.pending(1)).job(queuedSince(Duration.ofMinutes(2))).insert(),
				draft(b).pages(PageSpec.pending(1)).job(queuedSince(Duration.ofMinutes(1))).insert(),
				draft(c).pages(PageSpec.pending(1)).job(queuedSince(Duration.ZERO)).insert());

		// when
		Future<?> run = startHeldRun();
		awaitHeldRequest(run, 1);
		List<String> statuses = drafts.stream().map(draft -> pdfRows.jobs().read(draft.jobId()).status()).toList();
		int requests = provider.requests().size();
		provider.release();
		join(run);

		// then
		assertEquals(List.of("running", "queued", "running", "queued"), statuses, "A, A, B, C");
		assertEquals(1, requests, "provider requests");
	}

	@Test
	@DisplayName("[content-import/R16-S3] A long page keeps its job")
	void aLongPageKeepsItsJob() {
		// given a page of two blocks, the clock moving 4 minutes during the layout call and during the first block
		// call, and the second block call held
		Desk a = desk("a@example.com", 1);
		Draft draft = draft(a).pages(PageSpec.pending(1)).insert();
		willDraftTheoryPage(TEXT_ONE, TEXT_TWO);
		Future<?> run = startHeldRun();
		for (int call = 1; call <= 2; call++) {
			if (awaitHeldRequest(run, call)) {
				advance(Duration.ofMinutes(4));
				provider.releaseAndHoldNext();
			}
		}
		awaitHeldRequest(run, 3);
		int before = provider.requests().size();

		// when
		runJobsOnAnotherWorker();
		int after = provider.requests().size();
		provider.release();
		join(run);

		// then
		assertEquals(3, before, "requests of the first run");
		assertEquals(3, after, "the second worker makes no request");
		assertEquals(List.of("done 1"), jobStates());
		assertEquals(List.of("Page 1"), partTitles(a.lesson()));
		assertEquals(List.of("theory", "theory"), typesOf(partTitled(a.lesson(), "Page 1")));
		assertEquals("done", draftRow(draft.id()).status());
		assertEquals(3, provider.requests().size(), "provider requests");
	}

	@Test
	@DisplayName("[content-import/R16-S4] A page is not analysed a third time")
	void aPageIsNotAnalysedAThirdTime() {
		// given a two-page draft whose page 1 job was claimed twice and lost its lease both times
		Desk a = desk("a@example.com", 2);
		Draft draft = draft(a)
				.status("running")
				.jobAttempt(2)
				.job(lostLease(2))
				.pages(PageSpec.running(1), PageSpec.pending(2))
				.insert();
		willDraftTheoryPage(TEXT_TWO);

		// when
		runJobs();

		// then
		assertEquals(List.of("Page 2"), partTitles(a.lesson()));
		UUID part = partTitled(a.lesson(), "Page 2");
		assertEquals(List.of(PageSpec.failed(1, "IMPORT_DRAFT_FAILED"), PageSpec.done(2, part, 1)),
				draftPages(draft.id()));
		assertEquals("done", draftRow(draft.id()).status());
		assertEquals(2, provider.requests().size(), "provider requests: of page 2 only");
		assertEquals(List.of("done 3", "done 1"), jobStates());
		assertEquals("202", status(postDraft(a, a.lesson(), 1)), "page 1 again");
	}
}
