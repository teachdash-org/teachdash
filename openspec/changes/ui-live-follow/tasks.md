# Tasks

Frontend only: no "Failing tests" section and no tests gate. Each Vitest or Playwright test title starts with its `[<scenario ID>]`. A slice runs only its own tests and `scripts/frontend-files <check|format|test>` on its changed files. No agent runs e2e. `web-live-lesson` is already in `FRONTEND_CAPABILITIES`. Scenario IDs below are short for `web-live-lesson/R<n>-S<n>`; see design.md "Files", "Teacher state and writes", "Applying the teacher's state" and "UI design". Edits in `LiveTeacherPage.tsx`, `LessonParts.tsx`, `en.json`, `ru.json` and `LiveTeacherPage.test.tsx` stay as small as possible (#506 changes them too).

## 1. Teacher controls and marks (R10)

- [x] 1.1 Add `putLiveState` and `getLiveState` to `api/liveSessions.ts`; verify in `api/liveSessions.test.ts`: paths, method, both keys sent, 204 with no body, a wrong shape rejected, the signal passed on (the 10 s abort, R10-S22).
- [x] 1.2 Add the `live.follow.*` strings of design.md "Copy" (all keys) to `en.json` and `ru.json` and `live.follow.sending` to `BUSY_KEYS`; verify with the i18n parity, `busyLabels` and `copyRules` tests.
- [x] 1.3 Add the optional generic slots to `LessonParts` (the item's row is a sibling before its block), `LessonItemView`, `LessonItem` and `Section`; verify that the lesson preview and lesson item tests pass with no edit.
- [x] 1.4 Add `pages/useLiveFollow.ts`, `ui/FollowActions` and the marks, wire them into `LiveTeacherPage.tsx`; verify with the new `pages/LiveTeacherFollow.test.tsx`: R10-S1 to R10-S18, R10-S20 to R10-S23 (fake timers for the 10 s), and R10-S19 by its classes where Vitest can (the width itself is checked in 3.1).
- [x] 1.5 Narrow the press loop of `[web-live-lesson/R2-S10]` to the buttons of the item blocks (D4; the follow rows are outside them); its THEN and assertions do not change. Verify the test passes, and fails when an item's press sends a write. A fresh `reviewer` checks this test diff against the scenario.
- [x] 1.6 In `[web-live-lesson/R2-S2]` and `[web-live-lesson/R2-S3]` change `expect(statuses()).toEqual(['', ''])` to `['', '', '']` (D19: the follow status region); nothing else changes. Verify both pass; the fresh `reviewer` of 1.5 checks this diff too.

## 2. The student follows (R11, R12)

- [x] 2.1 Add the optional slots, anchor ids and current block to `StudentLessonParts`; verify that the tests of the student lesson page and of `StudentLivePage` pass with no edit.
- [x] 2.2 Add `pages/useFollowTeacher.ts`, the highlight and `ui/FollowBar` and wire them into `StudentLivePage.tsx`, with `useKeepFieldClear` through the new optional `Page` handlers and the scroll margin (design.md "Bar"); verify with the new `pages/StudentLiveFollow.test.tsx` (`scrollIntoView` stubbed): R11-S1 to R11-S15, R11-S20 to R11-S22 (R11-S21: a focused answer field gets `scrollIntoView({ block: 'nearest' })`, and the scroll margin rule is in `Page.module.css`), and the class and reservation side of R11-S16, R11-S17 and R11-S18.
- [x] 2.3 Join, reconnect, cleared state and instant moves; verify in the same file: R12-S1 to R12-S9.
- [x] 2.4 Verify `styles/cssRules.test.ts` and `scripts/check-design-tokens.mjs` pass with no new token.

## 3. E2e

- [x] 3.1 Add to `e2e/liveLesson.spec.ts`: R11-S19 (teacher and student contexts, session started through the API), R10-S19 (teacher at 360 px, no side scroll) and R11-S16 (student at 360 px in Russian, the bar above the tab bar). Each waits for the state it reads and uses no macOS font or focus behaviour. Written, never run: verify with `scripts/frontend-files check` and one more reading of the file; the first run is on `main`.

## 4. Screenshots

- [ ] 4.1 Take the final screenshots of design.md "Shot list", every one from the final code.

## 5. Verification

- [x] 5.1 Compare the scenarios with what was built (spec corrections in one commit) and check that each of R10-S1..S23, R11-S1..S22 and R12-S1..S9 has a test.
- [ ] 5.2 Run `scripts/full-build` once, before the code gate request; it is green, the scenario coverage check included.

## Workflow follow-up

- Code review and visual review, then the code gate.
- Content added after the student loaded the page is follow-up issue #1223 (filed).
- Archive in the same PR (add following to the Purpose of `web-live-lesson`), then mark the PR ready for the final code owner review.
