# Tasks

A tooling change with `skip_specs: true`: no "Failing tests" section, no tests gate.

## 1. Fix and proof

- [ ] 1.1 Change the Tab counts of R14-S2, S6 and S7 in `frontend/e2e/items.spec.ts` (proposal, Clarifications 2). Proof: the diff touches only these presses, the `step` limit and its comment; no `expect` line changes.
- [ ] 1.2 Record the Tab stops in the four states with a temporary `frontend/e2e/zshots.spec.ts` on the local stack, with the tests' mock helpers copied into it (design, Decisions). Proof: the record names, per state, the stops at the old and the new count, and they match the expected ones (no item selected: "Add part" within 16 presses, the press named).
- [ ] 1.3 Delete `frontend/e2e/zshots.spec.ts`, also when 1.2 fails. Proof: `git status` does not show it.
- [ ] 1.4 Run `scripts/frontend-files check frontend/e2e/items.spec.ts`, read the three changed tests once more, and run `scripts/full-build` once before the code gate. Proof: both commands pass.
- [ ] 1.5 Publish the record of 1.2 and the results of 1.4 with `scripts/flow/pr-block proofs <file>`. Proof: the PR description shows the block.
- [ ] 1.6 Publish the run decisions of the proposal with `scripts/flow/pr-block decisions <file>`. The block names #1190 and #1191 as fixed by this PR and, under "Decisions to check", lists the temporary script as an exception to `.agents/zshots.md` item 1 (Clarifications 4). Proof: the PR description shows the block with both.

## Workflow follow-up

- Code review gate.
- Archive the change in the same PR.
- Mark the PR ready for the final code owner review.
- After the merge: the next `main` run shows the three tests green; the main agent closes #1190 and #1191 by hand (`Closes #1189` closes #1189).
