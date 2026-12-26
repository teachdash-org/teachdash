package com.teachdash.imports.api;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.teachdash.imports.support.ImportDraftTestBase;
import com.teachdash.imports.support.PdfFixtures;
import com.teachdash.support.Parallel;
import com.teachdash.support.TestClient;

import io.restassured.response.Response;

/** content-import R14: a teacher drafts pages of an import into a lesson and reads the progress. */
class ImportDraftApiTest extends ImportDraftTestBase {

	private static final String TEXT_ONE = "The bakery opens at seven.";

	private static final String TEXT_TWO = "Пекарня открывается в семь.";

	private static Map<String, Object> pending(int n) {
		return pageView(n, "pending", null, 0, 0, 0, List.of(), null);
	}

	private static Map<String, Object> done(int n, UUID part, int saved) {
		return pageView(n, "done", part, saved, 0, 0, List.of(), null);
	}

	/** The one part of the lesson with this title, or null. */
	private UUID partTitled(UUID lesson, String title) {
		List<UUID> ids = partsOf(lesson).stream().filter(part -> title.equals(part.title())).map(PartRow::id).toList();
		return ids.size() == 1 ? ids.get(0) : null;
	}

	/** How many drafts and draft jobs there are. */
	private String draftsAndJobs() {
		return draftRows().size() + " drafts, " + draftJobs().size() + " jobs";
	}

	@Test
	@DisplayName("[content-import/R14-S1] A draft is queued, runs and reports each page")
	void aDraftIsQueuedRunsAndReportsEachPage() {
		// given a ready two-page import and an empty lesson, each page scripted to one theory block
		Desk a = desk("a@example.com", 2);
		willDraftTheoryPage(TEXT_ONE);
		willDraftTheoryPage(TEXT_TWO);
		String body = "{\"courseId\":\"" + a.course() + "\",\"lessonId\":\"" + a.lesson()
				+ "\",\"pages\":[2,1],\"colour\":\"red\"}";

		// when
		Response posted = a.client().post(draftPath(a.importId()), body);
		String draftId = posted.statusCode() == 202 ? posted.jsonPath().getString("draftId") : "none";
		Response before = a.client().get(draftPath(a.importId(), draftId));
		runJobs();
		Response after = a.client().get(draftPath(a.importId(), draftId));

		// then
		assertEquals("202", status(posted), posted.asString());
		assertEquals(Set.of("draftId"), posted.jsonPath().getMap("").keySet());
		assertEquals(draftId, UUID.fromString(draftId).toString());
		assertEquals(draftView("queued", pending(1), pending(2)), bodyOf(before));
		UUID first = partTitled(a.lesson(), "Page 1");
		UUID second = partTitled(a.lesson(), "Page 2");
		assertEquals(2, partsOf(a.lesson()).size(), "parts");
		assertEquals(draftView("done", done(1, first, 1), done(2, second, 1)), bodyOf(after));
	}

	@Test
	@DisplayName("[content-import/R14-S2] A bad body is refused with the field paths")
	void aBadBodyIsRefusedWithTheFieldPaths() {
		// given a ready import, a course and a lesson
		Desk a = desk("a@example.com", 1);
		String course = "\"courseId\":\"" + a.course() + "\"";
		String lesson = "\"lessonId\":\"" + a.lesson() + "\"";
		String ids = course + "," + lesson;
		String fortyOne = IntStream.rangeClosed(1, 41).mapToObj(String::valueOf)
				.collect(Collectors.joining(",", "[", "]"));
		List<String> bodies = List.of(
				"{" + lesson + ",\"pages\":[1]}",
				"{" + course + ",\"lessonId\":\"abc\",\"pages\":[1]}",
				"{" + ids + "}",
				"{" + ids + ",\"pages\":\"1\"}",
				"{" + ids + ",\"pages\":[]}",
				"{" + ids + ",\"pages\":" + fortyOne + "}",
				"{" + ids + ",\"pages\":[1,0]}",
				"{" + ids + ",\"pages\":[-1]}",
				"{" + ids + ",\"pages\":[1,\"2\"]}",
				"{" + ids + ",\"pages\":[1,1.5]}",
				"{" + ids + ",\"pages\":[2,1,2]}");

		// when
		List<String> answers = new ArrayList<>();
		for (String body : bodies) {
			answers.add(status(a.client().post(draftPath(a.importId()), body)));
		}
		answers.add(status(a.client().post(draftPath(UUID.randomUUID()), "{" + course + ",\"pages\":[1]}")));

		// then
		assertEquals(refusalsNaming("courseId", "lessonId", "pages", "pages", "pages", "pages", "pages[1]", "pages[0]",
				"pages[1]", "pages[1]", "pages[2]", "lessonId"), answers);
		assertEquals("0 drafts, 0 jobs", draftsAndJobs());
	}

	@Test
	@DisplayName("Draft request: forty pages, the most, are accepted")
	void fortyPagesAreAccepted() {
		// given a ready import of 40 pages
		Desk a = desk("a@example.com", 40);
		Integer[] pages = IntStream.rangeClosed(1, 40).boxed().toArray(Integer[]::new);

		// when
		Response posted = postDraft(a, a.lesson(), pages);

		// then
		assertEquals("202", status(posted), posted.asString());
		assertEquals(40, countRows("import_draft_pages"), "page rows");
	}

	private static List<String> refusalsNaming(String... fields) {
		return Arrays.stream(fields).map(field -> "400 VALIDATION_FAILED [" + field + "]").toList();
	}

	@Test
	@DisplayName("[content-import/R14-S3] Another teacher's data and an import that cannot be drafted are refused")
	void anotherTeachersDataAndAnImportThatCannotBeDraftedAreRefused() {
		// given teacher A with a ready and a processing import and two courses with a lesson, and teacher B
		Desk a = desk("a@example.com", 1);
		UUID second = createCourse(a.teacher(), "English B2", "en", null);
		UUID secondLesson = newLesson(a.teacher(), second);
		UUID processing = pdfRows.processing(a.teacher(), PdfFixtures.onePage()).id();
		Desk b = desk("b@example.com", 1);

		// when
		List<String> answers = new ArrayList<>();
		for (String[] request : new String[][] {
				{ b.importId().toString(), a.course().toString(), a.lesson().toString(), "[1]" },
				{ a.importId().toString(), b.course().toString(), b.lesson().toString(), "[1]" },
				{ a.importId().toString(), a.course().toString(), b.lesson().toString(), "[1]" },
				{ a.importId().toString(), a.course().toString(), secondLesson.toString(), "[1]" },
				{ a.importId().toString(), UUID.randomUUID().toString(), a.lesson().toString(), "[1]" },
				{ a.importId().toString(), a.course().toString(), UUID.randomUUID().toString(), "[1]" },
				{ UUID.randomUUID().toString(), a.course().toString(), a.lesson().toString(), "[1]" },
				{ processing.toString(), a.course().toString(), a.lesson().toString(), "[1]" },
				{ a.importId().toString(), a.course().toString(), a.lesson().toString(), "[1,2]" } }) {
			answers.add(status(a.client()
					.post(draftPath(request[0]), draftBody(request[1], request[2], request[3]))));
		}

		// then
		String notFound = "404 NOT_FOUND";
		assertEquals(List.of(notFound, notFound, notFound, notFound, notFound, notFound, notFound,
				"409 IMPORT_NOT_READY", "400 VALIDATION_FAILED [pages[1]]"), answers);
		assertEquals("0 drafts, 0 jobs", draftsAndJobs());
		assertEquals(0, countRows("parts"), "parts");
		assertEquals(List.of(), provider.requests());
	}

	@Test
	@DisplayName("[content-import/R14-S4] A draft is read and cancelled only through its own teacher and import")
	void aDraftIsReadAndCancelledOnlyThroughItsOwnTeacherAndImport() {
		// given teacher A with two imports and a queued draft of the first, and teacher B
		Desk a = desk("a@example.com", 1);
		UUID other = readyImport(a.teacher(), 1);
		Draft draft = draft(a).pages(PageSpec.pending(1)).insert();
		TestClient b = loggedInTeacher("b@example.com");

		// when
		List<Response> refused = List.of(
				b.get(draftPath(a.importId(), draft.id())),
				b.get(draftsPath(a.importId())),
				b.deleteWithoutUrlEncoding(draftPath(a.importId(), draft.id())),
				a.client().get(draftPath(other, draft.id())),
				a.client().deleteWithoutUrlEncoding(draftPath(other, draft.id())),
				a.client().get(draftPath(a.importId(), "abc")),
				a.client().get(draftPath(a.importId(), UUID.randomUUID())));
		Response list = a.client().get(draftsPath(other));

		// then
		assertEquals(Map.of("drafts", List.of(), "draftedPages", List.of()), bodyOf(list));
		assertEquals(Collections.nCopies(7, "404 NOT_FOUND"),
				refused.stream().map(ImportDraftApiTest::status).toList());
		assertEquals("queued", draftRow(draft.id()).status());
	}

	@Test
	@DisplayName("[content-import/R14-S5] Only an active teacher with a CSRF token reaches drafts")
	void onlyAnActiveTeacherWithACsrfTokenReachesDrafts() {
		// given a queued draft of A, an admin, a student, a client without session, and B without the CSRF header
		Desk a = desk("a@example.com", 2);
		Draft draft = draft(a).pages(PageSpec.pending(1)).insert();
		UUID otherLesson = newLesson(a.teacher(), a.course());
		createAdmin("admin@example.com", "admin-pass-1");
		createStudent("student@example.com", "student-pass-1");
		TestClient admin = loggedInAs("admin@example.com");
		TestClient student = loggedInAs("student@example.com");
		TestClient anonymous = newClient();
		TestClient b = loggedInTeacher("b@example.com").withoutCsrfHeader();
		String body = draftBody(a.course(), otherLesson, "[2]");
		String post = draftPath(a.importId());
		String read = draftPath(a.importId(), draft.id());
		String list = draftsPath(a.importId());
		List<DraftRow> before = draftRows();

		// when A, still active, reads the draft, then is deactivated
		Response whileActive = a.client().get(read);
		List<String> answers = new ArrayList<>();
		for (TestClient client : List.of(admin, student, anonymous, a.client())) {
			if (client == a.client()) {
				jdbc.sql("update users set active = false where id = :id").param("id", a.teacher()).update();
			}
			answers.add(String.join(" | ",
					status(client.post(post, body)),
					status(client.get(read)),
					status(client.get(list)),
					status(client.deleteWithoutUrlEncoding(read))));
		}
		List<String> withoutToken = List.of(status(b.post(post, body)), status(b.deleteWithoutUrlEncoding(read)));

		// then
		assertEquals("200", status(whileActive), whileActive.asString());
		assertEquals("queued", whileActive.jsonPath().getString("status"));
		assertEquals(List.of(four("403 FORBIDDEN"), four("403 FORBIDDEN"), four("401 UNAUTHENTICATED"),
				four("401 UNAUTHENTICATED")), answers);
		assertEquals(List.of("403 CSRF_INVALID", "403 CSRF_INVALID"), withoutToken);
		assertEquals(before, draftRows());
	}

	private static String four(String answer) {
		return String.join(" | ", answer, answer, answer, answer);
	}

	@Test
	@DisplayName("[content-import/R14-S6] A lesson has one queued or running draft, also against a double click")
	void aLessonHasOneQueuedOrRunningDraftAlsoAgainstADoubleClick() throws Exception {
		// given a ready two-page import and two lessons
		Desk a = desk("a@example.com", 2);
		UUID other = newLesson(a.teacher(), a.course());
		String post = draftPath(a.importId());
		String body = draftBody(a.course(), a.lesson(), "[1]");
		TestClient one = a.client().snapshot();
		TestClient two = a.client().snapshot();

		// when
		List<Response> parallel = Parallel.run(List.of(() -> one.post(post, body), () -> two.post(post, body)));
		String afterParallel = draftsAndJobs();
		String samePage = status(postDraft(a, a.lesson(), 1));
		String otherPage = status(postDraft(a, a.lesson(), 2));
		String otherLesson = status(postDraft(a, other, 2));

		// then
		assertEquals(List.of("202", "409 DRAFT_RUNNING"),
				parallel.stream().map(ImportDraftApiTest::status).sorted().toList());
		assertEquals("1 drafts, 1 jobs", afterParallel);
		assertAll(
				() -> assertEquals("409 DRAFT_RUNNING", samePage, "page 1 again"),
				() -> assertEquals("409 DRAFT_RUNNING", otherPage, "page 2"),
				() -> assertEquals("202", otherLesson, "page 2 into the other lesson"));
		assertEquals("2 drafts, 2 jobs", draftsAndJobs());
	}

	@Test
	@DisplayName("[content-import/R14-S7] A claimed page is refused and an unclaimed one runs again")
	void aClaimedPageIsRefusedAndAnUnclaimedOneRunsAgain() {
		// given drafts in which page 1 is done, 2 running, 3 pending, 4 failed with items and 5 failed with nothing,
		// and a lesson without an active draft
		Desk a = desk("a@example.com", 5);
		UUID running = newLesson(a.teacher(), a.course());
		UUID target = newLesson(a.teacher(), a.course());
		UUID first = createPart(a.teacher(), a.lesson(), "Page 1", 1);
		UUID fourth = createPart(a.teacher(), a.lesson(), "Page 4", 2);
		draft(a)
				.status("done")
				.pages(PageSpec.done(1, first, 1), PageSpec.failedKeeping(4, "LIBRARY_FULL", fourth, 1),
						PageSpec.failed(5, "LLM_TIMEOUT"))
				.insert();
		draft(a).into(running).status("running").pages(PageSpec.running(2), PageSpec.pending(3)).insert();

		// when
		List<String> answers = new ArrayList<>();
		for (int page = 1; page <= 4; page++) {
			answers.add(status(postDraft(a, target, page, 5)) + ", " + draftsAndJobs());
		}
		String alone = status(postDraft(a, target, 5));

		// then
		assertEquals(Collections.nCopies(4, "409 PAGE_ALREADY_DRAFTED, 2 drafts, 1 jobs"), answers);
		assertEquals("202", alone);
		assertEquals("3 drafts, 2 jobs", draftsAndJobs());
	}

	@Test
	@DisplayName("[content-import/R14-S8] One page cannot be queued for two lessons at once")
	void onePageCannotBeQueuedForTwoLessonsAtOnce() throws Exception {
		// given a ready import and two lessons
		Desk a = desk("a@example.com", 1);
		UUID other = newLesson(a.teacher(), a.course());
		String post = draftPath(a.importId());
		TestClient one = a.client().snapshot();
		TestClient two = a.client().snapshot();
		String intoFirst = draftBody(a.course(), a.lesson(), "[1]");
		String intoOther = draftBody(a.course(), other, "[1]");

		// when
		List<Response> parallel = Parallel
				.run(List.of(() -> one.post(post, intoFirst), () -> two.post(post, intoOther)));

		// then
		assertEquals(List.of("202", "409 PAGE_ALREADY_DRAFTED"),
				parallel.stream().map(ImportDraftApiTest::status).sorted().toList());
		assertEquals("1 drafts, 1 jobs", draftsAndJobs());
	}

	/** A list entry of these rows as the API gives it, with the time as an instant. */
	private Map<String, Object> entry(Draft draft, String status) {
		DraftRow row = draftRow(draft.id());
		return Map.of("draftId", row.id().toString(), "courseId", row.courseId().toString(), "lessonId",
				row.lessonId().toString(), "status", status, "createdAt", row.createdAt());
	}

	private static Map<String, Object> withInstant(Map<String, Object> entry) {
		Map<String, Object> copy = new LinkedHashMap<>(entry);
		copy.put("createdAt", Instant.parse((String) entry.get("createdAt")));
		return copy;
	}

	@Test
	@DisplayName("[content-import/R14-S9] The list shows the drafts newest first and the drafted pages")
	void theListShowsTheDraftsNewestFirstAndTheDraftedPages() {
		// given a done draft of page 3, a failed one of page 4 and a queued one of pages 2 and 1, an hour apart
		Desk a = desk("a@example.com", 4);
		UUID second = newLesson(a.teacher(), a.course());
		UUID third = newLesson(a.teacher(), a.course());
		UUID part = createPart(a.teacher(), a.lesson(), "Page 3", 1);
		Instant now = Instant.now(clock).truncatedTo(ChronoUnit.MILLIS);
		Draft failed = draft(a)
				.into(second)
				.status("failed")
				.createdAt(now.minus(Duration.ofHours(1)))
				.pages(PageSpec.failed(4, "LLM_TIMEOUT"))
				.insert();
		Draft queued = draft(a).into(third).createdAt(now).pages(PageSpec.pending(2), PageSpec.pending(1)).insert();
		Draft done = draft(a)
				.status("done")
				.createdAt(now.minus(Duration.ofHours(2)))
				.pages(PageSpec.done(3, part, 1))
				.insert();

		// when
		Response list = a.client().get(draftsPath(a.importId()));

		// then
		assertEquals("200", status(list), list.asString());
		assertEquals(Set.of("drafts", "draftedPages"), list.jsonPath().getMap("").keySet());
		List<Map<String, Object>> drafts = list.jsonPath().getList("drafts");
		assertEquals(List.of(entry(queued, "queued"), entry(failed, "failed"), entry(done, "done")),
				drafts.stream().map(ImportDraftApiTest::withInstant).toList());
		assertEquals(List.of(1, 2, 3), list.jsonPath().getList("draftedPages"));
	}

	@Test
	@DisplayName("[content-import/R14-S10] A page stays drafted after its part or lesson is deleted")
	void aPageStaysDraftedAfterItsPartOrLessonIsDeleted() {
		// given a done draft of page 1 into one lesson and of page 2 into another
		Desk a = desk("a@example.com", 2);
		UUID second = newLesson(a.teacher(), a.course());
		UUID third = newLesson(a.teacher(), a.course());
		UUID firstPart = createPart(a.teacher(), a.lesson(), "Page 1", 1);
		UUID secondPart = createPart(a.teacher(), second, "Page 2", 1);
		createItem(a.teacher(), firstPart, "theory", "{\"text\":\"" + TEXT_ONE + "\"}", 1);
		createItem(a.teacher(), secondPart, "theory", "{\"text\":\"" + TEXT_TWO + "\"}", 1);
		Instant now = Instant.now(clock);
		Draft one = draft(a)
				.status("done")
				.createdAt(now.minus(Duration.ofHours(1)))
				.pages(PageSpec.done(1, firstPart, 1))
				.insert();
		Draft two = draft(a).into(second).status("done").createdAt(now).pages(PageSpec.done(2, secondPart, 1)).insert();
		String lessons = "/api/teacher/courses/" + a.course() + "/lessons/";

		// when
		Response partGone = a.client()
				.deleteWithoutUrlEncoding(lessons + a.lesson() + "/parts/" + firstPart);
		Response lessonGone = a.client().deleteWithoutUrlEncoding(lessons + second);
		Response readOne = a.client().get(draftPath(a.importId(), one.id()));
		Response readTwo = a.client().get(draftPath(a.importId(), two.id()));
		Response list = a.client().get(draftsPath(a.importId()));
		List<String> posts = List.of(status(postDraft(a, third, 1)), status(postDraft(a, third, 2)));

		// then
		assertEquals(List.of("204", "204"), List.of(status(partGone), status(lessonGone)));
		assertEquals(draftView("done", done(1, firstPart, 1)), bodyOf(readOne));
		assertEquals(draftView("done", done(2, secondPart, 1)), bodyOf(readTwo));
		assertEquals("200", status(list), list.asString());
		assertEquals(List.of(two.id().toString(), one.id().toString()), list.jsonPath().getList("drafts.draftId"));
		assertEquals(List.of(1, 2), list.jsonPath().getList("draftedPages"));
		assertEquals(List.of("409 PAGE_ALREADY_DRAFTED", "409 PAGE_ALREADY_DRAFTED"), posts);
	}
}
