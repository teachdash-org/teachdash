package com.teachdash.imports.domain;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

import javax.tools.ToolProvider;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.function.Executable;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.util.unit.DataSize;

import com.teachdash.imports.domain.render.ChildProcessPdfRenderer;
import com.teachdash.imports.domain.render.ImportRenderProperties;
import com.teachdash.imports.domain.render.RenderLimits;
import com.teachdash.imports.domain.render.RenderListener;
import com.teachdash.imports.domain.render.RenderRefusedException;
import com.teachdash.imports.support.RenderProcesses;
import com.teachdash.imports.support.TestRenderLimits;

/**
 * content-import R5: what the backend's side of the render does with a child that misbehaves. The child is a stand-in
 * for the render process, without PDFBox: the bytes of the "PDF" name what it does.
 */
@Timeout(value = 5, unit = TimeUnit.MINUTES)
class ImportRenderProtocolTest {

	private static final String STAND_IN = """
			package com.teachdash.imports.render;

			import java.io.FileDescriptor;
			import java.io.FileOutputStream;
			import java.io.IOException;
			import java.nio.charset.StandardCharsets;
			import java.nio.file.Files;
			import java.nio.file.Path;

			public final class PdfRenderMain {

				private static final FileOutputStream OUT = new FileOutputStream(FileDescriptor.out);

				private static Path dir;

				public static void main(String[] args) throws Exception {
					String behaviour = Files.readString(Path.of(args[0]));
					dir = Path.of(args[1]);
					switch (behaviour) {
						case "answers" -> page("page 1 10 10", 10);
						case "at-the-size-bound" -> page("page 1 10 10", 65836);
						case "count-over" -> send("pages 41\\n");
						case "page-before-next" -> {
							file(10);
							// one write, so that both lines are there when the first is read
							send("pages 1\\npage 1 10 10\\n");
							finish();
						}
						case "wrong-number" -> page("page 2 10 10", 10);
						case "too-wide" -> page("page 1 2501 1", 10);
						case "too-high" -> page("page 1 1 2501", 10);
						case "too-many-pixels" -> page("page 1 20 10", 10);
						case "no-file" -> page("page 1 10 10", -1);
						case "empty-file" -> page("page 1 10 10", 0);
						case "oversized-file" -> page("page 1 10 10", 65837);
						case "linked-file" -> {
							open();
							Files.write(dir.resolve("other.jpg"), new byte[10]);
							Files.createSymbolicLink(dir.resolve("page-1.jpg"), dir.resolve("other.jpg"));
							send("page 1 10 10\\n");
							finish();
						}
						case "endless-bytes" -> send("x".repeat(1000));
						case "unknown-code" -> send("fail OTHER\\n");
						case "encrypted" -> send("fail PDF_ENCRYPTED\\n");
						case "encrypted-for-a-page" -> {
							open();
							send("fail PDF_ENCRYPTED\\n");
						}
						case "unreadable-page" -> {
							open();
							send("fail PDF_UNREADABLE\\n");
						}
						case "exit-3" -> System.exit(3);
						case "exit-4" -> System.exit(4);
						case "silent" -> { }
						case "silent-after-next" -> open();
						case "stays-after-a-page" -> {
							open();
							file(10);
							send("page 1 10 10\\n");
						}
						case "environment" -> {
							Files.writeString(dir.resolve("environment.txt"), "LC_ALL=" + System.getenv("LC_ALL")
									+ " HOME=" + System.getenv("HOME") + " PATH=" + System.getenv("PATH"));
							page("page 1 10 10", 10);
						}
						default -> System.exit(9);
					}
					// only a kill ends what did not end by itself
					Thread.sleep(Long.MAX_VALUE);
				}

				private static void send(String text) throws IOException {
					OUT.write(text.getBytes(StandardCharsets.US_ASCII));
				}

				private static void open() throws IOException {
					send("pages 1\\n");
					for (int b = System.in.read(); b != '\\n'; b = System.in.read()) {
						if (b < 0) {
							return;
						}
					}
				}

				private static void file(int size) throws IOException {
					if (size >= 0) {
						Files.write(dir.resolve("page-1.jpg"), new byte[size]);
					}
				}

				private static void page(String line, int size) throws IOException {
					open();
					file(size);
					send(line + "\\n");
					finish();
				}

				private static void finish() throws IOException {
					while (System.in.read() >= 0) {
					}
					System.exit(0);
				}
			}
			""";

	private static final String OUT_OF_PROTOCOL = "The render process answered out of protocol";

	private static final String NO_FILE = "The render process reported a page without its file";

	private static final String BAD_FILE = "The render process wrote a page file that cannot be right";

	/** Generous: a case that ends as it should never waits for it. */
	private static final RenderLimits PATIENT = TestRenderLimits.timeouts(Duration.ofSeconds(30),
			Duration.ofMinutes(5));

	@TempDir
	private static Path compiled;

	@TempDir
	private Path temp;

	private static String standIn;

	@BeforeAll
	static void compileTheStandIn() throws IOException {
		Path source = Files.createDirectories(compiled.resolve("source")).resolve("PdfRenderMain.java");
		Files.writeString(source, STAND_IN);
		Path classes = Files.createDirectories(compiled.resolve("classes"));
		int result = ToolProvider.getSystemJavaCompiler()
				.run(null, null, null, "-d", classes.toString(), source.toString());
		assertEquals(0, result, "the stand-in did not compile");
		standIn = classes.toString();
	}

	private final ChildProcessPdfRenderer renderer = new ChildProcessPdfRenderer(standIn);

	@AfterEach
	void stopRenderProcesses() {
		renderer.shutdown();
		RenderProcesses.destroyAll();
	}

	/** Records the pages; may stop wanting the render, or throw, once it was told the page count. */
	private static final class Listener implements RenderListener {

		private final List<Integer> pages = new ArrayList<>();
		private int wantedTimes = Integer.MAX_VALUE;
		private boolean opened;
		private RuntimeException thrownOnCount;
		private RuntimeException thrownOnPage;

		@Override
		public void pageCount(int count) {
			opened = true;
			if (thrownOnCount != null) {
				throw thrownOnCount;
			}
		}

		@Override
		public void page(int n, Path file, int width, int height) {
			if (thrownOnPage != null) {
				throw thrownOnPage;
			}
			pages.add(n);
		}

		@Override
		public boolean stillWanted() {
			// counted only once the file is open: a slow start of the child must not use the answers up
			return !opened || wantedTimes-- > 0;
		}
	}

	@Test
	@DisplayName("[content-import/R5-S8] A child that answers as the protocol says is taken at its word")
	void anAnswerWithinTheCapsIsAccepted() throws IOException {
		// given a child that answers properly, once with a small page file and once with one of the largest size
		Listener small = new Listener();
		Listener large = new Listener();

		// when both are rendered
		render("answers", PATIENT, small);
		render("at-the-size-bound", PATIENT, large);

		// then each gave its page
		assertEquals(List.of(1), small.pages);
		assertEquals(List.of(1), large.pages);
	}

	@Test
	@DisplayName("[content-import/R5-S8] A line that is not the protocol is an ordinary error and gives no page")
	void aLineThatIsNotTheProtocolIsAnOrdinaryError() {
		// given children that break the protocol, each in one way
		Map<String, RenderLimits> behaviours = new LinkedHashMap<>();
		behaviours.put("count-over", PATIENT);
		behaviours.put("page-before-next", PATIENT);
		behaviours.put("wrong-number", PATIENT);
		behaviours.put("too-wide", PATIENT);
		behaviours.put("too-high", PATIENT);
		behaviours.put("too-many-pixels", new RenderLimits(40, 150, 2500, 100, PATIENT.maxHeap(),
				PATIENT.pageTimeout(), PATIENT.runTimeout()));
		behaviours.put("endless-bytes", PATIENT);
		behaviours.put("unknown-code", PATIENT);
		behaviours.put("encrypted-for-a-page", PATIENT);

		// when each is rendered, then it ends with an ordinary error and no child is left
		assertAll(behaviours.entrySet().stream()
				.map(entry -> ordinaryError(entry.getKey(), entry.getValue(), OUT_OF_PROTOCOL)));
	}

	@Test
	@DisplayName("[content-import/R5-S8] A page without a proper page file is an ordinary error")
	void aPageWithoutAProperFileIsAnOrdinaryError() {
		// given children that report a page whose file is missing, a link, empty or too large, then each is rendered
		assertAll(
				ordinaryError("no-file", PATIENT, NO_FILE),
				ordinaryError("linked-file", PATIENT, BAD_FILE),
				ordinaryError("empty-file", PATIENT, BAD_FILE),
				ordinaryError("oversized-file", PATIENT, BAD_FILE));
	}

	@Test
	@DisplayName("[content-import/R5-S5] Exit code 3 and a fail line are refusals, another exit code is not")
	void onlyOutOfMemoryAndAFailLineRefuseTheFile() {
		// given children that exit with 3 and with 4, and two that refuse the file with a code that is allowed there
		assertAll(
				refusal("exit-3", PATIENT, "PDF_UNREADABLE"),
				ordinaryError("exit-4", PATIENT, "The render process ended with exit code 4"),
				refusal("encrypted", PATIENT, "PDF_ENCRYPTED"),
				refusal("unreadable-page", PATIENT, "PDF_UNREADABLE"));
	}

	@Test
	@Timeout(value = 2, unit = TimeUnit.MINUTES)
	@DisplayName("[content-import/R5-S4] A silent child is killed at the page limit or the run limit")
	void aSilentChildIsKilledAtATimeLimit() {
		// given a child that says nothing, once with a page limit of 1 s and once with a run limit of 1 s; the other
		// limit of each is beyond the time this test may take, so only the limit under test can refuse the file
		Duration second = Duration.ofSeconds(1);
		Duration hour = Duration.ofHours(1);

		// when each is rendered, then it is refused and no child is left
		assertAll(
				refusal("silent", TestRenderLimits.timeouts(second, hour), "PDF_UNREADABLE"),
				refusal("silent", TestRenderLimits.timeouts(hour, second), "PDF_UNREADABLE"));
	}

	@Test
	@DisplayName("[content-import/R5-S10] A render that is no longer wanted asks for nothing more and leaves no child")
	void aRenderNoLongerWantedIsStopped() throws IOException {
		// given a render not wanted before its first page, and one not wanted while the child draws it
		Listener before = new Listener();
		before.wantedTimes = 0;
		Listener during = new Listener();
		during.wantedTimes = 1;

		// when both are rendered
		render("answers", PATIENT, before);
		render("silent-after-next", PATIENT, during);

		// then both ended with no page and no child
		assertEquals(List.of(), before.pages);
		assertEquals(List.of(), during.pages);
		assertNoChild();
	}

	@Test
	@DisplayName("[content-import/R5-S22] An exception of the listener passes through and the child is killed")
	void anExceptionOfTheListenerKillsTheChild() {
		// given a listener that throws at the page count, and one that throws at the page of a child that stays
		Listener onCount = new Listener();
		onCount.thrownOnCount = new IllegalStateException("thrown at the page count");
		Listener onPage = new Listener();
		onPage.thrownOnPage = new IllegalStateException("thrown at the page");

		// when both are rendered
		Throwable first = assertThrows(RuntimeException.class,
				() -> render("silent-after-next", PATIENT, onCount));
		assertNoChild();
		Throwable second = assertThrows(RuntimeException.class,
				() -> render("stays-after-a-page", PATIENT, onPage));

		// then each exception is the listener's own and no child is left
		assertSame(onCount.thrownOnCount, first);
		assertSame(onPage.thrownOnPage, second);
		assertNoChild();
	}

	@Test
	@DisplayName("[content-import/R5-S22] An interrupted render kills its child and stays interrupted")
	void anInterruptedRenderKillsTheChild() {
		// given a thread that is interrupted when it renders a child that says nothing
		Listener listener = new Listener();
		Throwable thrown;
		boolean interrupted;
		Thread.currentThread().interrupt();

		// when it renders
		try {
			thrown = assertThrows(RuntimeException.class, () -> render("silent", PATIENT, listener));
		}
		finally {
			interrupted = Thread.interrupted();
		}

		// then the render ends with an ordinary error, the flag is kept and no child is left
		assertEquals("The render was interrupted", thrown.getMessage());
		assertTrue(interrupted, "the interrupt was swallowed");
		assertNoChild();
	}

	@Test
	@DisplayName("[content-import/R5-S22] A renderer that was shut down starts no child")
	void aRendererThatWasShutDownStartsNoChild() {
		// given a renderer that was shut down
		renderer.shutdown();
		Listener listener = new Listener();

		// when it is asked to render
		Throwable thrown = assertThrows(IllegalStateException.class, () -> render("answers", PATIENT, listener));

		// then it refuses, gives no page and no child is left
		assertEquals("The renderer is shut down", thrown.getMessage());
		assertEquals(List.of(), listener.pages);
		assertNoChild();
	}

	@Test
	@DisplayName("[content-import/R5-S22] The child is given a UTF-8 locale and nothing else of the environment")
	void theChildGetsOnlyALocale() throws IOException {
		// given a child that writes down three variables of its environment
		// when it is rendered
		Path runDir = render("environment", PATIENT, new Listener());

		// then it had the locale and neither HOME nor PATH of the backend
		assertEquals("LC_ALL=C.UTF-8 HOME=null PATH=null", Files.readString(runDir.resolve("environment.txt")));
	}

	@Test
	@DisplayName("[content-import/R4-S13] A heap or a page timeout of zero is refused with the property's name")
	void aHeapOrPageTimeoutOfZeroIsRefused() {
		// given render settings with a heap of 0 and with a page timeout of 0
		Duration minute = Duration.ofMinutes(1);

		// when they are made
		Throwable heap = assertThrows(IllegalArgumentException.class,
				() -> new ImportRenderProperties.Render(DataSize.ofBytes(0), minute, minute, null));
		Throwable timeout = assertThrows(IllegalArgumentException.class,
				() -> new ImportRenderProperties.Render(DataSize.ofMegabytes(1), Duration.ZERO, minute, null));

		// then each message names its property
		assertTrue(heap.getMessage().startsWith("teachdash.import.render.max-heap "), heap.getMessage());
		assertTrue(timeout.getMessage().startsWith("teachdash.import.render.page-timeout "), timeout.getMessage());
	}

	private Path render(String behaviour, RenderLimits limits, Listener listener) throws IOException {
		Path runDir = Files.createTempDirectory(temp, "run");
		Path source = Files.writeString(runDir.resolve("source.pdf"), behaviour);
		renderer.render(source, runDir, limits, listener);
		return runDir;
	}

	private Executable ordinaryError(String behaviour, RenderLimits limits, String message) {
		return () -> {
			Listener listener = new Listener();
			Throwable thrown = assertThrows(IllegalStateException.class,
					() -> render(behaviour, limits, listener), behaviour);
			assertEquals(message, thrown.getMessage(), behaviour);
			assertNull(thrown.getCause(), behaviour);
			assertEquals(List.of(), listener.pages, behaviour);
			assertNoChild();
		};
	}

	private Executable refusal(String behaviour, RenderLimits limits, String code) {
		return () -> {
			Listener listener = new Listener();
			RenderRefusedException thrown = assertThrows(RenderRefusedException.class,
					() -> render(behaviour, limits, listener), behaviour);
			assertEquals(code, thrown.code(), behaviour);
			assertEquals(List.of(), listener.pages, behaviour);
			assertNoChild();
		};
	}

	private static void assertNoChild() {
		RenderProcesses.assertNoneWithin(Duration.ofSeconds(30));
	}
}
