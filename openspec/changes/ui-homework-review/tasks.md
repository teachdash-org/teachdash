# Tasks

Frontend only: no "Failing tests" section and no test review. Each group lands its own tests, one
per scenario, with "[<scenario ID>]" at the start of the test title (IDs are of `web-homework`);
tests and code are reviewed together at the code gate. Read design.md before the first group.
Each slice aims at an agent context under about 150k, runs only its own Vitest files and
`scripts/frontend-files <check|format|test> <file>...` on its changed files. e2e specs are written
or updated, never run by an agent.

## 1. The homework page, read only (R7)

- [x] 1.1 The strict reader in `api/homework.ts` and `useHomeworkReview` (design.md "Data and
  reuse"), with their Vitest tests. The shared item reader still accepts a body with no `answer`.
- [x] 1.2 The route, the page with head, notes, instruction, items and answers, load, failed and
  not-found states, the way back; `HomeworkHead` and `AnswerResultItem` extensions; the keys of
  design.md "Copy" that these show, in `en.json` and `ru.json`; the `Section` and
  `TitleBar`/`Title` extensions. Tests (Vitest): R7-S1 (opened at the address with the link
  state; the list's link is 5.1), R7-S2 to S7, S9, S10, and the first-load run of S8. The
  assertions of R7-S1 and S3 on verdict and comment controls are added by 2.2, those on "Done"
  and "Send back" by 3.1. Run also the existing tests of `AnswerResultItem`, `HomeworkHead`,
  `Section` and `TitleBar`.

## 2. Verdicts and comments on the page (R7)

- [x] 2.1 Move the draft and leave-guard state of `StudentResultsPage` to a shared hook without
  behaviour change; run its existing test files unchanged.
- [x] 2.2 `AnswerReview` on the page with the item's `lessonId`, the re-read alerts and focus.
  Tests (Vitest): R7-S11 to S15 (the run of S13 with focus on "Done" is added by 3.1), the
  re-read run of R7-S8 and its leaving check.

## 3. Item states (R8)

- [x] 3.1 The state `PUT`, the state control, badges, pending, alerts, retry and focus, the keys.
  Tests (Vitest): R8-S1 to R8-S10, the third run of R7-S13; `i18n/copyRules.test.ts`. Assertions
  on the closing block (R8-S1, the closing buttons of R8-S7, its runs of R8-S10) are added by
  4.1, the page alert run of R8-S2 by 4.2.

## 4. Return and complete (R9)

- [x] 4.1 The closing block and the `return` and `complete` calls; the three `errors.*` codes and
  the other keys; the busy labels in `i18n/busyLabels.test.ts`. Tests (Vitest): R9-S1, the first
  run of R9-S14 and the lock of its third run (the rest needs the dialog of 4.2), and the closing block assertions
  of R8-S1, S7 and S10.
- [x] 4.2 The closing dialog: comment field, pending, field errors, kept text and leave guard,
  refusals, unknown outcome, success, the lock after a failed re-read. Tests (Vitest): R9-S2 to
  S13, S15, S17, the second run of S14, the last step of
  its third run (the press opens the dialog), the second run of R8-S2; `i18n/copyRules.test.ts` and
  `i18n/busyLabels.test.ts`.
- [x] 4.3 Write R9-S16 (Playwright, `e2e/homeworkReview.spec.ts`); check it with
  `scripts/frontend-files check` only.

## 5. The list link and the edit dialog fix (R4, R5, R6)

- [x] 5.1 The title link with its router state in `TeacherHomeworkPage`. Update the test R4-S7 of
  `TeacherHomeworkPage.test.tsx` and `rowStops` of R6-S4 in `e2e/teacherHomeworkFit.spec.ts`;
  R6-S4 also gets its new step, Enter on a title link opening the homework's page; add the link
  step of R7-S1.
- [x] 5.2 F6 in `EditHomeworkDialog.tsx` (design.md "Data and reuse"); extend the tests R5-S15
  (`PATCH` 404 branch) and R5-S16 (`DELETE` 404 branch) in `EditHomeworkDialog.test.tsx`.

## 6. Russian, phones, keyboard (R10)

- [x] 6.1 R10-S1 (Vitest); R10-S2 to S5 (Playwright, `e2e/homeworkReview.spec.ts`), checked with
  `scripts/frontend-files check` only.
- [x] 6.2 Working shots of every state in design.md "Shot list" and the widths of R10-S2 by `.agents/zshots.md`;
  fix what the look shows.

## 7. After the last slice

- [ ] 7.1 `scripts/full-build`: Vitest, checks and scenario coverage are green before the code gate
  request; once more after a fix round that changed code. Its backend group does not start on this
  machine (no Java runtime); the change has no backend file, and CI on the PR runs those tests.
- [x] 7.2 A fresh `reviewer` checks the diff of the existing tests against their scenarios (D18).
- [x] 7.3 Capture the final shots of every state in design.md "Shot list" by `.agents/zshots.md`.
- [x] 7.4 Write the live-check block for the PR from design.md "Live-check items" and "Engineer
  must look".

## Workflow follow-up

- PR-level reviews: `code-gate-reviewer` and `visual-reviewer`; code review gate.
- Archive the change in the same PR (ADDED `web-homework` R7 to R10; MODIFIED R4, R5, R6) and
  verify scenario coverage.
- Mark the PR ready for the final code owner review.
