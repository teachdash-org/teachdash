# Tasks

Frontend only: no "Failing tests" section and no test review. Each group lands its own tests, one per scenario, with "[<scenario ID>]" at the start of the test title; tests and code are reviewed together at the code gate. Read design.md before the first group. Each slice is reviewable on its own and aims at an agent context under about 150k. `web-homework` is already in `FRONTEND_CAPABILITIES`: no script edit.

## Run rules

- Every Vitest run sets `VITEST_MAX_WORKERS=4`; a full Vitest run goes through `lockf -k /tmp/teachdash-unit.lock`.
- The full 3-project Playwright run goes through `lockf -k /tmp/teachdash-e2e.lock`, in the background.
- Targeted Playwright runs take no lock, use `desktop-chromium` (with `--grep-invert zshots` while the temporary zshots spec exists) and `--workers=2`.
- Each group ends with lint, format check, its unit tests, build and `scripts/check-scenario-coverage.sh`.

## 1. Shared pieces, with no behaviour change on the lesson page

- [x] 1.1 Optional `AnswerFrame` props of design.md "The answer frame" (`readOnly`, `hideLockLine`, submit label, busy label and variant, `onUnsavedChange`, `read`, `onSaved`, `messages`), with unit tests of each (the fitted value on mount, a change and its undo, a save in flight, a failed save, "Answer again" with a fitting view and with voice and photo, a `pending` value, a refit of an untouched item on new content, a change after a new `read` with no refit, on an answered and an unanswered item). Verify: the existing `AnswerFrame` and `StudentLessonPage` tests pass unedited.
- [x] 1.2 Export the answer-entry mapping of `api/studentLessons.ts`; move `SelectBar`'s scroll-padding effect to a hook. Verify: the existing tests of both pass unedited.

## 2. The page, read (R13)

- [x] 2.1 `getHomework` with its parser and API tests; `createdAt` required by both parsers, list and page (D16), with the fixtures of `StudentHomeworkPage.test.tsx`, `studentHomework.test.ts` and `e2e/studentHomework.spec.ts` in the same step. Tests: web-homework/R13-S21, R11-S13.
- [x] 2.2 The route, the head, the created-date title, items numbered and read-only for now, the closed item, unsupported type, zero items, loading, load error, 404, guard and logout banner, content `lang`; the strings in `en` and `ru`. Tests: web-homework/R13-S1 to S4, S15 to S20, S22 to S24.
- [x] 2.3 Targeted Playwright run of `studentHomework` and `rail` with the stub of design.md "Existing tests this change edits" for `rail.spec.ts`; verify it passes.

## 3. Answering, the panel and the bar (R13)

- [x] 3.1 Per-item "Save" through the frame with the page's `messages`, "Answer again", `reread`, `recheck`, `probe` and `onNotFound` of design.md "The answer frame", "Reload", the re-reads without remounting and their failure with `read` passed to each frame, overrides kept over an older read (a unit test: "Answer again" while a read is held, then that read answers), the focus moves. Tests: web-homework/R13-S5 to S11, S27 to S34.
- [x] 3.2 Panel with states (icons and tones of design.md "Visual plan") and links, disclosure, two-column layout, bar with counts. Tests: web-homework/R13-S26, S12 to S14 (Vitest; S13's scrolling and S25 in Playwright, a new `e2e/studentHomeworkDo.spec.ts`).
- [x] 3.3 Targeted Playwright run of the new spec and `studentLesson` with `--workers=2`.

## 4. Sending and after a return (R14, R15)

- [x] 4.1 `sendHomework`, the confirmation and every outcome of design.md "The send"; the read-only page. Add the busy keys to `busyLabels.test.ts`. Tests: web-homework/R14-S1 to S14 (S5 in Playwright).
- [x] 4.2 The returned and completed states, badges, comment box, item states. Tests: web-homework/R15-S1 to S8.
- [x] 4.3 Targeted Playwright run of `studentHomeworkDo` against the real backend (save, send, return, send again).

## 5. The list link, Russian, phones and keyboard (R11, R12, R16)

- [x] 5.1 The link form of the homework row and the created-date fallback in the list; remove `studentHomework.untitled`; edit the existing tests of design.md "Existing tests this change edits". Tests: web-homework/R11-S1, S3, S8, S16 (S16 and the row click of S8 in Playwright), R12-S1, S5; verify R11-S2, S4 to S7, S9 to S15 and R12-S2 to S4 still pass.
- [x] 5.2 The page in Russian, plurals, 360 and 320 px, bar clearance and keyboard path. Tests: web-homework/R16-S1, S2 (Vitest), R16-S3 to S6 (Playwright; S4 checks the bar while questions continue below, not past the end of the text).
- [x] 5.3 Targeted Playwright run of `studentHomework` and `studentHomeworkDo`, then on `phone-chrome` and `phone-safari` once.

## After the last slice

- [x] 6.1 If `origin/main` moved, merge it with a plain merge commit (never a rebase, never a force-push); a mechanical conflict keeps both sides, a clash of behaviour is returned with the files named. If `web-homework` R11 or R12 changed on `main`, return it so the delta is copied again.
- [ ] 6.2 Full tests: Vitest under its lock and the `test-runner`'s full Playwright run under its lock; fix what fails. A fresh `reviewer` checks the diff of the existing tests against their scenarios (D23).
- [ ] 6.3 Final shots of design.md "Shot list" (1280x800), every crop of its list.
- [ ] 6.4 The Live check block of design.md "Live-check items" and the proposed `design-code.md` line for the PR.
- [ ] 6.5 PR-level reviews: `code-gate-reviewer` and `visual-reviewer`.
- [x] 6.6 The follow-up of D28 is a comment on #596, that of D5 a comment on #666; no new issue.

## Workflow follow-up

- Code review gate.
- Archive the change in the same PR and verify scenario coverage. In the archive commit, rename the titles of R11-S3 and R11-S8 in `openspec/specs/web-homework/spec.md` to match their bodies (IDs and text unchanged), as `2026-12-23-ui-admin-teachers-feedback` did.
- Mark the PR ready for the final code owner review.
