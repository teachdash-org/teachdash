package com.teachdash.imports.domain.render;

import java.io.IOException;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.stream.Stream;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.teachdash.accounts.persistence.UserRepository;
import com.teachdash.imports.domain.ImportFile;
import com.teachdash.imports.domain.ImportPage;
import com.teachdash.imports.domain.ImportStorage;
import com.teachdash.imports.persistence.ImportFileRepository;
import com.teachdash.imports.persistence.ImportFileRepository.RenderRow;

/**
 * The writes of a render, one short transaction each (design D-8). A run writes only while the import is
 * {@code processing} and holds the run's own attempt, read under the row lock; the lock order is the teacher's row, then
 * the import row. Bytes of removed rows are deleted after the commit, and a failed delete is left for the orphan sweep.
 */
@Component
class ImportRenderTransactions {

	private static final Logger log = LoggerFactory.getLogger(ImportRenderTransactions.class);

	/** What became of a page that was to be saved. */
	enum Saved {
		STORED, STALE, OVER_QUOTA
	}

	private final ImportFileRepository imports;
	private final UserRepository users;
	private final ImportStorage storage;
	private final TransactionTemplate transaction;
	private final long quotaBytes;

	ImportRenderTransactions(
			ImportFileRepository imports,
			UserRepository users,
			ImportStorage storage,
			PlatformTransactionManager transactionManager,
			@Value("${teachdash.import.quota-bytes:209715200}") long quotaBytes) {
		this.imports = imports;
		this.users = users;
		this.storage = storage;
		this.transaction = new TransactionTemplate(transactionManager);
		this.quotaBytes = quotaBytes;
	}

	/**
	 * Takes the import for this run, unless a run with the same or a later number already did, and removes the pages of
	 * earlier runs. False when this run has nothing to do.
	 */
	boolean start(UUID importId, UUID jobId, int attempt, long pdfBytes) {
		List<String> keys = transaction.execute(status -> {
			RenderRow row = imports.lockRender(importId).orElse(null);
			if (row == null || !ImportFile.PROCESSING.equals(row.status()) || !jobId.equals(row.renderJobId())
					|| (row.renderAttempt() != null && row.renderAttempt() >= attempt)) {
				return null;
			}
			List<String> pages = imports.deletePages(importId);
			imports.startRender(importId, attempt, pdfBytes);
			return pages;
		});
		if (keys == null) {
			return false;
		}
		delete(importId, keys);
		return true;
	}

	/** True while the import is processing and this run is its latest one; a plain read. */
	boolean stillWanted(UUID importId, int attempt) {
		return imports.findRender(importId).filter(row -> isRunOf(row, attempt)).isPresent();
	}

	/**
	 * Saves a page whose bytes are already stored, if the run is still wanted and the page fits the teacher's quota;
	 * otherwise, and when the transaction fails, the bytes are deleted.
	 */
	Saved savePage(UUID teacherId, int attempt, long pdfBytes, ImportPage page) {
		UUID importId = page.importId();
		AtomicBoolean callbackDone = new AtomicBoolean();
		Saved saved;
		try {
			saved = transaction.execute(status -> {
				Saved result = insertPage(teacherId, attempt, pdfBytes, page);
				callbackDone.set(true);
				return result;
			});
		}
		catch (RuntimeException | Error e) {
			if (callbackDone.get()) {
				// The commit itself failed: it may have gone through, so the bytes stay for the sweep.
				log.warn("The commit of a page of import {} failed, keeping its bytes", importId);
			}
			else {
				delete(importId, List.of(page.storageKey()));
			}
			throw e;
		}
		if (saved != Saved.STORED) {
			delete(importId, List.of(page.storageKey()));
		}
		return saved;
	}

	private Saved insertPage(UUID teacherId, int attempt, long pdfBytes, ImportPage page) {
		// Also of a deactivated teacher: the data stays theirs and the retention removes it.
		users.findByIdForUpdate(teacherId);
		RenderRow row = imports.lockRender(page.importId()).orElse(null);
		if (row == null || !isRunOf(row, attempt)) {
			return Saved.STALE;
		}
		long size = Math.max(pdfBytes, imports.pageTotals(page.importId()).bytes() + page.sizeBytes());
		if (imports.usage(teacherId).bytes() - row.sizeBytes() + size > quotaBytes) {
			return Saved.OVER_QUOTA;
		}
		imports.insertPage(page);
		imports.setSize(page.importId(), size);
		return Saved.STORED;
	}

	/**
	 * Makes the import ready and removes its PDF. False when the run is no longer wanted.
	 *
	 * @param pages how many pages the renderer reported
	 */
	boolean finish(UUID importId, int attempt, int pages) {
		List<String> keys = transaction.execute(status -> {
			RenderRow row = imports.lockRender(importId).orElse(null);
			if (row == null || !isRunOf(row, attempt)) {
				return null;
			}
			ImportFileRepository.PageTotals totals = imports.pageTotals(importId);
			if (pages < 1 || totals.count() != pages) {
				throw new IllegalStateException("The render ended without all its pages");
			}
			imports.finishRender(importId, totals.bytes());
			return List.of(row.storageKey());
		});
		if (keys == null) {
			return false;
		}
		delete(importId, keys);
		return true;
	}

	/** Makes the import failed and removes its PDF and pages. False when the run is no longer wanted. */
	boolean fail(UUID importId, int attempt, String failureCode) {
		List<String> keys = transaction.execute(status -> {
			RenderRow row = imports.lockRender(importId).orElse(null);
			if (row == null || !isRunOf(row, attempt)) {
				return null;
			}
			return markFailed(importId, row, failureCode);
		});
		if (keys == null) {
			return false;
		}
		delete(importId, keys);
		return true;
	}

	/**
	 * As {@link #fail}, for an import that no run will end: it is still processing and its job is over, both looked at
	 * again under the row lock, so that a last run that lost its lease cannot write between the check and this. False
	 * when there is nothing to do, as when another instance was first.
	 */
	boolean failAbandoned(UUID importId, String failureCode) {
		List<String> keys = transaction.execute(status -> {
			RenderRow row = imports.lockRender(importId).orElse(null);
			if (row == null || !ImportFile.PROCESSING.equals(row.status()) || imports.isLiveJob(row.renderJobId())) {
				return null;
			}
			return markFailed(importId, row, failureCode);
		});
		if (keys == null) {
			return false;
		}
		delete(importId, keys);
		return true;
	}

	/** Removes the page rows and makes the import failed; returns the keys of the bytes to delete after the commit. */
	private List<String> markFailed(UUID importId, RenderRow row, String failureCode) {
		List<String> removed = Stream
				.concat(Stream.of(row.storageKey()), imports.deletePages(importId).stream())
				.toList();
		imports.failRender(importId, failureCode);
		return removed;
	}

	private static boolean isRunOf(RenderRow row, int attempt) {
		return ImportFile.PROCESSING.equals(row.status()) && Objects.equals(row.renderAttempt(), attempt);
	}

	private void delete(UUID importId, List<String> keys) {
		for (String key : keys) {
			try {
				storage.delete(key);
			}
			catch (IOException | RuntimeException e) {
				log.warn("Could not delete bytes of import {}: {}", importId, e.getClass().getSimpleName());
			}
		}
	}
}
