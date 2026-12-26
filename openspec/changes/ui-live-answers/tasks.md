# Tasks

Frontend only: no "Failing tests" section and no tests gate. Each Vitest or Playwright test title that proves a scenario starts with its `[<scenario ID>]`. A slice runs only its own Vitest files and `scripts/frontend-files <check|format|test>` on its changed files. No agent runs e2e. Every new test is proven able to fail: break the code it covers, see it fail for that reason, restore, and name the break in the report. `web-live-lesson` is already in `FRONTEND_CAPABILITIES`. Scenario IDs below are short for `web-live-lesson/R<n>-S<m>`; paths are under `frontend/src/` unless said; see design.md "Decisions" and "UI design".

## 1. Shared pieces and extraction, no visible change

- [x] 1.1 Add the optional props of design.md "Components and slots": `detail` on `ui/StateList`, the counts option on `ui/ProgressCounts`, the heading level on `ui/Section` and `ui/AnswerResultItem` (level 4 look included), `itemExtra(item, partId)` on `pages/LessonParts` and `extra` on `ui/LessonItemView` and `ui/LessonItem`; verify each in its own component test (given and not given), with the existing tests passing unedited.
- [x] 1.2 Extract `pages/AnswerList.tsx` from `pages/StudentResultsPage.tsx` (design.md "Extraction"), the scrolling element given by the host. Proven by `StudentResultsPage.test.tsx`, `StudentResultsReview.test.tsx`, `StudentResultsPageAttempts.test.tsx` and `useStudentResults.test.tsx` passing with no edit, and one new test that a given scroll box, not the window, keeps the acted row in place.

## 2. The answers store

- [x] 2.1 Add `pages/useLiveAnswers.ts` (design.md "The answers store" and "New answers and the announcement") with `pages/useLiveAnswers.test.tsx` under fake timers: start condition, coalescing, the limit of 4, the head of the queue, the 20 s timeout and a late answer, `reread` resolving on a read that started after the call, names of new answers (kept through the first load), end and unmount, the 404 check shared by several reads and what a waiting `reread` resolves on each of its results, `reread` of a departed student, the panel's "Try again" as a `reread` (also after the end). The page is not wired yet.

## 3. Counters and rows (R7)

- [x] 3.1 Add the `live.answers` keys to `i18n/en.json` and `i18n/ru.json` (design.md "Copy"); verify that the i18n parity tests and `copyRules.test.ts` pass unedited.
- [x] 3.2 Add the counting function, `ui/LiveItemTools.tsx`, the third block of `ui/LiveParticipants.tsx` (without what "Answers" opens) and wire the store into `pages/LiveTeacherPage.tsx` with `state`, `onLost`, `onRestored`, the session check of a 404 and the ended abort. Add the default answer routes of design.md "Existing tests and e2e specs that change" to `pages/LiveTeacherPage.test.tsx`. Verify with `pages/LiveTeacherAnswers.test.tsx`: R7-S1 to R7-S9, R8-S1, R8-S2, R8-S9, R8-S12, R9-S7, R9-S9; and `pages/LiveTeacherPage.test.tsx`.

## 4. Events and the announcement (R8)

- [x] 4.1 Add the `answer-saved` handler and the answer region (`ui/LiveHead.tsx` optional prop), and update the `statuses()` expectations of `pages/LiveTeacherPage.test.tsx`; verify in `pages/LiveTeacherAnswers.test.tsx`: R8-S3 to R8-S8, R8-S10, R8-S11, R8-S13, R8-S14; and that `StudentLivePage.test.tsx` passes unedited.

## 5. The participant's answers (R9)

- [x] 5.1 Add `pages/LiveStudentAnswers.tsx` with the selection, `AnswerList` with part headings (design.md "Grouping in the panel", scroll box from 59rem), the panel's loading, empty and failed states and the focus rules of D-focus, the row swaps included; verify in `pages/LiveTeacherAnswers.test.tsx`: R9-S1 to R9-S6, R9-S8, R9-S14, R9-S17, R9-S19.

## 6. Leaving, the end and a participant who leaves (R3, R9)

- [x] 6.1 Add the discard guard on every way out, the latched kept panel at the end and on a participant leaving, the neutral banner and the announcement of a leave, the `reread` of a departed student and the focus on the `h1` when the dialog's opener is gone; verify in the same file: R9-S10, R9-S11, R9-S12, R9-S13, R9-S15, R9-S18, R9-S20, R3-S15, R3-S16, R3-S17; and that the R3 tests of `pages/LiveTeacherPage.test.tsx` still pass.

## 7. E2e and verification

- [x] 7.1 Add two tests to `frontend/e2e/liveLesson.spec.ts`, editing none: `[web-live-lesson/R7-S10]` (360 px, `ru`, long Cyrillic name, answered free-text item, no side scroll on the list, the detail and the editor) and `[web-live-lesson/R9-S16]` (session through the API, wait for "Answered: 0 of 1", answer through the student's API, wait for "Answered: 1 of 1", open and mark by keyboard with `.focus()` and Enter). Own users, each step waits for the state it reads, no macOS font or focus behaviour, all 3 projects. Verify with `scripts/frontend-files check` and one more reading; the first run is on `main`.
- [x] 7.2 Take the final shots of design.md "Shot list" (1 to 11), after the stack build has exited successfully.
- [x] 7.3 Put the live-check block (design.md "Live-check items") in the PR, with the departures to check: "Answered: n of m" for the issue's "n/m", and the change of R3.
- [x] 7.4 Compare the scenarios with what was built (spec corrections in one commit) and check that R7-S1 to S10, R8-S1 to S14, R9-S1 to S20 and R3-S1 to S17 each have a test.
- [x] 7.5 Run `scripts/full-build` once, before the code gate request. Ran on `e458a179a`: checks, coverage and bridge green; not green on this Mac: the backend group (no Java runtime) and 2 tests of `MoveItem.test.tsx`, a file this change does not touch (5 s timeouts under load; the same file fails on `main` on the same machine). CI ran the backend and Vitest groups green on that commit.

## Workflow follow-up

- Code review and visual review, then the code gate.
- Archive in the same PR (update the Purpose of `web-live-lesson`: the teacher's page now shows the students' answers), then mark the PR ready for the final code owner review.
