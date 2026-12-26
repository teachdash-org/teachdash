# Tasks

Frontend only: no "Failing tests" section and no test review. The slice lands its own tests, one per scenario, with "[<scenario ID>]" at the start of the test title. Read design.md first. The slice runs only its own Vitest file and `scripts/frontend-files <check|format|test> <file>...`.

## 1. A switch keeps the form (frontend)

- [ ] 1.1 In `src/pages/JoinPage.test.tsx`, after the R7-S27 test, add [web-auth/R7-S28] and [web-auth/R7-S29]. Each waits for the Russian text before it counts requests; S29 asserts the Russian message and button, and in its 410 run the Russian banner. See each fail on the old code, the 410 run too (the extra preview request).
- [ ] 1.2 The fix in `src/pages/JoinPage.tsx` (design decision 1); both tests and the rest of the file pass.

## 2. After the slice

- [ ] 2.1 Compare the scenarios with what was built; any spec correction goes in one commit before the code review.
- [ ] 2.2 `scripts/full-build` once before the code gate request (with `scripts/check-scenario-coverage.sh`), in the background.
- [ ] 2.3 The "Live check" block from design "Live-check items"; the PR description says the branch was started on `ui-join-return` (PR #1199) and restacked onto `main`.

## Workflow follow-up

- The whole-PR code review (`code-gate-reviewer`); code review gate.
- Before the archive, if the parent changed R7 or the branch was restacked: compare the delta's R7 with the main spec's R7 on the branch; only S28 and S29 may be new, otherwise re-copy.
- Archive the change in the same PR.
- Mark the PR ready for the final code owner review.
