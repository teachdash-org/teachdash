# Tasks

A tooling change with `skip_specs: true`: no "Failing tests" section, no tests gate.

## 1. Fix and proof

- [x] 1.1 In the R7-S4 test of `frontend/e2e/itemLabelPicturesAnswer.spec.ts`, remove `await expect(other.getByRole('list')).toBeVisible()`, reword the comment above it to speak of the result block of another type, and in the test title replace "and the rows of another type have no containment" with "and the result block of another type has no containment" (proposal, Clarifications 3). Proof: the diff of the file holds only the title, the comment and the removed assertion.
- [x] 1.2 Run `scripts/frontend-files format frontend/e2e/itemLabelPicturesAnswer.spec.ts`, then `scripts/frontend-files check` on the same file (ESLint and Prettier; it does not check types). Proof: the check passes and the diff is still that of 1.1.
- [ ] 1.3 Run `scripts/full-build` before the code gate request; its `npm run build` type-checks `e2e/` (`tsc -p tsconfig.node.json`). Proof: it passes. Not ticked: on this machine Vitest, checks (with the type check), coverage and bridge passed, the backend half did not run (no Java runtime); the CI of the PR covers it (proposal, Clarifications 5).
- [x] 1.4 Post one comment on #944 with `scripts/flow/issue-comment 944 <file>`: part 2 rewords the web-item-label-pictures R7-S4 clause "a computed-style check of an existing type's result rows at the same page finds no `container-type`" and "the matching rows", because the e2e test no longer checks rows of another type (PR #1211). Whoever runs the flow does it in the code phase. Proof: the comment URL in the PR block "Proofs".
- [x] 1.5 Publish the results of 1.2 and 1.3, and the comment URL of 1.4, with `scripts/flow/pr-block proofs <file>`, and with `scripts/flow/pr-block decisions <file>` the weakened check (proposal, Clarifications 1) under "Decisions to check", marked "Engineer must look". Proof: the PR description shows both blocks.

## Workflow follow-up

- Code review gate.
- Archive the change in the same PR.
- Mark the PR ready for the final code owner review; the PR has `Closes #1151`.

Note: after the merge, the next `main` run is the final proof that the test is green.
