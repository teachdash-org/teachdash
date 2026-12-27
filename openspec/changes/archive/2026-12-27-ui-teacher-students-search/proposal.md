# Proposal

## Why

The teacher's Students page loads every page of the list (`listStudents`) and shows all students
at once, with no way to find one. The paged and searchable `GET /api/teacher/students` already
exists and the admin teachers page already has the search field, the pager and the URL state
(`web-admin-teachers` R6). Issue #327.

## What Changes

- `/teacher/students` gets a labelled search field and, above 20 matching students, a pager above
  and below the table, with `q` and `page` in the URL; 20 rows a page.
- A search with no match shows "Nothing found." and "Clear search". The empty list without a search
  keeps its empty state, with new copy naming the "Add student" button.
- The heading count is the matching total.
- A just-added student who is not on the shown page is looked up and shown first with "Just added"
  until the next search or page change, which ends every pin and "Just added" badge.
- A search or page change drops row alerts and the removal message; a link request that fails
  after it shows no alert.
- `web-teacher-students` R11 is new; R1, R3 and R7 are modified.
- `listStudents` stays for `AssignStudentDialog.tsx` and `HomeworkDialog.tsx` (the latter not named
  by the issue), `listTeachers` for `AdminTeacherPage.tsx`, and `frontend/src/api/pages.ts` stays.
- `.agents/design/design-code.md` and `index.md`: the lines on where search and paging ship also
  name this page (F11).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-teacher-students`: search and pager on the Students page (R11); R1, R3 and R7 made true for
  one page of students and for the new Tab stops.

## Clarifications

Unattended run. Questions, the spec and code gates and the archived tick are delegated to the main
agent. No tests gate (frontend change).

### Given

1. Issue text: a search with no match shows "Nothing found" with "Clear search"; the empty list
   without a search keeps today's empty state; `listStudents` stays for `AssignStudentDialog.tsx`,
   `listTeachers` for `AdminTeacherPage.tsx`, `frontend/src/api/pages.ts` stays; the Courses page
   does not change; teacher scoping at every level the change touches (constitution section 8).
2. Issue comment 2026-12-09: the `list-paging` R1 text should name the fields `q` matches (name or
   email, `TeacherListRepository.java:27-28`).
3. Issue comment 2026-12-25: `students.empty` says "the button above", but the header has two
   buttons, "Add several" and "Add student": name the button or use the plural, `en` and `ru`;
   update the tests that quote it.
4. The issue reserves R6, but R1-R10 exist on `main` at 9385e2d4f: the new requirement is R11.
   Check again before the spec-writer brief.
5. No design token, radius or shadow is added or changed (C5), no new dependency (C16). A part that
   needs one is left out and logged; the issue is not parked.
6. Reuse the admin teachers page's components and URL state, no redesign. Neutral UI copy in `en`
   and `ru`.
7. 2026-12-27: no open PR touches `web-teacher-students`, `list-paging`, `web-admin-teachers`,
   `StudentsPage` or `AdminTeachersPage`. #1311 and #1317 touch the i18n files. Check again before
   the spec-writer brief.
8. #1259 (same page) starts only after this PR is merged.

### Decided by the main agent on the engineer's delegation

- **D1 (a)** The visible no-match text is exactly "Nothing found." with a secondary "Clear search"
  button (the issue's Decisions write it). Alternatives: "Nothing found for “{{query}}”.", "No
  students match “{{query}}”.". Undo: a string. Engineer must look.
- **D2 (a)** `students.empty` is "No students yet. Use “Add student” above to add the first one."
  and its `ru` form of the researcher's table E. No test or spec quotes the old text literally.
- **D3 (a)** A new student missing from the shown page is fetched with `getStudent` and pinned first
  with "Just added" until the next search or page change. Up to 30 requests per reload after a bulk
  add. Alternative (b): no pin off the page. Engineer must look.
- **D4 (b)** A successful "Try again" puts focus on the h1 as today (R1-S4, R1-S5 stay), also after
  a failed search or page load. It differs from the admin page (search field). Routine.
- **D5 (a)** "Back: Students" keeps the bare `/teacher/students`.
- **D6 (a)** A search or page change drops the row alerts and the removal message. Alternative (c):
  keep all. Routine.
- **D7 (a)** "Homework waiting: n" in the header is hidden when a search shows no rows
  (`web-homework` R17 literally, no delta).
- **Confirmed**: the field shows in the empty, loading and error states; pagers only above 20
  results; the heading count is the matching total; old rows stay with `aria-busy`; "Clear search"
  focuses the field; the link box or notice stands above the list when its row is not shown.
- **O1** No `list-paging` delta (one layer per change). Engineer must look: a deviation from the
  issue's comment of 2026-12-09. No new issue. The text that was not applied (497 characters), for
  `list-paging` R1: "The admin's teachers and a teacher's students and courses SHALL take `page`
  (default 0), `size` (1 to 100, default 20) and `q`, and return `{items, total}`; `total` counts
  all matches. Bad `page` or `size` is 400 `VALIDATION_FAILED`. `q` is trimmed; blank is no filter;
  over 200 characters is 400 `TOO_LONG`; else a substring of name or email (course: title), ignoring
  case, ё equal to е, `%`, `_`, `\` literal. Ties are ordered by `id`; rows the caller may not list
  are never returned or counted."
- **O2** Reuse `useVocabularyList` with the small options; `AdminTeachersPage.tsx` is not touched.
- **O3** The new requirement is `web-teacher-students` R11 (`origin/main` checked 2026-12-27 at
  9385e2d4f: R1-R10). #1259 then takes R12 and R13.
- `listStudents` stays for `AssignStudentDialog.tsx` and also `HomeworkDialog.tsx:58`, which the
  issue does not name; the proposal says so.
- Changed existing tests are a run decision to log, unless they check less than the scenario: then
  stop and return `QUESTION`.

- Focus, when a reload drops a pinned row that holds it, goes to "Add student" (R11-S24).
- The count after a 404 removal is treated as after a 204: the row is gone either way (K6, F1,
  R11-S27).
- The rail's Students link ends the pin and the messages too, as any change of `q` or `page` does
  (K4, R11-S25).
- The `ru` form of D1 is «Ничего не найдено.».
- **F1** The count is lowered only for a row that is in the page's results (the response's
  `items`), and never below 0. A pinned row outside them leaves the count until the reload. This
  replaces the first form of K6, for a 204 and a 404 alike.
- **F3** Drop it: a row action that fails after a search or page change shows no alert over the new
  results (the reason of D6); a focused control keeps focus, and focus on `<body>` goes to the
  search field (F13). Engineer must look: the failure is then silent;
  the alternative is a named alert above the list.
- **F11** One task updates the "Search and paging ship on ..." sentence of
  `.agents/design/design-code.md` (Data table) and the matching row of `.agents/design/index.md`,
  those lines only: the source would otherwise name the wrong set of pages, and
  `.agents/design/index.md` ("Precedence") and the critic role ask for it. Engineer must look.
- **F12** `tasks.md` 2.1 names R11-S32 without listing a part of its cases (decided by the main
  agent on the engineer's delegation).
- **F13** After a late failed row action a focused control keeps focus and focus on `<body>` goes
  to the search field, browser Back included (R11-S33; decided by the main agent on the engineer's
  delegation).

- **T1** Existing tests changed in the code phase (run decisions; engineer must look). No assertion
  is dropped and no THEN of a scenario changes beyond the approved deltas.
  - `StudentsPage.test.tsx`, "A two-page student list shows every row": now shows one page and
    reaches the next through the pager, because the page no longer loads the full list (R1, R11).
  - `StudentsPage.test.tsx`, R3-S12 second run, and e2e `students.spec.ts`, R2-S1, R6-S2 and R7-S3:
    the Tab walk gains the search field (K1, R11-S15).
  - `StudentsBulk.test.tsx`, R10-S6 "Nothing added keeps the badges and the removal message": the
    mock lists the new students before the add is submitted, as the backend does; its 404 for a
    just created student would end the pin (K2).
  - e2e `studentsHomework.spec.ts`, `web-homework` R18-S3 and R18-S4: the Tab walks gain the search
    field, one step more to the last link (code-gate-reviewer F1).
  - `sessionEnded.test.tsx`, `web-auth` R6-S6 "A sending page whose query string changed is restored
    with the latest one": the mock answers the students list with a row and `total` 21, so that
    `?page=2` exists. With an empty list the page rightly corrects the address (R11-S12). The
    assertion on the address stays (code-gate-reviewer F2).

- **T2** Findings of code-gate-reviewer round 2. F8 ("Try again" that leaves with the focus) is fixed
  here although it has the class of the closed F3. `openspec/workflow.md`: "When a re-review opens a
  finding whose `class` equals the `class` of a finding an earlier round of the same role closed, the
  orchestrator stops fix rounds for that class". Reason: F8 is not in the fix of F3 but in 51a10ba54,
  code first reviewed in that round, and it breaks R11 on the page of this change. It is the last fix
  round for this class. Engineer must look.
  - F10 (a row that a plain re-read drops) and F11 (3 s for one `findByText` of R11-S5, same
    assertion) are taken in the same round.
  - F9 (the same loss on the dictionaries and the import list) is older and outside this page: filed
    as #1348.
  - F12 of round 3 (low: after the F8 fix a "Try again" whose answer is past the end skips the h1) is
    a regression of that fix against D4 and R11-S20, with a class of its own: fixed here, and the
    diff is read at the gate check in place of another review round.
- **T3** Merge of `main` with #1081: the held focus of the hook is on for the dictionaries and the
  import list and off for this page only. Engineer must look.

### Decided by the orchestrator in the unattended run, under the same delegation

- **K1** Deltas, all in `web-teacher-students`: ADDED R11; MODIFIED R1 (its text says "the
  teacher's students": now one page of them; S4 and S5 unchanged); MODIFIED R3 (S12, second run:
  "the first stop from Add student is Zoe's Dictionary" becomes false; the text may name the search
  and page change among what clears a message); MODIFIED R7 (S3: "the stops are ..." from "Add
  student" becomes false). Each copied whole from `main`, scenario IDs kept, only what became false
  changed. R2-S1 and R6-S2 say that Tab "reaches" the row's controls, which stays literally true
  with stops between; one line in R11 says that the search field, and the top pager's enabled
  buttons when shown, come before the first row. No other requirement is modified.
- **K2** A lookup of a pinned student that fails (server error, malformed, 404) leaves no pin and no
  alert, never fails or delays the list; the link box or notice then stands above the list; 401 goes
  to the session-ended flow (admin R2-S18, S22). With several pins each stands alone: one failed
  lookup drops only its own student.
- **K3** Lookups go only for pinned ids absent from the list response, and are repeated on a reload
  while the pin lasts. An answer that arrives after a search or page change is ignored (admin
  R2-S21). An add does not change the URL, the search or the page (admin R2-S15).
- **K4** The pin and the messages end on a search, a pager press, and Back or Forward to another
  view. The page's own correction of the URL (a page past the end) is not such a change: the success
  message of a removal that emptied the last page stays, and so do the pins.
- **K5** The heading count is the response's `total`; a pin is not added to it. With a pinned row
  over a search without a match the row is shown and "Nothing found." is not.
- **K6** (corrected by F1) After a 204 or a 404 the count is `total` minus 1 before the reload
  answers (R5-S4) only for a row in the page's `items`, never below 0; for a pinned row outside
  them it stays; the reload then brings the server's number.
- **K7** The status region says "Nothing found" and "N students found" with the `ru` plurals of
  table E; the visible text is D1.
- **K8** A corrected address (R8) also updates a pinned copy; a row that leaves the search on the
  reload leaves its notice above the list.
- **K9** Scenarios of `web-admin-teachers` R6 that apply unchanged are carried as grouped scenarios
  by the researcher's list D, each saying what differs here (D1, D4: h1 and not the field after a
  retry). The page names, texts and the endpoint are the students' ones.
- **K10** Boundaries of F3: a failure of "Send again" stays inside its notice (R6), which stays on
  the page above the list (R11-S28); a failure inside an open dialog (add, "Change email") stays in
  that dialog; a 401 still goes to the session-ended flow (`web-auth` R6), and a failure that
  reloads the list today still reloads it; a success that answers after the change still shows its
  link box or notice, above the list while the row is not shown; `refocusId` or its equivalent is
  cleared, so a later view that lists the student again takes no focus. A focused control keeps
  focus and focus on `<body>` goes to the search field (F13).

## Research

One angle, one `frontend-researcher`: what the Students page needs to take over the search and
pager of the admin teachers page (reuse, API client, interplay with the page's features, which
admin R6 scenarios apply, copy, the `list-paging` text, size, visual plan, #1259).

Conclusion: `useVocabularyList` already holds the admin R6 rules as a hook; no new token or
component is needed; the endpoint takes `page`, `size` and `q`, matches name or email and scopes
`items` and `total` to the teacher. The work is in the full-list assumptions (the pinned row, the
last row of a page, the count, Tab order). The `list-paging` text edit cannot ride in a frontend
change (O1).

## Out of scope

- Backend changes, `list-paging` (O1), `web-homework`, `web-vocabulary` (D5).
- The admin teachers page, the Courses page, and the two dialogs that use `listStudents`.
- #1259: no new row action or dialog and none of its focus or disabled rules.

## Impact

`frontend/`: `api/teacherStudents.ts`, `pages/useVocabularyList.ts`, `pages/StudentsPage.tsx`, the
`en` and `ru` resources, Vitest and Playwright tests of the Students page. `.agents/design/`: the
two lines of F11. No API, database or dependency change.
