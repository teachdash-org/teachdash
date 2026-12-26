package com.teachdash.imports.support;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doReturn;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.UnaryOperator;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import javax.imageio.ImageIO;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.mockito.stubbing.Answer;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.util.AopTestUtils;

import com.teachdash.common.ApiException;
import com.teachdash.imports.domain.extract.ImportExtractProperties;
import com.teachdash.imports.domain.extract.PageAnalyser;
import com.teachdash.imports.domain.extract.PageAnalysis;
import com.teachdash.jobs.domain.JobQueue;
import com.teachdash.jobs.domain.JobWorker;
import com.teachdash.jobs.support.JobRows;
import com.teachdash.plans.domain.PlanService;
import com.teachdash.support.FakeLlmClient;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;
import tools.jackson.databind.JsonNode;

/**
 * The one context of the draft tests (content-import R14 to R16): the render base (workers, movable clock, switchable
 * import storage), spies of the fake provider, the page analysis, the job queue and the extraction limits, and draft,
 * page and job rows written and read directly (design D-3). Jobs run only when a test runs them.
 */
@TestPropertySource(properties = "teachdash.media.image-max-bytes=1000000")
public abstract class ImportDraftTestBase extends ImportRenderTestBase {

	protected static final String DRAFT_JOB = "import.draft";

	/** Longer than the first retry delay of a job. */
	protected static final Duration RETRY_DELAY = Duration.ofSeconds(31);

	@MockitoSpyBean
	protected FakeLlmClient llm;

	@MockitoSpyBean
	protected PageAnalyser analyser;

	@MockitoSpyBean
	protected JobQueue jobQueue;

	@MockitoSpyBean
	protected ImportExtractProperties extractProperties;

	@Autowired
	private PlanService planService;

	/** Holds calls of the provider and records every request. */
	protected HeldProvider provider;

	private final List<Future<?>> runs = new CopyOnWriteArrayList<>();

	@BeforeEach
	void setUpDraftTest() throws IOException {
		llm.reset();
		provider = new HeldProvider(llm);
		runs.clear();
		Path root = Files.createDirectories(mediaRoot());
		try (Stream<Path> paths = Files.walk(root)) {
			for (Path path : paths.sorted(Comparator.reverseOrder()).toList()) {
				if (!path.equals(root)) {
					Files.delete(path);
				}
			}
		}
	}

	/** Releases held calls and waits for every background run, so a red test leaves nothing running. */
	@AfterEach
	void tearDownDraftTest() throws InterruptedException {
		provider.release();
		try {
			for (Future<?> run : runs) {
				try {
					run.get(30, TimeUnit.SECONDS);
				}
				catch (ExecutionException e) {
					// the test itself reports a failed run
				}
				catch (TimeoutException e) {
					run.cancel(true);
				}
			}
		}
		finally {
			provider.close();
		}
	}

	// ----- teachers, courses, lessons, imports

	/** A logged-in teacher with an en course, an empty lesson and a ready import. */
	public record Desk(
			UUID teacher,
			TestClient client,
			UUID course,
			UUID lesson,
			UUID importId) {
	}

	protected Desk desk(String email, int pages) {
		UUID teacher = createTeacher(email, "teacher-pass-1");
		UUID course = createCourse(teacher, "English B1", "en", null);
		return new Desk(teacher, loggedInAs(email), course, newLesson(teacher, course), readyImport(teacher, pages));
	}

	/** A further lesson at the end of the course. */
	protected UUID newLesson(UUID teacher, UUID course) {
		int position = (int) countLessons(course) + 1;
		return createLesson(teacher, course, "Lesson " + position, position);
	}

	/** A ready PDF import of grey pages of 400 by 400 pixels. */
	protected UUID readyImport(UUID teacher, int pages) {
		byte[][] images = new byte[pages][];
		Arrays.fill(images, ImportFixtures.jpeg(400, 400));
		return readyImport(teacher, images);
	}

	/** A ready PDF import with these images as pages 1, 2 and so on, each of its own size. */
	protected UUID readyImport(UUID teacher, byte[]... pages) {
		PdfImportRows.Row row = pdfRows.ready(teacher, pages[0]);
		jdbc.sql("delete from import_pages where import_id = :id").param("id", row.id()).update();
		for (int i = 0; i < pages.length; i++) {
			try {
				var image = ImageIO.read(new ByteArrayInputStream(pages[i]));
				pdfRows.addPage(row.id(), i + 1, pages[i], image.getWidth(), image.getHeight());
			}
			catch (IOException e) {
				throw new UncheckedIOException(e);
			}
		}
		return row.id();
	}

	/** Leaves this many free bytes in the teacher's media library, by a row without a file. */
	protected void fillLibraryLeaving(UUID teacher, long free) {
		long used = jdbc.sql("select coalesce(sum(size_bytes), 0) from media_files where teacher_id = :teacher")
				.param("teacher", teacher)
				.query(Long.class)
				.single();
		long size = planService.limitsOf(teacher).mediaQuotaBytes() - used - free;
		UUID id = UUID.randomUUID();
		jdbc.sql("""
				insert into media_files (id, teacher_id, kind, content_type, size_bytes, sha256, storage_key, created_at)
				values (:id, :teacher, 'image', 'image/png', :size, :sha256, :key, :now)
				""")
				.param("id", id)
				.param("teacher", teacher)
				.param("size", size)
				.param("sha256", ImportApiTest.sha256Hex(new byte[0]))
				.param("key", "filler/" + id)
				.param("now", Timestamp.from(Instant.now(clock)))
				.update();
	}

	// ----- scripted provider answers

	/** A layout entry; the rectangle is "x,y,width,height". */
	protected static String block(String type, String rect) {
		return PageAnalysisTestBase.entry(type, rect);
	}

	protected void willLayOut(String... entries) {
		llm.willAnswer(PageAnalysisTestBase.layout(entries), 10, 5);
	}

	protected void willExtractTheory(String text) {
		llm.willAnswer(ImportExtractApiTest.theory(text), 10, 5);
	}

	/** An "ok" answer with this item; a null answerSource is left out. */
	protected void willExtract(Map<String, ?> item, String answerSource) {
		llm.willAnswer(ImportExtractApiTest.answer(item, answerSource), 10, 5);
	}

	protected void willAnswer(String answer) {
		llm.willAnswer(answer, 10, 5);
	}

	protected void willFail(String code) {
		HttpStatus status = "LLM_TIMEOUT".equals(code) ? HttpStatus.GATEWAY_TIMEOUT : HttpStatus.BAD_GATEWAY;
		llm.willFail(new ApiException(status, code));
	}

	/** One page: a layout of theory blocks one under another and an answer for each. */
	protected void willDraftTheoryPage(String... texts) {
		String[] entries = new String[texts.length];
		double height = 1.0 / Math.max(texts.length, 1);
		for (int i = 0; i < texts.length; i++) {
			entries[i] = block("theory", "0," + i * height + ",1," + height);
		}
		willLayOut(entries);
		for (String text : texts) {
			willExtractTheory(text);
		}
	}

	/** The page analysis is replaced: every call gives this result (R15-S13). */
	protected void willAnalyse(PageAnalysis result) {
		doReturn(result).when(analyser).analyse(any(), any(), anyInt(), any(), any());
	}

	/** Sets teachdash.import.max-calls-per-page for this test. */
	protected void maxCallsPerPage(int calls) {
		doReturn(calls).when(extractProperties).maxCallsPerPage();
	}

	/** The next enqueue of a draft job throws; later ones work (R16-S1). */
	protected void failNextDraftEnqueue() {
		failNextDraftEnqueue("enqueue refused by the test");
	}

	/** As {@link #failNextDraftEnqueue()} with this message; true once the exception was thrown (R15-S15). */
	protected AtomicBoolean failNextDraftEnqueue(String message) {
		AtomicBoolean fail = new AtomicBoolean(true);
		AtomicBoolean thrown = new AtomicBoolean();
		Answer<Object> answer = invocation -> {
			if (fail.getAndSet(false)) {
				thrown.set(true);
				throw new IllegalStateException(message);
			}
			return invocation.callRealMethod();
		};
		// jobQueue is the transactional proxy; the spy under it is stubbed, so stubbing needs no transaction
		JobQueue spy = AopTestUtils.getUltimateTargetObject(jobQueue);
		doAnswer(answer).when(spy).enqueue(eq(DRAFT_JOB), any(JsonNode.class), any());
		doAnswer(answer).when(spy).enqueue(eq(DRAFT_JOB), any(JsonNode.class), any(), any());
		doAnswer(answer).when(spy).enqueue(eq(DRAFT_JOB), any(Object.class), any());
		doAnswer(answer).when(spy).enqueue(eq(DRAFT_JOB), any(Object.class), any(), any());
		return thrown;
	}

	// ----- running jobs

	/** Runs the due jobs, and those they add that are due, to the end; bounded. */
	protected void runJobs() {
		join(runInBackground(worker));
	}

	/** As {@link #runJobs} on another thread; teardown releases held calls and waits for it. */
	protected Future<?> runInBackground(JobWorker runner) {
		Future<?> run = runDueInBackground(runner);
		runs.add(run);
		return run;
	}

	// ----- requests

	protected static String draftPath(Object importId) {
		return IMPORTS + "/" + importId + "/draft";
	}

	protected static String draftsPath(Object importId) {
		return IMPORTS + "/" + importId + "/drafts";
	}

	protected static String draftPath(Object importId, Object draftId) {
		return draftsPath(importId) + "/" + draftId;
	}

	/** The body of a draft request; the pages are written into the JSON exactly as given. */
	protected static String draftBody(Object courseId, Object lessonId, String pagesJson) {
		return "{\"courseId\":\"" + courseId + "\",\"lessonId\":\"" + lessonId + "\",\"pages\":" + pagesJson + "}";
	}

	protected static Response postDraft(Desk desk, UUID lesson, Integer... pages) {
		return desk.client()
				.post(draftPath(desk.importId()), draftBody(desk.course(), lesson, Arrays.toString(pages)));
	}

	/** The status of an answer, and for a refusal its code and the fields of its errors. */
	protected static String status(Response response) {
		if (response.statusCode() < 400 || response.asString().isEmpty()) {
			return String.valueOf(response.statusCode());
		}
		String result = response.statusCode() + " " + response.jsonPath().getString("code");
		List<String> fields = response.jsonPath().getList("errors.field");
		return fields == null ? result : result + " " + fields;
	}

	/** One page as GET of a draft gives it. */
	protected static Map<String, Object> pageView(int n, String status, UUID partId, int saved, int asImage, int failed,
			List<UUID> imageItemIds, String failureCode) {
		Map<String, Object> view = new LinkedHashMap<>();
		view.put("n", n);
		view.put("status", status);
		view.put("partId", partId == null ? null : partId.toString());
		view.put("items", Map.of("saved", saved, "asImage", asImage, "failed", failed));
		view.put("imageItemIds", imageItemIds.stream().map(UUID::toString).toList());
		view.put("failureCode", failureCode);
		return view;
	}

	/** A whole draft as GET gives it. */
	@SafeVarargs
	protected static Map<String, Object> draftView(String status, Map<String, Object>... pages) {
		return Map.of("status", status, "pages", List.of(pages));
	}

	/** The body of a 200, else the status text, so a comparison shows what came instead. */
	protected static Object bodyOf(Response response) {
		return response.statusCode() == 200 ? response.jsonPath().getMap("") : status(response);
	}

	// ----- draft, page and job rows

	/** A page row to write; the factories give the states of design D-4. */
	public record PageSpec(
			int n,
			String status,
			boolean claims,
			UUID partId,
			int saved,
			int asImage,
			int failed,
			List<UUID> imageItemIds,
			String failureCode) {

		public static PageSpec pending(int n) {
			return new PageSpec(n, "pending", true, null, 0, 0, 0, List.of(), null);
		}

		/** A page a cancel released. */
		public static PageSpec released(int n) {
			return new PageSpec(n, "pending", false, null, 0, 0, 0, List.of(), null);
		}

		public static PageSpec running(int n) {
			return new PageSpec(n, "running", true, null, 0, 0, 0, List.of(), null);
		}

		public static PageSpec done(int n, UUID partId, int saved) {
			return new PageSpec(n, "done", true, partId, saved, 0, 0, List.of(), null);
		}

		/** Failed with nothing saved: the page may be drafted again. */
		public static PageSpec failed(int n, String code) {
			return new PageSpec(n, "failed", false, null, 0, 0, 0, List.of(), code);
		}

		/** Failed with something saved: the page stays drafted. */
		public static PageSpec failedKeeping(int n, String code, UUID partId, int saved) {
			return new PageSpec(n, "failed", true, partId, saved, 0, 1, List.of(), code);
		}
	}

	/**
	 * A draft to write. By default a queued one has a queued job due now; a running one a running job of attempt 1
	 * with a lease of 5 minutes; any other none.
	 */
	public final class DraftSpec {

		private final Desk desk;
		private UUID lesson;
		private UUID course;
		private String status = "queued";
		private Integer jobAttempt;
		private boolean jobAttemptSet;
		private Instant createdAt = Instant.now(clock).truncatedTo(ChronoUnit.MILLIS);
		private final List<PageSpec> pages = new ArrayList<>();
		private UnaryOperator<JobRows.Spec> job;
		private boolean noJob;

		private DraftSpec(Desk desk) {
			this.desk = desk;
			this.course = desk.course();
			this.lesson = desk.lesson();
		}

		public DraftSpec into(UUID courseId, UUID lessonId) {
			this.course = courseId;
			this.lesson = lessonId;
			return this;
		}

		public DraftSpec into(UUID lessonId) {
			return into(course, lessonId);
		}

		public DraftSpec status(String value) {
			this.status = value;
			return this;
		}

		public DraftSpec jobAttempt(Integer value) {
			this.jobAttempt = value;
			this.jobAttemptSet = true;
			return this;
		}

		public DraftSpec createdAt(Instant value) {
			this.createdAt = value.truncatedTo(ChronoUnit.MILLIS);
			return this;
		}

		public DraftSpec pages(PageSpec... specs) {
			pages.addAll(List.of(specs));
			return this;
		}

		/** Writes a job row for the draft, changed from the queued default. */
		public DraftSpec job(UnaryOperator<JobRows.Spec> change) {
			this.job = change;
			return this;
		}

		/** The draft names a job that has no row. */
		public DraftSpec noJob() {
			this.noJob = true;
			return this;
		}

		public Draft insert() {
			return insertDraft(this);
		}
	}

	/** The ids of a written draft. */
	public record Draft(
			UUID id,
			UUID jobId) {
	}

	protected DraftSpec draft(Desk desk) {
		return new DraftSpec(desk);
	}

	private Draft insertDraft(DraftSpec spec) {
		UUID id = UUID.randomUUID();
		UnaryOperator<JobRows.Spec> change = spec.job;
		boolean running = "running".equals(spec.status);
		if (change == null && ("queued".equals(spec.status) || running)) {
			change = running
					? job -> job.status("running").attempts(1)
							.lockedUntil(Instant.now(clock).plus(Duration.ofMinutes(5)))
					: UnaryOperator.identity();
		}
		UUID jobId = UUID.randomUUID();
		if (!spec.noJob && change != null) {
			jobId = pdfRows.jobs()
					.insert(change.apply(JobRows.job(DRAFT_JOB).payload("{\"draftId\":\"" + id + "\"}")));
			jdbc.sql("update jobs set concurrency_key = :key where id = :id")
					.param("key", spec.desk.teacher().toString())
					.param("id", jobId)
					.update();
		}
		jdbc.sql("""
				insert into import_drafts (id, teacher_id, import_id, course_id, lesson_id, status, job_id, job_attempt,
				                           created_at)
				values (:id, :teacher, :import, :course, :lesson, :status, :job, :attempt, :created)
				""")
				.param("id", id)
				.param("teacher", spec.desk.teacher())
				.param("import", spec.desk.importId())
				.param("course", spec.course)
				.param("lesson", spec.lesson)
				.param("status", spec.status)
				.param("job", jobId)
				.param("attempt", spec.jobAttemptSet ? spec.jobAttempt : running ? Integer.valueOf(1) : null,
						java.sql.Types.INTEGER)
				.param("created", Timestamp.from(spec.createdAt))
				.update();
		for (PageSpec page : spec.pages) {
			jdbc.sql("""
					insert into import_draft_pages (draft_id, import_id, n, status, claims, part_id, saved, as_image,
					                                failed, image_item_ids, failure_code)
					values (:draft, :import, :n, :status, :claims, :part, :saved, :asImage, :failed,
					        cast(:images as uuid[]), :code)
					""")
					.param("draft", id)
					.param("import", spec.desk.importId())
					.param("n", page.n())
					.param("status", page.status())
					.param("claims", page.claims())
					.param("part", page.partId(), java.sql.Types.OTHER)
					.param("saved", page.saved())
					.param("asImage", page.asImage())
					.param("failed", page.failed())
					.param("images", page.imageItemIds()
							.stream()
							.map(UUID::toString)
							.collect(Collectors.joining(",", "{", "}")))
					.param("code", page.failureCode(), java.sql.Types.VARCHAR)
					.update();
		}
		return new Draft(id, jobId);
	}

	/** An import_drafts row as stored. */
	public record DraftRow(
			UUID id,
			UUID teacherId,
			UUID importId,
			UUID courseId,
			UUID lessonId,
			String status,
			UUID jobId,
			Integer jobAttempt,
			Instant createdAt) {
	}

	protected List<DraftRow> draftRows() {
		return jdbc.sql("select * from import_drafts order by created_at, id")
				.query((rs, i) -> new DraftRow(
						rs.getObject("id", UUID.class),
						rs.getObject("teacher_id", UUID.class),
						rs.getObject("import_id", UUID.class),
						rs.getObject("course_id", UUID.class),
						rs.getObject("lesson_id", UUID.class),
						rs.getString("status"),
						rs.getObject("job_id", UUID.class),
						rs.getObject("job_attempt", Integer.class),
						rs.getTimestamp("created_at").toInstant()))
				.list();
	}

	protected DraftRow draftRow(UUID id) {
		return draftRows().stream().filter(row -> row.id().equals(id)).findFirst().orElseThrow();
	}

	/** The page rows of a draft in page order, in the form they are written in. */
	protected List<PageSpec> draftPages(UUID draftId) {
		return jdbc.sql("select * from import_draft_pages where draft_id = :draft order by n")
				.param("draft", draftId)
				.query((rs, i) -> new PageSpec(
						rs.getInt("n"),
						rs.getString("status"),
						rs.getBoolean("claims"),
						rs.getObject("part_id", UUID.class),
						rs.getInt("saved"),
						rs.getInt("as_image"),
						rs.getInt("failed"),
						uuids(rs, "image_item_ids"),
						rs.getString("failure_code")))
				.list();
	}

	private static List<UUID> uuids(ResultSet rs, String column) throws SQLException {
		Array array = rs.getArray(column);
		return Stream.of((Object[]) array.getArray()).map(UUID.class::cast).toList();
	}

	/** The rows of the draft jobs. */
	protected List<JobRows.Row> draftJobs() {
		return pdfRows.jobs().readAll().stream().filter(row -> DRAFT_JOB.equals(row.type())).toList();
	}

	// ----- what was saved

	/** A part as stored. */
	public record PartRow(
			UUID id,
			String title,
			int position) {
	}

	protected List<PartRow> partsOf(UUID lesson) {
		return jdbc.sql("select id, title, position from parts where lesson_id = :lesson order by position")
				.param("lesson", lesson)
				.query((rs, i) -> new PartRow(rs.getObject("id", UUID.class), rs.getString("title"),
						rs.getInt("position")))
				.list();
	}

	/** An item as stored. */
	public record ItemRow(
			UUID id,
			String type,
			String title,
			String payload,
			boolean teacherOnly) {
	}

	protected List<ItemRow> itemsOf(UUID part) {
		return jdbc.sql("""
				select id, type, title, payload::text as payload, teacher_only from items
				where part_id = :part order by position
				""")
				.param("part", part)
				.query((rs, i) -> new ItemRow(rs.getObject("id", UUID.class), rs.getString("type"),
						rs.getString("title"), rs.getString("payload"), rs.getBoolean("teacher_only")))
				.list();
	}
}
