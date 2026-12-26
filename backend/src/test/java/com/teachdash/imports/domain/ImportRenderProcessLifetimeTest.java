package com.teachdash.imports.domain;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.locks.LockSupport;
import java.util.regex.Pattern;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;

import com.teachdash.imports.domain.render.ChildProcessPdfRenderer;
import com.teachdash.imports.support.PdfFixtures;
import com.teachdash.imports.support.RecordingRenderListener;
import com.teachdash.imports.support.RenderProcesses;
import com.teachdash.imports.support.TestRenderLimits;

/** content-import R5-S22: a render process drawing an endless page ends with the backend's side of it. */
@Timeout(value = 5, unit = TimeUnit.MINUTES)
class ImportRenderProcessLifetimeTest {

	private static final Duration START_LIMIT = Duration.ofSeconds(60);

	private static final Duration STILL_DRAWING = Duration.ofSeconds(2);

	private static final Duration GONE_WITHIN = Duration.ofSeconds(5);

	/** Variables every test JVM has, which a child that inherits the environment would have too. */
	private static final List<String> INHERITABLE = List.of("HOME", "PATH");

	@TempDir
	private Path runDir;

	private final ExecutorService threads = Executors.newCachedThreadPool();

	private Process started;

	@AfterEach
	void stopRenderProcesses() throws InterruptedException {
		if (started != null) {
			started.destroyForcibly().waitFor(10, TimeUnit.SECONDS);
		}
		RenderProcesses.destroyAll();
		threads.shutdownNow();
		threads.awaitTermination(10, TimeUnit.SECONDS);
	}

	@Test
	@DisplayName("[content-import/R5-S22] A render process whose standard input is closed is gone")
	void processEndsWhenItsStandardInputCloses() throws Exception {
		// given a render process started by itself, drawing a page that never ends
		Files.write(runDir.resolve("source.pdf"), PdfFixtures.endless());
		ChildProcessPdfRenderer renderer = new ChildProcessPdfRenderer(System.getProperty("java.class.path"));
		ProcessBuilder builder = new ProcessBuilder(renderer.command(runDir, TestRenderLimits.defaults()))
				.directory(runDir.toFile())
				.redirectError(ProcessBuilder.Redirect.DISCARD);
		builder.environment().clear();
		started = builder.start();
		BufferedReader protocol = new BufferedReader(
				new InputStreamReader(started.getInputStream(), StandardCharsets.US_ASCII));
		assertEquals("pages 1", threads.submit(() -> protocol.readLine())
				.get(START_LIMIT.toSeconds(), TimeUnit.SECONDS));
		OutputStream input = started.getOutputStream();
		input.write("next\n".getBytes(StandardCharsets.US_ASCII));
		input.flush();
		assertFalse(started.waitFor(STILL_DRAWING.toMillis(), TimeUnit.MILLISECONDS), "the page was not endless");

		// when its standard input is closed
		input.close();

		// then the process is gone within 5 seconds
		assertTrue(started.waitFor(GONE_WITHIN.toMillis(), TimeUnit.MILLISECONDS),
				"the process is still alive " + GONE_WITHIN + " after its input closed");
	}

	@Test
	@DisplayName("[content-import/R5-S22] A render process is gone when the backend's renderer is shut down")
	void processEndsWhenTheRendererShutsDown() throws Exception {
		// given a render of a page that never ends, running in the backend's renderer, which a context owns
		Path source = Files.write(runDir.resolve("source.pdf"), PdfFixtures.endless());
		RecordingRenderListener listener = new RecordingRenderListener();
		try (AnnotationConfigApplicationContext context = new AnnotationConfigApplicationContext()) {
			context.registerBean(ChildProcessPdfRenderer.class,
					() -> new ChildProcessPdfRenderer(System.getProperty("java.class.path")));
			context.refresh();
			ChildProcessPdfRenderer renderer = context.getBean(ChildProcessPdfRenderer.class);
			Future<?> render = threads
					.submit(() -> renderer.render(source, runDir, TestRenderLimits.defaults(), listener));
			ProcessHandle process = RenderProcesses.awaitOne(render);
			awaitPageCount(listener, render);
			assertFalse(endsWithin(process, STILL_DRAWING), "the page was not endless");
			// only names are kept: a value of the environment must not reach an assertion message or a log
			assertTrue(System.getenv().keySet().containsAll(INHERITABLE), "the test JVM lacks one of " + INHERITABLE);
			assertEquals(INHERITABLE, inEnvironmentOf(ProcessHandle.current()), "ps did not show the environment");
			List<String> inherited = inEnvironmentOf(process);

			// when the renderer is shut down with its context
			context.close();

			// then the process is gone within 5 seconds, and it had not been given the backend's environment
			boolean gone = endsWithin(process, GONE_WITHIN);
			assertAll(
					() -> assertTrue(gone, "the process is still alive " + GONE_WITHIN + " after the shutdown"),
					() -> assertEquals(List.of(), inherited, "variables of the backend in the render process"));
		}
	}

	/** The names of {@link #INHERITABLE} that are set in the environment the process was started with. */
	private static List<String> inEnvironmentOf(ProcessHandle process) throws IOException, InterruptedException {
		Process ps = new ProcessBuilder("ps", "eww", "-o", "command=", "-p", String.valueOf(process.pid()))
				.redirectError(ProcessBuilder.Redirect.DISCARD)
				.start();
		String shown = new String(ps.getInputStream().readAllBytes(), StandardCharsets.ISO_8859_1);
		assertEquals(0, ps.waitFor(), "ps failed");
		return INHERITABLE.stream()
				.filter(name -> Pattern.compile("(^|\\s)" + name + "=").matcher(shown).find())
				.toList();
	}

	private static void awaitPageCount(RecordingRenderListener listener, Future<?> render) {
		long deadline = System.nanoTime() + START_LIMIT.toNanos();
		while (listener.pageCounts().isEmpty()) {
			assertFalse(render.isDone(), "the render ended before it opened the file");
			assertTrue(System.nanoTime() < deadline, "the file was not opened within " + START_LIMIT);
			LockSupport.parkNanos(Duration.ofMillis(20).toNanos());
		}
	}

	private static boolean endsWithin(ProcessHandle process, Duration limit)
			throws InterruptedException, ExecutionException {
		try {
			process.onExit().get(limit.toMillis(), TimeUnit.MILLISECONDS);
			return true;
		}
		catch (TimeoutException e) {
			return false;
		}
	}
}
