package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.SQLException;
import java.util.List;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import com.teachdash.answers.support.HeldLock;
import com.teachdash.imports.support.ImportDraftRaceTestBase;

/**
 * The parts of the fence of a run (design D-5), one at a time, in the callback and in the page save. The scenarios
 * R16-S5 and S15 change several of them at once, so no one of these can be broken alone there.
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

		// when the change is made while the page save waits for the user row
		boolean waited;
		DraftRow changed;
		List<PageSpec> pages;
		try (HeldLock user = new HeldLock(dataSource, "select id from users where id = ? for update", a.teacher())) {
			provider.release();
			waited = waitsOrEnds(user, run);
			apply(change, draft);
			changed = draftRow(draft.id());
			pages = draftPages(draft.id());
		}
		join(run);

		// then
		assertEquals(3, provider.requests().size(), "provider requests");
		assertTrue(held && waited, "held in the last call, then waiting at the page save: " + held + " " + waited);
		assertEquals(List.of(), partsOf(a.lesson()), "parts");
		assertEquals(0, countRows("items"), "items");
		assertEquals(changed, draftRow(draft.id()), "the draft");
		assertEquals(pages, draftPages(draft.id()), "its pages");
	}
}
