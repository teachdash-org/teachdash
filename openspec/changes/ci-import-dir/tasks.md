# Tasks

Tooling change (`skip_specs: true`): no failing tests section and no test review stop. No e2e run.

## 1. CI image

- [x] 1.1 In `backend/Dockerfile.ci`, add `/data/imports` to the `mkdir -p` and `chown` lines and one short sentence to the header comment; add the matching comment directly above the runtime `FROM` line of `backend/Dockerfile` (design, "Decisions"). Proven by: the diff; those two lines are the same as in `backend/Dockerfile`, and `Dockerfile` changes by the comment only.
- [x] 1.2 Run design "Proof" and write the PR block "Proofs" (`scripts/flow/pr-block proofs <file>`), with the post-merge check as a note without a checkbox. Proven by: the block in the PR shows the write succeeding with the new image, the permission error with the old one, and the removal by name.
- [ ] 1.3 Run `scripts/full-build` once, before the code gate request. Proven by: it is green.

## Workflow follow-up

- [ ] Code review gate
- [ ] Archive the change in the same PR
- [ ] Mark the PR ready for the final code owner review
