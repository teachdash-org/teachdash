package com.teachdash.imports.support;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Future;

import com.teachdash.jobs.support.JobRows;

/**
 * Helpers of the race tests (content-import R16): a run held in a chosen provider call, and a cancel or a dead job
 * written directly. No annotation here, so the context stays that of {@link ImportDraftTestBase}.
 */
public abstract class ImportDraftRaceTestBase extends ImportDraftJobTestBase {

	/**
	 * Steps a run started by {@link #startHeldRun()} to its n-th request and holds it there; false when the run ended
	 * first.
	 */
	protected boolean holdRequest(Future<?> run, int n) {
		for (int request = 1; request < n; request++) {
			if (awaitHeldRequest(run, request)) {
				provider.releaseAndHoldNext();
			}
		}
		return awaitHeldRequest(run, n);
	}

	/** What a cancel stores (design D-4, D-5): the draft cancelled and its pending pages released. */
	protected void cancelStored(Draft draft) {
		jdbc.sql("update import_drafts set status = 'cancelled' where id = :id").param("id", draft.id()).update();
		jdbc.sql("update import_draft_pages set claims = false where draft_id = :id and status = 'pending'")
				.param("id", draft.id())
				.update();
	}

	/** The job of the draft ends as failed, with no handler call. */
	protected void failJobStored(Draft draft) {
		jdbc.sql("""
				update jobs set status = 'failed', locked_until = null, finished_at = :now,
				                last_error = 'IllegalStateException'
				where id = :id
				""")
				.param("now", Timestamp.from(Instant.now(clock)))
				.param("id", draft.jobId())
				.update();
	}

	/** Each draft job as "status attempts". */
	protected List<String> jobStates() {
		return draftJobs().stream().map(job -> job.status() + " " + job.attempts()).toList();
	}

	/** The status and attempts of one draft job. */
	protected String jobState(Draft draft) {
		JobRows.Row job = pdfRows.jobs().read(draft.jobId());
		return job.status() + " " + job.attempts();
	}

	/** The titles of the parts and the texts of their items, in order. */
	protected List<String> saved(UUID lesson) {
		return partsOf(lesson).stream()
				.map(part -> part.title() + " " + itemsOf(part.id()).stream()
						.map(item -> String.valueOf(payloadOf(item).get("text")))
						.toList())
				.toList();
	}
}
