# Tasks

Frontend only: no "Failing tests" section and no tests gate. This is PR 1 of 2 of #505: the banner and poll (R4) and the existing tests they change come in PR 2 `ui-live-student-banner`, and #505 stays open until PR 2 is merged.

Each Vitest or Playwright test title starts with its `[<scenario ID>]`. A slice runs only its own tests and `scripts/frontend-files <check|format|test>` on its changed files. No agent runs e2e. Every new test is proven able to fail: break the code it covers, see it fail for that reason, restore, and name the break in the report. No existing test is edited, only added to. Keep out of `ui/AnswerFrame.tsx`, `api/studentLessons.ts`, `ui/RestartDialog.tsx` and `pages/StudentLessonPage.test.tsx` (PR #1141). One exception: the optional prop of `ui/AnswerFrame.tsx` for R6-S14 (design.md "Components"), away from the lines PR #1141 changes. `web-live-lesson` and `web-translate` are already in `FRONTEND_CAPABILITIES`. Scenario IDs `R5-S*` and `R6-S*` are of `web-live-lesson`. Paths are under `frontend/src/` unless said; see design.md "Decisions" and "UI design".

## 1. Extraction, no behaviour change

- [x] 1.1 Move the load, retry, reload, report, probe, recheck, not-available and course lookup of `pages/StudentLessonPage.tsx` into `pages/useStudentLesson.ts` (it takes null ids and loads nothing), and the item render, sections and `TranslateProvider` into `pages/StudentLessonParts.tsx`. Proven by these tests passing with no edit: `pages/StudentLessonPage.test.tsx`, `pages/translate.test.tsx`, `items/*/StudentPage.test.tsx` (and `e2e/studentLesson.spec.ts`, `e2e/studentVerdict.spec.ts`, `e2e/translate.spec.ts`, which run on `main`).

## 2. The live page (R5)

- [x] 2.1 Add `StudentLiveSession` and `getStudentLiveSession` to `api/liveSessions.ts` (field by field, shape check, 204 null); add to `api/liveSessions.test.ts`: the path, 204, a wrong shape rejected, no `participants` in the result (R5-S4).
- [x] 2.2 Add the keys `live.none`, `live.teacherConnected`, `live.teacherNotConnected`, `live.unsent`, `live.reviewed` to `i18n/en.json` and `i18n/ru.json` (design.md "Copy"); verify that the i18n parity tests and `copyRules.test.ts` pass unedited.
- [x] 2.3 Add the route in `App.tsx` and `pages/StudentLivePage.tsx` with the session read states, the stream, presence, the lesson through `useStudentLesson` and `StudentLessonParts`, and the re-read of a foreign session before adoption; verify with `pages/StudentLivePage.test.tsx`: R5-S1 to R5-S14 and R5-S17.

## 3. Connection, end and re-reads (R6)

- [x] 3.1 Add the lost and restored regions, the latched ended state with read-only lesson, the unsent sentence, the 404 paths (the shared hook keeps the loaded lesson, the live `probe` answers `failed`), the failed reload, the end before the lesson has loaded and the focus rule at the end in `pages/StudentLivePage.tsx` and `pages/useStudentLesson.ts`; verify in `pages/StudentLivePage.test.tsx` with `FakeEventSource` and fake timers: R5-S16, R6-S1 to R6-S8 (without the re-reads of R6-S2 and R6-S4), R6-S18, R6-S21 and R6-S23. The tests of 1.1 still pass unedited.
- [x] 3.2 Add the re-reads (`refreshAnswers`, debounce, one at a time, 10 s abort, older read dropped, order against loads, the optional `onRead` and `onRemove` of `StudentLessonParts` that the lesson page does not pass, remount only after a failed first read), the focus after an applied read and the one page message with the review and reset announcements; verify in the same file: R6-S9 to R6-S17, R6-S19, R6-S20, R6-S22, R6-S24 and the re-reads of R6-S2 and R6-S4. The tests of 1.1 still pass unedited.

## 4. Translate and word list on the live page

- [x] 4.1 Verify `[web-translate/R1-S26]` in `pages/StudentLivePage.test.tsx`: the `courseId` and `lessonId` of the session read and the `itemId` of the item, in the translate and the add request.
- [x] 4.2 Verify `[web-live-lesson/R5-S18]` in the same file: "Add" of a word list posts to the item of the session's course and lesson.

## 5. E2e and verification

- [x] 5.1 Add one test `[web-live-lesson/R5-S15]` to `frontend/e2e/liveLesson.spec.ts`; the tests in that file stay unedited. Own users (`seedStudent` with a free-text item, as a verdict on an auto-checked item is refused), start with the `startLive` fixture, wait for the Home course list, `/student/live` by url, wait for "Teacher not connected", type, send by keyboard (Enter on the focused "Send"), wait for "Waiting for the teacher", `teacherReview`, end through the API, set 360 px and check no side scroll. Read it once more: it waits for the state it reads, depends on no macOS font or focus and works on all 3 projects (rules 7 and 11 of the run). It is not run; the first run is on `main`.
- [x] 5.2 Take the final shots of design.md "Shot list", after the stack build has exited successfully.
- [x] 5.3 Put the live-check block (design.md "Live-check items") in the PR.
- [x] 5.4 Compare the scenarios with what was built (spec corrections in one commit) and check that R5-S1..S18, R6-S1..S24 and `web-translate/R1-S26` each have a test.
- [x] 5.5 Run `scripts/full-build` once, before the code gate request; green, the scenario coverage check included. Result: the last run (88784a4ec) had one failure, `StartLiveDialog.test.tsx` web-live-lesson/R1-S2, a missing wait in a test of #1182 that is issue #1193 and gets its own PR; the file passes alone, and the Vitest jobs of CI decide for this head.
- [x] 5.6 Put the "Decisions to check" block (design.md) in the PR, saying it is PR 1 of 2: the main agent reopens #505 after the merge, although the PR template writes "Closes #505".

## Workflow follow-up

- Code review and visual review, then the code gate.
- Archive in the same PR: sync the deltas and update the Purpose of `web-live-lesson` (it now also gives the student a page of a running live lesson); then mark the PR ready for the final code owner review.
- After the merge the main agent reopens #505 for PR 2 (`ui-live-student-banner`).
