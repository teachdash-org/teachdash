# Tasks

Frontend only: no "Failing tests" section and no tests gate. Tests and code are written after the spec gate and reviewed together at the code gate. Read design.md before the first group. Each new test title starts with its `[<scenario ID>]`. The slice runs only its own Vitest file and `scripts/frontend-files <check|format|test>` on its changed files. No task runs e2e. `web-item-free-text` is already in `FRONTEND_CAPABILITIES`.

## 1. The cap and its tests (frontend, R6)

- [x] 1.1 Before the edit of 1.2, take the "before" crops of design.md "Shot list" (items 1 and 3) from the unchanged code (`.agents/zshots.md`); verify that both files exist under `frontend/screenshots/ui-sent-answer-measure/before/`
- [x] 1.2 In `frontend/src/items/free-text/entry.module.css` add to `.sentBox`, after `padding`, `padding-inline-end: max(var(--space-group), 100% - 50ch - var(--space-group));` with a short CSS comment saying why (design.md decision 1); no other change there and none in TSX. Add to `AnswerResult.test.tsx` a CSS-text guard titled `[web-item-free-text/R6-S8]`; prove it fails with the declaration removed, then restore it; verify with `scripts/frontend-files check` and `test`
- [x] 1.3 Add the `[web-item-free-text/R6-S8]` test to `frontend/e2e/itemFreeTextAnswer.spec.ts`, `en` and `ru`, as the scenario says (design.md decision 5: limits 5 and 5000, the text width equals 50ch within 0.5px); existing tests are untouched. Written, linted and type-checked, not run; verify with `scripts/frontend-files check` on the file and one more reading of it

## 2. Shots and checks

- [x] 2.1 Take the final shots of design.md "Shot list" (items 2, 4, 5 and 6) for the visual review (`.agents/zshots.md`); verify that the six files of the list exist
- [x] 2.2 Run `scripts/full-build` once, before the code gate request; it is green, the scenario coverage check included (run at 3d95f89aa: vitest, checks, coverage and bridge ok; the backend group cannot run on this machine, which has no JDK, so CI on the PR is its proof)
- [x] 2.3 Write the PR block "Live check" from design.md "Live-check items", saying which were not done; verify in the PR description

## Workflow follow-up

- Code review and visual review of the whole diff, then the code gate.
- Archive the change in the same PR and sync the `web-item-free-text` spec.
- Mark the PR ready for the final code owner review.
