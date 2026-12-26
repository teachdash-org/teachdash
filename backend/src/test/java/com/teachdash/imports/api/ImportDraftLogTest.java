package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Pattern;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;

import com.teachdash.common.ApiException;
import com.teachdash.imports.support.ImportDraftSaveTestBase;
import com.teachdash.jobs.domain.JobContext;
import com.teachdash.jobs.domain.JobHandler;
import com.teachdash.jobs.support.JobRows;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.classic.spi.ThrowableProxy;
import ch.qos.logback.classic.spi.ThrowableProxyUtil;
import ch.qos.logback.core.read.ListAppender;
import tools.jackson.databind.json.JsonMapper;

/** content-import R15: logs, exceptions and job rows hold no content. */
class ImportDraftLogTest extends ImportDraftSaveTestBase {

	private static final String COURSE = "MARK-COURSE-q7x";

	private static final String LESSON = "MARK-LESSON-q7x";

	private static final String BLOCK_ONE = "MARK-BLOCK-ONE-q7x";

	private static final String BLOCK_TWO = "MARK-BLOCK-TWO-q7x";

	private static final String EXCEPTION = "MARK-EXCEPTION-q7x";

	private static final JsonMapper JSON = JsonMapper.builder().build();

	@Autowired
	private List<JobHandler> handlers;

	/** An event as level and everything it would write. */
	private static String textOf(ILoggingEvent event) {
		String text = event.getFormattedMessage() + " " + event.getMDCPropertyMap() + " " + event.getKeyValuePairs();
		return event.getThrowableProxy() == null ? text
				: text + "\n" + ThrowableProxyUtil.asString(event.getThrowableProxy());
	}

	/** Payload, progress and last error of every draft job. */
	private String jobTexts() {
		List<String> texts = new ArrayList<>();
		for (JobRows.Row job : draftJobs()) {
			texts.add(job.payload() + " " + job.progress() + " " + job.lastError());
		}
		return String.join("\n", texts);
	}

	@Test
	@DisplayName("[content-import/R15-S15] Logs, exceptions and job rows hold no content")
	void logsExceptionsAndJobRowsHoldNoContent() {
		// given marked titles, block answers and the message of an exception raised while page 1 is saved
		Desk plain = desk("a@example.com", 3);
		UUID course = createCourse(plain.teacher(), COURSE, "en", null);
		UUID lesson = createLesson(plain.teacher(), course, LESSON, 1);
		Desk a = new Desk(plain.teacher(), plain.client(), course, lesson, plain.importId());
		// page 1 twice, for its failed run and the retry
		willDraftTheoryPage(BLOCK_ONE);
		willDraftTheoryPage(BLOCK_ONE);
		willLayOut(block("theory", "0,0,1,0.5"), block("theory", "0,0.5,1,0.5"));
		willExtractTheory(BLOCK_TWO);
		willAnswer(EMPTY_ANSWER);
		llm.willFail(new ApiException(HttpStatus.TOO_MANY_REQUESTS, "LLM_LIMIT_REACHED"));

		Logger root = (Logger) LoggerFactory.getLogger(org.slf4j.Logger.ROOT_LOGGER_NAME);
		ListAppender<ILoggingEvent> appender = new ListAppender<>();
		appender.start();
		root.addAppender(appender);
		List<ILoggingEvent> events;
		String draft;
		AtomicBoolean thrown;
		String rowsAfterFailure;
		List<JobRows.Row> jobsAfterFailure;
		try {
			// when
			draft = draftPages(a, a.lesson(), 1, 2, 3);
			thrown = failNextDraftEnqueue(EXCEPTION);
			runJobs();
			jobsAfterFailure = draftJobs();
			rowsAfterFailure = jobTexts();
			advance(RETRY_DELAY);
			runJobs();
			events = List.copyOf(appender.list);
		}
		finally {
			root.detachAppender(appender);
			appender.stop();
		}

		// then the run went through the failure, its retry, an image fallback and a stop code with the marked strings
		assertTrue(thrown.get(), "the exception was raised");
		assertEquals(List.of("queued 1"),
				jobsAfterFailure.stream().map(job -> job.status() + " " + job.attempts()).toList());
		assertTrue(jobsAfterFailure.get(0).lastError() != null, "a last error to look into");
		UUID first = partTitled(a.lesson(), "Page 1");
		UUID second = partTitled(a.lesson(), "Page 2");
		assertEquals(List.of("theory", "image"), typesOf(second));
		assertEquals(BLOCK_ONE, payloadOf(itemsOf(first).get(0)).get("text"));
		assertEquals(BLOCK_TWO, payloadOf(itemsOf(second).get(0)).get("text"));
		assertEquals(List.of(LESSON + " / " + COURSE), jdbc.sql("""
				select l.title || ' / ' || c.title from parts p
				join lessons l on l.id = p.lesson_id join courses c on c.id = l.course_id where p.id = :part
				""").param("part", first).query(String.class).list());
		assertEquals(draftView("failed", donePage(1, first, 1),
				pageView(2, "done", second, 1, 1, 0, List.of(itemsOf(second).get(1).id()), null),
				failedPage(3, "LLM_LIMIT_REACHED")), read(a, draft));

		// one INFO line for each finished page, with ids, outcome and counts
		List<String> pageLines = events.stream()
				.filter(event -> event.getLevel() == Level.INFO)
				.map(ILoggingEvent::getFormattedMessage)
				.filter(line -> line.contains(draft) && line.contains(a.importId().toString())
						&& line.toLowerCase(Locale.ROOT).contains("outcome "))
				.toList();
		assertEquals(3, pageLines.size(), "page lines: " + pageLines);
		assertPageLine(pageLines.get(0), draft, a.importId(), 1, "OK", 1, 0, 0);
		assertPageLine(pageLines.get(1), draft, a.importId(), 2, "OK", 1, 1, 0);
		assertPageLine(pageLines.get(2), draft, a.importId(), 3, "LLM_LIMIT_REACHED", 0, 0, 0);

		// and nothing holds a marked string or image bytes
		String logs = String.join("\n", events.stream().map(ImportDraftLogTest::textOf).toList());
		String stored = Base64.getEncoder().encodeToString(mediaBytes(mediaRows().get(0).storageKey()));
		for (String text : List.of(logs, rowsAfterFailure, jobTexts())) {
			for (String content : List.of(COURSE, LESSON, BLOCK_ONE, BLOCK_TWO, EXCEPTION, "/9j/", "ffd8ff",
					"[-1, -40, -1", stored.substring(0, 40))) {
				assertFalse(text.contains(content), content + " found in: " + text);
			}
		}
	}

	@Test
	@DisplayName("Draft job: an unexpected exception leaves the handler without its message")
	void anUnexpectedExceptionLeavesTheHandlerWithoutItsMessage() {
		// given a two-page draft whose job runs, and queuing the next job fails with a marked message
		Desk a = desk("a@example.com", 2);
		Draft draft = draft(a).status("running").jobAttempt(null).pages(PageSpec.pending(1), PageSpec.pending(2))
				.insert();
		willDraftTheoryPage(BLOCK_ONE);
		AtomicBoolean thrown = failNextDraftEnqueue(EXCEPTION);
		JobContext ctx = mock(JobContext.class);
		when(ctx.jobId()).thenReturn(draft.jobId());
		when(ctx.attempt()).thenReturn(1);
		when(ctx.payload()).thenReturn(JSON.readTree("{\"draftId\":\"" + draft.id() + "\"}"));
		JobHandler handler = handlers.stream().filter(one -> DRAFT_JOB.equals(one.type())).findFirst().orElseThrow();

		// when
		RuntimeException failure = assertThrows(RuntimeException.class, () -> handler.handle(ctx));

		// then
		assertTrue(thrown.get(), "the exception was raised");
		String trace = ThrowableProxyUtil.asString(new ThrowableProxy(failure));
		assertFalse(trace.contains(EXCEPTION), trace);
	}

	/** The line holds each value after its name. */
	private static void assertPageLine(String line, String draft, UUID importId, int page, String outcome, int saved,
			int asImage, int failed) {
		for (String value : List.of("draft " + draft, "import " + importId, "page " + page, "outcome " + outcome,
				"saved " + saved, "asImage " + asImage, "failed " + failed)) {
			assertTrue(Pattern.compile("\\b" + Pattern.quote(value) + "(?![\\w-])", Pattern.CASE_INSENSITIVE)
					.matcher(line)
					.find(), "\"" + value + "\" in: " + line);
		}
	}
}
