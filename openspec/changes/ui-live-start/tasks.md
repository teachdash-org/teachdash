# Tasks

Frontend only: no "Failing tests" section and no tests gate. A Vitest or Playwright test of a scenario has its `[<scenario ID>]` at the start of the title. A slice runs only the Vitest files it wrote or changed and `scripts/frontend-files <check|format|test>` on its files. No agent runs e2e; each new or changed e2e test is read once more before the code gate (it waits for the state it reads, uses no macOS font or focus behaviour, works on all 3 projects). Every new or changed Vitest test is proven able to fail: break the code it covers, see it fail for the right reason, restore it, and name the break and the failure in the report. A changed existing test is only an addition or an exact list or count update. Scenario IDs below are short: `R1-S<n>` and `R15-S<n>` are of `web-live-lesson`. Paths are under `frontend/`. `~` is an approximate line. All capabilities used are already in `FRONTEND_CAPABILITIES`.

`E204` below is the fake-backend entry `'teacher/live-sessions/current': () => new Response(null, { status: 204 })`.

## 1. Shared pieces

- [x] 1.1 Add `startLiveSession` and `getCurrentLiveSession` to `src/api/liveSessions.ts`, sharing the shape check (design.md "Components"); verify in `src/api/liveSessions.test.ts`: path, method and body; 204 gives null with no body read; a wrong shape is rejected.
- [x] 1.2 Give `src/pages/usePolling.ts` the options `{ intervalMs, now }`; verify with cases added to the existing `src/pages/usePolling.test.tsx` (its tests stay unchanged), with fake timers: the defaults (first read after 3 s, none on `focus`), `now` (at mount, on focus, not while hidden, one at a time), the interval after each answer.
- [x] 1.3 Add the keys of design.md "Copy" to `en.json` and `ru.json` inside `live`; add `live.start.starting` and `live.start.opening` to `BUSY_KEYS` in `src/i18n/busyLabels.test.ts`; verify it, the i18n parity tests and `copyRules.test.ts`.

## 2. The banner on `/teacher` (R15)

- [x] 2.1 Add `src/ui/LiveSessionBanner` and the poll in `src/pages/CoursesPage.tsx` (declared after the list load, 10 s abort, silent failures other than the client's 401 and 403 handling, focus to the `h1` when the banner goes with its link focused; the first request is sent synchronously in the mount effect; a 204 body is never parsed); verify in a new `src/pages/CoursesPageLive.test.tsx` through `App`: R15-S1, S2, S3, S4, S5, S6, S7, S8, S9, S10, S11, S12, S13, S14.
- [x] 2.2 Fake backends that answer 401 to an unknown url would end the session on the poll. Add `E204` in each and verify each file passes:
  - (1) `src/frame.test.tsx` `backend()` ~70-95, in `all`;
  - (2) `src/languageSwitch.test.tsx` `backend` ~62-88 (used by `web-client/R20-S1` ~104);
  - (3) `src/moreMenu.test.tsx` `backend` ~110-135 (`[web-client/R47-S4]` ~338);
  - (4) `src/auth/sessionEnded.test.tsx` `backend` ~48-66: before the fallback, that url answers 204 (`[web-auth/R6-S1]` to `R6-S4`, ~103-153);
  - (5) `src/pages/PracticePage.test.tsx` ~78-100 (`[web-vocabulary/R6-S1]` ~133);
  - (6) `src/pages/VocabularyPage.test.tsx` ~100-145 (`[web-vocabulary/R1-S1]` ~236; timing dependent, add it anyway).
- [x] 2.3 The new always-rendered status region; verify each file passes:
  - (7) `src/pages/CoursesPage.test.tsx`: in `[web-content-structure/R2-S2]` (~521), "A course created before the first list answers is not overwritten by the late answer" (~550) and `[web-content-structure/R3-S2]` (~892), `expect(screen.getByRole('status').textContent).toBe(<message>)` matches two regions and becomes `expect(statusTexts()).toEqual([<the same message>])` (`src/test-status.ts`, same strength);
  - (8) same file, `[web-client/R31-S7]` ~1037-1039: `expect(before).toHaveLength(1)` becomes 2, and the success region is taken by DOM order (the second: the banner's region stands before the content);
  - (9) `src/App.test.tsx` `[web-client/R31-S4]` ~235-258: queue one 204 after the `{items, total}` answer, `toHaveBeenCalledTimes(3)` becomes 4, and the comment "the check, then the Courses page's list" also names the live-session read.
- [x] 2.4 Verify `src/styles/cssRules.test.ts` (do not use `fullWidth`: its list of users is exact), `src/ui/icons.test.tsx` and `scripts/check-design-tokens.mjs` pass with no edit.

## 3. The head button and the list (R1)

- [x] 3.1 Add the head button to `src/pages/LessonPage.tsx` (row and `UnseenActions`, the ignored press, the unsaved work, `closeDialogs`, `anyDialog`) and `src/pages/StartLiveDialog.tsx` as a shell that opens and closes; verify in a new `src/pages/StartLiveDialog.test.tsx` through `App`: R1-S1, S2, S3, S4, S20.
- [x] 3.2 Update `src/pages/LessonPage.test.tsx` and verify it passes:
  - (10) `[web-content-items/R21-S1]` ~5838, the list of the head row's `textContent` (~5853-5858): append `'Start live lesson'`;
  - (11) `[web-content-items/R21-S2]` ~5868: the string at ~5939, `'RenamePreviewSelectImport from a file'`, gets `Start live lesson` appended;
  - (12) `[web-content-items/R21-S3]` ~5950: add `index(start) === index(importLink) + 1` and change the skip link's line (~5970) to `index(skip) === index(start) + 1`.
- [x] 3.3 Edit the e2e specs for the head button (not run):
  - (13) `e2e/lessonMarks.spec.ts` `[web-content-structure/R20-S24]` ~1523: in the three exact lists (~1578 at 1280, ~1593 at 1024, ~1634 at 360) add `'Start live lesson'` after `'Import from a file'`;
  - (14) same file, `[web-content-structure/R20-S25]` (`ru`) ~1644: the head row's button count (~1686) `toBe(2)` becomes 3, and its comment names the third;
  - (15) `e2e/partsPhone.spec.ts` `[web-content-structure/R9-S15]` ~165-188: add `ru.live.start.action` after `ru.imports.entry`;
  - (16) `e2e/lessonPreview.spec.ts` `[web-content-items/R21-S3]` ~603: a stop for "Start live lesson" before the skip link, and the same stop in the Shift+Tab chain;
  - (17) `e2e/items.spec.ts` `[web-content-items/R14-S1]` ~8961, at ~8978-9001: one more Tab onto "Start live lesson" between "Import from a file" and the skip link;
  - (18) `e2e/itemDraft.spec.ts` `[web-content-items/R14-S9]` ~193, at ~212-228: the same extra Tab;
  - (19) `e2e/homeworkSelect.spec.ts` `[web-homework/R1-S13]` `labels` ~170-178: add `copy.live.start.action`.
- [ ] 3.4 Add `src/ui/StudentPickList` and the list of the dialog (load, retry, 404, ticks, limit, no students, all closed, nothing ticked, opening access; the 10 s abort of the re-read, design.md "State and races", "Focus"); verify in `StartLiveDialog.test.tsx`: R1-S5, S6, S7, S8, S9, S10, S11, S12, S13, S14, S15, S33.

## 4. Starting (R1)

- [ ] 4.1 Add the start and its outcomes (201, double press, pending, page left, 404, `LESSON_NOT_OPEN`, a failed re-read, `LIVE_SESSION_ACTIVE`, lost answer, other failure, the 10 s abort of the re-read and of `current`, an empty re-read) and the Russian texts; verify in `StartLiveDialog.test.tsx`: R1-S16, S17, S18, S19, S21, S22, S23, S24, S25, S26, S27, S28, S29, S32. Verify `src/confirmationDialogs.test.tsx` passes with no edit (the start dialog is a form dialog).

## 5. E2e and heights

- [ ] 5.1 Add to `e2e/liveLesson.spec.ts`, keeping its API start for the existing tests: R1-S30 (360 px, a long Cyrillic name, a closed student, no side scroll of the page, the dialog or the list, the name inside the window) and R1-S31 (start with the button by keyboard on the real stack, the live page, then the banner on `/teacher` and its link; focus moved with `.focus()`), with a fixture that reads the current session and ends it also after a failure. Verify with `scripts/frontend-files check` and one more reading; the first run is on `main`.
- [ ] 5.2 Measure in the local stack, at each test's own window size and page state, with no e2e run, whether the third head row (about 48 to 56 px) still leaves what the test needs: `e2e/items.spec.ts` `[web-content-structure/R9-S49]` "At the ends of the document..." ~1621 (1280x1100, a row of the second part wholly in view at scroll 0), `[web-content-structure/R9-S38]` ~1362 (1280x1000, rows clicked at scroll 0), `e2e/parts.spec.ts` `[web-content-structure/R9-S41]` ~867 (1280x1200, the page does not scroll). Where it does not fit, grow only that window height by the measured row, every assertion kept, and log it in the PR as a changed existing test for a fresh reviewer. Verify with the measured numbers in the report, for all three.
- [ ] 5.3 Read `e2e/statusRegions.spec.ts` (`web-client` R31-S9: the empty region takes no space and is not `display: none`) and `e2e/studentResults.spec.ts` ~342-430 (`events.slice(0, 3)` and a late poll answer of the `/teacher` page before) against the built code; verify by naming in the report that neither needs an edit, or the edit made (additions only).

## 6. Verification

- [ ] 6.1 Compare the scenarios with what was built (spec corrections in one commit), check that each of R1-S1..S33 and R15-S1..S14 has a test, and that each new or changed Vitest test has its break named in a report.
- [ ] 6.2 Run `scripts/full-build` once, before the code gate request; it is green, the scenario coverage check included.
- [ ] 6.3 Put the replacement sentence of the design.md section `Design code, "Outline head"` word for word in the PR block "Decisions to check" (`.agents/design/` is not edited); verify by reading the block back.

## Workflow follow-up

- Code review and visual review, then the code gate.
- Archive in the same PR (update the Purpose of `web-live-lesson`), then mark the PR ready for the final code owner review.
- This PR closes #504.
