package com.teachdash.imports.domain.draft;

import java.util.List;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import com.teachdash.common.ApiException;
import com.teachdash.imports.domain.CropRect;
import com.teachdash.imports.domain.ImportService;
import com.teachdash.imports.domain.extract.ContentFreeException;
import com.teachdash.imports.domain.extract.PageAnalyser;
import com.teachdash.imports.domain.extract.PageAnalysis;
import com.teachdash.imports.persistence.ImportDraftRepository;
import com.teachdash.imports.persistence.ImportDraftRepository.Fence;
import com.teachdash.imports.persistence.ImportDraftRepository.Target;
import com.teachdash.jobs.domain.JobContext;
import com.teachdash.jobs.domain.JobHandler;

/**
 * The job that analyses and saves one page of a draft (design D-6). No transaction is open while the provider is called
 * or a crop is cut. Delivery is at least once: a run writes only while the fence of design D-5 holds. No content and no
 * exception message reaches a log or the job row.
 */
@Component
class ImportDraftHandler implements JobHandler {

	private static final Logger log = LoggerFactory.getLogger(ImportDraftHandler.class);

	private final ImportDraftRepository drafts;
	private final DraftRunTransactions transactions;
	private final ImportService imports;
	private final PageAnalyser analyser;
	private final PageSaver saver;

	ImportDraftHandler(
			ImportDraftRepository drafts,
			DraftRunTransactions transactions,
			ImportService imports,
			PageAnalyser analyser,
			PageSaver saver) {
		this.drafts = drafts;
		this.transactions = transactions;
		this.imports = imports;
		this.analyser = analyser;
		this.saver = saver;
	}

	@Override
	public String type() {
		return ImportDraftService.JOB_TYPE;
	}

	@Override
	public void handle(JobContext ctx) {
		try {
			run(ctx);
		}
		catch (RuntimeException e) {
			// the message may quote the content, so only the class name and the trace go on. The job keeps the
			// wrapper's class only, so the real one is logged here
			String name = e instanceof ContentFreeException replaced
					? replaced.originalName()
					: e.getClass().getSimpleName();
			log.warn("Page draft: draft {} failed with {}", ctx.payload().path("draftId").asString(""), name);
			IllegalStateException failure = new IllegalStateException("Page draft failed: " + name);
			failure.setStackTrace(e.getStackTrace());
			throw failure;
		}
	}

	/** Ends a run from inside the analysis: without a code quietly, else the draft fails with it. */
	private static final class Stop extends RuntimeException {

		private final String code;

		private Stop(String code) {
			this.code = code;
		}
	}

	private void run(JobContext ctx) {
		UUID draftId = UUID.fromString(ctx.payload().get("draftId").asString());
		Target target = drafts.findTarget(draftId).orElse(null);
		if (target == null) {
			return;
		}
		DraftRunTransactions.Run run = new DraftRunTransactions.Run(draftId, ctx.jobId(), ctx.attempt(), target);
		DraftRunTransactions.Started started = transactions.start(run);
		report(run.draftId(), target.importId(), started.ended());
		if (started.page() != null) {
			report(run.draftId(), target.importId(), draft(ctx, run, started.page()));
		}
	}

	/** Analyses the page and saves it or fails it; gives the pages that ended. */
	private List<DraftStatus.Page> draft(JobContext ctx, DraftRunTransactions.Run run, int n) {
		Target target = run.target();
		Runnable stillWanted = () -> {
			Fence fence = drafts.findFence(target.teacherId(), run.draftId(), n, run.jobId(), run.attempt())
					.orElseThrow(() -> new Stop(null));
			if (!fence.active()) {
				throw new Stop("TEACHER_INACTIVE");
			}
			ctx.extendLease();
		};
		PageSaver.Prepared prepared;
		try {
			// the analyser gives such a page no call, and it cannot be cropped into an image either
			if (tooSmall(target, n)) {
				return transactions.fail(run, n, "LAYOUT_INVALID", false);
			}
			PageAnalysis analysis = analyser.analyse(
					target.teacherId(), target.importId(), n, target.courseId(), stillWanted);
			prepared = saver.prepare(target.teacherId(), target.importId(), n, analysis, stillWanted);
		}
		catch (Stop stop) {
			return stop.code == null ? List.of() : transactions.fail(run, n, stop.code, true);
		}
		catch (ApiException e) {
			if (ApiException.PAGE_UNREADABLE.equals(e.code())) {
				return transactions.fail(run, n, e.code(), false);
			}
			if ("NOT_FOUND".equals(e.code())) {
				return transactions.fail(run, n, null, false);
			}
			throw e;
		}
		return prepared.failureCode() != null
				? transactions.fail(run, n, prepared.failureCode(), prepared.endsDraft())
				: transactions.save(run, n, prepared.analysis(), prepared.crops());
	}

	private boolean tooSmall(Target target, int n) {
		return imports.get(target.teacherId(), target.importId())
				.pages()
				.stream()
				.filter(page -> page.n() == n)
				.anyMatch(page -> page.width() < CropRect.MIN_SIDE || page.height() < CropRect.MIN_SIDE);
	}

	/** One line for each page that ended, after its transaction committed. */
	static void report(UUID draftId, UUID importId, List<DraftStatus.Page> ended) {
		for (DraftStatus.Page page : ended) {
			log.info("Page draft: draft {} import {} page {} outcome {} saved {} asImage {} failed {}",
					draftId, importId, page.n(),
					page.failureCode() == null ? "OK" : page.failureCode(), page.saved(), page.asImage(),
					page.failed());
		}
	}
}
