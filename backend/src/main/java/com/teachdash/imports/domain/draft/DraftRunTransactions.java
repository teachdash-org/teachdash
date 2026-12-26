package com.teachdash.imports.domain.draft;

import java.time.Clock;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.teachdash.accounts.domain.User;
import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.imports.domain.extract.PageAnalysis;
import com.teachdash.imports.persistence.ImportDraftRepository;
import com.teachdash.imports.persistence.ImportDraftRepository.Fence;
import com.teachdash.imports.persistence.ImportDraftRepository.State;
import com.teachdash.imports.persistence.ImportDraftRepository.Target;
import com.teachdash.imports.persistence.ImportFileRepository;
import com.teachdash.jobs.domain.JobQueue;
import com.teachdash.parts.domain.PartService;
import com.teachdash.parts.persistence.PartRepository;

/**
 * The writes of a run, one transaction each: page start, page save and page fail (design D-5). Each locks the user row,
 * the import row, the course, the lesson and then the draft row; a gone import or draft ends it with no change. A page
 * that ends queues the job of the next one in the same transaction.
 */
@Component
class DraftRunTransactions {

	private static final String TEACHER_INACTIVE = "TEACHER_INACTIVE";

	private static final String LESSON_DELETED = "LESSON_DELETED";

	private static final String LESSON_FULL = "LESSON_FULL";

	/** A page is analysed by two runs of its job at most. */
	private static final int LAST_ATTEMPT = 2;

	/** One run of the job: its draft and the job and attempt the fence asks for. */
	record Run(
			UUID draftId,
			UUID jobId,
			int attempt,
			Target target) {
	}

	/** The page to analyse, null when there is none, and the pages that ended instead. */
	record Started(
			Integer page,
			List<DraftStatus.Page> ended) {
	}

	private final ImportDraftRepository drafts;
	private final ImportFileRepository imports;
	private final PartRepository lessons;
	private final PartService parts;
	private final UserRepository users;
	private final PageSaver saver;
	private final JobQueue jobs;
	private final Clock clock;
	private final TransactionTemplate transaction;

	DraftRunTransactions(
			ImportDraftRepository drafts,
			ImportFileRepository imports,
			PartRepository lessons,
			PartService parts,
			UserRepository users,
			PageSaver saver,
			JobQueue jobs,
			Clock clock,
			PlatformTransactionManager transactionManager) {
		this.drafts = drafts;
		this.imports = imports;
		this.lessons = lessons;
		this.parts = parts;
		this.users = users;
		this.saver = saver;
		this.jobs = jobs;
		this.clock = clock;
		this.transaction = new TransactionTemplate(transactionManager);
	}

	/** Takes the lowest unfinished page for this run, or ends what cannot run. */
	Started start(Run run) {
		Started nothing = new Started(null, List.of());
		Target target = run.target();
		UUID teacherId = target.teacherId();
		return transaction.execute(status -> {
			boolean active = users.findByIdForUpdate(teacherId).map(User::isActive).orElse(false);
			if (!lockImport(target)) {
				return nothing;
			}
			boolean lesson = lockLesson(target);
			State state = drafts.lockState(teacherId, run.draftId()).orElse(null);
			if (state == null || state.status().equals("done") || state.status().equals("failed")
					|| !Objects.equals(state.jobId(), run.jobId())
					|| (state.jobAttempt() != null && state.jobAttempt() >= run.attempt())) {
				return nothing;
			}
			if (state.status().equals("cancelled")) {
				drafts.releaseRunningPage(teacherId, run.draftId());
				return nothing;
			}
			if (state.page() == null) {
				return nothing;
			}
			int n = state.page();
			if (!active) {
				return new Started(null, failPages(run, n, false, TEACHER_INACTIVE, true));
			}
			if (!lesson) {
				return new Started(null, failPages(run, n, false, LESSON_DELETED, true));
			}
			if (!parts.hasRoom(teacherId, target.courseId(), target.lessonId())) {
				return new Started(null, failPages(run, n, false, LESSON_FULL, true));
			}
			if (run.attempt() > LAST_ATTEMPT) {
				return new Started(null, failPages(run, n, false, ImportDraftService.DRAFT_FAILED, false));
			}
			drafts.startPage(teacherId, run.draftId(), n, run.attempt());
			return new Started(n, List.of());
		});
	}

	/** Saves page n with its part and items, if the run is still the one that has it. Gives the pages that ended. */
	List<DraftStatus.Page> save(Run run, int n, PageAnalysis analysis, Map<Integer, byte[]> crops) {
		Target target = run.target();
		UUID teacherId = target.teacherId();
		return transaction.execute(status -> {
			users.findByIdForUpdate(teacherId);
			if (!lockImport(target)) {
				return List.of();
			}
			boolean lesson = lockLesson(target);
			Fence fence = drafts.lockFence(teacherId, run.draftId(), n, run.jobId(), run.attempt()).orElse(null);
			if (fence == null) {
				return List.of();
			}
			if (!fence.active()) {
				return failPages(run, n, fence.cancelled(), TEACHER_INACTIVE, true);
			}
			if (!lesson) {
				return failPages(run, n, fence.cancelled(), LESSON_DELETED, true);
			}
			PageSaver.Saved saved = saver.save(teacherId, target.courseId(), target.lessonId(), n, analysis, crops);
			if (LESSON_FULL.equals(saved.failureCode())) {
				return failPages(run, n, fence.cancelled(), LESSON_FULL, true);
			}
			DraftStatus.Page page = new DraftStatus.Page(n, saved.failureCode() == null ? "done" : "failed",
					saved.partId(), saved.saved(), saved.asImage(), saved.failed(), saved.imageItemIds(),
					saved.failureCode());
			endPage(run, page, fence.cancelled());
			return List.of(page);
		});
	}

	/**
	 * Fails page n, or with {@code endsDraft} every unfinished page, if the run is still the one that has page n. A
	 * null code stands for something of the page that was not found: the lesson, or else the bytes of the page.
	 */
	List<DraftStatus.Page> fail(Run run, int n, String code, boolean endsDraft) {
		Target target = run.target();
		UUID teacherId = target.teacherId();
		return transaction.execute(status -> {
			users.findByIdForUpdate(teacherId);
			if (!lockImport(target)) {
				return List.of();
			}
			boolean lessonGone = code == null && !lockLesson(target);
			String why = code != null ? code : lessonGone ? LESSON_DELETED : "PAGE_UNREADABLE";
			Fence fence = drafts.lockFence(teacherId, run.draftId(), n, run.jobId(), run.attempt()).orElse(null);
			if (fence == null) {
				return List.of();
			}
			return failPages(run, n, fence.cancelled(), why, endsDraft || lessonGone);
		});
	}

	private boolean lockImport(Target target) {
		return !imports.lockShared(target.teacherId(), List.of(target.importId())).isEmpty();
	}

	private boolean lockLesson(Target target) {
		return lessons.lockCourse(target.courseId(), target.teacherId())
				&& lessons.lockLesson(target.lessonId(), target.courseId(), target.teacherId());
	}

	/** In a cancelled draft only the running page fails; the draft stays as it is. */
	private List<DraftStatus.Page> failPages(Run run, int n, boolean cancelled, String code, boolean endsDraft) {
		if (endsDraft && !cancelled) {
			return drafts.fail(run.target().teacherId(), run.draftId(), code)
					.stream()
					.map(page -> failed(page, code))
					.toList();
		}
		DraftStatus.Page page = failed(n, code);
		endPage(run, page, cancelled);
		return List.of(page);
	}

	private static DraftStatus.Page failed(int n, String code) {
		return new DraftStatus.Page(n, "failed", null, 0, 0, 0, List.of(), code);
	}

	/** Writes the page; unless the draft was cancelled, queues the next page or ends the draft. */
	private void endPage(Run run, DraftStatus.Page page, boolean cancelled) {
		UUID teacherId = run.target().teacherId();
		drafts.endPage(teacherId, run.draftId(), page);
		if (cancelled) {
			return;
		}
		if (drafts.nextPage(teacherId, run.draftId()).isEmpty()) {
			drafts.finish(teacherId, run.draftId());
			return;
		}
		UUID jobId = jobs.enqueue(ImportDraftService.JOB_TYPE, Map.of("draftId", run.draftId().toString()),
				clock.instant(), teacherId.toString());
		drafts.setJob(teacherId, run.draftId(), jobId);
	}
}
