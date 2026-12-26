# Tasks

Frontend only: no "Failing tests" section and no tests gate. Each Vitest or Playwright test title starts with its `[<scenario ID>]`. A slice runs only its own tests and `scripts/frontend-files <check|format|test>` on its changed files. No agent runs e2e. `web-live-lesson` is already in `FRONTEND_CAPABILITIES`. Scenario IDs below are short for `web-live-lesson/R<n>-S<n>`; see design.md "Components", "State", "Ending", "Regions" and "UI design".

## 1. Shared pieces

- [x] 1.1 Add `api/liveSessions.ts` (`getLiveSession` with a shape check, `endLiveSession` with no `.json()`); verify with `api/liveSessions.test.ts`: paths, method, a wrong shape rejected, 204 accepted.
- [x] 1.2 Extract `pages/LessonParts.tsx` from `LessonPreviewPage` with no new slot and no visible change; verify that the existing lesson preview tests pass with no edit.
- [x] 1.3 Let `useLessonPreview` take a null course id and load nothing; give `StateList` an opt-out of its own scroll box and tab stop (used only by the live page); let `ConfirmCloseDialog` pass `fallbackFocus`. Verify that the tests of the preview, of `AllStudentsDialog` and `confirmationDialogs.test.tsx` pass with no edit.

## 2. The live page (R2)

- [x] 2.1 Add the `live` section to `en.json` and `ru.json` (design.md "Copy"), appended at the end; add `live.end.confirming` to `BUSY_KEYS` in `i18n/busyLabels.test.ts`; verify that it, the i18n parity tests and `copyRules.test.ts` pass.
- [x] 2.2 Add the route and `pages/LiveTeacherPage.tsx` with the session read states (loading, failed with retry, not found, ended on load) and the role guard; verify with `pages/LiveTeacherPage.test.tsx`: R2-S11, R2-S12, R2-S13, R2-S15.
- [x] 2.3 Add the running page: `ui/LiveHead` (lines, the "End live lesson" button without its dialog yet, spacing by existing tokens), stream, `ui/LiveParticipants` (focusable section named "Students") with marks, the back link with its `parts.pageTitleFallback` fallback, lesson area through `useLessonPreview` and `LessonParts`, the local-only line; verify in the same file: the `tabindex="0"` and the name "Students" of the section (R2-S16), R2-S1, R2-S2, R2-S3, R2-S4, R2-S5, R2-S6, R2-S7, R2-S8, R2-S9, R2-S10, R2-S14 (the confirmation half of R2-S14 lands with 3.1).
- [x] 2.4 Verify `styles/cssRules.test.ts` and `scripts/check-design-tokens.mjs` pass (join the `fullWidth` list of `cssRules.test.ts` only if a new style needs it).

## 3. Ending and connection (R3)

- [x] 3.1 Add the confirmation of the "End live lesson" button and the ended state with its focus rules; add the end confirmation to the hand lists of `confirmationDialogs.test.tsx` (`web-client` R50-S1 and R50-S4, see the delta; PR #1141 also touches this test file, and PR #1142 touches other requirements of `web-client`); verify with `[web-client/R50-S1]`, `[web-client/R50-S4]`, R3-S1, R3-S2, R3-S3, R3-S4, R3-S5, R3-S6, R3-S7, R3-S8, R3-S13 and the Russian confirmation of R2-S14.
- [x] 3.2 Add the lost and restored regions; verify with `FakeEventSource` and fake timers: R3-S9, R3-S10, R3-S11, R3-S12.

## 4. E2e

- [x] 4.1 Add `e2e/liveLesson.spec.ts` with R2-S16 as two tests (360 px, long Cyrillic name, no side scroll, End visible with a gap under it; and 1280x800 with 30 stubbed participants, the panel focused and scrolled by keyboard, skipped on the phone projects with the reason: mobile WebKit emulation moves no focus with Tab, arrow scrolling there is unproven), R2-S17 (start through the API, then the student's `EventSource` and its `state`, then the teacher page: "Connected: 1 of 1") and R3-S14 (keyboard end, focus moved with `.focus()`, not Tab). Each test waits for the state it reads and uses no macOS font or focus behaviour; all but the 30-student one run on all 3 projects. Verify with `scripts/frontend-files check` and one more reading of the file; the first run is on `main`.

## 5. Verification

- [ ] 5.1 Compare the scenarios with what was built (spec corrections in one commit) and check that each of R2-S1..S17 and R3-S1..S14 has a test.
- [ ] 5.2 Run `scripts/full-build` once, before the code gate request; it is green, the scenario coverage check included.
- [ ] 5.3 State in the PR that it is PR 1 of 2 of #504: the issue stays open until PR 2 (`ui-live-start`, design.md "PR 2") is merged, although the PR template writes "Closes #504"; the main agent reopens the issue after the merge.

## Workflow follow-up

- Code review and visual review, then the code gate.
- Archive in the same PR (update the Purpose of `web-live-lesson` if its scope grew), then mark the PR ready for the final code owner review.
- After the merge the main agent reopens #504 for PR 2.
