package com.teachdash.imports.support;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import java.util.function.UnaryOperator;

import com.teachdash.jobs.support.JobRows;

/**
 * Helpers of the job tests (content-import R16): runs held in a provider call, a second worker, and jobs that lost
 * their lease or ended. No annotation here, so the context stays that of {@link ImportDraftTestBase}.
 */
public abstract class ImportDraftJobTestBase extends ImportDraftSaveTestBase {

	/** A second worker runs the due jobs to the end; bounded. */
	protected void runJobsOnAnotherWorker() {
		join(runInBackground(newWorker()));
	}

	/** A job claimed this many times whose last run lost its lease: due again, and older than any job queued now. */
	protected UnaryOperator<JobRows.Spec> lostLease(int attempts) {
		return job -> job.status("running")
				.attempts(attempts)
				.runAt(Instant.now(clock).minus(Duration.ofMinutes(10)))
				.lockedUntil(Instant.now(clock).minus(Duration.ofMinutes(1)));
	}

	/** A job that ended as failed. */
	protected UnaryOperator<JobRows.Spec> failedJob() {
		return job -> job.status("failed")
				.attempts(5)
				.lastError("IllegalStateException")
				.finishedAt(Instant.now(clock));
	}

	/** A queued job due since this long, to fix the order in which jobs are claimed. */
	protected UnaryOperator<JobRows.Spec> queuedSince(Duration age) {
		Instant at = Instant.now(clock).minus(age);
		return job -> job.runAt(at).createdAt(at);
	}

	/** The desk of the same teacher for another import and lesson. */
	protected Desk another(Desk desk, int pages) {
		return new Desk(desk.teacher(), desk.client(), desk.course(), newLesson(desk.teacher(), desk.course()),
				readyImport(desk.teacher(), pages));
	}

	/** The draft status and its page rows, to compare before and after. */
	protected String stored(UUID draftId) {
		return draftRow(draftId).status() + " " + draftPages(draftId);
	}
}
