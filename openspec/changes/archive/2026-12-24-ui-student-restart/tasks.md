# Tasks

A frontend-only change: no "Failing tests" section and no test review task. Each group lands its own tests with `[web-student-content/R<n>-S<m>]` at the start of the title; tests and code are reviewed together at the code gate. Targeted Playwright runs use `desktop-chromium` with `--grep-invert zshots`. Each group is one slice for the `frontend-implementer`. `web-student-content` is already in `FRONTEND_CAPABILITIES`. Vitest runs set `VITEST_MAX_WORKERS=4`; a full Vitest run goes through `lockf -k /tmp/teachdash-unit.lock`.

## 1. The API, the locked state and the changed R4 tests

- [x] 1.1 `api/studentLessons.ts`: `locked` on `StoredAnswer` (`entry.locked === true`), `deleteItemAnswer` and `deleteLessonAnswers` (design.md decision 1). Vitest passes for the request shapes (method, path, CSRF header, 204 with no body).
- [x] 1.2 `ui/AnswerFrame.tsx`: the locked state from `stored.locked` and from a 409 on a send (view disabled, no "Send", the neutral line with the info icon, the focus wrapper with the focus look of the h1); the key `studentLesson.locked` gets the new text in `en` and `ru` (design.md decision 2, Copy). Vitest passes for R8-S8 and R8-S9 and for R4-S13 with its changed first run.
- [x] 1.3 Change the existing tests of D10: `StudentLessonPage.test.tsx` `[web-student-content/R4-S13]` (the 409 run shows the line, the other runs are unchanged) and its copy-key test; `e2e/studentLesson.spec.ts` `[web-student-content/R4-S13]`; `e2e/answerResultLayout.spec.ts` `[web-student-content/R4-S19]` (the banner stub is a 500). No assertion of the 413, 500 and network runs is dropped or loosened (if one would have to be, stop and report). A fresh `reviewer` checks the diff of these tests against the scenarios.
- [x] 1.4 Change the other existing tests that assert the old banner for a 409 (D12): `src/items/dropdown/Answer.test.tsx`, `src/items/matching/Marks.test.tsx`, `src/items/free-text/Answer.test.tsx` (their scenarios are modified in this change), and `src/items/{sort,reorder,numeric,test,true-false,wordBox}/Answer.test.tsx`, `e2e/itemTestAnswer.spec.ts`, `e2e/itemTrueFalseAnswer.spec.ts` and any other file found by `grep -rn "studentLesson.locked\|HOMEWORK_LOCKED\|can no longer be changed" frontend/src frontend/e2e`; each 409 run asserts the line "This item is in homework you sent" (and focus on its wrapper) instead of the banner; no other assertion is dropped or loosened; each change is logged under "Engineer must look".
- [x] 1.5 Lint, format check, unit tests (including `copyRules.test.ts`) and build pass.

## 2. Start one item again

- [x] 2.1 `RestartDialog` (both kinds; now in `src/ui`, D26) and the `studentLesson.restart.*` keys in `en` and `ru` (design.md decision 3, Copy). Vitest passes for R8-S2, R8-S3 and R8-S5.
- [x] 2.2 The "Start again" button (now "Answer again", D23) in `AnswerFrame` and the result of the delete: local reset, `onStoredChange` (design.md decision 6), focus, announcement, 409 and the 404 re-read that closes the dialog (design.md decision 4). Vitest passes for R8-S1, R8-S4, R8-S6 and R8-S7.
- [x] 2.3 Lint, format check, unit tests and build pass; `scripts/check-scenario-coverage.sh` lists no missing R8 scenario that Vitest should hold.

## 3. Start the lesson again

- [x] 3.1 The footer wrapper in `src/ui`, the lesson button and its visibility, the dialog, the re-read, the page-level status and the focus on the h1 in `StudentLessonPage`, and the page's callback `onStoredChange` that the frame calls after a send, a 409 lock and an item restart (design.md decisions 5 and 6, D15). Vitest passes for R9-S1 (runs a to h, including the first send in an empty lesson and a 409 lock) and R9-S2 to R9-S4 (including the 404 runs that close the dialog and re-read, D17).
- [x] 3.2 The Russian strings and a component test of both dialogs in `ru`: Vitest passes for the text of R9-S5.
- [x] 3.3 Lint, format check, unit tests and build pass.

## 4. Real browser

- [x] 4.1 `frontend/e2e/studentLesson.spec.ts` (stubbed requests): R8-S1 (looks and spacing at 1280 and 360), R8-S3, R8-S4 (focus and no re-read), R8-S9 (focus on the line), R9-S3, R9-S6 (360 and 320, `en` and `ru`), R9-S7 (Tab order, Escape, second Escape while held).
- [x] 4.2 The locked state over the real backend (D11): the student answers, the teacher creates a homework with the item (`POST /api/teacher/courses/{c}/students/{s}/homework`), the student sends it (`POST /api/student/homework/{id}/send`); the page shows the line, no "Send" and no "Answer again" (R8-S8), and a lesson restart keeps that answer and removes the others (R9-S3).
- [x] 4.3 Change the existing `[web-student-content/R4-S15]` e2e test (the order gains "Start again" and the lesson button after "Send" where an answered item shows it); the `[web-student-content/R4-S1]` e2e test does not exist (not needed: R4-S1 has only Vitest tests, changed in slice 3, and the real-backend R8-S8 test counts one primary button per item that is not locked); `e2e/answerResultLayout.spec.ts` `edges` takes the result block as the child with the rows, not the last child ("Start again" now follows it); no assertion is loosened; log them under "Engineer must look".
- [x] 4.4 Lint, format check, unit tests, build and `scripts/check-scenario-coverage.sh --strict` pass; the e2e files pass on `desktop-chromium` with `--workers=2`, and the new tests once on `phone-chrome` and `phone-safari`.

## 5. Full run, shots and live check

- [x] 5.1 The full 3-project Playwright run (`desktop-chromium`, `phone-chrome`, `phone-safari`) by the `test-runner`, through `lockf -k /tmp/teachdash-e2e.lock`, in the background; it passes.
- [x] 5.2 Capture the shot list of design.md "UI design" (including the busy-dialog crop) in `frontend/screenshots/ui-student-restart/` by `.agents/zshots.md`.
- [x] 5.3 Put the live-check items 1 to 5 of design.md into the PR blocks.

## 6. Review fixes (PR-level review round 1, D23 to D27)

- [x] 6.1 The item restart label "Answer again" / «Ответить заново» in `en.json`, `ru.json`, the tests and the shots (D23); the item buttons named "Start again" in tasks 2.2, 4.2 and 4.3 are this button.
- [x] 6.2 `!reloading` on the item's restart button, no report from an unmounted dialog, and a Vitest run for R8-S1 (D24); a re-read that returns `locked: true` locks the frame with focus on the line, and a Vitest run for R8-S9 (D25).
- [x] 6.3 `RestartDialog.tsx` (and the hooks it needs) in `src/ui`, no import from `src/pages` in `src/ui` (D26).
- [x] 6.4 Retake the affected shots and add the two crops of D27 (answered word-box item, locked line after a keyboard 409).

## Workflow follow-up

- Code review gate with `code-gate-reviewer` and `visual-reviewer`.
- Live check of the items of design.md.
- Archive the change in the same PR after code approval, after confirming every scenario ID has a matching test.
- Mark the PR ready for the final code owner review.
