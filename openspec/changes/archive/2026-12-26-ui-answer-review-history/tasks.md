# Tasks

Frontend only: no "Failing tests" section and no test review. Each group lands its own tests, at
least one per scenario it names, with "[<scenario ID>]" at the start of the test title (CS is
`web-course-students`, SC is `web-student-content`); tests and code are reviewed together at the
code gate. Read design.md before the first group. Each slice aims at an agent context under about
150k, runs only its own Vitest files and `scripts/frontend-files <check|format|test> <file>...`
on its changed files. e2e specs are written or updated, never run by an agent.

## 1. Reading `previous`

- [x] 1.1 The `PreviousReview` type and tolerant reader in `frontend/src/api/`, used by
  `toResult` and `readStoredAnswer` (design.md "Data and reuse"); Vitest for both, with real
  data and the malformed values of CS R14-S3 (its reader part). Add `previous: null` to the
  expected objects of `api/studentResults.test.ts` and `api/studentLessons.test.ts` and to
  `storedAnswer` in `ui/AnswerFrame.test.tsx`.

## 2. `EarlierCheck` and the teacher's pages (CS R14, SC R15)

- [x] 2.1 `ui/EarlierCheck.tsx` with its CSS module and the `earlierCheck.*` keys in `en.json`
  and `ru.json`; Vitest: SC R15-S2, R15-S3, the block part of R15-S4; run
  `i18n/copyRules.test.ts` and `i18n/parity.test.ts`.
- [x] 2.2 The `previous` prop of `AnswerReview`, passed by `StudentResultsPage` and
  `TeacherHomeworkReviewPage`. Tests (Vitest): CS R14-S1 to S7, the teacher runs of SC R15-S1
  and R15-S4.

## 3. The student's pages (SC R14, R5, R6, R15)

- [x] 3.1 The block in the result of `AnswerFrame`. Tests (Vitest): SC R14-S1 to S7, the
  modified R6-S8 (both runs and the failed re-read), the student runs of R15-S1 and R15-S4, the
  student side of R15-S3. The modified SC R5 changes no code and keeps its existing tests; the
  earlier check's verdict beside the current one is proven by R14-S3.

## 4. Restart dialogs (SC R8, R9)

- [x] 4.1 The two keys and the second paragraph in `RestartDialog`; extend the tests R8-S2,
  R9-S2 and R9-S5 in `StudentLessonPage.test.tsx`, the exact ru texts included. The update of
  `e2e/studentLesson.spec.ts` is not needed: it asserts no whole dialog text, only the first
  paragraph as an element of its own.

## 5. Focus after a re-read (CS R9)

- [x] 5.1 The fix in `StudentResultsPage.tsx` (design.md "Data and reuse"); Vitest CS R9-S11,
  seen failing without the fix. Run the existing `StudentResultsPage` and
  `StudentResultsReview` test files.

## 6. e2e specs (written, not run)

- [x] 6.1 Update `e2e/studentVerdict.spec.ts` R6-S9 (no assertion dropped: the current comment
  box is gone and the earlier check shows the old comment) and `e2e/studentResults.spec.ts`
  R6-S6 (the real shape of `previous`, D12).
- [x] 6.2 Write SC R14-S8 and R15-S5 (Playwright); check with `scripts/frontend-files check`
  only.

## 7. After the last slice

- [x] 7.1 Capture the final shots of design.md "Shot list" by `.agents/zshots.md`, the "before"
  shot from `main`; seed for the states of shots 4, 9 and 10 (verdict only, reviewed again, the
  lesson dialog); fix what the look shows. Shot 11 (typed change, D16) is taken too.
- [x] 7.2 Write the live-check block for the PR from design.md "Live-check items" and "Engineer
  must look".
- [x] 7.3 `scripts/full-build`, with the scenario coverage check, once before the code gate
  request; once more after a fix round that changed code. The backend group could not start on
  this Mac (no Java runtime); CI on the PR runs it.

## Workflow follow-up

- PR-level reviews: `code-gate-reviewer` and `visual-reviewer`; code review gate.
- Archive the change in the same PR (ADDED CS R14, SC R14, R15; MODIFIED CS R6, R9, SC R5, R6,
  R8, R9) and verify scenario coverage.
- Mark the PR ready for the final code owner review.
