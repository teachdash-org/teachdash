# Tasks

Frontend-only change: no "Failing tests" section and no test review task. Each group lands its own Vitest and Playwright tests with its code, at least one per new scenario, with "[<scenario ID>]" at the start of the title; they are reviewed together at the code gate. A changed test keeps or raises what it checks: design.md "Existing tests that change" names each test, its line and its replacement assertion. Test runs as `openspec/workflow.md` "Test runs" says: a slice runs only the Vitest files it wrote or changed and `scripts/frontend-files <check|format|test>` on its files; e2e specs are written, never run by an agent. Every new or changed Vitest test is proven able to fail (break the code, see the failure, restore; report it). One `frontend-implementer` per group, in order; a type's flag is set in its own group, so every group ends green. No change to `items/registry.ts`, `ui/AnswerFrame.tsx`, `ui/UnitMark.tsx`, `ui/ResultRows.tsx`, `en.json` or `ru.json`.

## 1. Matching (design.md "Implementation notes", Matching)

- [x] 1.1 `items/matching/entry.tsx` and its CSS: `marksInView`, the mark and right answer on left items, hover and error precedence; verify with `scripts/frontend-files check` and `format`.
- [x] 1.2 Vitest for web-item-matching/R6-S1 to S6, S9 to S12 and S14: `items/matching/Result.test.tsx` as in the design.md table plus the new cases; `AnswerResult.test.tsx` stays green.
- [x] 1.3 E2e `itemMatchingAnswer.spec.ts`: every matching row of the design.md table, R6-S13 and the R6-S11 dimming test of design.md "New e2e tests for the dimming"; verify with `scripts/frontend-files check`.

## 2. Reorder (design.md "Implementation notes", Reorder)

- [x] 2.1 `items/reorder/entry.tsx` and its CSS: `marksInView`, the box mark, description and right order; no mark for a `null` entry or an entry with a message; verify with `scripts/frontend-files check` and `format`.
- [x] 2.2 Vitest for web-item-reorder/R6-S1 to S7, S10 to S13 and S15: `items/reorder/Result.test.tsx` as in the table plus the new cases.
- [x] 2.3 E2e `itemReorderAnswer.spec.ts`: every reorder row of the table, R6-S9, R6-S14 and the R6-S12 dimming test of design.md "New e2e tests for the dimming"; verify with `scripts/frontend-files check`.

## 3. Sort (design.md "Implementation notes", Sort)

- [x] 3.1 The word-mark helper in `items/sort/answer.ts` with unit tests: a moved word, a repeated word, misaligned and malformed lists, a blank right title; it never throws.
- [x] 3.2 `items/sort/entry.tsx` and its CSS: `marksInView`, the word marks and right lines, hidden under a column error, the start alignment of a column's words; verify with `scripts/frontend-files check` and `format`.
- [x] 3.3 Vitest for web-item-sort/R6-S1 to S7, S10 to S13 and S15: `items/sort/Result.test.tsx` as in the table plus the new cases.
- [x] 3.4 E2e `itemSortAnswer.spec.ts`: every sort row of the table, R6-S8, R6-S14 (with the neighbour height and button width) and the R6-S12 dimming test of design.md "New e2e tests for the dimming"; verify with `scripts/frontend-files check`.

## 4. Cross-type tests

- [x] 4.1 `items/translateMarks.test.tsx`: cases for web-translate/R1-S27 (and its R1-S9 clause) on the three Views with `checked`, expecting the right answers of S27 plus the hint and column titles of R1-S7; web-translate/R1-S8 keeps its picture-labels cases; the matching, sort and reorder teacher-component cases are retitled as in design.md.
- [x] 4.2 `items/registry.test.tsx`: web-content-items/R7-S8 with the `checked` and `marksInView` type assertions; verify with `scripts/frontend-files check`, as the proof is the type check.
- [x] 4.3 `ui/ResultRows.test.tsx`: the containment expression `/container-type|container-name|container:|@container|@media/`; prove it fails with `container: rows / inline-size` added to `ResultRows.module.css`, then restore.
- [x] 4.4 E2e `answerResultLayout.spec.ts` (web-student-content/R4-S19, R5-S9, R6-S2) and `itemLabelPicturesAnswer.spec.ts` (web-item-label-pictures/R7-S4) as in the table; verify with `scripts/frontend-files check`.
- [x] 4.5 Search `frontend/e2e` and `frontend/src` once more for tests that read rows of the three types on a student page (`items.{matching,reorder,sort}.result`, `rowsOf`, `form ol`); verify each hit is in the design.md table and handled.

## 5. After the last slice

- [x] 5.1 One `scripts/full-build`, green, scenario coverage included.
- [x] 5.2 Final shots of design.md "Shot list" (1 to 10 and 14) (`.agents/zshots.md`), "before" crops (11 to 13) from `main`; verify the files exist and no temporary spec is committed.
- [x] 5.3 PR block "Live check" from design.md "Live-check items" (`scripts/flow/pr-block live-check <file>`); verify the PR description holds it.
- [x] 5.4 PR block "Decisions to check" (`scripts/flow/pr-block decisions <file>`): the **Engineer must look** items of proposal.md "Clarifications" and the answers to Q-A and Q-B; verify the description holds it.
- [x] 5.5 The PR description has `Closes #944`; verify with `gh pr view`.

## Workflow follow-up

- Run the code review gate (`code-gate-reviewer` and `visual-reviewer` together).
- Archive the change in the same PR after code approval (MODIFIED R6 of matching, reorder and sort, web-content-items R7, web-translate R1, web-item-label-pictures R7) and verify that every scenario ID has a test.
- Mark the PR ready for the final code owner review.
