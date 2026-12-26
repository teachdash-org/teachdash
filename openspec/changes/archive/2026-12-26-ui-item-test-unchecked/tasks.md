# Tasks

Frontend only: no "Failing tests" section and no test review. Each group lands its own tests, one per scenario, with "[<scenario ID>]" at the start of the test title; tests and code are reviewed together at the code gate. Each slice runs only its own Vitest files and `scripts/frontend-files` on its changed files, and aims at an agent context under about 150k. e2e specs are written here and run on `main` after the merge. Read `design.md` first.

## 1. Editor, draft comparison, settings form and preview

- [x] 1.1 Copy keys of design.md "Copy" for the editor (`items.test.unchecked`, `uncheckedDescription`, `uncheckedDialog.*`, `hintUnchecked`, `multipleUnchecked`, `result.perQuestionAnswers`) in `en.json` and `ru.json`. Test: web-item-test/R8-S1.
- [x] 1.2 `items/test/Editor.tsx` and `Editor.module.css`: the checkbox, the hidden parts, the dialog, `unchecked` in every emitted payload; the limit of attempts from `ui/EditorPane.tsx` through the context `items/attemptLimit.ts` (design.md decision 4, D16; `EditorProps` keeps its shape and `web-content-items/R7-S8` passes unedited). Turning on also clears the "kept" state. Tests (Vitest, `items/test/Unchecked.test.tsx`): web-item-test/R7-S1, R7-S4, R7-S5, R7-S6, R7-S8, R7-S9.
- [x] 1.3 `normalisePayload` in `items/registry.ts` and the test entry (same output for the same input; its unit test is the last clause of R7-S3), its use in `pages/useItemDraft.ts` and `pages/LessonPage.tsx`, `draftPayload`. Tests (Vitest over the lesson page, `pages/LessonPageUnchecked.test.tsx`): web-item-test/R7-S2, R7-S3, R7-S7.
- [x] 1.4 `attemptsApply` in the registry and the test entry, asked in `pages/LessonPage.tsx`, the `hidden` and `stored` rules of design.md decision 3 in `pages/useItemSettings.ts`, and `hidden` used in `ui/EditorPane.tsx` for the settings form and the preview. Tests (same page file): web-item-test/R7-S10, R7-S17, R7-S18, R7-S19. Run the existing tests of web-content-items/R33 unchanged.
- [x] 1.5 Update the older tests of design.md "Existing tests this change edits" (R1-S1, R1-S5, R1-S14 expected payloads; no assertion dropped), and search `frontend/src` and `frontend/e2e` for other exact payloads or bodies and texts of a test item's editor. Add to `web-item-test/R2-S11`'s test the `payload.unchecked` run. Run the existing tests named for web-content-items/R8-S1, R25-S1 and R32-S2 unchanged.
- [x] 1.6 In `.agents/design/design-code.md`, edit only the Builder bullet "Answer options": a test item with no right answers has a two-column grid (the text input and Remove) and no column heading row.
- [x] 1.7 Run the touched Vitest files and `scripts/frontend-files` on the changed files.

## 2. Student button and teacher rows

- [x] 2.1 `teacherChecked` as `true` or a function of the content (`items/registry.ts`, `ui/AnswerFrame.tsx`, the test entry). Tests (Vitest over `LessonItemView` and the homework page, `items/test/UncheckedAnswer.test.tsx`): web-item-test/R7-S12, its live lesson run in `pages/StudentLivePage.test.tsx` (that file's harness), and the component run of web-item-test/R7-S13 over the student lesson page, in `UncheckedAnswer.test.tsx`.
- [x] 2.2 Unmarked rows in `TestAnswerResult`; `mark` optional in `ui/ResultRows.tsx` (its CSS: not needed, the fixed-width mark slot already keeps the text aligned when empty). Tests (Vitest, `items/test/UncheckedResult.test.tsx`): web-item-test/R7-S14 (component half), R7-S15, R7-S16.
- [x] 2.3 Search `frontend/src` and `frontend/e2e` for older tests and texts of the button label and of the teacher rows (`teacherChecked`, "Result per question") and update what changed (updates not needed: the grep found only checked-item rows and teacher-checked types, which behave as before); `web-student-content` R4-S1, R4-S14 and R5-S4 tests keep passing unchanged.
- [x] 2.4 Run the touched Vitest files and `scripts/frontend-files` on the changed files.

## 3. e2e specs, final shots, live check

- [x] 3.1 Write `frontend/e2e/itemTestUnchecked.spec.ts` (not run here), against the real backend: web-item-test/R7-S11, R7-S13 (its browser run), R7-S14 (the results page), R8-S2, R8-S3, R8-S4; R8-S3 on `phone-chrome` and `phone-safari`. Run `scripts/frontend-files` on it and `scripts/check-scenario-coverage.sh`.
- [x] 3.2 Take the final shots of design.md "Shot list" (1280x800).
- [x] 3.3 Write the live-check content of design.md "Live-check items" for the PR; check again whether #1261 is merged and, if it is, report it to the main agent.

## Workflow follow-up

- Code review gate: `code-gate-reviewer` and `visual-reviewer`.
- Archive the change in the same PR. After the spec sync, edit the Purpose of `openspec/specs/web-student-content/spec.md`: "Send" for an item (not a type) the teacher checks.
- Mark the PR ready for the final code owner review.
