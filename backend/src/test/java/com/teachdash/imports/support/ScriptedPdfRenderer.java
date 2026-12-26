package com.teachdash.imports.support;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Future;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.locks.LockSupport;

import com.teachdash.imports.domain.render.PdfRenderer;
import com.teachdash.imports.domain.render.RenderLimits;
import com.teachdash.imports.domain.render.RenderListener;
import com.teachdash.imports.domain.render.RenderRefusedException;

/**
 * A renderer whose every run is a script of the test. Runs are numbered from 1 in the order of the calls; a run with
 * no script of its own follows {@link #onEveryRun}, which by default draws one page. Every wait is bounded. A failed
 * wait inside a script is kept, because the job queue would swallow it; see {@link #assertNoFailures()}.
 */
public final class ScriptedPdfRenderer implements PdfRenderer {

	private static final Duration REACH_LIMIT = Duration.ofSeconds(10);

	private static final Duration HOLD_LIMIT = Duration.ofSeconds(30);

	@FunctionalInterface
	public interface Script {

		void run(Run run) throws Exception;
	}

	/** One call of the renderer, with the bytes of the PDF it was given. */
	public record Call(
			int number,
			Path pdf,
			Path runDir,
			byte[] pdfBytes,
			RenderLimits limits) {
	}

	private final Map<Integer, Script> scripts = new HashMap<>();
	private final List<Call> calls = new ArrayList<>();
	private final List<Hold> holds = new ArrayList<>();
	private final List<Throwable> failures = new ArrayList<>();
	private Script otherwise;

	public ScriptedPdfRenderer() {
		reset();
	}

	public synchronized void reset() {
		holds.forEach(Hold::release);
		holds.clear();
		scripts.clear();
		calls.clear();
		failures.clear();
		otherwise = run -> {
			run.pages(1);
			run.page(1);
		};
	}

	public synchronized void onRun(int number, Script script) {
		scripts.put(number, script);
	}

	public synchronized void onEveryRun(Script script) {
		otherwise = script;
	}

	public synchronized List<Call> calls() {
		return List.copyOf(calls);
	}

	public synchronized Hold newHold() {
		Hold hold = new Hold();
		holds.add(hold);
		return hold;
	}

	/** Waits for the call with the number; fails at once when the run ends and it never came. */
	public Call awaitCall(int number, Future<?> run) {
		long deadline = System.nanoTime() + REACH_LIMIT.toNanos();
		while (System.nanoTime() < deadline) {
			boolean over = run != null && run.isDone();
			List<Call> now = calls();
			if (now.size() >= number) {
				return now.get(number - 1);
			}
			if (over) {
				throw new AssertionError("The run ended and the renderer was not called " + number + " time(s)"
						+ outcome(run));
			}
			LockSupport.parkNanos(Duration.ofMillis(10).toNanos());
		}
		throw new AssertionError("The renderer was not called " + number + " time(s) within " + REACH_LIMIT);
	}

	/** Fails when a wait inside a script failed. */
	public synchronized void assertNoFailures() {
		if (!failures.isEmpty()) {
			throw new AssertionError("A scripted render failed: " + failures.get(0), failures.get(0));
		}
	}

	@Override
	public void render(Path pdf, Path runDir, RenderLimits limits, RenderListener listener) {
		Run run;
		Script script;
		synchronized (this) {
			Call call = new Call(calls.size() + 1, pdf, runDir, read(pdf), limits);
			calls.add(call);
			run = new Run(call, listener);
			script = scripts.getOrDefault(call.number(), otherwise);
		}
		try {
			script.run(run);
		}
		catch (Stopped stopped) {
			// the render is no longer wanted: end quietly, as the real renderer does
		}
		catch (AssertionError e) {
			synchronized (this) {
				failures.add(e);
			}
			throw e;
		}
		catch (RuntimeException | Error e) {
			throw e;
		}
		catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}

	/** What a script can do in its run. */
	public static final class Run {

		private final Call call;
		private final RenderListener listener;

		private Run(Call call, RenderListener listener) {
			this.call = call;
			this.listener = listener;
		}

		public Call call() {
			return call;
		}

		public void pages(int count) {
			listener.pageCount(count);
		}

		/** A small JPEG page of 20 by 10 pixels. */
		public void page(int n) {
			page(n, ImportFixtures.jpeg(20, 10), 20, 10);
		}

		/** Gives the page, unless the render is no longer wanted: then the run ends here. */
		public void page(int n, byte[] jpeg, int width, int height) {
			if (!listener.stillWanted()) {
				throw new Stopped();
			}
			pageWithoutAsking(n, jpeg, width, height);
		}

		/** Gives the page without asking "still wanted?", as a run does that was woken late. */
		public void pageWithoutAsking(int n) {
			pageWithoutAsking(n, ImportFixtures.jpeg(20, 10), 20, 10);
		}

		public void pageWithoutAsking(int n, byte[] jpeg, int width, int height) {
			Path file = call.runDir().resolve("page-" + n + ".jpg");
			try {
				Files.write(file, jpeg);
			}
			catch (IOException e) {
				throw new UncheckedIOException(e);
			}
			listener.page(n, file, width, height);
		}

		public void refuse(String code) {
			throw new RenderRefusedException(code);
		}

		/** Lets another renderer, such as the real one, do this run. */
		public void delegate(PdfRenderer renderer) {
			delegate(renderer, call.limits());
		}

		public void delegate(PdfRenderer renderer, RenderLimits limits) {
			renderer.render(call.pdf(), call.runDir(), limits, listener);
		}
	}

	/** A place where a script waits until the test releases it. */
	public static final class Hold {

		private final Semaphore reached = new Semaphore(0);
		private final CountDownLatch released = new CountDownLatch(1);

		/** Called in the script. */
		public void here() {
			reached.release();
			try {
				if (!released.await(HOLD_LIMIT.toSeconds(), TimeUnit.SECONDS)) {
					throw new AssertionError("A held render was not released within " + HOLD_LIMIT);
				}
			}
			catch (InterruptedException e) {
				Thread.currentThread().interrupt();
				throw new AssertionError("Interrupted while held", e);
			}
		}

		/** Called in the test: waits until a run is held here; fails at once when the given run ends first. */
		public void awaitReached(Future<?> run) {
			long deadline = System.nanoTime() + REACH_LIMIT.toNanos();
			while (System.nanoTime() < deadline) {
				boolean over = run != null && run.isDone();
				if (reached.tryAcquire()) {
					return;
				}
				if (over) {
					throw new AssertionError("The run ended without reaching the held place" + outcome(run));
				}
				LockSupport.parkNanos(Duration.ofMillis(10).toNanos());
			}
			throw new AssertionError("The held place was not reached within " + REACH_LIMIT);
		}

		public void release() {
			released.countDown();
		}
	}

	private static final class Stopped extends RuntimeException {
	}

	private static String outcome(Future<?> run) {
		try {
			run.get(0, TimeUnit.SECONDS);
			return "";
		}
		catch (ExecutionException e) {
			return ": " + e.getCause();
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			return "";
		}
		catch (java.util.concurrent.TimeoutException e) {
			return "";
		}
	}

	private static byte[] read(Path pdf) {
		try {
			return Files.readAllBytes(pdf);
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}
}
