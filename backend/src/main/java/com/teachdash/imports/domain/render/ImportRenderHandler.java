package com.teachdash.imports.domain.render;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Comparator;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.teachdash.imports.domain.ImportFile;
import com.teachdash.imports.domain.ImportPage;
import com.teachdash.imports.domain.ImportStorage;
import com.teachdash.imports.persistence.ImportFileRepository;
import com.teachdash.imports.persistence.ImportFileRepository.RenderRow;
import com.teachdash.jobs.domain.JobContext;
import com.teachdash.jobs.domain.JobHandler;
import com.teachdash.jobs.domain.PermanentJobFailure;

/**
 * The job that renders a PDF import into page images (design D-7). No transaction is open while the file is rendered.
 * Delivery is at least once: every run starts over, and a run that is no longer the latest one ends without a change.
 */
@Component
public class ImportRenderHandler implements JobHandler {

	public static final String TYPE = "import.render";

	private static final Logger log = LoggerFactory.getLogger(ImportRenderHandler.class);

	static final String RENDER_FAILED = "IMPORT_RENDER_FAILED";

	private static final String QUOTA_EXCEEDED = "IMPORT_QUOTA_EXCEEDED";

	private static final String STOPPED = "stopped";

	private final ImportFileRepository imports;
	private final ImportRenderTransactions transactions;
	private final ImportStorage storage;
	private final PdfRenderer renderer;
	private final Path workDir;
	private final RenderLimits limits;

	ImportRenderHandler(
			ImportFileRepository imports,
			ImportRenderTransactions transactions,
			ImportStorage storage,
			PdfRenderer renderer,
			ImportRenderProperties properties,
			@Value("${teachdash.import.max-pixels:40000000}") long maxPixels) {
		this.imports = imports;
		this.transactions = transactions;
		this.storage = storage;
		this.renderer = renderer;
		ImportRenderProperties.Render render = properties.render();
		this.workDir = render.workDir();
		this.limits = new RenderLimits(properties.maxPdfPages(), properties.renderDpi(), properties.maxRenderSide(),
				maxPixels, render.maxHeap(), render.pageTimeout(), render.runTimeout());
	}

	@Override
	public String type() {
		return TYPE;
	}

	@Override
	public void handle(JobContext ctx) {
		UUID importId = UUID.fromString(ctx.payload().get("importId").asString());
		long started = System.nanoTime();
		Run run = new Run(ctx, importId);
		String outcome = "retry";
		try {
			outcome = run.render() ? ImportFile.READY : STOPPED;
		}
		catch (NoLongerWanted e) {
			outcome = STOPPED;
		}
		catch (RenderRefusedException e) {
			if (!transactions.fail(importId, ctx.attempt(), e.code())) {
				outcome = STOPPED;
				return;
			}
			outcome = e.code();
			throw new PermanentJobFailure(e.code(), e.code());
		}
		catch (RuntimeException e) {
			if (ctx.attempt() >= ctx.maxAttempts()) {
				// A run that did not take the import changes nothing here; the repair run fails such an import.
				outcome = transactions.fail(importId, ctx.attempt(), RENDER_FAILED) ? RENDER_FAILED : STOPPED;
			}
			throw e;
		}
		finally {
			log.info("Render of import {} attempt {}: outcome {}, {} pages, {} ms", importId, ctx.attempt(), outcome,
					run.saved, TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - started));
		}
	}

	/** Ends a run from inside the renderer's calls when its import is gone or taken over. */
	private static final class NoLongerWanted extends RuntimeException {
	}

	/** One run of the job: what the renderer tells it becomes pages of the import. */
	private final class Run implements RenderListener {

		private final JobContext ctx;
		private final UUID importId;
		private UUID teacherId;
		private long pdfBytes;
		private int reported;
		private int saved;
		private Path runDir;

		private Run(JobContext ctx, UUID importId) {
			this.ctx = ctx;
			this.importId = importId;
		}

		/** True when the import became ready, false when there was nothing to do for this run. */
		private boolean render() {
			RenderRow row = imports.findRender(importId).orElse(null);
			if (row == null || !ImportFile.PROCESSING.equals(row.status()) || !ctx.jobId().equals(row.renderJobId())) {
				return false;
			}
			teacherId = row.teacherId();
			runDir = workDir.resolve("render-run-" + UUID.randomUUID());
			try {
				Path pdf = copyPdf(row.storageKey());
				if (!transactions.start(importId, ctx.jobId(), ctx.attempt(), pdfBytes)) {
					return false;
				}
				renderer.render(pdf, runDir, limits, this);
				return transactions.finish(importId, ctx.attempt(), reported);
			}
			finally {
				deleteRunDir();
			}
		}

		/** The renderer needs a file, and the storage gives streams only. */
		private Path copyPdf(String key) {
			Path pdf = runDir.resolve("source.pdf");
			try {
				Files.createDirectories(runDir);
				try (InputStream in = storage.open(key, 0, Long.MAX_VALUE)) {
					pdfBytes = Files.copy(in, pdf);
				}
			}
			catch (IOException e) {
				throw storageFailure(e);
			}
			return pdf;
		}

		@Override
		public void pageCount(int count) {
			reported = count;
		}

		@Override
		public void page(int n, Path file, int width, int height) {
			String key = ImportStorage.newKey();
			long size;
			try (InputStream in = Files.newInputStream(file)) {
				size = storage.put(key, in).sizeBytes();
			}
			catch (IOException e) {
				throw storageFailure(e);
			}
			// Stored: the run directory holds one page at a time. A file that stays goes with the directory.
			file.toFile().delete();
			ImportPage page = new ImportPage(importId, n, width, height, key, size);
			switch (transactions.savePage(teacherId, ctx.attempt(), pdfBytes, page)) {
				case STALE -> throw new NoLongerWanted();
				case OVER_QUOTA -> throw new RenderRefusedException(QUOTA_EXCEEDED);
				case STORED -> saved++;
			}
			ctx.extendLease();
		}

		@Override
		public boolean stillWanted() {
			return transactions.stillWanted(importId, ctx.attempt());
		}

		private void deleteRunDir() {
			if (!Files.exists(runDir)) {
				return;
			}
			try (Stream<Path> paths = Files.walk(runDir)) {
				for (Path path : paths.sorted(Comparator.reverseOrder()).toList()) {
					Files.delete(path);
				}
			}
			catch (IOException | UncheckedIOException e) {
				// the daily cleanup removes what is left
				log.warn("Could not delete the run directory of import {}: {}", importId, e.getClass().getSimpleName());
			}
		}
	}

	/** The message of an IOException can hold a path, so only its class name goes on. */
	private static UncheckedIOException storageFailure(IOException e) {
		return new UncheckedIOException("The render could not move bytes",
				new IOException(e.getClass().getSimpleName()));
	}
}
