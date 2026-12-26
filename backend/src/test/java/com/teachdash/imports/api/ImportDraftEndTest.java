package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Future;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.imports.support.ImportDraftJobTestBase;
import com.teachdash.jobs.support.JobRows;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** content-import R16: how a draft ends when its job is over, it is cancelled or its lesson is gone. */
class ImportDraftEndTest extends ImportDraftJobTestBase {

	private static final String INTERRUPTED = "IMPORT_DRAFT_FAILED";

	private static final String GONE = "LESSON_DELETED";

	/** A running three-page draft with page 1 saved, its job changed as given, or without a job row. */
	private record Stuck(
			Desk desk,
			UUID part,
			Draft draft) {
	}

	private Stuck stuck(Desk desk, PageSpec second, boolean jobRow) {
		UUID part = createPart(desk.teacher(), desk.lesson(), "Page 1", 1);
		DraftSpec spec = draft(desk).status("running").pages(PageSpec.done(1, part, 1), second, PageSpec.pending(3));
		return new Stuck(desk, part, (jobRow ? spec.job(failedJob()) : spec.noJob()).insert());
	}

	/** The view of a draft whose pages 2 and 3 were ended with the job. */
	private static Map<String, Object> interrupted(UUID part) {
		return draftView("failed", donePage(1, part, 1), failedPage(2, INTERRUPTED), failedPage(3, INTERRUPTED));
	}

	private static List<PageSpec> interruptedRows(UUID part) {
		return List.of(PageSpec.done(1, part, 1), PageSpec.failed(2, INTERRUPTED), PageSpec.failed(3, INTERRUPTED));
	}

	private static List<Object> draftedPages(Desk desk) {
		Response list = desk.client().get(draftsPath(desk.importId()));
		return list.statusCode() == 200 ? list.jsonPath().getList("draftedPages") : List.of(status(list));
	}

	private List<String> allStored(List<Stuck> drafts) {
		return drafts.stream().map(stuck -> stored(stuck.draft().id())).toList();
	}

	@Test
	@DisplayName("[content-import/R16-S6] A draft whose job is over is ended by its teacher's read or post")
	void aDraftWhoseJobIsOverIsEndedByItsTeachersReadOrPost() {
		// given four running three-page drafts of teacher A, the job row of the second deleted and the others failed,
		// a fifth ready import of A, and teacher B
		Desk a = desk("a@example.com", 3);
		Stuck one = stuck(a, PageSpec.running(2), true);
		Stuck two = stuck(another(a, 3), PageSpec.pending(2), false);
		Stuck three = stuck(another(a, 3), PageSpec.running(2), true);
		Stuck four = stuck(another(a, 3), PageSpec.running(2), true);
		Desk fifth = another(a, 1);
		List<Stuck> drafts = List.of(one, two, three, four);
		TestClient b = loggedInTeacher("b@example.com");
		List<String> before = allStored(drafts);

		// when B reads and lists, then A reads, lists and posts
		List<String> foreign = List.of(
				status(b.get(draftPath(one.desk().importId(), one.draft().id()))),
				status(b.get(draftsPath(one.desk().importId()))));
		List<String> afterB = allStored(drafts);
		Object readOne = read(one.desk(), one.draft().id().toString());
		List<Object> draftedOne = draftedPages(one.desk());
		Response listTwo = two.desk().client().get(draftsPath(two.desk().importId()));
		Object readTwo = read(two.desk(), two.draft().id().toString());
		String intoThird = status(postDraft(three.desk(), three.desk().lesson(), 2));
		String intoFourth = status(postDraft(fifth, four.desk().lesson(), 1));

		// then
		assertEquals(List.of("404 NOT_FOUND", "404 NOT_FOUND"), foreign);
		assertEquals(before, afterB, "nothing changed by B");
		assertEquals(interrupted(one.part()), readOne);
		assertEquals(List.of(1), draftedOne);
		assertEquals("200", status(listTwo), listTwo.asString());
		assertEquals(List.of("failed"), listTwo.jsonPath().getList("drafts.status"));
		assertEquals(List.of(1), listTwo.jsonPath().getList("draftedPages"));
		assertEquals(interrupted(two.part()), readTwo);
		assertEquals(List.of("202", "202"), List.of(intoThird, intoFourth), "posts into the third and fourth lesson");
		for (Stuck stuck : drafts) {
			assertEquals("failed", draftRow(stuck.draft().id()).status());
			assertEquals(interruptedRows(stuck.part()), draftPages(stuck.draft().id()));
		}
		List<JobRows.Row> queued = draftJobs().stream().filter(job -> "queued".equals(job.status())).toList();
		assertEquals(Collections.nCopies(2, a.teacher().toString()),
				queued.stream().map(JobRows.Row::concurrencyKey).toList(), "one queued job for each post");
	}

	@Test
	@DisplayName("[content-import/R16-S7] Cancelling a waiting draft releases its pages")
	void cancellingAWaitingDraftReleasesItsPages() {
		// given a queued two-page draft, a running one with page 1 done and the job of page 2 queued, and a done one
		Desk queuedDesk = desk("a@example.com", 2);
		Desk runningDesk = another(queuedDesk, 2);
		Desk doneDesk = another(queuedDesk, 2);
		UUID runningPart = createPart(runningDesk.teacher(), runningDesk.lesson(), "Page 1", 1);
		UUID doneFirst = createPart(doneDesk.teacher(), doneDesk.lesson(), "Page 1", 1);
		UUID doneSecond = createPart(doneDesk.teacher(), doneDesk.lesson(), "Page 2", 2);
		Draft queued = draft(queuedDesk).pages(PageSpec.pending(1), PageSpec.pending(2)).insert();
		Draft running = draft(runningDesk)
				.status("running")
				.jobAttempt(null)
				.job(job -> job)
				.pages(PageSpec.done(1, runningPart, 1), PageSpec.pending(2))
				.insert();
		Draft done = draft(doneDesk)
				.status("done")
				.pages(PageSpec.done(1, doneFirst, 1), PageSpec.done(2, doneSecond, 1))
				.insert();
		DraftRow doneBefore = draftRow(done.id());
		String donePagesBefore = stored(done.id());

		// when
		List<String> answers = new ArrayList<>();
		for (Object[] target : new Object[][] { { queuedDesk, queued }, { runningDesk, running },
				{ doneDesk, done } }) {
			Desk desk = (Desk) target[0];
			String path = draftPath(desk.importId(), ((Draft) target[1]).id());
			answers.add(status(desk.client().deleteWithoutUrlEncoding(path)));
			answers.add(status(desk.client().deleteWithoutUrlEncoding(path)));
		}
		runJobs();

		// then
		assertEquals(Collections.nCopies(6, "204"), answers);
		assertEquals("cancelled", draftRow(queued.id()).status());
		assertEquals(List.of(PageSpec.released(1), PageSpec.released(2)), draftPages(queued.id()));
		assertEquals("cancelled", draftRow(running.id()).status());
		assertEquals(List.of(PageSpec.done(1, runningPart, 1), PageSpec.released(2)), draftPages(running.id()));
		assertEquals(doneBefore, draftRow(done.id()), "the done draft");
		assertEquals(donePagesBefore, stored(done.id()), "its pages");
		assertEquals(List.of(), draftedPages(queuedDesk));
		assertEquals(List.of(1), draftedPages(runningDesk));
		assertEquals(List.of(1, 2), draftedPages(doneDesk));
		assertEquals(List.of(), provider.requests(), "provider requests");
		assertEquals(3, countRows("parts"), "parts");
		assertEquals("202", status(postDraft(queuedDesk, queuedDesk.lesson(), 1, 2)), "the queued pages again");
		assertEquals("202", status(postDraft(runningDesk, runningDesk.lesson(), 2)), "page 2 again");
	}

	@Test
	@DisplayName("[content-import/R16-S10] A cancelled page whose run died is not run again")
	void aCancelledPageWhoseRunDiedIsNotRunAgain() {
		// given two cancelled drafts with page 1 running: one job due again after an expired lease, one failed
		Desk one = desk("a@example.com", 2);
		Desk two = another(one, 2);
		Draft lost = draft(one)
				.status("cancelled")
				.jobAttempt(1)
				.job(lostLease(1))
				.pages(PageSpec.running(1), PageSpec.released(2))
				.insert();
		Draft failed = draft(two)
				.status("cancelled")
				.jobAttempt(5)
				.job(failedJob())
				.pages(PageSpec.running(1), PageSpec.released(2))
				.insert();

		// when
		runJobs();
		Object readSecond = read(two, failed.id().toString());

		// then
		assertEquals(draftView("cancelled", pageView(1, "pending", null, 0, 0, 0, List.of(), null),
				pageView(2, "pending", null, 0, 0, 0, List.of(), null)), readSecond);
		for (UUID draft : List.of(lost.id(), failed.id())) {
			assertEquals("cancelled", draftRow(draft).status());
			assertEquals(List.of(PageSpec.released(1), PageSpec.released(2)), draftPages(draft));
			assertEquals(null, draftRow(draft).jobAttempt(), "the run is fenced off");
		}
		assertEquals(List.of(), provider.requests(), "provider requests");
		assertEquals(0, countRows("parts"), "parts");
		assertEquals(List.of(), draftedPages(one));
		assertEquals(List.of(), draftedPages(two));
		assertEquals("202", status(postDraft(one, one.lesson(), 1)), "page 1 of the first again");
		assertEquals("202", status(postDraft(two, two.lesson(), 1)), "page 1 of the second again");
	}

	/** A queued two-page draft into this course and lesson, its job due since that many minutes. */
	private Draft queuedInto(Desk desk, UUID course, UUID lesson, int minutes) {
		return draft(desk)
				.into(course, lesson)
				.pages(PageSpec.pending(1), PageSpec.pending(2))
				.job(queuedSince(Duration.ofMinutes(minutes)))
				.insert();
	}

	@Test
	@DisplayName("[content-import/R16-S12] A lesson that is gone or not the teacher's ends the draft")
	void aLessonThatIsGoneOrNotTheTeachersEndsTheDraft() {
		// given five two-page drafts of A: the lesson of the first and the course of the second are deleted before the
		// run, the lesson of the third and the course of the fourth during page 1, the fifth names B's course and lesson
		Desk first = desk("a@example.com", 2);
		Desk second = another(first, 2);
		Desk third = another(first, 2);
		Desk fourth = another(first, 2);
		Desk fifth = another(first, 2);
		UUID courseTwo = createCourse(first.teacher(), "English B2", "en", null);
		UUID lessonTwo = newLesson(first.teacher(), courseTwo);
		UUID courseFour = createCourse(first.teacher(), "English C1", "en", null);
		UUID lessonFour = newLesson(first.teacher(), courseFour);
		Desk b = desk("b@example.com", 1);
		createPart(b.teacher(), b.lesson(), "Warm-up", 1);
		List<PartRow> partsOfB = partsOf(b.lesson());
		// jobs run one at a time, oldest first: the two held ones come last
		List<Draft> drafts = List.of(
				queuedInto(first, first.course(), first.lesson(), 5),
				queuedInto(second, courseTwo, lessonTwo, 4),
				queuedInto(third, third.course(), third.lesson(), 2),
				queuedInto(fourth, courseFour, lessonFour, 1),
				queuedInto(fifth, b.course(), b.lesson(), 3));
		// a layout without blocks: one call for a page, which is saved as an image
		willLayOut();
		willLayOut();
		String courses = "/api/teacher/courses/";
		TestClient client = first.client();
		assertEquals("204", status(client.deleteWithoutUrlEncoding(
				courses + first.course() + "/lessons/" + first.lesson())), "lesson of the first");
		assertEquals("204", status(client.deleteWithoutUrlEncoding(courses + courseTwo)), "course of the second");

		// when
		List<String> deleted = new ArrayList<>();
		Future<?> run = startHeldRun();
		awaitHeldRequest(run, 1);
		deleted.add(status(client.deleteWithoutUrlEncoding(
				courses + third.course() + "/lessons/" + third.lesson())));
		provider.releaseAndHoldNext();
		awaitHeldRequest(run, 2);
		deleted.add(status(client.deleteWithoutUrlEncoding(courses + courseFour)));
		provider.release();
		join(run);

		// then
		assertEquals(List.of("204", "204"), deleted);
		for (Draft draft : drafts) {
			assertEquals("failed", draftRow(draft.id()).status());
			assertEquals(List.of(PageSpec.failed(1, GONE), PageSpec.failed(2, GONE)), draftPages(draft.id()));
		}
		assertEquals(partsOfB, partsOf(b.lesson()), "B's lesson");
		assertEquals(1, countRows("parts"), "parts");
		assertEquals(0, countRows("items"), "items");
		assertEquals(List.of(), mediaRows());
		assertEquals(2, provider.requests().size(), "provider requests: of the third and fourth only");
		for (Desk desk : List.of(first, second, third, fourth, fifth)) {
			UUID lesson = newLesson(desk.teacher(), desk.course());
			assertEquals("202", status(postDraft(desk, lesson, 1, 2)), "the pages again");
		}
	}
}
