# Tasks

A tooling change with `skip_specs: true`: no "Failing tests" section, no tests gate.

## 1. Fix and proof

- [ ] 1.1 In the R7-S4 test of `frontend/e2e/itemLabelPicturesAnswer.spec.ts`, remove `await expect(other.getByRole('list')).toBeVisible()` and reword the comment above it to speak of the result block of another type (proposal, Clarifications 3). Proof: the diff of the file holds only these two lines' changes.
- [ ] 1.2 Run `scripts/frontend-files format frontend/e2e/itemLabelPicturesAnswer.spec.ts`, then `scripts/frontend-files check` on the same file (ESLint and Prettier; it does not check types). Proof: the check passes and the diff is still that of 1.1.
- [ ] 1.3 Run `scripts/full-build` before the code gate request; its `npm run build` type-checks `e2e/` (`tsc -p tsconfig.node.json`). Proof: it passes.
- [ ] 1.4 Publish the results of 1.2 and 1.3 with `scripts/flow/pr-block proofs <file>`, and with `scripts/flow/pr-block decisions <file>` the weakened check (proposal, Clarifications 1) under "Decisions to check", marked "Engineer must look". Proof: the PR description shows both blocks.

## Workflow follow-up

- Code review gate.
- Archive the change in the same PR.
- Mark the PR ready for the final code owner review; the PR has `Closes #1151`.

Note: after the merge, the next `main` run is the final proof that the test is green.
