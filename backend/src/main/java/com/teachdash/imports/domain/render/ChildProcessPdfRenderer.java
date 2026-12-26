package com.teachdash.imports.domain.render;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.attribute.BasicFileAttributes;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import java.util.jar.JarFile;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import jakarta.annotation.PreDestroy;

import com.teachdash.imports.render.PdfRenderMain;

/**
 * Renders in a child JVM ({@link PdfRenderMain}), which is bounded in memory and killed on every way out: a time limit,
 * a render no longer wanted, a line that is not the protocol, an exception, an interrupt, the backend's shutdown. No
 * exception thrown here carries a path or a message of the library.
 */
public class ChildProcessPdfRenderer implements PdfRenderer {

	private static final String SOURCE = "source.pdf";

	private static final String BOOT_LAUNCHER = "org/springframework/boot/loader/launch/PropertiesLauncher";

	private static final String UNREADABLE = "PDF_UNREADABLE";

	private static final Set<String> OPENING_CODES = Set.of("PDF_ENCRYPTED", UNREADABLE, "PDF_TOO_MANY_PAGES");

	private static final Set<String> PAGE_CODES = Set.of(UNREADABLE);

	private static final Pattern PAGES = Pattern.compile("pages ([1-9][0-9]{0,8})");

	private static final Pattern PAGE = Pattern.compile("page ([1-9][0-9]{0,8}) ([1-9][0-9]{0,8}) ([1-9][0-9]{0,8})");

	private static final Pattern FAIL = Pattern.compile("fail ([A-Z_]+)");

	/** Longer than any line of the protocol. */
	private static final int MAX_LINE = 64;

	/** The exit code of the JVM flag ExitOnOutOfMemoryError. */
	private static final int OUT_OF_MEMORY_EXIT = 3;

	/** How large a JPEG of so many pixels can be at most: three bytes per pixel and room for the headers. */
	private static final long BYTES_PER_PIXEL = 3;

	private static final long HEADER_BYTES = 65536;

	private static final Duration ASK_EVERY = Duration.ofSeconds(1);

	private static final Duration POLL = Duration.ofMillis(10);

	private static final Duration END_LIMIT = Duration.ofSeconds(10);

	private final String classpath;

	/** Guarded by this, with {@link #shutDown}. */
	private final Set<Process> live = new HashSet<>();

	private boolean shutDown;

	/** @param classpath the classpath of the child: the value of {@code java.class.path} of the backend */
	public ChildProcessPdfRenderer(String classpath) {
		this.classpath = classpath;
	}

	@Override
	public void render(Path pdf, Path runDir, RenderLimits limits, RenderListener listener) {
		Path dir = runDir.toAbsolutePath();
		ProcessBuilder builder = new ProcessBuilder(command(pdf.toAbsolutePath(), dir, limits))
				.directory(dir.toFile())
				.redirectError(ProcessBuilder.Redirect.DISCARD);
		// no password of the backend, no JAVA_TOOL_OPTIONS
		builder.environment().clear();
		// without a locale a Linux JVM reads the command line as ASCII, and a non-ASCII path would not survive it
		builder.environment().put("LC_ALL", "C.UTF-8");
		Process process = start(builder);
		try {
			new Conversation(process, dir, limits, listener).run();
		}
		finally {
			end(process);
		}
	}

	/** The command line of the child that renders {@code source.pdf} of the run directory into that directory. */
	public List<String> command(Path runDir, RenderLimits limits) {
		Path dir = runDir.toAbsolutePath();
		return command(dir.resolve(SOURCE), dir, limits);
	}

	private List<String> command(Path source, Path dir, RenderLimits limits) {
		List<String> command = new ArrayList<>(List.of(
				Path.of(System.getProperty("java.home"), "bin", "java").toString(),
				"-Xmx" + limits.maxHeap().toBytes(),
				"-XX:+ExitOnOutOfMemoryError",
				// keep the JVM's own messages off the protocol
				"-XX:+DisplayVMOutputToStderr",
				"-Xlog:disable",
				"-Xlog:all=off",
				"-Djava.awt.headless=true",
				"-Djava.io.tmpdir=" + dir,
				"-Dpdfbox.fontcache=" + dir,
				// PDFBox would print names from the file
				"-Dorg.apache.commons.logging.LogFactory=org.apache.commons.logging.impl.LogFactoryImpl",
				"-Dorg.apache.commons.logging.Log=org.apache.commons.logging.impl.NoOpLog"));
		command.addAll(launch());
		command.addAll(List.of(
				source.toString(),
				dir.toString(),
				Integer.toString(limits.maxPages()),
				Integer.toString(limits.dpi()),
				Integer.toString(limits.maxSide()),
				Long.toString(limits.maxPixels())));
		return command;
	}

	/** The boot jar starts through its launcher, which reads the nested jars; anything else is a plain classpath. */
	private List<String> launch() {
		List<String> entries = new ArrayList<>();
		for (String entry : classpath.split(Pattern.quote(File.pathSeparator))) {
			entries.add(Path.of(entry).toAbsolutePath().toString());
		}
		if (entries.size() == 1 && isBootJar(Path.of(entries.get(0)))) {
			return List.of("-cp", entries.get(0), "-Dloader.main=" + PdfRenderMain.class.getName(),
					BOOT_LAUNCHER.replace('/', '.'));
		}
		return List.of("-cp", String.join(File.pathSeparator, entries), PdfRenderMain.class.getName());
	}

	private static boolean isBootJar(Path entry) {
		if (!Files.isRegularFile(entry)) {
			return false;
		}
		try (JarFile jar = new JarFile(entry.toFile())) {
			return jar.getEntry(BOOT_LAUNCHER + ".class") != null;
		}
		catch (IOException e) {
			return false;
		}
	}

	/** Starts and registers under one lock, so that no child can slip past {@link #shutdown()}. */
	private synchronized Process start(ProcessBuilder builder) {
		if (shutDown) {
			throw new IllegalStateException("The renderer is shut down");
		}
		try {
			Process process = builder.start();
			live.add(process);
			return process;
		}
		catch (IOException e) {
			// without the cause: its message holds paths
			throw new IllegalStateException("The render process could not start");
		}
	}

	/** Kills the process if it still runs, waits until it is gone and closes its pipes. */
	private void end(Process process) {
		process.destroyForcibly();
		awaitGone(process);
		try (OutputStream in = process.getOutputStream();
				InputStream out = process.getInputStream();
				InputStream err = process.getErrorStream()) {
			// closed here
		}
		catch (IOException e) {
			// the process is gone, nothing is left to flush
		}
		synchronized (this) {
			live.remove(process);
		}
	}

	/** Waits for a killed process, also when the thread is interrupted. */
	private static void awaitGone(Process process) {
		boolean interrupted = false;
		long start = System.nanoTime();
		while (process.isAlive() && System.nanoTime() - start < END_LIMIT.toNanos()) {
			try {
				process.waitFor(POLL.toMillis(), TimeUnit.MILLISECONDS);
			}
			catch (InterruptedException e) {
				interrupted = true;
			}
		}
		if (interrupted) {
			Thread.currentThread().interrupt();
		}
	}

	/** Destroys the live children; no new one starts after this. */
	@PreDestroy
	public void shutdown() {
		List<Process> running;
		synchronized (this) {
			shutDown = true;
			running = List.copyOf(live);
		}
		running.forEach(Process::destroyForcibly);
		running.forEach(ChildProcessPdfRenderer::awaitGone);
	}

	/** The protocol with one child, on the calling thread. It never reads or waits without a bound. */
	private static final class Conversation {

		private final Process process;
		private final InputStream answers;
		private final Path runDir;
		private final RenderLimits limits;
		private final RenderListener listener;
		private final long started = System.nanoTime();
		private long pageStarted = started;
		private long asked = started;

		private Conversation(Process process, Path runDir, RenderLimits limits, RenderListener listener) {
			this.process = process;
			this.answers = process.getInputStream();
			this.runDir = runDir;
			this.limits = limits;
			this.listener = listener;
		}

		private void run() {
			String line = readLine();
			if (line == null) {
				return;
			}
			Matcher pages = PAGES.matcher(line);
			if (!pages.matches()) {
				throw failure(line, OPENING_CODES);
			}
			int count = Integer.parseInt(pages.group(1));
			if (count > limits.maxPages()) {
				throw unexpected();
			}
			listener.pageCount(count);
			for (int n = 1; n <= count; n++) {
				if (!listener.stillWanted()) {
					return;
				}
				asked = System.nanoTime();
				if (n > 1) {
					pageStarted = asked;
				}
				checkRunLimit();
				requestPage();
				line = readLine();
				if (line == null) {
					return;
				}
				accept(n, line);
			}
			awaitExit();
		}

		private void requestPage() {
			// the child says nothing that was not asked for
			if (available() > 0) {
				throw unexpected();
			}
			try {
				OutputStream requests = process.getOutputStream();
				requests.write("next\n".getBytes(StandardCharsets.US_ASCII));
				requests.flush();
			}
			catch (IOException e) {
				// the child is gone: the read that follows says how it ended
			}
		}

		private void accept(int n, String line) {
			Matcher page = PAGE.matcher(line);
			if (!page.matches()) {
				throw failure(line, PAGE_CODES);
			}
			int number = Integer.parseInt(page.group(1));
			int width = Integer.parseInt(page.group(2));
			int height = Integer.parseInt(page.group(3));
			long pixels = (long) width * height;
			if (number != n || width > limits.maxSide() || height > limits.maxSide() || pixels > limits.maxPixels()) {
				throw unexpected();
			}
			Path file = runDir.resolve("page-" + n + ".jpg");
			checkPageFile(file, pixels * BYTES_PER_PIXEL + HEADER_BYTES);
			listener.page(n, file, width, height);
		}

		private static void checkPageFile(Path file, long maxBytes) {
			BasicFileAttributes attributes;
			try {
				attributes = Files.readAttributes(file, BasicFileAttributes.class, LinkOption.NOFOLLOW_LINKS);
			}
			catch (IOException e) {
				throw new IllegalStateException("The render process reported a page without its file");
			}
			if (!attributes.isRegularFile() || attributes.size() < 1 || attributes.size() > maxBytes) {
				throw new IllegalStateException("The render process wrote a page file that cannot be right");
			}
		}

		/** The next line of the child, or null once the render is no longer wanted. */
		private String readLine() {
			StringBuilder line = new StringBuilder();
			while (true) {
				// looked at before the pipe, so that nothing written before the end is missed
				boolean over = !process.isAlive();
				while (available() > 0) {
					int b = read();
					if (b == '\n') {
						return line.toString();
					}
					if (b < 0 || line.length() == MAX_LINE) {
						throw unexpected();
					}
					line.append((char) b);
				}
				if (over) {
					throw ended(process.exitValue());
				}
				long now = System.nanoTime();
				if (exceeded(now, pageStarted, limits.pageTimeout())) {
					throw new RenderRefusedException(UNREADABLE);
				}
				checkRunLimit();
				if (exceeded(now, asked, ASK_EVERY)) {
					asked = now;
					if (!listener.stillWanted()) {
						return null;
					}
				}
				pause();
			}
		}

		private void awaitExit() {
			try {
				process.getOutputStream().close();
			}
			catch (IOException e) {
				// the child is already gone
			}
			try {
				if (!process.waitFor(END_LIMIT.toMillis(), TimeUnit.MILLISECONDS)) {
					throw new IllegalStateException("The render process did not end after the last page");
				}
			}
			catch (InterruptedException e) {
				throw interrupted();
			}
			if (process.exitValue() != 0) {
				throw ended(process.exitValue());
			}
			if (available() > 0) {
				throw unexpected();
			}
		}

		private void checkRunLimit() {
			if (exceeded(System.nanoTime(), started, limits.runTimeout())) {
				throw new RenderRefusedException(UNREADABLE);
			}
		}

		private static boolean exceeded(long now, long since, Duration limit) {
			return Duration.ofNanos(now - since).compareTo(limit) >= 0;
		}

		private void pause() {
			try {
				// returns early when the process ends
				if (process.isAlive()) {
					process.waitFor(POLL.toMillis(), TimeUnit.MILLISECONDS);
				}
			}
			catch (InterruptedException e) {
				throw interrupted();
			}
		}

		private int available() {
			try {
				return answers.available();
			}
			catch (IOException e) {
				throw broken();
			}
		}

		private int read() {
			try {
				return answers.read();
			}
			catch (IOException e) {
				throw broken();
			}
		}

		/** A {@code fail} line with a code allowed here is a refusal, anything else an ordinary error. */
		private static RuntimeException failure(String line, Set<String> codes) {
			Matcher fail = FAIL.matcher(line);
			if (fail.matches() && codes.contains(fail.group(1))) {
				return new RenderRefusedException(fail.group(1));
			}
			return unexpected();
		}

		private static RuntimeException ended(int exit) {
			if (exit == OUT_OF_MEMORY_EXIT) {
				return new RenderRefusedException(UNREADABLE);
			}
			return new IllegalStateException("The render process ended with exit code " + exit);
		}

		/** The line is not repeated: it is not under the backend's control. */
		private static IllegalStateException unexpected() {
			return new IllegalStateException("The render process answered out of protocol");
		}

		private static IllegalStateException broken() {
			return new IllegalStateException("The pipe to the render process broke");
		}

		private static IllegalStateException interrupted() {
			Thread.currentThread().interrupt();
			return new IllegalStateException("The render was interrupted");
		}
	}
}
