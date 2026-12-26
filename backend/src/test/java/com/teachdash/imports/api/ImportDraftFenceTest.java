package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.SQLException;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.http.HttpStatus;

import com.teachdash.answers.support.HeldLock;
import com.teachdash.common.ApiException;
import com.teachdash.imports.support.ImportDraftRaceTestBase;

/**
 * The parts of the fence of a run (design D-5), one at a time, in the callback, in the page save and in the page fail. The scenarios
 * R16-S5 and S15 change several of them at once, so no one of these can be broken alone there. No scenario reaches the
 * fence of the page fail with a stale run, nor the conditions of the page start.
 */
@Timeout(value = 5, unit = TimeUnit.MINUTES)
class ImportDraftFenceTest extends ImportDraftRaceTestBase {

	/** One thing that no longer is the run's. */
	private enum Change {

		ANOTHER_JOB("update import_drafts set job_id = gen_random_uuid() where id = :id"),
		ANOTHER_ATTEMPT("update import_drafts set job_attempt = job_attempt + 1 where id = :id"),
		PAGE_NOT_RUNNING("update import_draft_pages set status = 'pending' where draft_id = :id"),
		DRAFT_DONE("update import_drafts set status = 'done' where id = :id"),
		DRAFT_FAILED("update import_drafts set status = 'failed' where id = :id");

		private final String sql;

		Change(String sql) {
			this.sql = sql;
		}
	}

	private Draft heldDraft(Desk desk) {
		Draft draft = draft(desk).pages(PageSpec.pending(1)).insert();
		willDraftTheoryPage("The bakery opens at seven.", "Пекарня открывается в семь.");
		return draft;
	}

	private void apply(Change change, Draft draft) {
		jdbc.sql(change.sql).param("id", draft.id()).update();
	}

	/** Why the queued job of a draft has nothing to start. */
	private enum NotToStart {

		ANOTHER_JOB("update import_drafts set job_id = gen_random_uuid() where id = :id"),
		LATER_ATTEMPT("update import_drafts set job_attempt = 2 where id = :id"),
		DRAFT_DONE("update import_drafts set status = 'done' where id = :id"),
		DRAFT_FAILED("update import_drafts set status = 'failed' where id = :id");

		private final String sql;

		NotToStart(String sql) {
			this.sql = sql;
		}
	}

	@ParameterizedTest
	@EnumSource(NotToStart.class)
	@DisplayName("Fence of a run: the page start leaves a draft that is not this run's to start")
	void thePageStartLeavesADraftThatIsNotThisRuns(NotToStart why) {
		// given a queued draft with its due job, then one thing that makes it not the run's
		Desk a = desk("a@example.com", 1);
		Draft draft = heldDraft(a);
		jdbc.sql(why.sql).param("id", draft.id()).update();
		DraftRow changed = draftRow(draft.id());

		// when
		runJobs();

		// then
		assertEquals(0, provider.requests().size(), "provider requests");
		assertEquals(changed, draftRow(draft.id()), "the draft");
		assertEquals(List.of(PageSpec.pending(1)), draftPages(draft.id()), "its pages");
		assertEquals(List.of("done 1"), jobStates(), "the run ended quietly and queued no job");
	}

	@ParameterizedTest
	@EnumSource(Change.class)
	@DisplayName("Fence of a run: the callback stops a run that may not write any more")
	void theCallbackStopsARunThatMayNotWrite(Change change) {
		// given a run held in the call of the first of two blocks
		Desk a = desk("a@example.com", 1);
		Draft draft = heldDraft(a);
		Future<?> run = startHeldRun();
		boolean held = holdRequest(run, 2);

		// when
		apply(change, draft);
		DraftRow changed = draftRow(draft.id());
		List<PageSpec> pages = draftPages(draft.id());
		provider.release();
		join(run);

		// then
		assertEquals(2, provider.requests().size(), "no request for the second block");
		assertTrue(held, "the run was held in a call");
		assertEquals(List.of(), partsOf(a.lesson()), "parts");
		assertEquals(changed, draftRow(draft.id()), "the draft");
		assertEquals(pages, draftPages(draft.id()), "its pages");
	}

	@ParameterizedTest
	@EnumSource(Change.class)
	@DisplayName("Fence of a run: the page save stops a run that may not write any more")
	void thePageSaveStopsARunThatMayNotWrite(Change change) throws SQLException {
		// given a run held in its last call
		Desk a = desk("a@example.com", 1);
		Draft draft = heldDraft(a);
		Future<?> run = startHeldRun();
		boolean held = holdRequest(run, 3);

		// when the change is made while the page save waits for the import row. Not for the user row: the usage row of
		// the last call would wait behind it, before the callback. The save holds the user row and no draft row yet
		boolean waited;
		boolean userTaken;
		DraftRow changed;
		List<PageSpec> pages;
		try (HeldLock importRow = new HeldLock(dataSource, "select id from import_files where id = ? for update",
				a.importId())) {
			provider.release();
			waited = waitsOrEnds(importRow, run);
			userTaken = jdbc.sql("select id from users where id = :id for update skip locked")
					.param("id", a.teacher())
					.query(UUID.class)
					.list()
					.isEmpty();
			apply(change, draft);
			changed = draftRow(draft.id());
			pages = draftPages(draft.id());
		}
		join(run);

		// then
		assertEquals(3, provider.requests().size(), "provider requests");
		assertTrue(held && waited && userTaken,
				"held in the last call, then waiting at the page save: " + held + " " + waited + " " + userTaken);
		assertEquals(List.of(), partsOf(a.lesson()), "parts");
		assertEquals(0, countRows("items"), "items");
		assertEquals(changed, draftRow(draft.id()), "the draft");
		assertEquals(pages, draftPages(draft.id()), "its pages");
	}

	@ParameterizedTest
	@EnumSource(Change.class)
	@DisplayName("Fence of a run: the page fail stops a run that may not write any more")
	void thePageFailStopsARunThatMayNotWrite(Change change) {
		// given a run held in the layout call, which will be refused with a stop code: no callback comes before the
		// page fail
		Desk a = desk("a@example.com", 1);
		Draft draft = draft(a).pages(PageSpec.pending(1)).insert();
		llm.willFail(new ApiException(HttpStatus.TOO_MANY_REQUESTS, "LLM_LIMIT_REACHED"));
		Future<?> run = startHeldRun();
		boolean held = holdRequest(run, 1);

		// when
		apply(change, draft);
		DraftRow changed = draftRow(draft.id());
		List<PageSpec> pages = draftPages(draft.id());
		provider.release();
		join(run);

		// then
		assertEquals(1, provider.requests().size(), "provider requests");
		assertTrue(held, "the run was held in a call");
		assertEquals(changed, draftRow(draft.id()), "the draft");
		assertEquals(pages, draftPages(draft.id()), "its pages");
		assertEquals(List.of("done 1"), jobStates(), "the run ended quietly and queued no job");
	}
}
