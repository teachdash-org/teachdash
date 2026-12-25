# Tasks

Frontend-only change: no "Failing tests" section and no test review task. Each group lands its own Vitest or Playwright tests, at least one per new scenario, with "[<scenario ID>]" at the start of the title; tests and code are reviewed together at the code gate. A changed test keeps or raises what it checks (design.md "Existing tests that change"). All the capabilities are in `FRONTEND_CAPABILITIES` already. One `frontend-implementer` per group, in order; a type's flag is set in its own group, so every group ends green.

Run rules for every task that runs tests: every Vitest run sets `VITEST_MAX_WORKERS=4`; a full Vitest run goes through `lockf -k /tmp/teachdash-unit.lock`; targeted Playwright runs use `--project=desktop-chromium --workers=2` and add `--grep-invert zshots` while the temporary zshots spec exists. Never rebase and never force-push. In `items/registry.ts`, `ui/AnswerFrame.tsx` and the entries, add only; move and reorder nothing. No change to `ui/ResultRows`, `en.json` or `ru.json`.

## 1. The shared mark and gap fill (design.md decisions 1 to 5, 8, 9, 16, 17)

- [x] 1.1 `items/resultUnits.ts`: `unitMarks(checked, value, count)` as in design.md "Implementation notes", with unit tests: equal and different elements, `null`/`undefined`, a trailing space, array elements in another order, null, misaligned and malformed marks, lists and answers; it never throws.
- [x] 1.2 `items/registry.ts`: the separate type `MarkedViewProps` (`ViewProps` plus `checked`), tied by type to `marksInView?: true`; `ViewProps` itself is unchanged. `ui/AnswerFrame.tsx`: pass `checked` to a flagged entry (not partial, not `itemChanged`) and draw no `AnswerResult` for it.
- [x] 1.3 New `ui/UnitMark.tsx` and CSS; `ui/InlineAnswerInput` takes `mark`; the gap-fill View marks its gaps with a fixed DOM shape and the right answer after a wrong one, the UI words with `lang={ui}` and the answers with the content `lang`; set `marksInView` on gap fill.
- [x] 1.4 Component and page tests for web-student-content/R5-S1 to S6, S8, S11 to S16, S19, R6-S2 and R6-S4; adapt `pages/StudentLessonPage.test.tsx` (design.md table).
- [x] 1.5 Playwright: web-student-content/R5-S7, S9, S10, S17, S18, the computed colours of R5-S2 (hover included), and the existing tests of `studentLesson.spec.ts`, `answerResultLayout.spec.ts` and `russianFit.spec.ts`.
- [x] 1.6 Lint, format check, full unit tests under the unit lock, build, targeted Playwright of the three specs and `studentVerdict.spec.ts`, `answerButton.spec.ts`; `scripts/check-scenario-coverage.sh` may report only the scenarios of groups 2 to 4.

## 2. Dropdown and word box (decisions 5, 9, 19)

- [x] 2.1 `ui/InlineSelect` takes `mark`; the dropdown View marks its gaps, `lang` as in 1.3; set the flag. Adapt `e2e/answerResultLayout.spec.ts` R4-S19 and R5-S9: the dropdown item draws no list any more. Tests for web-item-dropdown/R6-S1 to S9 (component, page, `itemDropdownAnswer.spec.ts`, the teacher-page run of S7 in it).
- [x] 2.2 The word-box View marks its gap buttons, the description outside the button, `lang` as in 1.3; set the flag. Tests for web-item-word-box/R6-S1 to S9 (component, page, `itemWordBoxAnswer.spec.ts`, the teacher-page run of S7 in it).
- [x] 2.3 Lint, format check, full unit tests under the unit lock, build, targeted Playwright of the two specs and `answerResultLayout.spec.ts`.

## 3. Numeric (decisions 5, 9)

- [x] 3.1 The numeric View marks its fields by stored index, the right answer with its unit under a wrong one; set the flag. Tests for web-item-numeric/R6-S1 to S10 (component, page, `itemNumericAnswer.spec.ts`, the teacher-page run of S8 in it).
- [x] 3.2 Lint, format check, full unit tests under the unit lock, build, targeted Playwright of the spec.

## 4. Test and true / false (decisions 6, 8, 18)

- [x] 4.1 The test View: single choice marks the picked row (legend with no pick), several answers the legend only; the right answer under the options and above "Clear choice", `lang` as in 1.3; a disabled marked row dimmed whole (decisions 18, 20); set the flag. web-item-test/R5-S4 and R5-S10 stay green, S10 measuring from the right-answer line. Tests for web-item-test/R6-S1 to S10 (component, page, `itemTestAnswer.spec.ts`, the teacher-page run of S8 in it).
- [x] 4.2 The true-false View the same way for its boxes; set the flag. Tests for web-item-true-false/R6-S1 to S10 (component, page, `itemTrueFalseAnswer.spec.ts`, the teacher-page run of S8 in it).
- [x] 4.3 Lint, format check, full unit tests under the unit lock, build, targeted Playwright of the two specs and `answerResultLayout.spec.ts`; `scripts/check-scenario-coverage.sh` passes.

## 5. After the last slice

- [x] 5.1 Merge `origin/main` into the branch only if `git merge-tree` shows a conflict: not needed, `git merge-tree` with `origin/main` 962defe98 (#1112 merged) shows none.
- [x] 5.2 The specs of the changed pages run locally on all 3 projects (desktop-chromium, phone-chrome, phone-safari); the full Playwright suite on the 3 projects and the full Vitest suite run on Linux (`ci.yml`, started by hand on the final code). All green, or each failure explained as not from this change. Linux run 51804610781 on 7c86c8fb7: 4842 passed, 1 failed, the known flake homeworkSelect R3-S11 on phone-safari, which also failed in the main run 51750903282.
- [x] 5.3 Final shots of design.md "Shot list" from a temporary zshots spec (the "before" crop from `main`); verify the files exist and the spec is not committed.
- [x] 5.4 Put the "Live check" block in the PR from design.md "Live-check items" (`scripts/flow/pr-block live-check <file>`); verify the PR description holds it.
- [x] 5.5 Put the "Decisions to check" block in the PR (`scripts/flow/pr-block decisions <file>`): several-answers questions are marked on the question, not the option (**engineer must look**); the assumed decisions 16, 17, 19 and 20; the homework page of #1103 gets the marks. Verify the PR description holds it.
- [x] 5.6 Report to the main agent that a follow-up issue for picture labels is due after #1098 merges, with its text (the agent does not create it). The issue is due after #1098 merges and is recorded in the run report of lane A; it is not filed yet.

## Workflow follow-up

- Run the PR-level reviews.
- Run the code review gate (`code-gate-reviewer` and `visual-reviewer` together).
- Archive the change in the same PR after code approval (MODIFIED web-student-content R5 and R6, web-item-test R5 and R6, and the R6 of word box, dropdown, true / false and numeric) and verify that every scenario ID has a test.
- Mark the PR ready for the final code owner review.
