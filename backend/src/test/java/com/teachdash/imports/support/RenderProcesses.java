package com.teachdash.imports.support;

import java.time.Duration;
import java.util.List;
import java.util.concurrent.Future;
import java.util.concurrent.locks.LockSupport;

/** The child JVMs of the test JVM, which are the render processes. */
public final class RenderProcesses {

	private static final Duration START_LIMIT = Duration.ofSeconds(10);

	private RenderProcesses() {
	}

	/** The live java processes started, directly or not, by this JVM. */
	public static List<ProcessHandle> live() {
		return ProcessHandle.current().descendants()
				.filter(ProcessHandle::isAlive)
				.filter(process -> process.info().command().map(command -> command.endsWith("java")).orElse(false))
				.toList();
	}

	/** Waits for one render process; fails at once when the run ends and none was seen. */
	public static ProcessHandle awaitOne(Future<?> run) {
		long deadline = System.nanoTime() + START_LIMIT.toNanos();
		while (System.nanoTime() < deadline) {
			boolean over = run != null && run.isDone();
			List<ProcessHandle> live = live();
			if (!live.isEmpty()) {
				return live.get(0);
			}
			if (over) {
				throw new AssertionError("The run ended and no render process was seen");
			}
			pause();
		}
		throw new AssertionError("No render process appeared within " + START_LIMIT);
	}

	/** Fails unless every render process is gone within the limit. */
	public static void assertNoneWithin(Duration limit) {
		long deadline = System.nanoTime() + limit.toNanos();
		while (!live().isEmpty()) {
			if (System.nanoTime() > deadline) {
				throw new AssertionError("A render process is still alive after " + limit + ": " + live());
			}
			pause();
		}
	}

	/** Kills what a failed test left behind. */
	public static void destroyAll() {
		live().forEach(ProcessHandle::destroyForcibly);
	}

	private static void pause() {
		LockSupport.parkNanos(Duration.ofMillis(20).toNanos());
	}
}
