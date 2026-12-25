# Tasks: main-conflicts-and-review-rules

`skip_specs: true`: no "Failing tests" section and no test review. Each task says how it is proven; the results go into the PR block "Proofs". Each new check is seen to fail once with the code it covers broken.

## 1. Merges of `main`

- [ ] 1.1 `own_steps` in `scripts/flow/lib.sh`, used by `only_bookkeeping`, the line counts and the tests gate. Proof, cases in `scripts/flow/test`: a clean merge after an approval keeps the gate; one with an extra edit does not, also when the edit only moves a line (F1 of the critic); a resolved conflict, a conflict with a deleted file, a merge that keeps only our side, and a resolution in `openspec/specs/` need a review; a resolution in `tasks.md` only does not; a merge of another branch is read as today; two merges with a fix between them; low findings fixed before a large clean merge close by the diff check, which prints the steps; the tests gate after a clean merge, with a red proof, as a re-approval and as a chain of requests; no `origin/main`.
- [ ] 1.2 `gate-check` names a merge that needs a review and the command that shows it; `gate-status` says when later commits are only bookkeeping and merges. Proof: cases in `scripts/flow/test`.
- [ ] 1.3 The conflict check in `gate-request` and `gate-check`. Proof: cases for a conflict (nothing is posted or edited, the files are named), no conflict with a branch behind `main`, a stacked PR, a failed fetch, a base branch that is gone; one run of `gate-request` in a real clone with `gh` writes faked.

## 2. Flaky e2e tests

- [ ] 2.1 One retry in CI. Proof: a throwaway spec that fails once, run with the project's settings, is reported as flaky with exit 0; one that fails twice is `unexpected` with exit 1; no retry without `CI`.
- [ ] 2.2 `scripts/flow/main-flaky` and the job `e2e-flaky`. Proof: a fixture from the real report of 2.1; cases for the exact title, an older issue found by file and scenario in the body or a comment, a longer ID (`R2-S90`) and a pair on two lines that must not match, a test without an ID, no issue, two projects, more than 10 tests, hostile text, no report, a failed write; a run against a real `main` run with `gh` writes faked; shellcheck in CI.

## 3. Rules

- [ ] 3.1 `openspec/workflow.md`, `.agents/orchestrator.md`, `.agents/delegated-mode.md`, `change-orchestrator.md`: when a branch takes `main`, what is repeated, the review of a resolution, a stacked PR in the stop list, the critic's second round, waiting. Proof: a search for `sleep`, polling and `STALE` finds no text that says otherwise.
- [ ] 3.2 `openspec/constitution.md` section 2, `implementer.md`, `frontend-implementer.md`, `reviewer.md`, `code-gate-reviewer.md`: the proof that a test can fail.
- [ ] 3.3 Test files in a tooling change: `openspec/workflow.md` and `snippets/tooling-change.md`, with the same words, and the archived gate in `gate-check`. Proof: a search for other places that state the rule; a case with a test file (no tests gate) and one with another file under `frontend/src` (tests gate).
- [ ] 3.4 `scripts/setup-agents` generates every role; `scripts/flow/test` and the full build pass.

## Workflow follow-up

- [ ] Code review gate
- [ ] Archive the change in the same PR
- Mark the PR ready for the final code owner review
