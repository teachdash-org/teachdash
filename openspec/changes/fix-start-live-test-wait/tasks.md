# Tasks

A tooling change with `skip_specs: true`: no "Failing tests" section, no tests gate.

## 1. Fix and proof

- [ ] 1.1 Before editing `frontend/src/pages/StartLiveDialog.test.tsx`, run it with the delaying config (design, Decisions). Proof: the record shows 5 of 81 failing, R1-S2 twice and R1-S3 three times.
- [ ] 1.2 Add the title field wait to `openItem()` and to the phone run of web-live-lesson R1-S1 (proposal, Clarifications 2 and 3). Proof: the diff adds only these two waits; no `expect` of an existing assertion and no test title changes.
- [ ] 1.3 Run the committed file with the delaying config and with the normal config. Proof: 81 of 81 pass in both runs. Then, for the phone run of R1-S1: with `headActions` in `LessonPage.tsx` set to `!notFound` for a moment (the button stays in the phone editor view), the test passes without the new wait and fails at `noStartButton()` with it; restore the file. Proof: the record names both results, and `git status` does not show `LessonPage.tsx`.
- [ ] 1.4 Run `scripts/frontend-files check frontend/src/pages/StartLiveDialog.test.tsx`, and `scripts/full-build` once before the code gate. Proof: both commands pass.
- [ ] 1.5 Publish the results of 1.1, 1.3 and 1.4 with `scripts/flow/pr-block proofs <file>`. Proof: the PR description shows the block.
- [ ] 1.6 Publish the run decisions of the proposal, with the change to existing tests under "Decisions to check", with `scripts/flow/pr-block decisions <file>`. Proof: the PR description shows the block.

## Workflow follow-up

- Code review gate.
- Archive the change in the same PR.
- Mark the PR ready for the final code owner review.
- After the merge: the next `main` run is green (`Closes #1193`).
