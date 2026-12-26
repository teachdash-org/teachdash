package com.teachdash.imports.support;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Comparator;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.locks.LockSupport;
import java.util.function.BooleanSupplier;
import java.util.stream.Stream;

import javax.sql.DataSource;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.function.Executable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.config.AutowireCapableBeanFactory;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.TestPropertySource;

import com.teachdash.answers.support.HeldLock;
import com.teachdash.imports.domain.render.ChildProcessPdfRenderer;
import com.teachdash.jobs.domain.JobWorker;
import com.teachdash.support.FakeLlmClient;

/**
 * The one context of the render job and race tests: the scripted renderer, the switchable import storage (which can
 * hold a read or fail a delete), the movable clock, and room for real pages (larger limits than the test profile).
 * Jobs run only when a test calls a worker.
 */
@Import({ ScriptedRendererConfig.class, FakeLlmClient.class })
@TestPropertySource(properties = {
		// the render limits differ from their defaults, so a test sees that the job hands on the configured ones
		"teachdash.import.max-pixels=39000000",
		"teachdash.import.max-pdf-pages=39",
		"teachdash.import.max-render-side=2400",
		"teachdash.import.render.max-heap=700MB",
		"teachdash.import.render.page-timeout=110s",
		"teachdash.import.render.run-timeout=29m",
		"teachdash.import.pdf-max-bytes=200000",
		"teachdash.import.quota-bytes=10000000",
		"teachdash.import.max-imports=100",
		"spring.servlet.multipart.max-file-size=200000",
		"spring.servlet.multipart.max-request-size=201000",
})
public abstract class ImportRenderTestBase extends ImportCleanupTestBase {

	private static final Duration RUN_LIMIT = Duration.ofSeconds(60);

	@Autowired
	protected ScriptedPdfRenderer renderer;

	@Autowired
	protected ChildProcessPdfRenderer childRenderer;

	@Autowired
	protected JobWorker worker;

	@Autowired
	protected DataSource dataSource;

	@Autowired
	private AutowireCapableBeanFactory beanFactory;

	@Value("${teachdash.import.render.work-dir}")
	private String workDir;

	protected PdfImportRows pdfRows;

	private ExecutorService threads;

	@BeforeEach
	void setUpRenderTest() throws IOException {
		renderer.reset();
		pdfRows = new PdfImportRows(jdbc, clock, importRoot());
		threads = Executors.newCachedThreadPool();
		Path root = Files.createDirectories(workDir());
		try (Stream<Path> paths = Files.walk(root)) {
			for (Path path : paths.sorted(Comparator.reverseOrder()).toList()) {
				if (!path.equals(root)) {
					Files.delete(path);
				}
			}
		}
	}

	@AfterEach
	void tearDownRenderTest() throws InterruptedException {
		try {
			renderer.assertNoFailures();
		}
		finally {
			renderer.reset();
			storage.reset();
			RenderProcesses.destroyAll();
			threads.shutdownNow();
			threads.awaitTermination(10, TimeUnit.SECONDS);
		}
	}

	protected Path workDir() {
		return Path.of(workDir);
	}

	/** The names of the entries of the work directory, sorted. */
	protected List<String> workDirEntries() {
		try (Stream<Path> paths = Files.list(workDir())) {
			return paths.map(path -> path.getFileName().toString()).sorted().toList();
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	/** A second worker on the same database, for a run that takes over a job whose lease expired. */
	protected JobWorker newWorker() {
		return (JobWorker) beanFactory.autowire(JobWorker.class, AutowireCapableBeanFactory.AUTOWIRE_CONSTRUCTOR,
				false);
	}

	/** Runs the due jobs of the worker on another thread. */
	protected Future<?> runDueInBackground(JobWorker runner) {
		return inBackground(runner::runDue);
	}

	protected Future<?> inBackground(Runnable task) {
		return threads.submit(task);
	}

	/** As {@link #inBackground}, for work with a result. */
	protected <T> Future<T> callInBackground(Callable<T> task) {
		return threads.submit(task);
	}

	protected <T> T join(Future<T> future) {
		try {
			return future.get(RUN_LIMIT.toSeconds(), TimeUnit.SECONDS);
		}
		catch (ExecutionException e) {
			throw new AssertionError("A background run failed: " + e.getCause(), e.getCause());
		}
		catch (InterruptedException | TimeoutException e) {
			throw new AssertionError("A background run did not end within " + RUN_LIMIT, e);
		}
	}

	/**
	 * Waits until the script of the run is held, or the run ended without it. The result fails in the second case, so
	 * a test goes on to its THEN and shows there what is missing.
	 */
	protected static Executable held(ScriptedPdfRenderer.Hold hold, Future<?> run) {
		try {
			hold.awaitReached(run);
			return () -> {
			};
		}
		catch (AssertionError e) {
			return () -> {
				throw e;
			};
		}
	}

	/** Waits until the work ended or the condition holds, whichever comes first. */
	protected static void awaitDoneOr(Future<?> work, BooleanSupplier condition) {
		long deadline = System.nanoTime() + RUN_LIMIT.toNanos();
		while (!work.isDone() && !condition.getAsBoolean()) {
			if (System.nanoTime() > deadline) {
				throw new AssertionError("The work neither ended nor reached the condition within " + RUN_LIMIT);
			}
			LockSupport.parkNanos(Duration.ofMillis(10).toNanos());
		}
	}

	/** Moves the clock past the lease of a render job (the default of 5 minutes). */
	protected void expireLease() {
		advance(Duration.ofMinutes(6));
	}

	/**
	 * Waits until another transaction waits behind the held lock, seen in the database, or the given work ended; true
	 * for the first. The test then commits and asserts what must hold, which fails when nothing waited.
	 */
	protected boolean waitsOrEnds(HeldLock lock, Future<?> work) {
		long deadline = System.nanoTime() + Duration.ofSeconds(10).toNanos();
		while (System.nanoTime() < deadline) {
			if (!lock.waiters(jdbc).isEmpty()) {
				return true;
			}
			if (work.isDone()) {
				return false;
			}
			LockSupport.parkNanos(Duration.ofMillis(5).toNanos());
		}
		throw new AssertionError("The work neither waited for the held lock nor ended");
	}
}
