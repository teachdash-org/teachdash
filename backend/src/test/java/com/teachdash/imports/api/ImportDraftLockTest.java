package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.SQLException;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;

import com.teachdash.answers.support.HeldLock;
import com.teachdash.common.ApiException;
import com.teachdash.imports.support.HeldProvider;
import com.teachdash.imports.support.ImportDraftRaceTestBase;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/**
 * The locks of design D-5 and the unique indexes behind the two checks of POST (D-3). Each lock test holds a row in its
 * own transaction, waits until the other side is seen waiting for it, changes what that side reads next and commits.
 */
@Timeout(value = 5, unit = TimeUnit.MINUTES)
class ImportDraftLockTest extends ImportDraftRaceTestBase {

	private static final String USER_ROW = "select id from users where id = ? for update";

	private static final String IMPORT_ROW = "select id from import_files where id = ? for update";

	private static final String DRAFT_ROW = "select id from import_drafts where id = ? for update";

	/*
	 * The rows as a run's locks meet them: a foreign key check of an insert, such as of a usage row, passes these, so
	 * only an explicit lock of the run waits.
	 */

	private static final String USER_ROW_OF_A_RUN = "select id from users where id = ? for no key update";

	private static final String IMPORT_ROW_OF_A_RUN = "select id from import_files where id = ? for no key update";

	private static final String COURSE_ROW = "select id from courses where id = ? for no key update";

	private static final String LESSON_ROW = "select id from lessons where id = ? for no key update";

	private HeldLock hold(String select, UUID id) throws SQLException {
		return new HeldLock(dataSource, select, id);
	}

	/** Sends the request and returns once it waits behind the lock. */
	private Future<Response> sendBehind(HeldLock lock, Set<Integer> known, java.util.function.Supplier<Response> send) {
		Future<Response> response = provider.send(send);
		lock.awaitNewWaiter(jdbc, known, "the request", response);
		return response;
	}

	private static String answer(Future<Response> response) {
		return status(HeldProvider.answerOf(response));
	}

	private Future<Response> postBehind(HeldLock lock, Set<Integer> known, Desk desk, UUID course, UUID lesson) {
		TestClient client = desk.client().snapshot();
		return sendBehind(lock, known,
				() -> client.post(draftPath(desk.importId()), draftBody(course, lesson, "[1]")));
	}

	private Future<Response> readBehind(HeldLock lock, Desk desk, Draft draft) {
		TestClient client = desk.client().snapshot();
		return sendBehind(lock, new HashSet<>(), () -> client.get(draftPath(desk.importId(), draft.id())));
	}

	private Future<Response> cancelBehind(HeldLock lock, Desk desk, Draft draft) {
		TestClient client = desk.client().snapshot();
		return sendBehind(lock, new HashSet<>(),
				() -> client.deleteWithoutUrlEncoding(draftPath(desk.importId(), draft.id())));
	}

	private String draftsAndJobs() {
		return draftRows().size() + " drafts, " + draftJobs().size() + " jobs";
	}

	@Test
	@DisplayName("Draft lock: the user lock serialises one page posted into lessons of two courses")
	void oneTeachersPostsAreSerialised() throws SQLException {
		// given two lessons of different courses, so that no course or lesson lock orders the posts
		Desk a = desk("a@example.com", 1);
		UUID course = createCourse(a.teacher(), "English B2", "en", null);
		UUID lesson = newLesson(a.teacher(), course);

		// when both posts wait behind the held user row
		Future<Response> first;
		Future<Response> second;
		try (HeldLock user = hold(USER_ROW, a.teacher())) {
			Set<Integer> known = new HashSet<>();
			first = postBehind(user, known, a, a.course(), a.lesson());
			second = postBehind(user, known, a, course, lesson);
		}

		// then
		assertEquals(List.of("202", "409 PAGE_ALREADY_DRAFTED"),
				List.of(answer(first), answer(second)).stream().sorted().toList());
		assertEquals("1 drafts, 1 jobs", draftsAndJobs());
	}

	@Test
	@DisplayName("Draft lock: POST refuses a teacher deactivated after the request filter")
	void postRefusesATeacherDeactivatedMeanwhile() throws SQLException {
		// given
		Desk a = desk("a@example.com", 1);

		// when the teacher is deactivated while the post waits for the user row
		Future<Response> post;
		try (HeldLock user = hold(USER_ROW, a.teacher())) {
			post = postBehind(user, new HashSet<>(), a, a.course(), a.lesson());
			user.execute("update users set active = false where id = ?", a.teacher());
			user.commit();
		}

		// then
		assertEquals("401 UNAUTHENTICATED", answer(post));
		assertEquals("0 drafts, 0 jobs", draftsAndJobs());
	}

	@Test
	@DisplayName("Draft lock: POST waits for the import row and refuses an import deleted meanwhile")
	void postWaitsForTheImport() throws SQLException {
		// given
		Desk a = desk("a@example.com", 1);

		// when
		Future<Response> post;
		try (HeldLock importRow = hold(IMPORT_ROW, a.importId())) {
			post = postBehind(importRow, new HashSet<>(), a, a.course(), a.lesson());
			importRow.execute("delete from import_files where id = ?", a.importId());
			importRow.commit();
		}

		// then
		assertEquals("404 NOT_FOUND", answer(post));
		assertEquals("0 drafts, 0 jobs", draftsAndJobs());
	}

	/** The lesson goes while the post waits for this row: the post reads it under the lock. */
	private void assertPostRefusesALessonDeletedBehind(String select, Desk desk, UUID row) throws SQLException {
		Future<Response> post;
		try (HeldLock lock = hold(select, row)) {
			post = postBehind(lock, new HashSet<>(), desk, desk.course(), desk.lesson());
			lock.execute("delete from lessons where id = ?", desk.lesson());
			lock.commit();
		}
		assertEquals("404 NOT_FOUND", answer(post));
		assertEquals("0 drafts, 0 jobs", draftsAndJobs());
	}

	@Test
	@DisplayName("Draft lock: POST locks the course")
	void postLocksTheCourse() throws SQLException {
		Desk a = desk("a@example.com", 1);
		assertPostRefusesALessonDeletedBehind(COURSE_ROW, a, a.course());
	}

	@Test
	@DisplayName("Draft lock: POST locks the lesson")
	void postLocksTheLesson() throws SQLException {
		Desk a = desk("a@example.com", 1);
		assertPostRefusesALessonDeletedBehind(LESSON_ROW, a, a.lesson());
	}

	@Test
	@DisplayName("Draft lock: the page start waits for the import row and does nothing for a deleted import")
	void thePageStartWaitsForTheImport() throws SQLException {
		// given a queued draft
		Desk a = desk("a@example.com", 1);
		draft(a).pages(PageSpec.pending(1)).insert();
		willDraftTheoryPage("The bakery opens at seven.");

		// when the import is deleted while the run waits for its row
		Future<?> run;
		boolean waited;
		try (HeldLock importRow = hold(IMPORT_ROW, a.importId())) {
			run = runInBackground(worker);
			waited = waitsOrEnds(importRow, run);
			importRow.execute("delete from import_files where id = ?", a.importId());
			importRow.commit();
		}
		join(run);

		// then
		assertTrue(waited, "the run waited");
		assertEquals(0, provider.requests().size(), "provider requests");
		assertEquals(List.of(), partsOf(a.lesson()), "parts");
		assertEquals(List.of("done 1"), jobStates());
	}

	@Test
	@DisplayName("Draft lock: the page save waits for the import row and saves nothing of a deleted import")
	void thePageSaveWaitsForTheImport() throws SQLException {
		// given a run held in its last call
		Desk a = desk("a@example.com", 1);
		draft(a).pages(PageSpec.pending(1)).insert();
		willDraftTheoryPage("The bakery opens at seven.");
		Future<?> run = startHeldRun();
		boolean held = holdRequest(run, 2);

		// when the import is deleted while the save waits for its row
		boolean waited;
		try (HeldLock importRow = hold(IMPORT_ROW, a.importId())) {
			provider.release();
			waited = waitsOrEnds(importRow, run);
			importRow.execute("delete from import_files where id = ?", a.importId());
			importRow.commit();
		}
		join(run);

		// then
		assertTrue(held && waited, "held in the last call, then waiting: " + held + " " + waited);
		assertEquals(List.of(), partsOf(a.lesson()), "parts");
		assertEquals(0, countRows("items"), "items");
		assertEquals(List.of("done 1"), jobStates());
	}

	/** A running draft of one page whose job failed: a read settles it. */
	private Draft deadDraft(Desk desk) {
		return draft(desk).status("running").job(failedJob()).pages(PageSpec.running(1)).insert();
	}

	@Test
	@DisplayName("Draft lock: settle waits for the user row and tests the job again after it")
	void settleWaitsForTheUserRow() throws SQLException {
		// given a dead draft
		Desk a = desk("a@example.com", 1);
		Draft draft = deadDraft(a);

		// when the job is live again by the time settle has its locks
		Future<Response> read;
		try (HeldLock user = hold(USER_ROW, a.teacher())) {
			read = readBehind(user, a, draft);
			user.execute("update jobs set status = 'queued', finished_at = null where id = ?", draft.jobId());
			user.commit();
		}

		// then
		assertEquals("200", answer(read));
		assertEquals("running", draftRow(draft.id()).status());
		assertEquals(List.of(PageSpec.running(1)), draftPages(draft.id()));
	}

	@Test
	@DisplayName("Draft lock: settle waits for the import row")
	void settleWaitsForTheImport() throws SQLException {
		// given a dead draft
		Desk a = desk("a@example.com", 1);
		Draft draft = deadDraft(a);

		// when the import is deleted while settle waits for its row
		Future<Response> read;
		try (HeldLock importRow = hold(IMPORT_ROW, a.importId())) {
			read = readBehind(importRow, a, draft);
			importRow.execute("delete from import_files where id = ?", a.importId());
			importRow.commit();
		}

		// then
		assertEquals("404 NOT_FOUND", answer(read));
		assertEquals("0 drafts, 1 jobs", draftsAndJobs());
	}

	@Test
	@DisplayName("Draft lock: settle leaves a dead draft whose import it did not lock")
	void settleLeavesADraftOfAnImportItDidNotLock() throws SQLException {
		// given a dead draft of the posted import, and a live draft of another import in the posted lesson
		Desk a = desk("a@example.com", 1);
		Draft dead = deadDraft(a);
		Desk other = another(a, 1);
		Draft late = draft(other).pages(PageSpec.pending(1)).insert();

		// when its job fails after settle's first read, which chose the imports to lock
		Future<Response> post;
		try (HeldLock user = hold(USER_ROW, a.teacher())) {
			post = postBehind(user, new HashSet<>(), a, a.course(), other.lesson());
			user.execute("update jobs set status = 'failed', finished_at = now() where id = ?", late.jobId());
			user.commit();
		}

		// then
		assertEquals("409 DRAFT_RUNNING", answer(post));
		assertEquals("failed", draftRow(dead.id()).status());
		assertEquals("queued", draftRow(late.id()).status());
	}

	@Test
	@DisplayName("Draft lock: cancel waits for the user row and reads the draft after it")
	void cancelWaitsForTheUserRow() throws SQLException {
		// given
		Desk a = desk("a@example.com", 1);
		Draft draft = draft(a).pages(PageSpec.pending(1)).insert();

		// when the draft ends while the cancel waits
		Future<Response> cancel;
		try (HeldLock user = hold(USER_ROW, a.teacher())) {
			cancel = cancelBehind(user, a, draft);
			user.execute("update import_drafts set status = 'done' where id = ?", draft.id());
			user.commit();
		}

		// then
		assertEquals("204", answer(cancel));
		assertEquals("done", draftRow(draft.id()).status());
		assertEquals(List.of(PageSpec.pending(1)), draftPages(draft.id()));
	}

	@Test
	@DisplayName("Draft lock: cancel waits for the import row")
	void cancelWaitsForTheImport() throws SQLException {
		// given
		Desk a = desk("a@example.com", 1);
		Draft draft = draft(a).pages(PageSpec.pending(1)).insert();

		// when
		Future<Response> cancel;
		try (HeldLock importRow = hold(IMPORT_ROW, a.importId())) {
			cancel = cancelBehind(importRow, a, draft);
			importRow.execute("delete from import_files where id = ?", a.importId());
			importRow.commit();
		}

		// then
		assertEquals("404 NOT_FOUND", answer(cancel));
	}

	@Test
	@DisplayName("Draft lock: cancel reads the status under the lock of the draft row")
	void cancelLocksTheDraftRow() throws SQLException {
		// given
		Desk a = desk("a@example.com", 1);
		Draft draft = draft(a).pages(PageSpec.pending(1)).insert();

		// when the draft ends while the cancel waits for its row
		Future<Response> cancel;
		try (HeldLock draftRow = hold(DRAFT_ROW, draft.id())) {
			cancel = cancelBehind(draftRow, a, draft);
			draftRow.execute("update import_drafts set status = 'done' where id = ?", draft.id());
			draftRow.commit();
		}

		// then
		assertEquals("204", answer(cancel));
		assertEquals("done", draftRow(draft.id()).status());
	}

	// ----- the locks of the runs

	/** A queued one-page draft of one theory block: two provider calls. */
	private Draft queuedDraft(Desk desk) {
		Draft draft = draft(desk).pages(PageSpec.pending(1)).insert();
		willDraftTheoryPage("The bakery opens at seven.");
		return draft;
	}

	/** A run held in the layout call, which is refused with a stop code, so the next write is the page fail. */
	private Future<?> runHeldBeforeThePageFail() {
		llm.willFail(new ApiException(HttpStatus.TOO_MANY_REQUESTS, "LLM_LIMIT_REACHED"));
		return startHeldRun();
	}

	private boolean isFree(String table, UUID id) {
		return !jdbc.sql("select id from " + table + " where id = :id for update skip locked")
				.param("id", id)
				.query(UUID.class)
				.list()
				.isEmpty();
	}

	private void assertNothingSaved(Desk desk) {
		assertEquals(List.of(), partsOf(desk.lesson()), "parts");
		assertEquals(0, countRows("items"), "items");
		assertEquals(List.of("done 1"), jobStates());
	}

	@Test
	@DisplayName("Draft lock: the page start waits for the user row and reads the teacher after it")
	void thePageStartWaitsForTheUserRow() throws SQLException {
		// given
		Desk a = desk("a@example.com", 1);
		Draft draft = queuedDraft(a);

		// when the teacher is deactivated while the run waits
		Future<?> run;
		boolean waited;
		try (HeldLock user = hold(USER_ROW_OF_A_RUN, a.teacher())) {
			run = runInBackground(worker);
			waited = waitsOrEnds(user, run);
			user.execute("update users set active = false where id = ?", a.teacher());
			user.commit();
		}
		join(run);

		// then
		assertTrue(waited, "the run waited");
		assertEquals(0, provider.requests().size(), "provider requests");
		assertEquals(List.of(PageSpec.failed(1, "TEACHER_INACTIVE")), draftPages(draft.id()));
		assertNothingSaved(a);
	}

	@Test
	@DisplayName("Draft lock: the page save waits for the user row and saves nothing of a deactivated teacher")
	void thePageSaveWaitsForTheUserRow() throws SQLException {
		// given a run held in its last call
		Desk a = desk("a@example.com", 1);
		Draft draft = queuedDraft(a);
		Future<?> run = startHeldRun();
		boolean held = holdRequest(run, 2);

		// when the teacher is deactivated while the save waits
		boolean waited;
		try (HeldLock user = hold(USER_ROW_OF_A_RUN, a.teacher())) {
			provider.release();
			waited = waitsOrEnds(user, run);
			user.execute("update users set active = false where id = ?", a.teacher());
			user.commit();
		}
		join(run);

		// then
		assertTrue(held && waited, "held in the last call, then waiting: " + held + " " + waited);
		assertEquals("failed", draftRow(draft.id()).status());
		assertEquals(List.of(PageSpec.failed(1, "TEACHER_INACTIVE")), draftPages(draft.id()));
		assertNothingSaved(a);
	}

	@Test
	@DisplayName("Draft lock: the page fail waits for the user row")
	void thePageFailWaitsForTheUserRow() throws SQLException {
		// given
		Desk a = desk("a@example.com", 1);
		Draft draft = draft(a).pages(PageSpec.pending(1)).insert();
		Future<?> run = runHeldBeforeThePageFail();
		boolean held = holdRequest(run, 1);

		// when
		boolean waited;
		try (HeldLock user = hold(USER_ROW_OF_A_RUN, a.teacher())) {
			provider.release();
			waited = waitsOrEnds(user, run);
		}
		join(run);

		// then
		assertTrue(held && waited, "held in the call, then waiting: " + held + " " + waited);
		assertEquals(List.of(PageSpec.failed(1, "LLM_LIMIT_REACHED")), draftPages(draft.id()));
	}

	@Test
	@DisplayName("Draft lock: the page fail waits for the import row")
	void thePageFailWaitsForTheImport() throws SQLException {
		// given
		Desk a = desk("a@example.com", 1);
		Draft draft = draft(a).pages(PageSpec.pending(1)).insert();
		Future<?> run = runHeldBeforeThePageFail();
		boolean held = holdRequest(run, 1);

		// when
		boolean waited;
		try (HeldLock importRow = hold(IMPORT_ROW_OF_A_RUN, a.importId())) {
			provider.release();
			waited = waitsOrEnds(importRow, run);
		}
		join(run);

		// then
		assertTrue(held && waited, "held in the call, then waiting: " + held + " " + waited);
		assertEquals(List.of(PageSpec.failed(1, "LLM_LIMIT_REACHED")), draftPages(draft.id()));
	}

	@Test
	@DisplayName("Draft lock: the page start locks the course")
	void thePageStartLocksTheCourse() throws SQLException {
		// given
		Desk a = desk("a@example.com", 1);
		Draft draft = queuedDraft(a);

		// when the lesson is deleted while the run waits for the course
		Future<?> run;
		try (HeldLock course = hold(COURSE_ROW, a.course())) {
			run = runInBackground(worker);
			assertTrue(waitsOrEnds(course, run), "the run waited");
			// a run that waits later, at the save, has called the provider by now
			assertEquals(0, provider.requests().size(), "provider requests before the wait");
			course.execute("delete from lessons where id = ?", a.lesson());
			course.commit();
		}
		join(run);

		// then
		assertEquals(0, provider.requests().size(), "provider requests");
		assertEquals(List.of(PageSpec.failed(1, "LESSON_DELETED")), draftPages(draft.id()));
		assertNothingSaved(a);
	}

	@Test
	@DisplayName("Draft lock: the page start locks the lesson")
	void thePageStartLocksTheLesson() throws SQLException {
		// given
		Desk a = desk("a@example.com", 1);
		Draft draft = queuedDraft(a);

		// when the lesson is deleted while the run waits for it
		Future<?> run;
		try (HeldLock lesson = hold(LESSON_ROW, a.lesson())) {
			run = runInBackground(worker);
			assertTrue(waitsOrEnds(lesson, run), "the run waited");
			assertEquals(0, provider.requests().size(), "provider requests before the wait");
			lesson.execute("delete from lessons where id = ?", a.lesson());
			lesson.commit();
		}
		join(run);

		// then
		assertEquals(0, provider.requests().size(), "provider requests");
		assertEquals(List.of(PageSpec.failed(1, "LESSON_DELETED")), draftPages(draft.id()));
		assertNothingSaved(a);
	}

	@Test
	@DisplayName("Draft lock: the page save locks the course before the lesson")
	void thePageSaveLocksTheCourse() throws SQLException {
		// given a run held in its last call
		Desk a = desk("a@example.com", 1);
		Draft draft = queuedDraft(a);
		Future<?> run = startHeldRun();
		boolean held = holdRequest(run, 2);

		// when the lesson is deleted while the save waits for the course
		try (HeldLock course = hold(COURSE_ROW, a.course())) {
			provider.release();
			assertTrue(held && waitsOrEnds(course, run), "held in the last call, then waiting");
			// a later lock of the course, such as that of the new part, would hold the lesson already
			assertTrue(isFree("lessons", a.lesson()), "the lesson is not locked before the course");
			course.execute("delete from lessons where id = ?", a.lesson());
			course.commit();
		}
		join(run);

		// then
		assertEquals(List.of(PageSpec.failed(1, "LESSON_DELETED")), draftPages(draft.id()));
		assertNothingSaved(a);
	}

	@Test
	@DisplayName("Draft lock: the page save waits for the lesson and saves nothing of a deleted one")
	void thePageSaveLocksTheLesson() throws SQLException {
		// given a run held in its last call
		Desk a = desk("a@example.com", 1);
		Draft draft = queuedDraft(a);
		Future<?> run = startHeldRun();
		boolean held = holdRequest(run, 2);

		// when the lesson is deleted while the save waits for it
		boolean waited;
		try (HeldLock lesson = hold(LESSON_ROW, a.lesson())) {
			provider.release();
			waited = waitsOrEnds(lesson, run);
			lesson.execute("delete from lessons where id = ?", a.lesson());
			lesson.commit();
		}
		join(run);

		// then
		assertTrue(held && waited, "held in the last call, then waiting: " + held + " " + waited);
		assertEquals(List.of(PageSpec.failed(1, "LESSON_DELETED")), draftPages(draft.id()));
		assertNothingSaved(a);
	}

	@Test
	@DisplayName("Draft lock: the page start reads the draft under the lock of its row")
	void thePageStartLocksTheDraftRow() throws SQLException {
		// given
		Desk a = desk("a@example.com", 1);
		Draft draft = queuedDraft(a);

		// when another job takes the draft while the run waits for its row
		Future<?> run;
		boolean waited;
		try (HeldLock draftRow = hold(DRAFT_ROW, draft.id())) {
			run = runInBackground(worker);
			waited = waitsOrEnds(draftRow, run);
			draftRow.execute("update import_drafts set job_id = gen_random_uuid() where id = ?", draft.id());
			draftRow.commit();
		}
		join(run);

		// then
		assertTrue(waited, "the run waited");
		assertEquals(0, provider.requests().size(), "provider requests");
		assertEquals(List.of(PageSpec.pending(1)), draftPages(draft.id()));
		assertNothingSaved(a);
	}

	@Test
	@DisplayName("Draft lock: the page save reads the fence under the lock of the draft row")
	void thePageSaveLocksTheDraftRow() throws SQLException {
		// given a run held in its last call
		Desk a = desk("a@example.com", 1);
		Draft draft = queuedDraft(a);
		Future<?> run = startHeldRun();
		boolean held = holdRequest(run, 2);

		// when another job takes the draft while the save waits for its row
		boolean waited;
		try (HeldLock draftRow = hold(DRAFT_ROW, draft.id())) {
			provider.release();
			waited = waitsOrEnds(draftRow, run);
			draftRow.execute("update import_drafts set job_id = gen_random_uuid() where id = ?", draft.id());
			draftRow.commit();
		}
		join(run);

		// then
		assertTrue(held && waited, "held in the last call, then waiting: " + held + " " + waited);
		assertEquals(List.of(PageSpec.running(1)), draftPages(draft.id()));
		assertNothingSaved(a);
	}

	@Test
	@DisplayName("Draft lock: settle reads the dead drafts under the locks of their rows")
	void settleLocksTheDraftRow() throws SQLException {
		// given a dead draft
		Desk a = desk("a@example.com", 1);
		Draft draft = deadDraft(a);

		// when the draft ends while settle waits for its row
		Future<Response> read;
		try (HeldLock draftRow = hold(DRAFT_ROW, draft.id())) {
			read = readBehind(draftRow, a, draft);
			draftRow.execute("update import_drafts set status = 'done' where id = ?", draft.id());
			draftRow.commit();
		}

		// then
		assertEquals("200", answer(read));
		assertEquals("done", draftRow(draft.id()).status());
		assertEquals(List.of(PageSpec.running(1)), draftPages(draft.id()));
	}

	@Test
	@DisplayName("Draft index: a lesson takes one queued or running draft, also past the service")
	void aSecondActiveDraftOfALessonIsRefusedByTheDatabase() {
		// given a queued draft, and an ended one of the same lesson, which the index leaves out
		Desk a = desk("a@example.com", 3);
		draft(a).pages(PageSpec.pending(1)).insert();
		draft(a).status("done").pages(PageSpec.failed(3, "LLM_TIMEOUT")).insert();

		// when
		DuplicateKeyException refused = assertThrows(DuplicateKeyException.class,
				() -> draft(a).status("running").pages(PageSpec.running(2)).insert());

		// then
		assertTrue(refused.getMessage().contains("import_drafts_active_lesson_idx"), refused.getMessage());
		assertEquals(2, draftRows().size(), "drafts");
	}

	@Test
	@DisplayName("Draft index: a page of an import is claimed once, also past the service")
	void aSecondClaimOfAPageIsRefusedByTheDatabase() {
		// given a claim of page 1, and an unclaimed row of page 2, which the index leaves out
		Desk a = desk("a@example.com", 2);
		UUID second = newLesson(a.teacher(), a.course());
		draft(a).status("done").pages(PageSpec.done(1, UUID.randomUUID(), 1), PageSpec.failed(2, "LLM_TIMEOUT"))
				.insert();
		draft(a).status("done").pages(PageSpec.done(2, UUID.randomUUID(), 1)).insert();

		// when
		DuplicateKeyException refused = assertThrows(DuplicateKeyException.class,
				() -> draft(a).into(second).pages(PageSpec.pending(1)).insert());

		// then
		assertTrue(refused.getMessage().contains("import_draft_pages_claim_idx"), refused.getMessage());
		assertEquals(3, countRows("import_draft_pages"), "page rows");
	}
}
