# Tasks

The change edits product spec text only and writes no test, so there is no "Failing tests" section, no Red work and no test review stop. The stops are the spec gate before these tasks, the code gate and the final code owner review.

## 1. Proof

- [ ] 1.1 Confirm that the tests carrying web-item-word-box/R5-S4, web-item-sort/R5-S3, web-item-reorder/R5-S2, web-item-matching/R5-S2, web-item-label-pictures/R5-S2 and web-item-photo-answer/R2-S12 still exist and are unchanged: `scripts/check-scenario-coverage.sh` passes, and `git diff origin/main...HEAD --name-only` lists no file under `frontend/` or `backend/`
- [ ] 1.2 Run `scripts/full-build` and see it pass before the code gate is requested

## Workflow follow-up

- Code review gate: the whole-PR review, then the engineer's code gate (under this run, the delegated approval).
- Archive the change in the same PR, which syncs the six requirements into `openspec/specs/`.
- Mark the PR ready for the final code owner review.
