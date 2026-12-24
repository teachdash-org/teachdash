# Proposal

## Why

The backend already returns the result counts per lesson and for the whole course (answers R17 for the teacher, R18 for the student), but no page shows them. The teacher cannot see how a student is doing without opening every lesson's results, and the student cannot see own progress. Issue #485.

## Clarifications

Engineer's decisions (his answer of 2026-12-23, "Всё по рекомендациям", to the main agent's batch):

1. The result word is "Not correct" / «Неверно» everywhere, the counts included. The issue's "not quite" wording is not taken, and no existing string or test changes for that word. The four counts are: correct, not correct, waiting for the teacher, not answered.
2. No new dependency and no token change is expected.

Decided by the orchestrator on the engineer's delegation (unattended run), option easiest to undo, after the frontend-researcher's options:

- RD1. Teacher row: the counts stand in the existing detail line of the row under the title (one `DataTable.module.css` rule). No new column, because it would change the column headers of web-course-students R3-S1.
- RD2. Student row: the counts are a sibling line inside the `<li>` under the link, through a new optional `counts` prop of `ShortLinkStatusRow`. The link's accessible name stays as web-student-content R2-S1 says.
- RD3. Look: quiet inline items (the existing icons `right`, `wrong`, `clock`, `todo`; a muted word; a strong number), in the order correct, not correct, waiting, not answered; row counts at `--text-small`, the total at `--text-base`.
- RD4. Content: all four counts are always shown, zeros included. A lesson with `answerable` 0 shows no counts on either page. The total is hidden when `total.answerable` is 0. The teacher sees the counts of closed lessons too (answers R17).
- RD5. Total: a plain line, no box. Teacher: "Total for the course" / «Итого по курсу» after the `h1`, before the status line. Student: "Total for open lessons" / «Итого по открытым урокам» in the intro block before the list.
- RD6. States: the progress GET runs in its own non-blocking effect beside the list request. While it runs, a muted "Loading progress…" line stands in the total's slot. Any failure (404 included) shows `ErrorWithRetry` ("The progress could not be loaded.", secondary "Try again") in the total's slot, and the rows stay usable. Retry focus follows the existing `focusUnmoved` pattern.
- RD7. Accessibility: the counts are a `<ul>`; the icon is `aria-hidden`; word and number read as "Correct 5"; the counts are not tab stops; the tab order of web-course-students R3, R4 and web-student-content R2 is unchanged.
- RD8. Copy: reuse `studentLesson.result.correct`, `.wrong`, `.unchecked`; one new word "Not answered" / «Без ответа»; new keys under `courseProgress.*`.
- RD9. The "Not answered" icon is the existing `todo` icon in the muted colour.
- RD10. The list's "Try again" also requests progress again.
- RD11. Counts are shown only for lesson ids present in both the list answer and the progress answer.
- RD12. Counts do not refresh after the teacher's Open or Close press (they do not depend on it).
- RD13. **Engineer must look.** The mocks of `StudentLessonsPage.test.tsx` and `StudentCoursePage.test.tsx` get a progress route, because the pages now make a second GET (the first mock answers unknown URLs 500, the second 401). This is an existing-test change; no assertion is removed and no THEN is changed.
- RD14. **Engineer must look.** The two progress GETs keep the default session handling of `apiRequest` (401 ends the session, 403 as for the other calls), as every other GET of these pages.
- RD15. **Engineer must look.** One change across two pages and two capabilities (above the one-page limit of a frontend change), kept because the issue defines one feature and reserves R11 to R13; a split would break the numbers.
- RD16. Routine: a course whose lessons are all theory shows no total and no counts (as RD4).
- RD17. Routine: the design-code line about the counts line is not added in this change; it was sent as a point on issue #816.
- RD18. **Engineer must look.** Decided by the orchestrator on the engineer's delegation (unattended run, code phase): the existing e2e `frontend/e2e/studentLesson.spec.ts` tests R2-S1 and R2-S2 select the lesson rows as the list's direct children (`list.locator(':scope > li')` instead of `list.getByRole('listitem')`, 4 lines), because the counts list of R12-S1 adds nested list items to an open row; every assertion and expected value is unchanged. Undo: revert commit 7d288fd1 (and drop the nested counts list).
- RD19. **Engineer must look.** Decided by the orchestrator on the engineer's delegation (unattended run, code phase): the mocks of `CabinetPage.test.tsx`, `StudentLessonPage.test.tsx` and `StudentResultsPage.test.tsx` (tests web-client/R49-S2 to S4, which render the two pages) get a default progress route answering empty lessons and zero totals, as RD13; the unknown URL answered 401 ended the session. Insertions only; no assertion, THEN or expected value changed. Undo: revert commit c145c542.
- RD20. **Engineer must look.** Decided by the orchestrator on the engineer's delegation (unattended run, code phase): the existing e2e `frontend/e2e/studentResults.spec.ts` test web-course-students/R5-S3 waits for the row's counts list (R11) before it reads the table text it compares after the modified click, because the non-blocking progress answer adds the counts to the table after the rows show (the test failed in two full runs). One wait added; no assertion, THEN or expected value changed. Undo: revert commit f8563387.

Scope note: the issue defines the scope as one feature, the same counts on the teacher's lesson list and on the student's lesson list, so both pages are in one change (two capabilities, three requirements). The progress request is sent in the same moment as the lessons request, and its states are shown only while the list is shown.

## Research

- Researcher (code facts): both endpoints exist on main with the field names of answers R17 and R18; no frontend client exists; both pages load their list with `useEffect` and a load sequence; `StudentCoursePage` already has one non-blocking request (the title lookup); the two page tests need a progress route in their mocks; the result words exist in the i18n files, only "Not answered" is new. Recommendation: own non-blocking effect and a new `api/progress.ts`.
- `frontend-researcher` 1 (`.agents/reports/ui-progress-overview/frontend-researcher-1.md`): where the counts stand on each page, their look, the total, the states and the accessibility structure; options and recommendations are the basis of RD1 to RD12. No new token and no new dependency; one new `src/ui` component.

## What Changes

- The teacher's page of one student's lessons shows, under each lesson title, the four counts of that student, and above the table the total for the course.
- The student's lesson list of a course shows, under each open lesson's link, the four counts, and above the list the total for the open lessons.
- Loading, failure and retry of the progress request have their own states in the place of the total; the lists work during and after them.
- The two pages keep their content, order and links; both read in Russian, fit a phone and work by keyboard.
- New client `api/progress.ts` for the two GETs; new `src/ui` component for the counts; i18n keys in `en` and `ru`.

## Out of scope

- Backend: the endpoints exist (answers R17, R18).
- A refresh of the counts after Open or Close, or after the student answers on another page (RD12).
- A progress column, a chart, a percentage, a link from a count to the results.
- The course list on the student's Home and the teacher's course page.
- StudentLessonPage and the result views.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-course-students`: ADDED R11 (the teacher's counts on the student's lessons page). Nothing is modified.
- `web-student-content`: ADDED R12 (the student's counts on the lesson list) and R13 (Russian, phones and keyboard for both pages). Nothing is modified. Other open PRs modify R1, R2 and R4 of `web-student-content` and R1 of `web-course-students`; these requirements are new, so there is no overlap.

The numbers R11, R12, R13 are reserved by the issue, although R7 to R10 of `web-course-students` and R6 to R10 of `web-student-content` are not yet on main.

## Impact

`frontend/src/`: new `api/progress.ts`, new `ui/ProgressCounts`, new `ui/ProgressTotal`, `ui/DataTable.module.css`, `ui/Page.module.css`, `ui/ShortLinkList`, `pages/StudentLessonsPage.tsx`, `pages/StudentCoursePage.tsx`, `i18n/en.json`, `i18n/ru.json`, and the tests of both pages. No backend, dependency, token or migration change.
