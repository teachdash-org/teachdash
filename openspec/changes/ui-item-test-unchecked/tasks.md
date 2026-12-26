# Tasks

Frontend only: no "Failing tests" section and no test review. Each group lands its own tests, one per scenario, with "[<scenario ID>]" at the start of the test title; tests and code are reviewed together at the code gate. Each slice runs only its own Vitest files and `scripts/frontend-files` on its changed files, and aims at an agent context under about 150k. e2e specs are written here and run on `main` after the merge. Read `design.md` first.

## 1. Editor, draft comparison, settings form and preview

- [ ] 1.1 Copy keys of design.md "Copy" for the editor (`items.test.unchecked`, `uncheckedDescription`, `uncheckedDialog.*`, `hintUnchecked`, `multipleUnchecked`, `result.perQuestionAnswers`) in `en.json` and `ru.json`. Test: web-item-test/R8-S1.
- [ ] 1.2 `items/test/Editor.tsx` and `Editor.module.css`: the checkbox, the hidden parts, the dialog, `unchecked` in every emitted payload; `EditorProps.attemptLimit` through `ui/EditorPane.tsx`. Tests (Vitest, `items/test/Unchecked.test.tsx`): web-item-test/R7-S1, R7-S4, R7-S5, R7-S6, R7-S8, R7-S9.
- [ ] 1.3 `normalisePayload` in `items/registry.ts` and the test entry, its use in `pages/useItemDraft.ts` and `pages/LessonPage.tsx`, `draftPayload`. Tests (Vitest over the lesson page, `pages/LessonPageUnchecked.test.tsx`): web-item-test/R7-S2, R7-S3, R7-S7.
- [ ] 1.4 `attemptsApply` in the registry and the test entry, used in `ui/EditorPane.tsx` for the settings form and the preview. Test (same page file): web-item-test/R7-S10.
- [ ] 1.5 Update the older tests of design.md "Existing tests this change edits" (R1-S1, R1-S5, R1-S14 expected payloads; no assertion dropped), and search `frontend/src` and `frontend/e2e` for other exact payloads or bodies and texts of a test item's editor. Add to `web-item-test/R2-S11`'s test the `payload.unchecked` run. Run the existing tests named for web-content-items/R25-S1 and R32-S2 unchanged.
- [ ] 1.6 Run the touched Vitest files and `scripts/frontend-files` on the changed files.

## 2. Student button and teacher rows

- [ ] 2.1 `teacherChecked` as `true` or a function of the content (`items/registry.ts`, `ui/AnswerFrame.tsx`, the test entry). Test (Vitest over `LessonItemView` and the homework page, `items/test/UncheckedAnswer.test.tsx`): web-item-test/R7-S12.
- [ ] 2.2 Unmarked rows in `TestAnswerResult`; `mark` optional in `ui/ResultRows.tsx` and its CSS. Tests (Vitest, `items/test/UncheckedResult.test.tsx`): web-item-test/R7-S14 (component half), R7-S15, R7-S16.
- [ ] 2.3 Search `frontend/src` and `frontend/e2e` for older tests and texts of the button label and of the teacher rows (`teacherChecked`, "Result per question") and update what changed; `web-student-content` R4-S1, R4-S14 and R5-S4 tests keep passing unchanged.
- [ ] 2.4 Run the touched Vitest files and `scripts/frontend-files` on the changed files.

## 3. e2e specs, final shots, live check

- [ ] 3.1 Write `frontend/e2e/itemTestUnchecked.spec.ts` (not run here), against the real backend: web-item-test/R7-S11, R7-S13, R7-S14 (the results page), R8-S2, R8-S3, R8-S4; R8-S3 on `phone-chrome` and `phone-safari`. Run `scripts/frontend-files` on it and `scripts/check-scenario-coverage.sh`.
- [ ] 3.2 Take the final shots of design.md "Shot list" (1280x800).
- [ ] 3.3 Write the live-check content of design.md "Live-check items" for the PR; check again whether #1261 is merged and, if it is, report it to the main agent.

## Workflow follow-up

- Code review gate: `code-gate-reviewer` and `visual-reviewer`.
- Archive the change in the same PR.
- Mark the PR ready for the final code owner review.
