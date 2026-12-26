package com.teachdash.imports.domain.draft;

import java.time.Clock;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Predicate;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.common.ApiException;
import com.teachdash.common.FieldErrorCodes;
import com.teachdash.common.FieldErrorDetail;
import com.teachdash.imports.domain.ImportFile;
import com.teachdash.imports.persistence.ImportDraftRepository;
import com.teachdash.imports.persistence.ImportFileRepository;
import com.teachdash.jobs.domain.JobQueue;
import com.teachdash.parts.persistence.PartRepository;

/**
 * Drafts of whole pages of an import into a lesson. Lock order of every transaction: user row, import rows, course,
 * lesson, draft rows (design D-5).
 */
@Service
public class ImportDraftService {

	public static final String JOB_TYPE = "import.draft";

	/** The code of a page whose job is over without a result. */
	static final String DRAFT_FAILED = "IMPORT_DRAFT_FAILED";

	private final ImportDraftRepository drafts;
	private final ImportFileRepository imports;
	private final PartRepository lessons;
	private final UserRepository users;
	private final JobQueue jobs;
	private final Clock clock;
	private final TransactionTemplate transaction;

	ImportDraftService(
			ImportDraftRepository drafts,
			ImportFileRepository imports,
			PartRepository lessons,
			UserRepository users,
			JobQueue jobs,
			Clock clock,
			PlatformTransactionManager transactionManager) {
		this.drafts = drafts;
		this.imports = imports;
		this.lessons = lessons;
		this.users = users;
		this.jobs = jobs;
		this.clock = clock;
		this.transaction = new TransactionTemplate(transactionManager);
	}

	/** Queues the pages for the lesson and returns the id of the draft; a refusal creates nothing. */
	public UUID start(UUID teacherId, UUID importId, UUID courseId, UUID lessonId, List<Integer> pages) {
		requireDistinct(pages);
		// its own transaction, so a refusal below does not roll it back
		settle(teacherId, importId, lessonId);
		return transaction.execute(status -> {
			// serialises the two checks and the insert of one teacher's parallel requests
			// the request filter's check may be out of date by now
			users.findActiveByIdForUpdate(teacherId)
					.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED"));
			ImportFile file = imports.lockShared(teacherId, List.of(importId)).stream()
					.findFirst()
					.orElseThrow(ApiException::notFound);
			if (!file.ready()) {
				throw ApiException.importNotReady();
			}
			requirePagesOf(importId, pages);
			if (!lessons.lockCourse(courseId, teacherId) || !lessons.lockLesson(lessonId, courseId, teacherId)) {
				throw ApiException.notFound();
			}
			if (drafts.hasActive(teacherId, lessonId)) {
				throw ApiException.conflict("DRAFT_RUNNING");
			}
			if (drafts.hasClaim(teacherId, importId, pages)) {
				throw ApiException.conflict("PAGE_ALREADY_DRAFTED");
			}
			UUID draftId = UUID.randomUUID();
			UUID jobId = jobs.enqueue(
					JOB_TYPE, Map.of("draftId", draftId.toString()), clock.instant(), teacherId.toString());
			drafts.insert(draftId, teacherId, importId, courseId, lessonId, jobId, pages,
					clock.instant().truncatedTo(ChronoUnit.MILLIS));
			return draftId;
		});
	}

	public DraftStatus read(UUID teacherId, UUID importId, UUID draftId) {
		settle(teacherId, importId, null);
		return drafts.find(teacherId, importId, draftId).orElseThrow(ApiException::notFound);
	}

	public DraftList list(UUID teacherId, UUID importId) {
		settle(teacherId, importId, null);
		imports.find(teacherId, importId).orElseThrow(ApiException::notFound);
		return new DraftList(drafts.list(teacherId, importId), drafts.claimedPages(teacherId, importId));
	}

	/** Cancels a queued or running draft; an ended or cancelled one stays as it is. */
	public void cancel(UUID teacherId, UUID importId, UUID draftId) {
		transaction.executeWithoutResult(status -> {
			users.findByIdForUpdate(teacherId);
			imports.lockShared(teacherId, List.of(importId));
			String current = drafts.lockStatus(teacherId, importId, draftId).orElseThrow(ApiException::notFound);
			if (current.equals("queued") || current.equals("running")) {
				drafts.cancel(teacherId, draftId);
			}
		});
	}

	/**
	 * Ends the dead drafts of the import and, with a lesson, the dead draft of that lesson. A cheap read first; only
	 * when it finds one, the locks and the same test again.
	 */
	private void settle(UUID teacherId, UUID importId, UUID lessonId) {
		List<UUID> seen = drafts.findDead(teacherId, importId, lessonId).stream()
				.map(ImportDraftRepository.Dead::importId)
				.distinct()
				.toList();
		if (seen.isEmpty()) {
			return;
		}
		record Settled(
				ImportDraftRepository.Dead draft,
				List<DraftStatus.Page> pages) {
		}
		List<Settled> ended = transaction.execute(status -> {
			List<Settled> failed = new ArrayList<>();
			users.findByIdForUpdate(teacherId);
			imports.lockShared(teacherId, seen);
			for (ImportDraftRepository.Dead dead : drafts.lockDead(teacherId, importId, lessonId)) {
				// a draft of an import that is not locked waits for the next request
				if (!seen.contains(dead.importId())) {
					continue;
				}
				if (dead.status().equals("cancelled")) {
					drafts.releaseRunningPage(teacherId, dead.id());
				}
				else {
					failed.add(new Settled(dead, drafts.fail(teacherId, dead.id(), DRAFT_FAILED)
							.stream()
							.map(n -> DraftRunTransactions.failed(n, DRAFT_FAILED))
							.toList()));
				}
			}
			return failed;
		});
		// after the commit, as the lines of a run
		ended.forEach(one -> ImportDraftHandler.report(one.draft().id(), one.draft().importId(), one.pages()));
	}

	/** A repeated page number is refused at its second place. */
	private static void requireDistinct(List<Integer> pages) {
		Set<Integer> seen = new HashSet<>();
		refuse(pages, n -> !seen.add(n));
	}

	private void requirePagesOf(UUID importId, List<Integer> pages) {
		int count = imports.pages(importId).size();
		refuse(pages, n -> n > count);
	}

	private static void refuse(List<Integer> pages, Predicate<Integer> bad) {
		List<FieldErrorDetail> errors = new ArrayList<>();
		for (int i = 0; i < pages.size(); i++) {
			if (bad.test(pages.get(i))) {
				errors.add(new FieldErrorDetail("pages[" + i + "]", FieldErrorCodes.INVALID_FORMAT));
			}
		}
		if (!errors.isEmpty()) {
			throw ApiException.fields(errors);
		}
	}
}
