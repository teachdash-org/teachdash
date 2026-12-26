# Tasks

Frontend-only change: no "Failing tests" section and no test review task. No e2e run in any task: e2e runs on `main` after the merge. The shots of `.agents/zshots.md` are not e2e tests. jsdom has no layout, so there is no Vitest test.

## 1. The gap baseline (one slice, `frontend-implementer`; design.md D1, D4)

- [x] 1.1 Before the CSS edit, take the "before" shots of design.md "Shot list" (shots 4, 5 and 6) by `.agents/zshots.md` into `frontend/screenshots/ui-word-box-gap-baseline/before/`; verify the files exist.
- [x] 1.2 `frontend/src/items/wordBox/entry.module.css`: the two rules of design.md D1 (`vertical-align: baseline` in `.gap`, and the `::before` of the empty gap). Verify with `scripts/frontend-files` on the changed files.
- [x] 1.3 `frontend/e2e/itemWordBox.spec.ts`: in the R3-S11 test the `vertical-align` assertion expects `baseline`, and its comment says so; no other assertion changes. Verify with `scripts/frontend-files` on the file (not run here).
- [x] 1.4 `frontend/e2e/itemWordBox.spec.ts`: add the test "[web-item-word-box/R3-S15] ..." on the student page, measuring as design.md D4 says, at 1280 and 360 CSS px (set by the test), in `en` and with Cyrillic words. It waits for the state it reads (the word in the gap, the `aria-invalid` mark, the checked mark) before it measures, and holds on all 3 projects. No assertion anywhere gets weaker. Verify with `scripts/frontend-files` on the file and by reading that every THEN of R3-S15 has its assert.
- [x] 1.5 Take the after shots of the whole "Shot list" (1 to 8) by `.agents/zshots.md`; verify the files exist and the temporary zshots spec is deleted.

## Workflow follow-up

- The orchestrator runs `scripts/full-build` once, with the scenario coverage check.
- Put the "Live check" block in the PR from design.md "Live-check items"; the PR names the differences from #1050 (design.md D7), the icon beside a wrapped gap (D5) and the numbers of D2.
- Run the PR-level reviews.
- Run the code review gate (`code-gate-reviewer` and `visual-reviewer` together).
- Archive the change in the same PR (MODIFIED web-item-word-box R3) and verify that every scenario ID has a test.
- Mark the PR ready for the final code owner review.
