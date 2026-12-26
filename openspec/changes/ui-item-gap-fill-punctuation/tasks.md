# Tasks

Frontend only: no "Failing tests" section and no test review, and one slice, so no slice review. The task group lands its own tests, one per scenario, with "[<scenario ID>]" at the start of the test title; tests and code are reviewed together at the code gate. E2E specs are written, never run by the change. Read design.md first.

## 1. The checkbox in the gap-fill editor

- [x] 1.1 `items/gapFill/Editor.tsx`: the payload type, the value rule, and the checkbox with its hint after the text area (design.md "Decisions", "UI design"), the new `Editor.module.css`, and the two keys in `en.json` and `ru.json` next to the gap-fill block. Tests in `items/gapFill/Editor.test.tsx`: web-content-items/R30-S1, R30-S2, R30-S4, R30-S5, R30-S6, R30-S7, R30-S10, R30-S11, R30-S12 and R31-S1; in `items/gapFill/View.test.tsx`: R30-S9. Verify: these two Vitest files pass.
- [x] 1.2 `pages/ImportRegionDraft.test.tsx`: web-content-items/R30-S8. Verify: the file passes.
- [x] 1.3 Change the existing test web-content-items/R11-S5 in `items/gapFill/View.test.tsx`: the expected order gains `'checkbox'` after `'text'`, no assertion is dropped (D9); a fresh `reviewer` checks the test diff. Verify: the file passes.
- [x] 1.4 `frontend/e2e/itemGapFill.spec.ts`: web-content-items/R30-S3 against the real backend and R31-S2, R31-S3, R31-S4. Written, not run. Verify: `scripts/frontend-files check` passes on the file.
- [x] 1.5 Search `frontend/e2e` and `frontend/src` for older tests and texts of the gap-fill editor's behaviour (payload `{segments}` alone, its Tab order, its controls) and update those the change makes false; name any edit beyond 1.3 in the PR. Verify: the search and its result are reported.
- [x] 1.6 Verify the slice: its Vitest files and `scripts/frontend-files check` on its changed files pass, and `scripts/check-scenario-coverage.sh` reports no missing scenario of this change.

## 2. Before the code gate

- [ ] 2.1 Capture the final screenshots of the shot list of design.md "UI design", with the "before" shot of shot 1. Verify: the shots are delivered for the visual review.
- [ ] 2.2 Run `scripts/full-build` once. Verify: it succeeds.

## Workflow follow-up

- Code review gate: `code-gate-reviewer` and `visual-reviewer`; a fresh `reviewer` checks the diff of the existing test against its scenario.
- Archive the change in the same PR (ADDED `web-content-items` R30 and R31, MODIFIED R11) and verify scenario coverage.
- Mark the PR ready for the final code owner review.
