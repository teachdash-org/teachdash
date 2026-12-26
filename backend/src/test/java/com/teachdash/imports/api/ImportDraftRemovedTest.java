package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.doAnswer;

import java.time.Duration;
import java.util.List;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.springframework.beans.factory.annotation.Autowired;

import com.teachdash.accounts.domain.TeacherAdminService;
import com.teachdash.common.ApiException;
import com.teachdash.imports.support.ImportDraftRaceTestBase;

/** content-import R16: a draft whose import or teacher goes away during a run. */
@Timeout(value = 5, unit = TimeUnit.MINUTES)
class ImportDraftRemovedTest extends ImportDraftRaceTestBase {

	private static final String TEXT_ONE = "The bakery opens at seven.";

	private static final String TEXT_TWO = "Пекарня открывается в семь.";

	@Autowired
	private TeacherAdminService teachers;

	@Test
	@DisplayName("[content-import/R16-S11] A deleted or expired import ends its draft without saving")
	void aDeletedOrExpiredImportEndsItsDraftWithoutSaving() {
		// given imports of teachers A and B, each with a two-page draft held in a provider call by its own worker
		Desk a = desk("a@example.com", 2);
		Desk b = desk("b@example.com", 2);
		Draft ofA = draft(a).pages(PageSpec.pending(1), PageSpec.pending(2)).insert();
		willDraftTheoryPage(TEXT_ONE);
		willDraftTheoryPage(TEXT_TWO);
		Future<?> runOfA = startHeldRun();
		boolean heldA = awaitHeldRequest(runOfA, 1);
		Draft ofB = draft(b).pages(PageSpec.pending(1), PageSpec.pending(2)).insert();
		provider.holdMore(1);
		Future<?> runOfB = runInBackground(newWorker());
		boolean heldB = awaitHeldRequest(runOfB, 2);

		// when A deletes their import, the retention run then removes B's, and the calls are released
		String deleted = status(a.client().deleteWithoutUrlEncoding(IMPORTS + "/" + a.importId()));
		Duration past = RETENTION.plus(Duration.ofSeconds(1));
		advance(past);
		cleanup.run();
		// back again, or the leases of both runs have expired and a finishing worker takes over the other job
		advance(past.negated());
		long importsLeft = countRows("import_files");
		provider.release();
		join(runOfA);
		join(runOfB);
		runJobs();

		// then
		assertEquals("404 NOT_FOUND", status(a.client().get(draftPath(a.importId(), ofA.id()))), "A's draft");
		assertEquals("404 NOT_FOUND", status(b.client().get(draftPath(b.importId(), ofB.id()))), "B's draft");
		assertTrue(heldA && heldB, "both runs were held in a call: " + heldA + " " + heldB);
		assertEquals("204", deleted);
		assertEquals(0, importsLeft, "imports after the retention run");
		assertEquals(List.of(), draftRows(), "drafts");
		assertEquals(List.of(), partsOf(a.lesson()), "A's lesson");
		assertEquals(List.of(), partsOf(b.lesson()), "B's lesson");
		assertEquals(List.of(), mediaRows());
		assertEquals(2, provider.requests().size(), "no further provider request");
		assertEquals(List.of("done 1", "done 1"), jobStates(), "no draft job failed or retried");
	}

	@Test
	@DisplayName("[content-import/R16-S13] A deactivated teacher's draft stops")
	void aDeactivatedTeachersDraftStops() {
		// given a two-page draft of teacher B held in the layout call of page 1, and one of teacher A not yet started
		Desk a = desk("a@example.com", 2);
		Desk b = desk("b@example.com", 2);
		Draft ofB = draft(b).pages(PageSpec.pending(1), PageSpec.pending(2)).insert();
		willDraftTheoryPage(TEXT_ONE);
		willDraftTheoryPage(TEXT_TWO);
		Future<?> run = startHeldRun();
		boolean held = awaitHeldRequest(run, 1);
		Draft ofA = draft(a).pages(PageSpec.pending(1), PageSpec.pending(2)).insert();

		// when both teachers are deactivated, the call is released and the jobs run
		teachers.deactivateTeacher(a.teacher());
		teachers.deactivateTeacher(b.teacher());
		provider.release();
		join(run);
		runJobs();

		// then
		List<PageSpec> stopped = List.of(PageSpec.failed(1, "TEACHER_INACTIVE"),
				PageSpec.failed(2, "TEACHER_INACTIVE"));
		for (Draft draft : List.of(ofA, ofB)) {
			assertEquals("failed", draftRow(draft.id()).status());
			assertEquals(stopped, draftPages(draft.id()));
		}
		assertTrue(held, "B's run was held in a call");
		assertEquals(0, countRows("parts"), "parts");
		assertEquals(0, countRows("items"), "items");
		assertEquals(List.of(), mediaRows());
		assertEquals(1, provider.requests().size(), "no further provider request");
		assertEquals(List.of("done 1", "done 1"), jobStates(), "no further job");
	}

	@Test
	@DisplayName("Draft job: a lesson that the analysis no longer finds ends the draft as deleted")
	void aLessonNotFoundByTheAnalysisEndsTheDraft() {
		// given a two-page draft whose lesson is deleted while page 1 is analysed
		Desk a = desk("a@example.com", 2);
		Draft draft = draft(a).pages(PageSpec.pending(1), PageSpec.pending(2)).insert();
		doAnswer(invocation -> {
			jdbc.sql("delete from lessons where id = :id").param("id", a.lesson()).update();
			throw ApiException.notFound();
		}).when(analyser).analyse(any(), any(), anyInt(), any(), any());

		// when
		runJobs();

		// then
		assertEquals("failed", draftRow(draft.id()).status());
		assertEquals(List.of(PageSpec.failed(1, "LESSON_DELETED"), PageSpec.failed(2, "LESSON_DELETED")),
				draftPages(draft.id()));
		assertEquals(List.of("done 1"), jobStates(), "no further job");
	}
}
