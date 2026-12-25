# Tasks: main-conflicts-and-review-rules

`skip_specs: true`: no "Failing tests" section and no test review. Each task says how it is proven; the results go into the PR block "Proofs". Each new check is seen to fail once with the code it covers broken.

## 1. Merges of `main`

- [ ] 1.1 `own_steps` in `scripts/flow/lib.sh`, used by `only_bookkeeping`, the line counts and the file lists. Proof, cases in `scripts/flow/test`: a clean merge after an approval keeps the gate; a clean merge with an extra edit in it does not; a conflict where both sides are kept keeps the gate; a resolution that changes an own line, one that drops a line of `main`, and a conflict with a deleted file need a review; a resolution in a bookkeeping file only does not; a merge of another branch is read as today; two merges with a fix between them; low findings fixed before a large clean merge still close by the diff check; no `origin/main`.
- [ ] 1.2 `gate-check` names a merge that needs a review and the command that shows it; `gate-status` says when later commits are only bookkeeping and merges. Proof: cases in `scripts/flow/test`.
- [ ] 1.3 The conflict check in `gate-request` and `gate-check`. Proof: cases for a conflict (nothing is posted or edited, the files are named), no conflict with a branch behind `main`, a stacked PR, a failed fetch; one run of `gate-request` in a real clone with `gh` writes faked.

## 2. Flaky e2e tests

- [ ] 2.1 One retry in CI. Proof: a throwaway spec that fails once, run with the project's settings, is reported as flaky with exit 0; one that fails twice is `unexpected` with exit 1; no retry without `CI`.
- [ ] 2.2 `scripts/flow/main-flaky` and the job `e2e-flaky`. Proof: a fixture from the real report of 2.1; cases for the exact title, an older issue found by file and scenario, no issue, two projects, more than 10 tests, hostile text, no report, a failed write; a run against a real `main` run with `gh` writes faked; shellcheck in CI.

## 3. Rules

- [ ] 3.1 `openspec/workflow.md`, `.agents/orchestrator.md`, `.agents/delegated-mode.md`, `change-orchestrator.md`: when a branch takes `main`, what is repeated, the critic's second round, waiting. Proof: a search for `sleep`, polling and `STALE` finds no text that says otherwise.
- [ ] 3.2 `openspec/constitution.md` section 2, `implementer.md`, `frontend-implementer.md`, `reviewer.md`, `code-gate-reviewer.md`: the proof that a test can fail.
- [ ] 3.3 Test files in a tooling change: `openspec/workflow.md` and `snippets/tooling-change.md`, with the same words. Proof: a search for other places that state the rule.
- [ ] 3.4 `scripts/setup-agents` generates every role; `scripts/flow/test` and the full build pass.

## Workflow follow-up

- [ ] Code review gate
- [ ] Archive the change in the same PR
- Mark the PR ready for the final code owner review
